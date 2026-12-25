// Helpers the port of the procure-to-pay API needs to give the same answers as the Python service:
// Python's Decimal and float formatting, rapidfuzz's ratios, SHA-256, and Postgres's jsonb text form
// (the audit log's hash chain is computed over it).

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(typeof body === "object" && body && "detail" in body ? String((body as { detail: unknown }).detail) : "");
  }
}

// --------------------------------------------------------------------------- Decimal
/** A decimal number as Python's Decimal keeps it: an integer coefficient and an exponent (scale kept). */
export class Dec {
  constructor(
    readonly c: bigint,
    readonly e: number,
  ) {}

  static parse(v: string | number | Dec): Dec | null {
    if (v instanceof Dec) return v;
    const s = typeof v === "number" ? (Number.isInteger(v) ? String(v) : pyFloatRepr(v)) : v.trim();
    const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s);
    if (!m || (!m[2] && !m[3])) return null;
    const frac = m[3] ?? "";
    const c = BigInt((m[1] === "-" ? "-" : "") + ((m[2] ?? "") + frac || "0"));
    return new Dec(c, -frac.length + Number(m[4] ?? 0));
  }
  static of(v: string | number | Dec): Dec {
    const d = Dec.parse(v);
    if (!d) throw new Error(`not a decimal: ${String(v)}`);
    return d;
  }
  static zero = new Dec(0n, 0);

  private align(o: Dec): [bigint, bigint, number] {
    const e = Math.min(this.e, o.e);
    return [this.c * 10n ** BigInt(this.e - e), o.c * 10n ** BigInt(o.e - e), e];
  }
  add(o: Dec): Dec {
    const [a, b, e] = this.align(o);
    return new Dec(a + b, e);
  }
  sub(o: Dec): Dec {
    const [a, b, e] = this.align(o);
    return new Dec(a - b, e);
  }
  mul(o: Dec): Dec {
    return new Dec(this.c * o.c, this.e + o.e);
  }
  cmp(o: Dec): number {
    const [a, b] = this.align(o);
    return a < b ? -1 : a > b ? 1 : 0;
  }
  eq(o: Dec): boolean {
    return this.cmp(o) === 0;
  }
  abs(): Dec {
    return this.c < 0n ? new Dec(-this.c, this.e) : this;
  }
  isZero(): boolean {
    return this.c === 0n;
  }
  /** quantize to `places` decimals, half-even (Python's default context) or half-up */
  quantize(places: number, mode: "even" | "up" = "even"): Dec {
    const e = -places;
    if (this.e >= e) return new Dec(this.c * 10n ** BigInt(this.e - e), e);
    const div = 10n ** BigInt(e - this.e);
    const neg = this.c < 0n;
    const a = neg ? -this.c : this.c;
    let q = a / div;
    const r = a % div;
    const twice = r * 2n;
    if (twice > div || (twice === div && (mode === "up" || q % 2n === 1n))) q += 1n;
    return new Dec(neg ? -q : q, e);
  }
  toString(): string {
    const neg = this.c < 0n;
    let digits = (neg ? -this.c : this.c).toString();
    if (this.e > 0) {
      // Python prints Decimal('1E+3') for positive exponents; our values never have them except zero
      digits += "0".repeat(this.e);
      return (neg ? "-" : "") + digits;
    }
    const places = -this.e;
    if (places === 0) return (neg ? "-" : "") + digits;
    digits = digits.padStart(places + 1, "0");
    return `${neg ? "-" : ""}${digits.slice(0, -places)}.${digits.slice(-places)}`;
  }
  /** Python's float(Decimal) of a / b, through a 28-digit quotient as Decimal division gives */
  static ratio(a: Dec, b: Dec): number {
    if (b.isZero()) return 0;
    const [x, y] = a.align(b);
    const neg = x < 0n !== y < 0n;
    const ax = x < 0n ? -x : x;
    const ay = y < 0n ? -y : y;
    if (ax === 0n) return 0;
    let scale = 0;
    while ((ax * 10n ** BigInt(scale)) / ay < 10n ** 27n) scale++;
    const n = ax * 10n ** BigInt(scale);
    let q = n / ay;
    const r = n % ay;
    if (r * 2n > ay || (r * 2n === ay && q % 2n === 1n)) q += 1n;
    return (neg ? -1 : 1) * Number(`${q}e-${scale}`);
  }
}

// --------------------------------------------------------------------------- Python formatting
/** The exact decimal value of a double, as digits and a power of ten. */
function exactDouble(x: number): { neg: boolean; digits: bigint; exp: number } {
  const buf = new DataView(new ArrayBuffer(8));
  buf.setFloat64(0, x);
  const hi = buf.getUint32(0);
  const lo = buf.getUint32(4);
  const neg = hi >>> 31 === 1;
  const ex = (hi >>> 20) & 0x7ff;
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e2: number;
  if (ex === 0) e2 = -1074;
  else {
    mant |= 1n << 52n;
    e2 = ex - 1075;
  }
  if (e2 >= 0) return { neg, digits: mant << BigInt(e2), exp: 0 };
  // mant * 2^e2 = mant * 5^-e2 / 10^-e2
  return { neg, digits: mant * 5n ** BigInt(-e2), exp: e2 };
}

/** Round a double to `places` decimals the way Python's format and round do (exact value, half-even). */
function roundExact(x: number, places: number): { neg: boolean; q: bigint } {
  const { neg, digits, exp } = exactDouble(x);
  const shift = -exp - places;
  let q: bigint;
  if (shift <= 0) q = digits * 10n ** BigInt(-shift);
  else {
    const div = 10n ** BigInt(shift);
    q = digits / div;
    const r = digits % div;
    if (r * 2n > div || (r * 2n === div && q % 2n === 1n)) q += 1n;
  }
  return { neg, q };
}

/** f"{x:.{places}f}" */
export function pyFixed(x: number, places: number, sign = false): string {
  const { neg, q } = roundExact(x, places);
  let s = q.toString().padStart(places + 1, "0");
  if (places) s = `${s.slice(0, -places)}.${s.slice(-places)}`;
  return (neg ? "-" : sign ? "+" : "") + s;
}

/** round(x, places) for a float */
export function pyRound(x: number, places: number): number {
  const { neg, q } = roundExact(x, places);
  return (neg ? -1 : 1) * Number(`${q}e-${places}`);
}

/** repr() of a float (shortest round-trip), as json.dumps writes it */
export function pyFloatRepr(x: number): string {
  if (Number.isInteger(x) && Math.abs(x) < 1e16) return `${x}.0`;
  const s = String(x);
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-])(\d+)$/.exec(s);
  if (!m) return s;
  // JS writes 1e-7, Python 1e-07
  return `${m[1]}${m[2]}${m[3] ? `.${m[3]}` : ""}e${m[4]}${m[5]?.padStart(2, "0")}`;
}

/** repr() of a str */
export function pyRepr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = "";
  for (const ch of s) {
    if (ch === "\\") out += "\\\\";
    else if (ch === q) out += `\\${q}`;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if ((ch.codePointAt(0) ?? 0) < 0x20 || ch === "\x7f") out += `\\x${(ch.codePointAt(0) ?? 0).toString(16).padStart(2, "0")}`;
    else out += ch;
  }
  return q + out + q;
}

/** str() of a value inside an f-string */
export function pyStr(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  return String(v);
}

/** A list of strings as Python prints it */
export function pyList(xs: string[]): string {
  return `[${xs.map(pyRepr).join(", ")}]`;
}

// --------------------------------------------------------------------------- rapidfuzz
function lcs(a: string, b: string): number {
  if (!a.length || !b.length) return 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++)
      cur[j] = a[i - 1] === b[j - 1] ? (prev[j - 1] ?? 0) + 1 : Math.max(prev[j] ?? 0, cur[j - 1] ?? 0);
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

/** fuzz.ratio: normalized Indel similarity, 0-100 */
export function ratio(a: string, b: string): number {
  const total = [...a].length + [...b].length;
  if (!total) return 100;
  const dist = total - 2 * lcs(a, b);
  return 100 * (1 - dist / total);
}

/** fuzz.token_sort_ratio */
export function tokenSortRatio(a: string, b: string): number {
  const sort = (s: string) =>
    s
      .split(/\s+/)
      .filter(Boolean)
      .sort((x, y) => (x < y ? -1 : x > y ? 1 : 0))
      .join(" ");
  return ratio(sort(a), sort(b));
}

// --------------------------------------------------------------------------- SHA-256
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
  0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
  0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const utf8 = new TextEncoder();

export function sha256Hex(text: string): string {
  const msg = utf8.encode(text);
  const len = msg.length;
  const blocks = Math.ceil((len + 9) / 64);
  const buf = new Uint8Array(blocks * 64);
  buf.set(msg);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(buf.length - 8, Math.floor((len * 8) / 2 ** 32));
  view.setUint32(buf.length - 4, (len * 8) >>> 0);
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < buf.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15] ?? 0;
      const b = w[i - 2] ?? 0;
      const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3);
      const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10);
      w[i] = ((w[i - 16] ?? 0) + s0 + (w[i - 7] ?? 0) + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = [h[0] ?? 0, h[1] ?? 0, h[2] ?? 0, h[3] ?? 0, h[4] ?? 0, h[5] ?? 0, h[6] ?? 0, h[7] ?? 0];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + (K[i] ?? 0) + (w[i] ?? 0)) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    const add = [a, b, c, d, e, f, g, hh];
    for (let i = 0; i < 8; i++) h[i] = ((h[i] ?? 0) + (add[i] ?? 0)) >>> 0;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
}

// --------------------------------------------------------------------------- JSON as Python and Postgres write it
/** A float that must print as Python does (1.0, not 1) wherever it lands in JSON text. */
export class PyFloat {
  constructor(readonly v: number) {}
  toJSON(): number {
    return this.v;
  }
}

function jsonString(s: string, asciiOnly: boolean): string {
  let out = '"';
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (ch === "\b") out += "\\b";
    else if (ch === "\f") out += "\\f";
    else if (cp < 0x20) out += `\\u${cp.toString(16).padStart(4, "0")}`;
    else if (asciiOnly && cp > 0x7e) {
      for (let i = 0; i < ch.length; i++) out += `\\u${ch.charCodeAt(i).toString(16).padStart(4, "0")}`;
    } else out += ch;
  }
  return `${out}"`;
}

/** Postgres's jsonb::text: keys ordered by length then bytes, ", " and ": " separators. */
export function jsonbText(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (v instanceof PyFloat) return pyFloatRepr(v.v);
  if (v instanceof Dec) return jsonString(v.toString(), false);
  if (typeof v === "string") return jsonString(v, false);
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : pyFloatRepr(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) return `[${v.map(jsonbText).join(", ")}]`;
  const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  const bytes = (s: string) => utf8.encode(s);
  entries.sort(([a], [b]) => {
    const x = bytes(a);
    const y = bytes(b);
    if (x.length !== y.length) return x.length - y.length;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return (x[i] ?? 0) - (y[i] ?? 0);
    return 0;
  });
  // jsonb keeps the last of duplicate keys; objects here have none
  return `{${entries.map(([k, x]) => `${jsonString(k, false)}: ${jsonbText(x)}`).join(", ")}}`;
}

/** Plain JSON values (Dec -> string, PyFloat -> number) for responses and storage. */
export function plain<T>(v: T): T {
  return JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Dec ? x.toString() : x))) as T;
}

// --------------------------------------------------------------------------- time
/** Microseconds since the epoch <-> the "YYYY-MM-DDTHH:MM:SS.ffffff" UTC text the snapshot stores. */
export function usText(us: number): string {
  const ms = Math.floor(us / 1000);
  const d = new Date(ms).toISOString().slice(0, 19);
  return `${d}.${String(us - Math.floor(us / 1e6) * 1e6).padStart(6, "0")}`;
}
export function textUs(t: string): number {
  const [secs, frac = "0"] = t.split(".");
  return Date.parse(`${secs}Z`) * 1000 + Number(frac.padEnd(6, "0").slice(0, 6));
}
/** datetime.isoformat() of a UTC timestamp as FastAPI returns it */
export function iso(t: string | null | undefined): string | null {
  if (!t) return null;
  return `${t.endsWith(".000000") ? t.slice(0, -7) : t}Z`;
}
