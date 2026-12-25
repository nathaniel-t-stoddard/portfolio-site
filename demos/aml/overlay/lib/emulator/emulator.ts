/**
 * The AML Investigations API, run in the browser for the portfolio's click-through demo.
 *
 * A port of the platform's Python Ontology emulator (backend/app/ontology/{query,store,actions}.py,
 * services/functions.py, the template drafter in services/sar_drafting.py and the routes that call
 * them) over a snapshot of the seeded objects. The narrative rules are the project's own TypeScript
 * port (foundry/functions-typescript/src/sar.ts). demos/aml/parity.mjs replays API traffic recorded
 * from the real stack through this file and fails on any difference.
 */
import { sarDeadline, validateNarrative, type EvidenceRef } from "./sar.ts";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Props = Record<string, Json>;
type Where = Record<string, unknown>;

export interface Spec {
  ontology: { apiName: string; displayName: string };
  objectTypes: { apiName: string; primaryKey: string; titleProperty?: string; properties: Record<string, { type: string }> }[];
  linkTypes: { apiName: string; from: string; to: string; foreignKey: string; fromLinkName: string; toLinkName: string }[];
  actionTypes: {
    apiName: string;
    handler: string;
    parameters: Record<string, Param>;
    submissionCriteria?: { condition: string; groups?: string[]; parameters?: string[]; function?: string; message: string }[];
  }[];
}
interface Param {
  type: string;
  required?: boolean;
  objectType?: string;
  allowedValues?: Json[];
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
}
export interface Snapshot {
  [type: string]: { properties: string[]; rows: Json[][] };
}
export interface User {
  username: string;
  display_name: string;
  title: string;
  groups: string[];
}
export interface LogRow {
  id: number;
  actionType: string;
  user: string;
  parameters: Json;
  status: string;
  edits: Json;
  message: string | null;
  origin: string;
  createdAt: string;
}
export interface Static {
  personas: User[];
  ontology: Json;
  builds: Json;
  lineage: Json;
  datasets: Json;
  modelReport: Json;
  erModel: Json;
  benchmarks: Json;
  sarStatus: { businessDate: string; [k: string]: Json };
  /** The action log the seed leaves (the demo's starting state), oldest first. */
  seedLog: LogRow[];
  /** Note shown on a template draft (the API's replay-miss note). */
  draftNote: string;
}
export interface Deps {
  /** Clock for Actions and the audit log. */
  now: () => Date;
  /** n hex digits for new ids (the platform uses uuid4().hex). */
  hex: (n: number) => string;
}

/**
 * Transactions are split into shards by customer so a screen only loads the customers it shows.
 * An index (txnId prefix ranges plus one shard byte per id) finds a transaction's shard by id.
 */
export const SHARDS = 64;
export function shardOf(entityId: string): number {
  let h = 0;
  for (let i = 0; i < entityId.length; i++) h = (h * 31 + entityId.charCodeAt(i)) >>> 0;
  return h % SHARDS;
}
export interface ShardIndex {
  /** In primary-key order: prefix, digits, count (ids run 1..count, zero-padded). */
  prefixes: [string, number, number][];
  /** base64, one byte per id in primary-key order. */
  shards: string;
}
/** Split a type's snapshot into shards by `key`, with the id index (build and parity check). */
export function splitShards(snap: Snapshot[string], key: string, pk: string): { index: ShardIndex; shards: Snapshot[string][] } {
  const ki = snap.properties.indexOf(key);
  const pi = snap.properties.indexOf(pk);
  const shards = Array.from({ length: SHARDS }, () => ({ properties: snap.properties, rows: [] as Json[][] }));
  const ranges = new Map<string, { digits: number; byNumber: Map<number, number> }>();
  for (const r of snap.rows) {
    const shard = shardOf(String(r[ki]));
    shards[shard]?.rows.push(r);
    const m = /^([A-Z]+)(\d+)$/.exec(String(r[pi]));
    if (!m) throw new Error(`Unexpected ${pk} ${r[pi]}`);
    const [, prefix, num] = m as unknown as [string, string, string];
    if (!ranges.has(prefix)) ranges.set(prefix, { digits: num.length, byNumber: new Map() });
    ranges.get(prefix)?.byNumber.set(Number(num), shard);
  }
  const prefixes: [string, number, number][] = [];
  const bytes: number[] = [];
  for (const prefix of [...ranges.keys()].sort()) {
    const { digits, byNumber } = ranges.get(prefix) as { digits: number; byNumber: Map<number, number> };
    for (let n = 1; n <= byNumber.size; n++) {
      const shard = byNumber.get(n);
      if (shard === undefined) throw new Error(`${pk} ids under ${prefix} are not 1..${byNumber.size}`);
      bytes.push(shard);
    }
    prefixes.push([prefix, digits, byNumber.size]);
  }
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return { index: { prefixes, shards: btoa(bin) }, shards };
}

interface Sharding {
  key: string;
  index: { prefixes: [string, number, number][]; bytes: Uint8Array } | null;
  loaded: Set<number>;
}

export class HttpError extends Error {
  readonly status: number;
  readonly body: Json;
  constructor(status: number, body: Json) {
    super(typeof body === "object" && body && "message" in body ? String(body.message) : `HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}
class OntologyError extends Error {}
/** Thrown when a request reaches rows that aren't loaded yet: load them and retry. */
export class MissingType extends Error {
  readonly type: string;
  /** For a sharded type: the shards needed, or "index" for the id index. */
  readonly shards: number[] | "index" | null;
  constructor(type: string, shards: number[] | "index" | null = null) {
    super(`${type} is not loaded`);
    this.type = type;
    this.shards = shards;
  }
}

// --- Python formatting the API's messages rely on -----------------------------------------------

function pyRepr(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return v.includes("'") && !v.includes('"') ? `"${v}"` : `'${v.replaceAll("'", "\\'")}'`;
  if (Array.isArray(v)) return `[${v.map(pyRepr).join(", ")}]`;
  return JSON.stringify(v);
}
const pyStr = (v: unknown) => (typeof v === "string" ? v : pyRepr(v));

/** Python's round(): correctly rounded, ties to even. */
export function pyRound(x: number, dp = 0): number {
  // toFixed rounds the exact binary value, as Python does, but sends exact ties up rather than to even.
  const exact = x.toFixed(Math.min(100, dp + 60));
  const tail = exact.slice(exact.length - 60);
  if (/^50*$/.test(tail)) {
    const kept = exact.slice(0, exact.length - 60);
    const last = Number(kept.replace(".", "").at(-1));
    const down = Number(kept.endsWith(".") ? kept.slice(0, -1) : kept);
    if (last % 2 === 0) return down;
  }
  return Number(x.toFixed(dp));
}

/** datetime.isoformat() of an aware UTC datetime. */
export function pyIso(d: Date): string {
  const s = d.toISOString();
  const ms = d.getUTCMilliseconds();
  return `${s.slice(0, 19)}${ms ? `.${String(ms * 1000).padStart(6, "0")}` : ""}+00:00`;
}
const ymd = (d: Date) => d.toISOString().slice(2, 10).replaceAll("-", "");

/** Python's str < str: code points, which for these ids is UTF-16 order. */
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// --- object types, links, query (query.py) ----------------------------------------------------

interface TypeDef {
  apiName: string;
  primaryKey: string;
  titleProperty: string;
  properties: Record<string, { type: string }>;
  names: string[];
}
interface LinkDef {
  target: string;
  sourceProperty: string;
  targetProperty: string;
}

function propOf(ot: TypeDef, name: string) {
  const p = Object.hasOwn(ot.properties, name) ? ot.properties[name] : undefined;
  if (!p) throw new OntologyError(`${ot.apiName} has no property ${pyRepr(name)}`);
  return p;
}

/** Timestamps compare as Postgres `timestamp` (offset dropped), dates as their ISO day. */
function parseTimestamp(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (!m) throw new TypeError();
  const [, y, mo, d, h = "0", mi = "0", sec = "0", frac = "0"] = m;
  return Date.UTC(+y!, +mo! - 1, +d!, +h, +mi, +sec, Math.floor(Number(`0.${frac}`) * 1000));
}

export function coerce(ot: TypeDef, name: string, value: unknown): number | boolean | string | null {
  const p = propOf(ot, name);
  if (value === null || value === undefined) return null;
  const bad = () => new OntologyError(`Value ${pyRepr(value)} is not valid for ${ot.apiName}.${name} (${p.type})`);
  switch (p.type) {
    case "integer":
    case "double": {
      if (typeof value === "boolean") throw bad();
      const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
      if (Number.isNaN(n)) throw bad();
      return n;
    }
    case "boolean":
      if (typeof value !== "boolean") throw bad();
      return value;
    case "timestamp":
      try {
        return parseTimestamp(String(value).replace(/Z+$/, ""));
      } catch {
        throw bad();
      }
    case "date": {
      const s = String(value).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw bad();
      return s;
    }
    default:
      return pyStr(value);
  }
}
const norm = (ot: TypeDef, name: string, v: unknown) => (v === null || v === undefined ? null : coerce(ot, name, v));
/** Postgres `properties->>'x'`: the JSON value as text. */
const astext = (v: Json | undefined) => (v === null || v === undefined ? null : typeof v === "string" ? v : JSON.stringify(v));

type Pred = (o: Props) => boolean;
const OPS: Record<string, (a: number | string | boolean, b: number | string | boolean) => boolean> = {
  $eq: (a, b) => a === b,
  $ne: (a, b) => a !== b,
  $gt: (a, b) => a > b,
  $gte: (a, b) => a >= b,
  $lt: (a, b) => a < b,
  $lte: (a, b) => a <= b,
};

function clauseForProperty(ot: TypeDef, name: string, spec: unknown): Pred {
  propOf(ot, name);
  if (spec === null || typeof spec !== "object" || Array.isArray(spec)) {
    if (spec === null) return (o) => o[name] === null || o[name] === undefined;
    const v = coerce(ot, name, spec);
    return (o) => {
      const a = norm(ot, name, o[name]);
      return a !== null && a === v;
    };
  }
  const parts: Pred[] = [];
  for (const [op, value] of Object.entries(spec as Record<string, unknown>)) {
    const fnOp = Object.hasOwn(OPS, op) ? OPS[op] : undefined;
    if (fnOp) {
      const v = coerce(ot, name, value);
      parts.push((o) => {
        const a = norm(ot, name, o[name]);
        if (a === null || v === null) return op === "$ne";
        return fnOp(a, v);
      });
    } else if (op === "$in") {
      if (!Array.isArray(value) || value.length > 1000)
        throw new OntologyError(`$in on ${name} needs a list of at most 1000 values`);
      const vs = value.map((x) => coerce(ot, name, x));
      parts.push((o) => {
        const a = norm(ot, name, o[name]);
        return a !== null && vs.includes(a);
      });
    } else if (op === "$isNull") {
      parts.push((o) => (o[name] === null || o[name] === undefined) === Boolean(value));
    } else if (op === "$startsWith") {
      const s = pyStr(value);
      parts.push((o) => astext(o[name])?.startsWith(s) ?? false);
    } else if (op === "$contains" || op === "$containsAnyTerm") {
      const terms = (op === "$containsAnyTerm" ? pyStr(value).split(/\s+/).filter(Boolean) : [pyStr(value)]).map((t) =>
        t.toLowerCase(),
      );
      parts.push((o) => {
        const a = astext(o[name])?.toLowerCase();
        return a !== undefined && a !== null && terms.some((t) => a.includes(t));
      });
    } else {
      throw new OntologyError(`Unsupported operator ${pyRepr(op)}`);
    }
  }
  return (o) => parts.every((p) => p(o));
}

function compileWhere(ot: TypeDef, where: unknown, depth = 0): Pred {
  if (!where || (typeof where === "object" && !Array.isArray(where) && Object.keys(where).length === 0)) return () => true;
  if (depth > 8) throw new OntologyError("Filter nesting too deep");
  if (typeof where !== "object" || Array.isArray(where)) throw new OntologyError("where must be an object");
  const asList = (spec: unknown) => {
    if (!Array.isArray(spec) || spec.length === 0) throw new OntologyError("$and/$or take a non-empty list");
    return spec;
  };
  const clauses: Pred[] = [];
  for (const [key, spec] of Object.entries(where as Where)) {
    if (key === "$and") {
      const ps = asList(spec).map((w) => compileWhere(ot, w, depth + 1));
      clauses.push((o) => ps.every((p) => p(o)));
    } else if (key === "$or") {
      const ps = asList(spec).map((w) => compileWhere(ot, w, depth + 1));
      clauses.push((o) => ps.some((p) => p(o)));
    } else if (key === "$not") {
      const p = compileWhere(ot, spec, depth + 1);
      clauses.push((o) => !p(o));
    } else {
      clauses.push(clauseForProperty(ot, key, spec));
    }
  }
  return (o) => clauses.every((c) => c(o));
}

// --- the object store (store.py) ----------------------------------------------------------------

interface Page {
  data: Props[];
  nextPageToken: string | null;
  totalCount: number;
}
interface Edit {
  type: "addObject" | "modifyObject";
  objectType: string;
  primaryKey: string;
  before: Props | null;
  after: Props;
}
function editDict(e: Edit) {
  const changed =
    e.before !== null
      ? Object.keys(e.after)
          .filter((k) => !same(e.before?.[k] ?? null, e.after[k] ?? null))
          .sort(cmp)
      : Object.keys(e.after).sort(cmp);
  return {
    type: e.type,
    objectType: e.objectType,
    primaryKey: e.primaryKey,
    changedProperties: changed,
    before: e.before !== null ? Object.fromEntries(changed.map((k) => [k, e.before?.[k] ?? null])) : null,
    after: Object.fromEntries(changed.map((k) => [k, e.after[k] ?? null])),
  };
}
const same = (a: Json, b: Json) => a === b;

const encodeToken = (offset: number) => btoa(`{"o": ${offset}}`).replaceAll("+", "-").replaceAll("/", "_");
function decodeToken(token: string | null | undefined): number {
  if (!token) return 0;
  try {
    const o = JSON.parse(atob(token.replaceAll("-", "+").replaceAll("_", "/"))).o;
    const n = typeof o === "number" ? Math.trunc(o) : Number.parseInt(String(o), 10);
    if (Number.isNaN(n) || n < 0) throw new Error();
    return n;
  } catch {
    throw new OntologyError("Invalid page token");
  }
}
const metricValue = (v: unknown): Json => (typeof v === "number" ? pyRound(v, 3) : (v as Json));

class Store {
  readonly types = new Map<string, TypeDef>();
  readonly links = new Map<string, Map<string, LinkDef>>();
  private readonly objects = new Map<string, Map<string, Props>>();
  /** Snapshot order of primary keys: the platform sorts by them in Postgres's en_US collation. */
  private readonly rank = new Map<string, Map<string, number>>();
  /** Types whose rows arrive in shards (see shardOf), keyed by property. */
  private readonly sharded = new Map<string, Sharding>();

  constructor(spec: Spec, snapshot: Snapshot, shardKeys: Record<string, string> = {}) {
    for (const [type, key] of Object.entries(shardKeys)) this.sharded.set(type, { key, index: null, loaded: new Set() });
    for (const ot of spec.objectTypes) {
      this.types.set(ot.apiName, {
        apiName: ot.apiName,
        primaryKey: ot.primaryKey,
        titleProperty: ot.titleProperty ?? ot.primaryKey,
        properties: ot.properties,
        names: Object.keys(ot.properties),
      });
      const snap = snapshot[ot.apiName];
      if (snap) this.addType(ot.apiName, snap);
    }
    for (const lt of spec.linkTypes) {
      const dstPk = this.objectType(lt.to).primaryKey;
      if (!this.links.has(lt.from)) this.links.set(lt.from, new Map());
      if (!this.links.has(lt.to)) this.links.set(lt.to, new Map());
      this.links.get(lt.from)?.set(lt.fromLinkName, { target: lt.to, sourceProperty: lt.foreignKey, targetProperty: dstPk });
      this.links.get(lt.to)?.set(lt.toLinkName, { target: lt.from, sourceProperty: dstPk, targetProperty: lt.foreignKey });
    }
  }

  /** Rows of one type; a snapshot can arrive type by type (see MissingType). */
  addType(type: string, snap: Snapshot[string]) {
    const ot = this.objectType(type);
    const rows = new Map<string, Props>();
    const rank = new Map<string, number>();
    for (const r of snap.rows) {
      const props: Props = {};
      snap.properties.forEach((p, i) => {
        props[p] = r[i] ?? null;
      });
      const pk = String(props[ot.primaryKey]);
      rank.set(pk, rank.size);
      rows.set(pk, props);
    }
    this.objects.set(type, rows);
    this.rank.set(type, rank);
  }

  /** One shard of a sharded type's rows. */
  addShard(type: string, shard: number, snap: Snapshot[string]) {
    const ot = this.objectType(type);
    const sh = this.sharded.get(type);
    if (!sh || sh.loaded.has(shard)) return;
    if (!this.objects.has(type)) this.objects.set(type, new Map());
    const rows = this.objects.get(type) as Map<string, Props>;
    for (const r of snap.rows) {
      const props: Props = {};
      snap.properties.forEach((p, i) => {
        props[p] = r[i] ?? null;
      });
      rows.set(String(props[ot.primaryKey]), props);
    }
    sh.loaded.add(shard);
  }

  setShardIndex(type: string, index: ShardIndex) {
    const sh = this.sharded.get(type);
    if (!sh) return;
    const bin = atob(index.shards);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    sh.index = { prefixes: index.prefixes, bytes };
  }

  /**
   * Rows of a type. For a sharded type, `need` names the shards the caller reads; any not yet
   * loaded raise MissingType so the caller can load them and retry.
   */
  private rows(type: string, need: number[] | "all" = "all"): Map<string, Props> {
    const sh = this.sharded.get(type);
    if (sh) {
      const want = need === "all" ? Array.from({ length: SHARDS }, (_, i) => i) : need;
      const missing = want.filter((i) => !sh.loaded.has(i));
      if (missing.length) throw new MissingType(type, missing);
      return this.objects.get(type) ?? new Map();
    }
    const rows = this.objects.get(type);
    if (!rows) throw new MissingType(type);
    return rows;
  }

  private shardIndex(type: string) {
    const sh = this.sharded.get(type) as Sharding;
    if (!sh.index) throw new MissingType(type, "index");
    return sh.index;
  }

  /** Position of a primary key in the index (ids are a prefix and a zero-padded number), or -1. */
  private pkPosition(type: string, pk: string): number {
    const idx = this.shardIndex(type);
    let base = 0;
    for (const [prefix, digits, count] of idx.prefixes) {
      if (pk.length === prefix.length + digits && pk.startsWith(prefix) && /^\d+$/.test(pk.slice(prefix.length))) {
        const n = Number(pk.slice(prefix.length));
        return n >= 1 && n <= count ? base + n - 1 : -1;
      }
      base += count;
    }
    return -1;
  }

  private shardsOfPks(type: string, pks: string[]): number[] {
    const idx = this.shardIndex(type);
    const out = new Set<number>();
    for (const pk of pks) {
      const at = this.pkPosition(type, pk);
      if (at >= 0) out.add(idx.bytes[at] as number);
    }
    return [...out];
  }

  /** Every primary key of a sharded type, in order, that starts with `prefix`. */
  private pksStartingWith(type: string, start: string): string[] {
    const idx = this.shardIndex(type);
    const out: string[] = [];
    for (const [prefix, digits, count] of idx.prefixes) {
      if (!(prefix.startsWith(start) || start.startsWith(prefix))) continue;
      for (let n = 1; n <= count; n++) {
        const pk = prefix + String(n).padStart(digits, "0");
        if (pk.startsWith(start)) out.push(pk);
      }
    }
    return out;
  }

  /** The shards a filter can match: by the shard key or the primary key when it pins them, else all. */
  private shardsFor(type: string, where: unknown): number[] | "all" {
    const sh = this.sharded.get(type);
    if (!sh) return "all";
    if (!where || typeof where !== "object" || Array.isArray(where)) return "all";
    const w = where as Where;
    const values = (spec: unknown): string[] | null => {
      if (spec === undefined || spec === null) return null;
      if (typeof spec !== "object") return [pyStr(spec)];
      if (Array.isArray(spec)) return null;
      const keys = Object.keys(spec);
      const o = spec as Record<string, unknown>;
      if (keys.length === 1 && keys[0] === "$eq" && o.$eq !== null) return [pyStr(o.$eq)];
      if (keys.length === 1 && keys[0] === "$in" && Array.isArray(o.$in)) return o.$in.map(pyStr);
      return null;
    };
    const byKey = values(w[sh.key]);
    if (byKey) return [...new Set(byKey.map(shardOf))];
    const byPk = values(w[this.objectType(type).primaryKey]);
    if (byPk) return this.shardsOfPks(type, byPk);
    if (Array.isArray(w.$and))
      for (const sub of w.$and) {
        const r = this.shardsFor(type, sub);
        if (r !== "all") return r;
      }
    return "all";
  }

  count(type: string, where?: unknown): number {
    const ot = this.objectType(type);
    const pred = compileWhere(ot, where);
    let n = 0;
    for (const r of this.rows(type, this.shardsFor(type, where)).values()) if (pred(r)) n++;
    return n;
  }

  objectType(name: string): TypeDef {
    const ot = this.types.get(name);
    if (!ot) throw new OntologyError(`Unknown object type ${pyRepr(name)}`);
    return ot;
  }

  link(source: string, name: string): LinkDef {
    const l = this.links.get(source)?.get(name);
    if (!l) throw new OntologyError(`${source} has no link ${pyRepr(name)}`);
    return l;
  }

  private shape(ot: TypeDef, row: Props, select?: string[] | null): Props {
    const props = select?.length ? Object.fromEntries(select.map((k) => [k, row[k] ?? null])) : row;
    return { $apiName: ot.apiName, $primaryKey: String(row[ot.primaryKey]), $title: row[ot.titleProperty] ?? null, ...props };
  }

  private pkCompare(type: string) {
    const rank = this.rank.get(type) ?? new Map<string, number>();
    return (a: string, b: string) => {
      const ra = rank.get(a);
      const rb = rank.get(b);
      return ra !== undefined && rb !== undefined ? ra - rb : cmp(a, b);
    };
  }

  get(type: string, pk: string): Props | null {
    const ot = this.objectType(type);
    const need = this.sharded.has(type) ? this.shardsOfPks(type, [pk]) : "all";
    if (need !== "all" && !need.length) return null;
    const row = this.rows(type, need).get(pk);
    return row ? this.shape(ot, row) : null;
  }

  getMany(type: string, pks: string[]): Map<string, Props> {
    const out = new Map<string, Props>();
    for (const pk of pks) {
      const o = this.get(type, pk);
      if (o) out.set(pk, o);
    }
    return out;
  }

  search(
    type: string,
    where?: unknown,
    orderBy?: Record<string, string> | null,
    pageSize = 100,
    pageToken?: string | null,
    select?: string[] | null,
  ): Page {
    const ot = this.objectType(type);
    if (!(pageSize >= 1 && pageSize <= 1000)) throw new OntologyError("pageSize must be between 1 and 1000");
    for (const name of select ?? []) propOf(ot, name);
    const offset = decodeToken(pageToken);
    const pred = compileWhere(ot, where);
    const order = Object.entries(orderBy ?? {}).map(([name, dir]) => {
      const p = propOf(ot, name);
      return { name, desc: dir === "desc", isPk: name === ot.primaryKey, type: p.type };
    });
    const pkCmp = this.pkCompare(type);
    const pkOnly = this.pkOnlySearch(ot, where, order, offset, pageSize, select);
    if (pkOnly) return pkOnly;
    const rows = [...this.rows(type, this.shardsFor(type, where)).values()].filter(pred);
    const keyed = rows.map((r) => ({ r, pk: String(r[ot.primaryKey]), k: order.map((o) => norm(ot, o.name, r[o.name])) }));
    keyed.sort((a, b) => {
      for (const [i, o] of order.entries()) {
        const x = a.k[i];
        const y = b.k[i];
        if (x === y) continue;
        if (x === null || x === undefined) return 1; // NULLS LAST in both directions
        if (y === null || y === undefined) return -1;
        const c = o.isPk ? pkCmp(String(x), String(y)) : x < y ? -1 : x > y ? 1 : 0;
        if (c !== 0) return o.desc ? -c : c;
      }
      return pkCmp(a.pk, b.pk);
    });
    const page = keyed.slice(offset, offset + pageSize + 1);
    const hasMore = page.length > pageSize;
    return {
      data: page.slice(0, pageSize).map(({ r }) => this.shape(ot, r, select)),
      nextPageToken: hasMore ? encodeToken(offset + pageSize) : null,
      totalCount: rows.length,
    };
  }

  /**
   * A sharded type filtered on its primary key alone (or not at all) and in key order, as the
   * object picker and the ontology browser ask: read only the page's shards.
   */
  private pkOnlySearch(
    ot: TypeDef,
    where: unknown,
    order: { name: string; desc: boolean; isPk: boolean }[],
    offset: number,
    pageSize: number,
    select?: string[] | null,
  ): Page | null {
    if (!this.sharded.has(ot.apiName)) return null;
    if (order.length > 1 || (order.length === 1 && !order[0]?.isPk)) return null;
    const w = (where ?? {}) as Where;
    const keys = Object.keys(w);
    let start = "";
    if (keys.length === 1 && keys[0] === ot.primaryKey) {
      const spec = w[ot.primaryKey] as Record<string, unknown> | null;
      if (!spec || typeof spec !== "object" || Object.keys(spec).join() !== "$startsWith") return null;
      start = pyStr(spec.$startsWith);
    } else if (keys.length) return null;
    const pks = this.pksStartingWith(ot.apiName, start);
    if (order[0]?.desc) pks.reverse();
    const window = pks.slice(offset, offset + pageSize + 1);
    const rows = this.rows(ot.apiName, this.shardsOfPks(ot.apiName, window));
    const page = window.map((pk) => rows.get(pk)).filter((r): r is Props => r !== undefined);
    const hasMore = page.length > pageSize;
    return {
      data: page.slice(0, pageSize).map((r) => this.shape(ot, r, select)),
      nextPageToken: hasMore ? encodeToken(offset + pageSize) : null,
      totalCount: pks.length,
    };
  }

  aggregate(type: string, where?: unknown, groupBy?: string[] | null, metrics?: { op?: string; property?: string }[] | null) {
    const ot = this.objectType(type);
    const groups = groupBy ?? [];
    const ms = metrics?.length ? metrics : [{ op: "count" }];
    for (const g of groups) propOf(ot, g);
    const aggs: { label: string; op: string; prop?: string }[] = [];
    for (const m of ms) {
      if (m.op === "count") {
        aggs.push({ label: "$count", op: "count" });
        continue;
      }
      const p = propOf(ot, m.property ?? "");
      if (!["avg", "sum", "min", "max"].includes(m.op ?? "")) throw new OntologyError(`Unsupported metric ${pyRepr(m.op)}`);
      if ((m.op === "avg" || m.op === "sum") && p.type !== "integer" && p.type !== "double")
        throw new OntologyError(`${m.op} requires a numeric property, ${m.property} is ${p.type}`);
      aggs.push({ label: `${m.op}:${m.property}`, op: m.op as string, prop: m.property });
    }
    const pred = compileWhere(ot, where);
    const buckets = new Map<string, { key: (string | null)[]; rows: Props[] }>();
    for (const r of this.rows(type, this.shardsFor(type, where)).values()) {
      if (!pred(r)) continue;
      const key = groups.map((g) => astext(r[g]));
      const id = JSON.stringify(key);
      if (!buckets.has(id)) buckets.set(id, { key, rows: [] });
      buckets.get(id)?.rows.push(r);
    }
    if (buckets.size === 0 && groups.length === 0) buckets.set("[]", { key: [], rows: [] });
    const sorted = [...buckets.values()].sort((a, b) => b.rows.length - a.rows.length).slice(0, 500);
    return sorted.map((b) => {
      const group: Record<string, Json> = {};
      groups.forEach((g, i) => {
        const raw = b.key[i] ?? null;
        if (raw === null) group[g] = null;
        else {
          const t = propOf(ot, g).type;
          const v = coerce(ot, g, t === "integer" || t === "double" ? Number(raw) : raw);
          group[g] = t === "timestamp" ? raw : (v as Json);
        }
      });
      const out: Record<string, Json> = { group };
      for (const a of aggs) {
        if (a.op === "count") {
          out[a.label] = b.rows.length;
          continue;
        }
        const prop = a.prop as string;
        const vals = b.rows.map((r) => ({ raw: r[prop], v: norm(ot, prop, r[prop]) })).filter((x) => x.v !== null);
        if (!vals.length) out[a.label] = null;
        else if (a.op === "avg") out[a.label] = metricValue(vals.reduce((s, x) => s + (x.v as number), 0) / vals.length);
        else if (a.op === "sum") out[a.label] = metricValue(vals.reduce((s, x) => s + (x.v as number), 0));
        else {
          const best = vals.reduce((m, x) => ((a.op === "min" ? x.v! < m.v! : x.v! > m.v!) ? x : m));
          out[a.label] = typeof best.v === "number" && typeof best.raw === "number" ? metricValue(best.v) : (best.raw ?? null);
        }
      }
      return out;
    });
  }

  linked(type: string, pk: string, linkName: string, pageSize = 100, orderBy?: Record<string, string> | null): Page {
    const link = this.link(type, linkName);
    const source = this.get(type, pk);
    if (source === null) throw new OntologyError(`${type} ${pyRepr(pk)} not found`);
    const key = source[link.sourceProperty];
    if (key === null || key === undefined) return { data: [], nextPageToken: null, totalCount: 0 };
    return this.search(link.target, { [link.targetProperty]: key }, orderBy, pageSize);
  }

  private validateProps(ot: TypeDef, props: Record<string, unknown>): Props {
    const clean: Props = {};
    for (const [k, v] of Object.entries(props)) {
      const p = propOf(ot, k);
      if (v === null || v === undefined) {
        clean[k] = null;
        continue;
      }
      if (v instanceof Date) clean[k] = pyIso(v);
      else if (p.type === "timestamp") {
        coerce(ot, k, v);
        clean[k] = dtIso(dtParse(v as Json) as Dt); // datetime.fromisoformat(v).isoformat()
      } else if (p.type === "date") {
        coerce(ot, k, v);
        clean[k] = String(v).slice(0, 10);
      } else clean[k] = coerce(ot, k, v) as Json;
      if (p.type === "integer" && clean[k] !== null) clean[k] = Math.trunc(clean[k] as number);
    }
    return clean;
  }

  create(type: string, props: Record<string, unknown>): Edit {
    const ot = this.objectType(type);
    const clean = this.validateProps(ot, props);
    const pk = clean[ot.primaryKey];
    if (pk === null || pk === undefined) throw new OntologyError(`${type} requires primary key ${ot.primaryKey}`);
    const full: Props = Object.fromEntries(ot.names.map((n) => [n, clean[n] ?? null]));
    const rows = this.rows(type);
    if (rows.has(String(pk))) throw new OntologyError(`${type} ${pyRepr(String(pk))} already exists`);
    rows.set(String(pk), full);
    return { type: "addObject", objectType: type, primaryKey: String(pk), before: null, after: full };
  }

  modify(type: string, pk: string, patch: Record<string, unknown>): Edit {
    const ot = this.objectType(type);
    const rows = this.rows(type);
    const row = rows.get(pk);
    if (!row) throw new OntologyError(`${type} ${pyRepr(pk)} not found`);
    const before = { ...row };
    const after = { ...before, ...this.validateProps(ot, patch) };
    rows.set(pk, after);
    return { type: "modifyObject", objectType: type, primaryKey: pk, before, after };
  }

  /** Transactions: Actions commit all their edits or none. */
  checkpoint(): () => void {
    // sharded types are read-only here (no Action edits them), so they needn't be copied
    const saved = new Map([...this.objects].filter(([t]) => !this.sharded.has(t)).map(([t, rows]) => [t, new Map(rows)]));
    return () => {
      for (const [t, rows] of saved) this.objects.set(t, rows);
    };
  }
}


function checkParam(p: Param, value: unknown): string | null {
  if (value === null || value === undefined || value === "") return p.required ? "is required" : null;
  const num = typeof value === "number";
  if (p.type === "integer" && (!num || !Number.isInteger(value))) return "must be an integer";
  if (p.type === "double" && !num) return "must be a number";
  if ((p.type === "string" || p.type === "objectReference") && typeof value !== "string") return "must be a string";
  if (p.allowedValues && !p.allowedValues.includes(value as Json)) return `must be one of ${pyRepr(p.allowedValues)}`;
  if (p.min !== undefined && num && value < p.min) return `must be ≥ ${p.min}`;
  if (p.max !== undefined && num && value > p.max) return `must be ≤ ${p.max}`;
  if (typeof value === "string") {
    if (p.minLength !== undefined && [...value.trim()].length < p.minLength) return `must be at least ${p.minLength} characters`;
    if (p.maxLength !== undefined && [...value].length > p.maxLength) return `must be at most ${p.maxLength} characters`;
  }
  return null;
}

// --- naive datetimes, as Python's datetime.fromisoformat reads the stored strings ----------------

interface Dt {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
  us: number;
  off: string;
}
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
function dtParse(v: Json | undefined): Dt | null {
  if (v === null || v === undefined || v === "") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(String(v).replace(/Z+$/, ""));
  if (!m) throw new OntologyError(`Invalid isoformat string: ${pyRepr(v)}`);
  const [, y, mo, d, h = "0", mi = "0", s = "0", frac = "", off = ""] = m;
  return { y: +y!, mo: +mo!, d: +d!, h: +h, mi: +mi, s: +s, us: frac ? Number(frac.padEnd(6, "0")) : 0, off };
}
const dtDate = (t: Dt) => `${t.y}-${pad(t.mo)}-${pad(t.d)}`;
const dtIso = (t: Dt) => `${dtDate(t)}T${pad(t.h)}:${pad(t.mi)}:${pad(t.s)}${t.us ? `.${pad(t.us, 6)}` : ""}${t.off}`;
const dtKey = (t: Dt) => Date.UTC(t.y, t.mo - 1, t.d, t.h, t.mi, t.s) * 1000 + t.us;
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** strftime("%B %-d, %Y") */
const longDay = (t: Dt) => `${MONTH_NAMES[t.mo - 1]} ${t.d}, ${t.y}`;

/** f"{v:,.2f}" */
function fmt2(v: number, commas = true): string {
  const s = Math.abs(pyRound(v, 2)).toFixed(2);
  const [i, f] = s.split(".");
  const grouped = commas ? (i as string).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : (i as string);
  return `${v < 0 && Number(s) !== 0 ? "-" : ""}${grouped}.${f}`;
}
const money = (v: Json | undefined) => `$${fmt2(Number(v || 0))}`;
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[^a-zA-Z])([a-z])/g, (_, a, b) => a + b.toUpperCase());

/** json.dumps(x) with Python's default separators and ensure_ascii. */
function pyDumps(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "string")
    return JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  if (typeof v === "number" || typeof v === "boolean") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(pyDumps).join(", ")}]`;
  return `{${Object.entries(v as object)
    .map(([k, x]) => `${pyDumps(k)}: ${pyDumps(x)}`)
    .join(", ")}}`;
}

// --- Actions (actions.py) ------------------------------------------------------------------------

const ACTIVE_CASE_STATUSES = ["OPEN", "SAR_DRAFTING", "PENDING_APPROVAL", "RETURNED"];
const DRAFTABLE_CASE_STATUSES = ["OPEN", "SAR_DRAFTING", "RETURNED"];
const OPEN_ALERT_STATUSES = ["NEW", "IN_REVIEW"];
const MAX_TRIGGER_EVIDENCE = 25;
const RULE_TYPOLOGY: Record<string, string> = {
  R01: "structuring",
  R02: "funnel_account",
  R03: "rapid_movement",
  R04: "high_risk_jurisdiction",
  R05: "round_tripping",
  R06: "mule_ring",
  R07: "mule_ring",
  R08: "watchlist_exposure",
  R09: "cash_out_of_area",
};
const CHANNEL_LABEL: Record<string, string> = {
  ACH: "ACH",
  CASH: "Cash",
  WIRE: "Wire",
  CARD: "Card",
  TRANSFER: "Internal transfer",
  CHECK: "Check",
};
const RULE_SEVERITY: Record<string, number> = { R08: 9, R05: 8, R01: 7, R06: 6, R07: 6, R02: 5, R03: 4, R04: 2, R09: 1 };

function typologyFor(rules: Json | undefined): string {
  const ids = String(rules || "")
    .split(",")
    .filter(Boolean);
  if (!ids.length) return "unspecified";
  const best = ids.reduce((m, r) => {
    const a = RULE_SEVERITY[r] ?? 0;
    const b = RULE_SEVERITY[m] ?? 0;
    return a > b || (a === b && r > m) ? r : m;
  });
  return RULE_TYPOLOGY[best] ?? "unspecified";
}

type Item = Record<string, Json | Date>;

function evidenceForEntity(e: Props): Item {
  const parts = [
    e.entityType === "BUSINESS" ? "Business" : "Individual",
    e.customerSince ? `customer since ${pyStr(e.customerSince)}` : null,
    e.industry,
    `KYC risk ${pyStr(e.kycRisk ?? null)}`,
    `${pyStr(e.accountCount ?? null)} account(s)`,
    e.city ? `address ${pyStr(e.city)}, ${pyStr(e.state ?? null)} ${pyStr(e.zip5 ?? null)}` : null,
    e.dob ? `date of birth ${pyStr(e.dob)}` : null,
    e.taxIdMasked ? `tax ID ${pyStr(e.taxIdMasked)}` : null,
    `prior SARs: ${pyStr(e.priorSarCount || 0)}`,
    `records in ${pyStr(e.sourceSystems ?? null)}`,
  ];
  return {
    kind: "ENTITY",
    refObjectType: "Entity",
    refPrimaryKey: e.entityId as string,
    title: `Customer profile: ${pyStr(e.displayName ?? null)}`,
    summary: parts.filter(Boolean).map(pyStr).join("; "),
    amount: null,
    occurredAt: e.customerSince ?? null,
  };
}

function evidenceForAlert(a: Props): Item {
  const details = String(a.ruleDetails || "").replaceAll("\n", "; ");
  return {
    kind: "ALERT",
    refObjectType: "Alert",
    refPrimaryKey: a.alertId as string,
    title: `Alert ${pyStr(a.alertId)} (${pyStr(a.ruleNames ?? null)})`,
    summary:
      `${details}. Period ${pyStr(a.periodStart ?? null).slice(0, 10)} to ${pyStr(a.periodEnd ?? null).slice(0, 10)}; ` +
      `received ${money(a.totalIn)}, sent ${money(a.totalOut)}; ` +
      `model score ${fmt2(Number(a.modelScore || 0), false)}` +
      (a.reasons ? `; reasons: ${pyStr(a.reasons)}` : ""),
    amount: a.totalIn ?? null,
    occurredAt: a.createdAt ?? null,
  };
}

function evidenceForTransaction(t: Props): Item {
  const posted = dtParse(t.postedAt) as Dt;
  const side = t.direction === "CR" ? "from" : "to";
  const who = t.counterpartyName ? ` ${side} ${pyStr(t.counterpartyName)}` : "";
  const where = t.counterpartyCountry && t.channel === "WIRE" ? ` (${pyStr(t.counterpartyCountry)})` : "";
  const branch = t.branchCode ? ` at branch ${pyStr(t.branchCode)} (${pyStr(t.branchState ?? null)})` : "";
  const memo = t.memo ? `; memo: ${pyStr(t.memo)}` : "";
  const kind = t.direction === "CR" ? "credit" : "debit";
  const channel = pyStr(t.channel ?? null);
  return {
    kind: "TRANSACTION",
    refObjectType: "Transaction",
    refPrimaryKey: t.txnId as string,
    title: `${CHANNEL_LABEL[channel] ?? titleCase(channel)} ${kind} ${pyStr(t.txnId)}`,
    summary:
      `${dtDate(posted)} ${pad(posted.h)}:${pad(posted.mi)} ${channel} ${pyStr(t.direction ?? null)} ${money(t.amount)}` +
      `${who}${where}${branch} on account ${pyStr(t.accountId ?? null)}${memo}`,
    amount: t.amount ?? null,
    occurredAt: dtIso(posted),
  };
}

const evidenceForNote = (user: User, note: string, now: Date): Item => ({
  kind: "NOTE",
  refObjectType: null,
  refPrimaryKey: null,
  title: `Investigator note (${user.display_name})`,
  summary: note.trim(),
  amount: null,
  occurredAt: now,
});

interface Ctx {
  user: User;
  params: Record<string, unknown>;
  objects: Record<string, Props>;
  edits: Edit[];
  now: Date;
}
type ParamResult = { result: string; message: string; required?: boolean };

/** The validator's report as the Python API serialises it. */
function reportDict(r: ReturnType<typeof validateNarrative>): Json {
  const errors = r.issues.filter((i) => i.severity === "ERROR").length;
  return {
    valid: r.valid,
    issues: r.issues as unknown as Json,
    paragraphs: r.paragraphs,
    cited_paragraphs: r.citedParagraphs,
    citations: r.citations,
    amounts_checked: r.amountsChecked,
    amounts_grounded: r.amountsGrounded,
    errors,
    warnings: r.issues.length - errors,
  };
}
const evidenceRef = (e: Props): EvidenceRef => ({
  label: `E${Math.trunc(Number(e.seq))}`,
  amount: e.amount === null || e.amount === undefined ? null : Number(e.amount),
  occurredAt: e.occurredAt ? String(e.occurredAt) : null,
  text: `${pyStr(e.title || "")} ${pyStr(e.summary || "")}`,
});

// --- SAR drafting, the offline template (services/sar_drafting.py) -------------------------------

const SECTIONS: Record<string, string> = {
  SUBJECT: "Subject",
  SUMMARY: "Summary of suspicious activity",
  ACTIVITY: "Transaction activity",
  RED_FLAGS: "Red flags",
  INVESTIGATION: "Investigation and gaps",
};
const TYPOLOGIES = [
  "structuring",
  "funnel_account",
  "rapid_movement",
  "round_tripping",
  "mule_ring",
  "high_risk_jurisdiction",
  "watchlist_exposure",
  "cash_out_of_area",
  "unspecified",
];
interface Para {
  section: string;
  text: string;
  citations: string[];
}
function assemble(paragraphs: Para[]): string {
  const out: string[] = [];
  let current: string | null = null;
  for (const p of paragraphs) {
    if (p.section !== current) {
      current = p.section;
      out.push(`${SECTIONS[current] ?? current}:`);
    }
    out.push(p.text.trim());
  }
  return out.join("\n\n");
}
function labels(items: Props[]): string {
  const seqs = items.map((e) => Math.trunc(Number(e.seq))).sort((a, b) => a - b);
  if (seqs.length > 2 && seqs.every((s, i) => s === (seqs[0] as number) + i)) return `[E${seqs[0]}-E${seqs.at(-1)}]`;
  return `[${seqs.map((s) => `E${s}`).join(", ")}]`;
}

// --- the API ----------------------------------------------------------------------------------------

export class AmlApi {
  readonly store: Store;
  readonly log: LogRow[];
  private readonly actions: Map<string, Spec["actionTypes"][number]>;
  readonly spec: Spec;
  readonly statics: Static;
  readonly deps: Deps;

  constructor(spec: Spec, snapshot: Snapshot, statics: Static, deps: Deps) {
    this.spec = spec;
    this.statics = statics;
    this.deps = deps;
    this.store = new Store(spec, snapshot, { Transaction: "entityId" });
    this.actions = new Map(spec.actionTypes.map((a) => [a.apiName, a]));
    this.log = statics.seedLog.map((r) => ({ ...r }));
  }

  user(persona: string): User {
    const u = this.statics.personas.find((p) => p.username === persona);
    if (!u) throw new HttpError(401, { detail: "Not authenticated" });
    return u;
  }

  /** One request, as the HTTP API answers it: resolves with the body, throws HttpError. */
  async request(persona: string | null, method: string, url: string, body?: unknown): Promise<Json> {
    try {
      return this.route(persona, method, url, body);
    } catch (e) {
      if (e instanceof OntologyError) {
        const notFound = e.message.includes("not found") || e.message.startsWith("Unknown");
        throw new HttpError(notFound ? 404 : 400, { errorCode: notFound ? "NOT_FOUND" : "INVALID_ARGUMENT", message: e.message });
      }
      throw e;
    }
  }

  private route(persona: string | null, method: string, url: string, body: unknown): Json {
    const u = new URL(url, "http://x");
    const parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const q = u.searchParams;
    const b = (body ?? {}) as Record<string, unknown>;
    const path = `/${parts.join("/")}`;
    if (method === "GET" && path === "/api/auth/personas") return this.statics.personas as unknown as Json;
    if (method === "POST" && path === "/api/auth/token") {
      const p = String(b.persona);
      if (!this.statics.personas.some((x) => x.username === p))
        throw invalidRequest(["body", "persona"], "Input should be 'analyst', 'investigator', 'investigator2', 'bsa_officer' or 'admin'");
      return { accessToken: `demo:${p}`, tokenType: "bearer", user: this.user(p) as unknown as Json };
    }
    const user = this.user(persona ?? "");
    if (method === "GET" && path === "/api/auth/me") return user as unknown as Json;
    if (path === "/api/pipeline/builds") return this.statics.builds;
    if (path === "/api/pipeline/lineage") return this.statics.lineage;
    if (path === "/api/pipeline/datasets") return this.statics.datasets;
    if (path === "/api/pipeline/model-report") return this.statics.modelReport;
    if (path === "/api/pipeline/er-model") return this.statics.erModel;
    if (path === "/api/pipeline/benchmarks") return this.statics.benchmarks;
    if (method === "GET" && path === "/api/sar/status") return this.statics.sarStatus as Json;
    if (method === "POST" && parts.length === 5 && path.startsWith("/api/sar/cases/") && parts[4] === "draft")
      return this.draft(user, parts[3] as string);
    if (method === "GET" && path === "/api/v2/ontology") return this.statics.ontology;
    if (method === "GET" && path === "/api/v2/ontology/actions/log") {
      const limit = Number(q.get("limit") ?? 100);
      if (!(limit >= 1)) throw invalidRequest(["query", "limit"], "Input should be greater than or equal to 1");
      if (limit > 500) throw invalidRequest(["query", "limit"], "Input should be less than or equal to 500");
      const t = q.get("actionType");
      return { data: this.log.filter((r) => !t || r.actionType === t).slice(-limit).reverse() as unknown as Json };
    }
    const [, , , , kind, a, c, d] = parts; // api v2 ontology <kind> ...
    if (parts[0] === "api" && parts[1] === "v2" && parts[2] === "ontology") {
      if (parts[3] === "objects" && method === "POST" && a === "search" && parts.length === 6) return this.search(kind as string, b);
      if (parts[3] === "objects" && method === "POST" && a === "aggregate" && parts.length === 6) {
        const metrics = (b.metrics as { op?: string; property?: string }[] | undefined) ?? [{ op: "count" }];
        return { data: this.store.aggregate(kind as string, b.where, (b.groupBy as string[]) ?? [], metrics) as Json };
      }
      if (parts[3] === "objects" && method === "GET" && parts.length === 6) {
        const o = this.store.get(kind as string, a as string);
        if (!o) throw new HttpError(404, { detail: `${kind} ${pyRepr(a)} not found` });
        return o;
      }
      if (parts[3] === "objects" && method === "GET" && parts.length === 8 && c === "links") {
        const size = Number(q.get("pageSize") ?? 100);
        if (!(size >= 1)) throw invalidRequest(["query", "pageSize"], "Input should be greater than or equal to 1");
        if (size > 1000) throw invalidRequest(["query", "pageSize"], "Input should be less than or equal to 1000");
        const ob = q.get("orderBy");
        let order: Record<string, string> | null = null;
        if (ob) {
          const [prop, dir] = ob.split(":");
          order = { [prop as string]: dir === "desc" ? "desc" : "asc" };
        }
        return this.page(this.store.linked(kind as string, a as string, d as string, size, order));
      }
      if (parts[3] === "actions" && method === "POST" && a === "apply" && parts.length === 6) return this.apply(user, kind as string, b);
      if (parts[3] === "functions" && method === "POST" && a === "execute" && parts.length === 6)
        return { value: this.execute(kind as string, (b.parameters as Record<string, unknown>) ?? {}) };
    }
    throw new HttpError(404, { detail: "Not Found" });
  }

  private page(p: Page): Json {
    return { data: p.data, nextPageToken: p.nextPageToken, totalCount: p.totalCount };
  }

  private search(type: string, b: Record<string, unknown>): Json {
    const size = b.pageSize === undefined ? 100 : Number(b.pageSize);
    if (!(size >= 1)) throw invalidRequest(["body", "pageSize"], "Input should be greater than or equal to 1");
    if (size > 1000) throw invalidRequest(["body", "pageSize"], "Input should be less than or equal to 1000");
    for (const [k, v] of Object.entries((b.orderBy as Record<string, string>) ?? {}))
      if (v !== "asc" && v !== "desc") throw invalidRequest(["body", "orderBy", k], "Input should be 'asc' or 'desc'");
    return this.page(
      this.store.search(
        type,
        b.where,
        (b.orderBy as Record<string, string>) ?? null,
        size,
        b.pageToken as string | null,
        b.select as string[] | null,
      ),
    );
  }

  private require(type: string, pk: string): Props {
    const o = this.store.get(type, pk);
    if (!o) throw new OntologyError(`${type} ${pyRepr(pk)} not found`);
    return o;
  }

  private caseEvidence(caseId: string): Props[] {
    return this.store.search("Evidence", { caseId }, { seq: "asc" }, 1000).data;
  }

  private narrativeReport(kase: Props, narrative?: string | null) {
    const refs = this.caseEvidence(kase.caseId as string).map(evidenceRef);
    const text = narrative !== null && narrative !== undefined ? narrative : String(kase.sarNarrative || "");
    return validateNarrative(text, refs, (kase.entityName as string | null) || undefined);
  }

  // --- functions (services/functions.py) ------------------------------------------------------

  execute(name: string, args: Record<string, unknown>): Json {
    const s = (k: string) => pyStr(args[k] ?? "");
    if (name === "entityRiskSummary") return this.fnRiskSummary(s("entityId"));
    if (name === "entityNetwork")
      return this.fnNetwork(s("entityId"), Math.trunc(Number(args.hops ?? 1)), Number(args.minAmount ?? 0));
    if (name === "caseTimeline") return this.fnTimeline(s("caseId"));
    if (name === "sarDeadline") return this.fnDeadline(s("caseId"));
    if (name === "validateSarNarrative") {
      const n = args.narrative;
      if (n !== null && n !== undefined && (typeof n !== "string" || [...n].length > 20_000))
        throw new OntologyError("narrative must be a string of at most 20,000 characters");
      const kase = this.require("Case", s("caseId"));
      return { caseId: s("caseId"), ...(reportDict(this.narrativeReport(kase, n as string | undefined)) as Props) };
    }
    throw new OntologyError(`Unknown function ${pyRepr(name)}`);
  }

  private fnRiskSummary(entityId: string): Json {
    const entity = this.require("Entity", entityId);
    const alerts = this.store.search("Alert", { entityId }, { period: "desc" }, 50).data;
    const cases = this.store.search("Case", { entityId }, { openedAt: "desc" }, 50).data;
    const hits = this.store.search("ScreeningHit", { entityId }, { screeningScore: "desc" }, 20).data;
    const where = { entityId, isSelfTransfer: false };
    const metrics = [{ op: "count" }, { op: "sum", property: "amount" }];
    const byPeriod = this.store.aggregate("Transaction", where, ["period", "direction"], metrics);
    const series = new Map<number, { period: number; in: Json; out: Json; count: number }>();
    for (const row of byPeriod) {
      const g = row.group as Props;
      const p = Math.trunc(Number(g.period));
      if (!series.has(p)) series.set(p, { period: p, in: 0.0, out: 0.0, count: 0 });
      const slot = series.get(p) as { in: Json; out: Json; count: number };
      slot[g.direction === "CR" ? "in" : "out"] = (row["sum:amount"] as Json) || 0.0;
      slot.count += row.$count as number;
    }
    const channels = this.store.aggregate("Transaction", where, ["channel", "direction"], metrics);
    const pick = (o: Props, keys: string[]) => Object.fromEntries(keys.map((k) => [k, o[k] ?? null]));
    return {
      entity,
      alerts: alerts.map((a) => pick(a, ["alertId", "period", "status", "priority", "modelScore", "ruleNames", "disposition", "caseId"])),
      cases: cases.map((c) => pick(c, ["caseId", "title", "status", "typology", "openedAt", "sarReference", "origin"])),
      screeningHits: hits,
      activityByPeriod: [...series.keys()].sort((x, y) => x - y).map((p) => series.get(p) as unknown as Json),
      activityByChannel: [...channels]
        .sort((x, y) => -(Number(x["sum:amount"]) || 0) + (Number(y["sum:amount"]) || 0))
        .map((r) => {
          const g = r.group as Props;
          return { channel: g.channel ?? null, direction: g.direction ?? null, count: r.$count ?? null, amount: r["sum:amount"] ?? null };
        }),
    };
  }

  private fnNetwork(entityId: string, hops: number, minAmount: number): Json {
    const MAX = 80;
    if (hops !== 1 && hops !== 2) throw new OntologyError("hops must be 1 or 2");
    this.require("Entity", entityId);
    const edges = new Map<string, Props>();
    const expand = (node: string, budget: number) =>
      this.store.search(
        "MoneyFlow",
        { $and: [{ $or: [{ sourceId: node }, { targetId: node }] }, { amount: { $gte: minAmount } }] },
        { amount: "desc" },
        budget,
      ).data;
    const frontier = expand(entityId, MAX);
    for (const f of frontier) edges.set(f.flowId as string, f);
    if (hops === 2) {
      const neighbours = [...new Set(frontier.map((f) => (f.targetId === entityId ? f.sourceId : f.targetId) as string))]
        .filter((n) => n !== entityId)
        .sort(cmp);
      const entityNeighbours = neighbours.filter((n) => n.startsWith("ENT-"));
      const perNode = Math.max(5, Math.floor(MAX / Math.max(1, entityNeighbours.length)));
      for (const n of entityNeighbours.slice(0, 20))
        for (const f of expand(n, perNode)) if (!edges.has(f.flowId as string)) edges.set(f.flowId as string, f);
    }
    const kept = [...edges.values()].sort((x, y) => -(Number(x.amount) || 0) + (Number(y.amount) || 0)).slice(0, MAX * 2);
    const ids = [...new Set([...kept.map((f) => f.sourceId as string), ...kept.map((f) => f.targetId as string), entityId])].sort(cmp);
    const entities = this.store.getMany("Entity", ids.filter((i) => i.startsWith("ENT-")));
    const cps = this.store.getMany("Counterparty", ids.filter((i) => !i.startsWith("ENT-")));
    const ENTITY_PROPS = ["displayName", "entityType", "openAlertCount", "currentModelScore", "priorSarCount", "openWatchlistHits", "kycRisk"];
    const CP_PROPS = ["name", "country", "jurisdictionRisk", "openWatchlistHits", "watchlistTopScore"];
    const nodes: Props[] = [];
    for (const i of ids) {
      const e = entities.get(i);
      const c = cps.get(i);
      if (e)
        nodes.push({
          id: i,
          kind: "ENTITY",
          label: e.displayName ?? null,
          focus: i === entityId,
          ...Object.fromEntries(ENTITY_PROPS.map((k) => [k, e[k] ?? null])),
        });
      else if (c)
        nodes.push({ id: i, kind: "COUNTERPARTY", label: c.name ?? null, focus: false, ...Object.fromEntries(CP_PROPS.map((k) => [k, c[k] ?? null])) });
    }
    const known = new Set(nodes.map((n) => n.id));
    const EDGE_PROPS = ["flowId", "sourceId", "targetId", "amount", "txnCount", "channels", "firstAt", "lastAt", "periods"];
    return {
      focus: entityId,
      hops,
      nodes,
      edges: kept
        .filter((f) => known.has(f.sourceId as string) && known.has(f.targetId as string))
        .map((f) => Object.fromEntries(EDGE_PROPS.map((k) => [k, f[k] ?? null]))),
    };
  }

  private fnTimeline(caseId: string): Json {
    const kase = this.require("Case", caseId);
    const evidence = this.caseEvidence(caseId);
    const alertIds = String(kase.alertIds || "")
      .split(",")
      .filter(Boolean);
    const astext = (v: Json | undefined) => (v === undefined || v === null ? null : typeof v === "string" ? v : JSON.stringify(v));
    const alertSet = alertIds.length ? alertIds : [""];
    const rows = this.log.filter((r) => {
      if (r.status !== "APPLIED") return false;
      const p = (r.parameters ?? {}) as Props;
      const alert = astext(p.alert);
      return astext(p.case) === caseId || (alert !== null && alertSet.includes(alert));
    });
    const events: Props[] = evidence
      .filter((e) => ["TRANSACTION", "ALERT", "LEGACY_RECORD"].includes(e.kind as string))
      .map((e) => ({
        at: e.occurredAt ?? null,
        kind: "activity",
        evidenceId: e.evidenceId ?? null,
        label: `E${pyStr(e.seq ?? null)}`,
        title: e.title ?? null,
        amount: e.amount ?? null,
        evidenceKind: e.kind ?? null,
      }));
    for (const r of rows) {
      const p = (r.parameters ?? {}) as Props;
      events.push({
        at: r.createdAt,
        kind: "action",
        actionType: r.actionType,
        user: r.user,
        message: (p.note || p.comments || p.justification || null) as Json,
      });
    }
    events.sort((x, y) => cmp(pyStr(x.at || ""), pyStr(y.at || "")));
    return { caseId, events };
  }

  private fnDeadline(caseId: string): Json {
    const kase = this.require("Case", caseId);
    const asDate = (v: Json | undefined) => (v === null || v === undefined || v === "" ? null : String(v).slice(0, 10));
    const detected = asDate(kase.detectedAt) ?? asDate(kase.openedAt);
    if (detected === null) throw new OntologyError(`Case ${pyRepr(caseId)} has no detection date`);
    const filed = kase.status === "SAR_FILED" || kase.status === "CLOSED_NO_SAR";
    const today = this.statics.sarStatus.businessDate;
    return { caseId, today, ...(sarDeadline(detected, today, true, filed) as unknown as Props) };
  }

  // --- SAR drafting ----------------------------------------------------------------------------

  private draft(user: User, caseId: string): Json {
    if (!user.groups.some((g) => g === "senior_investigator" || g === "admin"))
      throw new HttpError(403, { detail: "Only senior investigators draft SAR narratives" });
    const kase = this.require("Case", caseId);
    const subject = kase.entityId ? this.store.get("Entity", kase.entityId as string) : null;
    const evidence = this.caseEvidence(caseId);
    if (!evidence.length) throw new OntologyError("The case has no evidence to draft from");
    const pack = evidence.slice(0, 60);
    const name = pyStr(subject?.displayName || kase.entityName || "The subject");
    const byKind = new Map<string, Props[]>();
    const kindOf = (k: string) => byKind.get(k) ?? [];
    for (const e of pack) {
      const k = pyStr(e.kind ?? null);
      if (!byKind.has(k)) byKind.set(k, []);
      byKind.get(k)?.push(e);
    }
    const paragraphs: Para[] = [];
    const add = (section: string, text: string, items: Props[]) =>
      paragraphs.push({ section, text: `${text} ${labels(items)}`, citations: items.map((e) => `E${Math.trunc(Number(e.seq))}`) });
    const entityEv = kindOf("ENTITY")[0];
    if (entityEv) {
      const kind = subject?.entityType === "BUSINESS" ? "a business" : "an individual";
      add("SUBJECT", `${name} is ${kind} customer of the bank. Profile: ${pyStr(entityEv.summary ?? null)}.`, [entityEv]);
    }
    for (const a of kindOf("ALERT")) {
      const title = pyStr(a.title ?? "");
      const idx = title.indexOf("(");
      const matched = (idx >= 0 ? title.slice(idx + 1) : title).replace(/\)+$/, "");
      add("SUMMARY", `Transaction monitoring alert ${pyStr(a.refPrimaryKey ?? null)} identified activity by ${name} that matched: ${matched}.`, [a]);
    }
    const groups = new Map<string, { channel: string; direction: string; items: Props[] }>();
    for (const t of kindOf("TRANSACTION")) {
      const parts = pyStr(t.summary ?? "").split(/\s+/).filter(Boolean);
      const [channel, direction] = parts.length > 3 ? [parts[2] as string, parts[3] as string] : ["OTHER", ""];
      const key = JSON.stringify([channel, direction]);
      if (!groups.has(key)) groups.set(key, { channel, direction, items: [] });
      groups.get(key)?.items.push(t);
    }
    for (const { channel, direction, items } of [...groups.values()].sort((x, y) => y.items.length - x.items.length)) {
      const total = pyRound(
        items.reduce((s, t) => s + Number(t.amount || 0), 0),
        2,
      );
      const dates = items.map((t) => pyStr(t.occurredAt ?? null)).sort(cmp);
      const verb = direction === "CR" ? "received" : "sent";
      const label = ({ ACH: "ACH", TRANSFER: "internal transfer" } as Record<string, string>)[channel] ?? channel.toLowerCase();
      const noun = `${label} transaction${items.length > 1 ? "s" : ""}`;
      const first = dates[0] as string;
      const last = dates.at(-1) as string;
      const span =
        first.slice(0, 10) === last.slice(0, 10)
          ? `on ${longDay(dtParse(first) as Dt)}`
          : `between ${longDay(dtParse(first) as Dt)} and ${longDay(dtParse(last) as Dt)}`;
      add("ACTIVITY", `${span[0]?.toUpperCase()}${span.slice(1)}, ${name} ${verb} ${items.length} ${noun} totalling $${fmt2(total)}.`, items);
    }
    for (const a of kindOf("ALERT")) {
      const details = pyStr(a.summary ?? "").split(". Period")[0];
      add("RED_FLAGS", `Monitoring reported the following red flags: ${details}.`, [a]);
    }
    const notes = [...kindOf("NOTE"), ...kindOf("SCREENING_HIT")];
    if (notes.length)
      add(
        "INVESTIGATION",
        `Investigator findings: ${notes.map((n) => `${pyStr(n.summary ?? "").replace(/\.+$/, "")}.`).join(" ")}`,
        notes,
      );
    else if (kindOf("ALERT").length)
      add(
        "INVESTIGATION",
        `This case was opened from monitoring alert ${pyStr(kindOf("ALERT")[0]?.refPrimaryKey ?? null)}. No investigator findings have been recorded yet.`,
        kindOf("ALERT").slice(0, 1),
      );
    const narrative = assemble(paragraphs);
    const typology = pyStr(kase.typology || "unspecified");
    const typologies = [TYPOLOGIES.includes(typology) ? typology : "unspecified"];
    const validation = reportDict(validateNarrative(narrative, pack.map(evidenceRef), name));
    return {
      source: "TEMPLATE",
      narrative,
      paragraphs: paragraphs as unknown as Json,
      typologies,
      openQuestions: [],
      instructionLikeEvidence: [],
      validation,
      promptVersion: "template-v1",
      note: this.statics.draftNote,
      usage: {},
      stopReason: null,
      model: null,
      latencyMs: 0,
      citationsJson: pyDumps({
        source: "TEMPLATE",
        promptVersion: "template-v1",
        paragraphs: paragraphs.map((p) => ({ section: p.section, citations: p.citations })),
        typologies,
        instructionLikeEvidence: [],
      }),
    };
  }

  // --- actions ---------------------------------------------------------------------------------

  private apply(user: User, name: string, b: Record<string, unknown>): Json {
    const params = (b.parameters as Record<string, unknown>) ?? {};
    const opts = (b.options as { mode?: string; returnEdits?: string }) ?? {};
    const origin = (b.origin as string) ?? "ui";
    const action = this.actions.get(name);
    if (!action) throw new OntologyError(`Unknown action type ${pyRepr(name)}`);
    const { result, ctx } = this.validate(action, user, params);
    const validation = validationDict(result);
    if (opts.mode === "VALIDATE_ONLY") return { validation };
    if (!isValid(result)) {
      const message = messages(result).join("; ");
      this.write(name, user, params, "REJECTED", [], message, origin);
      throw new HttpError(422, { errorCode: "ACTION_VALIDATION_FAILED", message: message || "Action is not valid", validation });
    }
    const rollback = this.store.checkpoint();
    let output: Json;
    try {
      output = this.handle(action.handler, ctx);
    } catch (e) {
      rollback();
      if (e instanceof OntologyError) this.write(name, user, params, "FAILED", [], e.message, origin);
      throw e;
    }
    const edits = ctx.edits.map(editDict) as unknown as Json[];
    this.write(name, user, params, "APPLIED", edits, null, origin);
    const out: Record<string, Json> = { validation, result: output, edits };
    if (opts.returnEdits === "NONE") delete out.edits;
    return out;
  }

  private write(actionType: string, user: User, params: unknown, status: string, edits: Json[], message: string | null, origin: string) {
    this.log.push({
      id: (this.log.at(-1)?.id ?? 0) + 1,
      actionType,
      user: user.username,
      parameters: params as Json,
      status,
      edits,
      message,
      origin,
      createdAt: pyIso(this.deps.now()),
    });
  }

  private validate(action: Spec["actionTypes"][number], user: User, params: Record<string, unknown>) {
    const result: Validation = { parameters: {}, criteria: [] };
    for (const n of Object.keys(params)
      .filter((k) => !Object.hasOwn(action.parameters, k))
      .sort(cmp))
      result.parameters[n] = { result: "INVALID", message: "unknown parameter" };
    const objects: Record<string, Props> = {};
    for (const [n, p] of Object.entries(action.parameters)) {
      const value = params[n];
      let problem = checkParam(p, value);
      if (problem === null && p.type === "objectReference" && value !== null && value !== undefined && value !== "") {
        const obj = this.store.get(p.objectType ?? "", pyStr(value));
        if (!obj) problem = `${p.objectType} ${pyRepr(value)} not found`;
        else objects[n] = obj;
      }
      result.parameters[n] = { result: problem ? "INVALID" : "VALID", message: problem ?? "", required: Boolean(p.required) };
    }
    const ctx: Ctx = { user, params, objects, edits: [], now: this.deps.now() };
    const paramsOk = Object.values(result.parameters).every((v) => v.result === "VALID");
    for (const crit of action.submissionCriteria ?? []) {
      let ok: boolean;
      if (crit.condition === "currentUserInGroup") ok = user.groups.some((g) => crit.groups?.includes(g));
      else if (crit.condition === "parametersDiffer") {
        const vals = (crit.parameters ?? []).map((n) => pyStr(params[n] ?? null));
        ok = new Set(vals).size === vals.length;
      } else if (crit.condition === "function") {
        if (!paramsOk) {
          result.criteria.push({ condition: crit.function ?? "function", result: "NOT_EVALUATED", message: `${crit.message} (fix parameters first)` });
          continue;
        }
        ok = this.criterion(crit.function as string, ctx);
      } else throw new OntologyError(`Unknown submission criterion ${pyRepr(crit.condition)}`);
      result.criteria.push({ condition: crit.function ?? crit.condition, result: ok ? "VALID" : "INVALID", message: ok ? "" : crit.message });
    }
    return { result, ctx };
  }

  private criterion(name: string, ctx: Ctx): boolean {
    const { objects: o, params: p } = ctx;
    switch (name) {
      case "alertIsOpen":
        return OPEN_ALERT_STATUSES.includes(o.alert?.status as string);
      case "caseIsActive":
        return ACTIVE_CASE_STATUSES.includes(o.case?.status as string);
      case "assigneeIsInvestigator": {
        const persona = this.statics.personas.find((x) => x.username === pyStr(p.assignee ?? null));
        return Boolean(persona?.groups.some((g) => g === "analyst" || g === "senior_investigator"));
      }
      case "evidenceProvidedOnce": {
        const txn = o.transaction;
        if (!txn) return String(p.note || "").trim().length > 0;
        return !this.caseEvidence(o.case?.caseId as string).some(
          (e) => e.refObjectType === "Transaction" && e.refPrimaryKey === txn.txnId,
        );
      }
      case "hitIsOpen":
        return o.hit?.status === "OPEN" || o.hit?.status === "AUTO_CLEARED";
      case "candidatePending":
        return o.candidate?.status === "PENDING";
      case "caseAcceptsDraft":
        return DRAFTABLE_CASE_STATUSES.includes(o.case?.status as string);
      case "sarNarrativeValid":
        return Boolean(o.case?.sarNarrative) && this.narrativeReport(o.case as Props).valid;
      case "caseAwaitingApproval":
        return o.case?.status === "PENDING_APPROVAL";
      case "fourEyes":
        return ctx.user.username !== o.case?.sarSubmittedBy && ctx.user.username !== o.case?.sarDraftedBy;
    }
    throw new Error(`Unknown criterion ${name}`);
  }

  private addEvidence(ctx: Ctx, caseId: string, items: Item[]): string[] {
    const existing = this.caseEvidence(caseId);
    const key = (t: Json | Date | undefined, pk: Json | Date | undefined) => JSON.stringify([t ?? null, pk ?? null]);
    const attached = new Set(existing.filter((e) => e.refPrimaryKey).map((e) => key(e.refObjectType, e.refPrimaryKey)));
    let seq = existing.reduce((m, e) => Math.max(m, Math.trunc(Number(e.seq))), 0);
    const added: string[] = [];
    for (const item of items) {
      const k = key(item.refObjectType, item.refPrimaryKey);
      if (item.refPrimaryKey && attached.has(k)) continue;
      attached.add(k);
      seq += 1;
      const evidenceId = `${caseId}-E${seq}`;
      ctx.edits.push(
        this.store.create("Evidence", { ...item, evidenceId, caseId, seq, addedBy: ctx.user.username, addedAt: ctx.now }),
      );
      added.push(evidenceId);
    }
    return added;
  }

  private triggerTransactions(alert: Props): Props[] {
    const ids = String(alert.triggerTxnIds || "")
      .split(",")
      .filter(Boolean)
      .slice(0, MAX_TRIGGER_EVIDENCE);
    const found = [...this.store.getMany("Transaction", ids).values()];
    return found.sort((x, y) => cmp(pyStr(x.postedAt ?? null), pyStr(y.postedAt ?? null)) || cmp(x.txnId as string, y.txnId as string));
  }

  private refreshAlertCount(ctx: Ctx, entityId: string) {
    const entity = this.store.get("Entity", entityId);
    if (!entity) return;
    const n = this.store.count("Alert", { entityId, status: { $in: OPEN_ALERT_STATUSES } });
    if (Math.trunc(Number(entity.openAlertCount || 0)) !== n) ctx.edits.push(this.store.modify("Entity", entityId, { openAlertCount: n }));
  }

  private closeCaseAlerts(ctx: Ctx, kase: Props, disposition: string, note: string) {
    for (const a of this.store.search("Alert", { caseId: kase.caseId }, null, 200).data)
      if (a.status !== "CLOSED")
        ctx.edits.push(
          this.store.modify("Alert", a.alertId as string, {
            status: "CLOSED",
            disposition,
            dispositionNote: note,
            closedAt: ctx.now,
            closedBy: ctx.user.username,
          }),
        );
    this.refreshAlertCount(ctx, kase.entityId as string);
  }

  private refreshWatchlistHits(ctx: Ctx, type: string, pk: string, key: string) {
    const obj = this.store.get(type, pk);
    if (!obj) return;
    const n = this.store.count("ScreeningHit", { [key]: pk, status: "OPEN" });
    if (Math.trunc(Number(obj.openWatchlistHits || 0)) !== n) ctx.edits.push(this.store.modify(type, pk, { openWatchlistHits: n }));
  }

  private handle(handler: string, ctx: Ctx): Json {
    const { objects: o, params: p, now, user } = ctx;
    const strip = (v: unknown) => String(v ?? "").trim();
    switch (handler) {
      case "escalate_alert": {
        const alert = o.alert as Props;
        const entity = this.store.get("Entity", alert.entityId as string);
        if (!entity) throw new OntologyError(`Entity ${pyRepr(alert.entityId)} not found`);
        const open = this.store.search("Case", { entityId: alert.entityId, status: { $in: ACTIVE_CASE_STATUSES } }, { openedAt: "asc" }, 1).data;
        const triggers = this.triggerTransactions(alert);
        const triggerTotal = pyRound(
          triggers.reduce((s, t) => s + Number(t.amount || 0), 0),
          2,
        );
        const senior = user.groups.includes("senior_investigator");
        let caseId: string;
        let created: boolean;
        if (open.length) {
          const kase = open[0] as Props;
          caseId = kase.caseId as string;
          const ids = String(kase.alertIds || "")
            .split(",")
            .filter(Boolean);
          const bound = (xs: (Dt | null)[], pickMax: boolean) => {
            const present = xs.filter((x): x is Dt => x !== null);
            if (!present.length) return null;
            return dtIso(present.reduce((m, x) => ((pickMax ? dtKey(x) > dtKey(m) : dtKey(x) < dtKey(m)) ? x : m)));
          };
          ctx.edits.push(
            this.store.modify("Case", caseId, {
              alertIds: [...ids, alert.alertId].join(","),
              alertCount: ids.length + 1,
              suspiciousAmount: pyRound(Number(kase.suspiciousAmount || 0) + triggerTotal, 2),
              activityStart: bound([dtParse(kase.activityStart), dtParse(alert.periodStart)], false),
              activityEnd: bound([dtParse(kase.activityEnd), dtParse(alert.periodEnd)], true),
            }),
          );
          created = false;
        } else {
          caseId = `CASE-${ymd(now)}-${this.deps.hex(5).toUpperCase()}`;
          const parsed = dtParse(alert.createdAt);
          const detected: string | Date = parsed ? dtIso(parsed) : now;
          const detectedDay = parsed ? dtDate(parsed) : now.toISOString().slice(0, 10);
          ctx.edits.push(
            this.store.create("Case", {
              caseId,
              entityId: entity.entityId,
              entityName: entity.displayName,
              title: `${pyStr(entity.displayName ?? null)}: ${pyStr(alert.ruleNames ?? null)}`,
              status: "OPEN",
              priority: alert.priority || "MEDIUM",
              typology: typologyFor(alert.rules),
              detectedAt: detected,
              openedAt: now,
              openedBy: user.username,
              assignee: senior ? user.username : null,
              alertIds: alert.alertId,
              alertCount: 1,
              suspiciousAmount: triggerTotal,
              activityStart: alert.periodStart ?? null,
              activityEnd: alert.periodEnd ?? null,
              sarDueDate: sarDeadline(detectedDay, now.toISOString().slice(0, 10)).dueDate,
              origin: "APP",
            }),
          );
          created = true;
        }
        const items: Item[] = [...(created ? [evidenceForEntity(entity)] : []), evidenceForAlert(alert)];
        items.push(...triggers.map(evidenceForTransaction));
        items.push(evidenceForNote(user, p.note as string, now));
        const added = this.addEvidence(ctx, caseId, items);
        ctx.edits.push(
          this.store.modify("Alert", alert.alertId as string, {
            status: "ESCALATED",
            caseId,
            assignedTo: user.username,
            dispositionNote: p.note,
          }),
        );
        this.refreshAlertCount(ctx, entity.entityId as string);
        return { caseId, createdCase: created, evidenceAdded: added.length };
      }
      case "dismiss_alert": {
        const alert = o.alert as Props;
        ctx.edits.push(
          this.store.modify("Alert", alert.alertId as string, {
            status: "CLOSED",
            disposition: "CLOSED_NO_CASE",
            dispositionNote: `${pyStr(p.reason)}: ${strip(p.note)}`,
            assignedTo: alert.assignedTo || user.username,
            closedAt: now,
            closedBy: user.username,
          }),
        );
        this.refreshAlertCount(ctx, alert.entityId as string);
        return { alertId: alert.alertId as string, disposition: "CLOSED_NO_CASE" };
      }
      case "assign_case": {
        const kase = o.case as Props;
        ctx.edits.push(this.store.modify("Case", kase.caseId as string, { assignee: p.assignee }));
        return { caseId: kase.caseId as string, assignee: p.assignee as string };
      }
      case "add_case_evidence": {
        const kase = o.case as Props;
        const items: Item[] = [];
        if (o.transaction) items.push(evidenceForTransaction(o.transaction));
        const note = strip(p.note);
        if (note) items.push(evidenceForNote(user, note, now));
        return { caseId: kase.caseId as string, evidenceIds: this.addEvidence(ctx, kase.caseId as string, items) };
      }
      case "resolve_screening_hit": {
        const hit = o.hit as Props;
        const resolution = p.resolution as string;
        ctx.edits.push(
          this.store.modify("ScreeningHit", hit.hitId as string, {
            status: resolution,
            resolvedBy: user.username,
            resolvedAt: now,
            resolutionNote: strip(p.justification),
          }),
        );
        if (hit.entityId) {
          this.refreshWatchlistHits(ctx, "Entity", hit.entityId as string, "entityId");
          if (resolution === "CONFIRMED_MATCH") ctx.edits.push(this.store.modify("Entity", hit.entityId as string, { kycRisk: "HIGH" }));
        }
        if (hit.counterpartyId) this.refreshWatchlistHits(ctx, "Counterparty", hit.counterpartyId as string, "counterpartyId");
        return { hitId: hit.hitId as string, status: resolution };
      }
      case "review_match_candidate": {
        const cand = o.candidate as Props;
        ctx.edits.push(
          this.store.modify("MatchCandidate", cand.candidateId as string, {
            status: "DECIDED",
            decision: p.decision,
            reviewedBy: user.username,
            reviewedAt: now,
            reviewNote: strip(p.note) || null,
          }),
        );
        return { candidateId: cand.candidateId as string, decision: p.decision as string, appliesAt: "next pipeline build" };
      }
      case "save_sar_draft": {
        const kase = o.case as Props;
        const report = this.narrativeReport(kase, p.narrative as string);
        ctx.edits.push(
          this.store.modify("Case", kase.caseId as string, {
            sarNarrative: p.narrative,
            sarCitations: p.citations ?? null,
            sarDraftSource: p.draftSource,
            sarDraftedBy: user.username,
            status: "SAR_DRAFTING",
            assignee: kase.assignee || user.username,
          }),
        );
        return { caseId: kase.caseId as string, validation: reportDict(report) };
      }
      case "submit_sar_for_approval": {
        const kase = o.case as Props;
        ctx.edits.push(
          this.store.modify("Case", kase.caseId as string, { status: "PENDING_APPROVAL", sarSubmittedBy: user.username, sarSubmittedAt: now }),
        );
        return { caseId: kase.caseId as string, status: "PENDING_APPROVAL" };
      }
      case "return_sar_for_rework": {
        const kase = o.case as Props;
        ctx.edits.push(this.store.modify("Case", kase.caseId as string, { status: "RETURNED", reviewComments: strip(p.comments) }));
        return { caseId: kase.caseId as string, status: "RETURNED" };
      }
      case "file_sar": {
        const kase = o.case as Props;
        const reference = `BSA-${now.getUTCFullYear()}-${(Number.parseInt(this.deps.hex(8), 16) % 900_000) + 100_000}`;
        ctx.edits.push(
          this.store.modify("Case", kase.caseId as string, {
            status: "SAR_FILED",
            sarApprovedBy: user.username,
            sarFiledAt: now,
            sarReference: reference,
            closedAt: now,
          }),
        );
        this.closeCaseAlerts(ctx, kase, "SAR_FILED", `SAR ${reference} filed`);
        const entity = this.store.get("Entity", kase.entityId as string);
        if (entity)
          ctx.edits.push(
            this.store.modify("Entity", kase.entityId as string, { priorSarCount: Math.trunc(Number(entity.priorSarCount || 0)) + 1 }),
          );
        return { caseId: kase.caseId as string, sarReference: reference };
      }
      case "close_case_no_sar": {
        const kase = o.case as Props;
        const reason = `${pyStr(p.reason)}: ${strip(p.justification)}`;
        ctx.edits.push(this.store.modify("Case", kase.caseId as string, { status: "CLOSED_NO_SAR", closeReason: reason, closedAt: now }));
        this.closeCaseAlerts(ctx, kase, "CLOSED_NO_SAR", reason);
        return { caseId: kase.caseId as string, status: "CLOSED_NO_SAR" };
      }
    }
    throw new Error(`Unknown handler ${handler}`);
  }
}

type Validation = { parameters: Record<string, ParamResult>; criteria: Record<string, Json>[] };
const isValid = (r: Validation) =>
  Object.values(r.parameters).every((p) => p.result === "VALID") && r.criteria.every((c) => c.result === "VALID");
const messages = (r: Validation) => [
  ...Object.entries(r.parameters)
    .filter(([, v]) => v.result !== "VALID")
    .map(([k, v]) => `${k}: ${v.message}`),
  ...r.criteria.filter((c) => c.result !== "VALID").map((c) => String(c.message)),
];
const validationDict = (r: Validation): Json => ({
  result: isValid(r) ? "VALID" : "INVALID",
  parameters: r.parameters as unknown as Json,
  submissionCriteria: r.criteria,
});
const invalidRequest = (loc: string[], msg: string) =>
  new HttpError(422, { errorCode: "INVALID_REQUEST", message: "Request validation failed", details: [{ loc, msg }] });
