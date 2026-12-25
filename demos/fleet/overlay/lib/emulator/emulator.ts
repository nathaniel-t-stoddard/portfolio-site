/**
 * The Fleet Readiness API, run in the browser for the portfolio's recorded demo.
 *
 * A line-by-line port of the platform's Python Ontology emulator (backend/app/ontology/{query,store,
 * actions}.py, services/functions.py, domain/optimizer.py and the routes that call them) over a
 * snapshot of the seeded objects. `pnpm demo:fleet` replays the recorded API traffic in
 * demos/fleet/fixtures/parity.json through this file and fails on any difference.
 */
import { deriveStatus, type ReadinessStatus } from "./readiness.ts";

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
export interface Static {
  personas: User[];
  ontology: Json;
  builds: Json;
  lineage: Json;
  datasets: Json;
  suggestions: Json;
  chatMiss: Json;
}
export interface HighsSolution {
  Status: string;
  Columns: Record<string, { Primal: number }>;
}
export interface Deps {
  /** Clock for Actions and the audit log. */
  now: () => Date;
  /** Six hex digits for new object ids (the platform uses uuid4().hex[:6]). */
  hex6: () => string;
  /** HiGHS, loaded on demand; the planner uses recorded plans until the data changes. */
  solve: (lp: string, options: Record<string, unknown>) => Promise<HighsSolution>;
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
/** Thrown when a request reaches an object type whose rows aren't loaded yet: load it and retry. */
export class MissingType extends Error {
  readonly type: string;
  constructor(type: string) {
    super(`${type} is not loaded`);
    this.type = type;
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

const STATUS_BASE: Record<ReadinessStatus, number> = { FMC: 100, PMC: 75, NMCM: 35, NMCS: 25 };
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/**
 * Round half up to `dp` decimals after snapping to 9 decimals, so binary noise such as 93.349999...
 * still counts as the half: fleet_readiness.utils.readiness.round_half_up, which the pipeline, the API
 * and the TypeScript Functions all share.
 */
export const roundHalfUp = (x: number, dp: number) => {
  const snapped = Math.floor(x * 1e9 + 0.5);
  const step = 10 ** (9 - dp);
  return Math.floor((snapped + step / 2) / step) / 10 ** dp;
};

/** fleet_readiness.utils.readiness.readiness_score, the API's scorer. */
function readinessScore(status: ReadinessStatus, mtbf: number | null, trendRatio: number | null, pmDays: number | null) {
  const base = STATUS_BASE[status];
  const rel = 20 * clamp(1 - (mtbf ?? 1), 0, 0.5);
  const trend = 10 * clamp((trendRatio ?? 1) - 1, 0, 1);
  const pm = Math.min(10, Math.max(0, pmDays || 0) / 3);
  return {
    score: roundHalfUp(clamp(base - rel - trend - pm, 0, 100), 1),
    statusBase: base,
    reliabilityPenalty: roundHalfUp(rel, 2),
    faultTrendPenalty: roundHalfUp(trend, 2),
    pmOverduePenalty: roundHalfUp(pm, 2),
  };
}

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

  constructor(spec: Spec, snapshot: Snapshot) {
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

  private rows(type: string): Map<string, Props> {
    const rows = this.objects.get(type);
    if (!rows) throw new MissingType(type);
    return rows;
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
    const row = this.rows(type).get(pk);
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
    const rows = [...this.rows(type).values()].filter(pred);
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
    for (const r of this.rows(type).values()) {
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
      else if (p.type === "timestamp" || p.type === "date") {
        coerce(ot, k, v);
        clean[k] = String(v);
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
    const saved = new Map([...this.objects].map(([t, rows]) => [t, new Map(rows)]));
    return () => {
      for (const [t, rows] of saved) this.objects.set(t, rows);
    };
  }
}

// --- the part-transfer optimizer (domain/optimizer.py) ------------------------------------------

interface Demand {
  assetId: string;
  depot: string;
  weight: number;
  parts: Map<string, number>;
  workOrders: Map<string, [string | null, number][]>;
}
interface Transfer {
  partNumber: string;
  originDepotId: string;
  destinationDepotId: string;
  quantity: number;
  transitHours: number;
  workOrderId: string | null;
  assetId: string | null;
  nomenclature?: Json;
}
interface Plan {
  method: string;
  status: string;
  restoredCount: number;
  restoredAssets: string[];
  weightedValue: number;
  solveMs: number;
  transfers: Transfer[];
}
const EPSILON = 0.01;
const k2 = (a: string, b: string) => `${a}\u0000${b}`;
const plan = (method: string, restored: Demand[], transfers: Transfer[], ms: number, status = "optimal"): Plan => ({
  method,
  status,
  restoredCount: restored.length,
  restoredAssets: restored.map((d) => d.assetId),
  weightedValue: pyRound(
    restored.reduce((s, d) => s + d.weight, 0),
    3,
  ),
  solveMs: pyRound(ms, 2),
  transfers,
});
const tupleCmp = (a: (string | number)[], b: (string | number)[]) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i] as string | number;
    const y = b[i] as string | number;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return a.length - b.length;
};

async function optimizePlan(
  demands: Demand[],
  available: Map<string, [string, string, number]>,
  lanes: Map<string, number>,
  horizon: number,
  solve: Deps["solve"],
): Promise<Plan> {
  const started = performance.now();
  const feasible = new Map([...lanes].filter(([, h]) => h <= horizon));
  if (!demands.length) return plan("milp", [], [], 0);
  const demandKeys = [...new Set(demands.flatMap((d) => [...d.parts.keys()].map((p) => k2(d.depot, p))))]
    .map((k) => k.split("\u0000") as [string, string])
    .sort(tupleCmp);
  const avail = [...available.values()].sort((a, b) => tupleCmp([a[0], a[1]], [b[0], b[1]]));
  const yIndex: [string, string, string][] = [];
  for (const [dest, part] of demandKeys)
    for (const [origin, p2, qty] of avail)
      if (p2 === part && qty > 0 && origin !== dest && feasible.has(k2(origin, dest))) yIndex.push([part, origin, dest]);

  const nX = demands.length;
  const rows = new Map<string, number>();
  for (const d of demands) for (const p of d.parts.keys()) if (!rows.has(k2(d.depot, p))) rows.set(k2(d.depot, p), rows.size);
  for (const [p, o, dst] of yIndex) {
    if (!rows.has(k2(o, p))) rows.set(k2(o, p), rows.size);
    if (!rows.has(k2(dst, p))) rows.set(k2(dst, p), rows.size);
  }
  const origins = [...new Set(yIndex.map(([p, o]) => k2(o, p)))].map((k) => k.split("\u0000") as [string, string]).sort(tupleCmp);
  const outRows = new Map(origins.map(([o, p], i) => [k2(o, p), rows.size + i]));
  const A: Map<string, number>[] = Array.from({ length: rows.size + outRows.size }, () => new Map());
  const ub: number[] = new Array(rows.size + outRows.size).fill(0);
  const qty = (depot: string, part: string) => available.get(k2(depot, part))?.[2] ?? 0;
  for (const [k, r] of rows) ub[r] = qty(...(k.split("\u0000") as [string, string]));
  for (const [k, r] of outRows) ub[r] = qty(...(k.split("\u0000") as [string, string]));
  const add = (r: number, v: string, x: number) => A[r]?.set(v, (A[r]?.get(v) ?? 0) + x);
  demands.forEach((d, i) => {
    for (const [p, q] of d.parts) add(rows.get(k2(d.depot, p)) as number, `x${i}`, q);
  });
  yIndex.forEach(([p, o, dst], j) => {
    add(rows.get(k2(o, p)) as number, `y${j}`, 1);
    add(rows.get(k2(dst, p)) as number, `y${j}`, -1);
    add(outRows.get(k2(o, p)) as number, `y${j}`, 1);
  });
  const term = (c: number, v: string) => `${c < 0 ? "-" : "+"} ${Math.abs(c)} ${v}`;
  const obj = [
    ...demands.map((d, i) => term(-d.weight, `x${i}`)),
    ...yIndex.map(([, o, dst], j) => term((EPSILON * (feasible.get(k2(o, dst)) as number)) / Math.max(horizon, 1), `y${j}`)),
  ];
  const cons = A.map((row, r) => {
    const terms = [...row].filter(([, c]) => c !== 0).map(([v, c]) => term(c, v));
    return ` c${r}: ${terms.length ? terms.join(" ") : "0 x0"} <= ${ub[r]}`;
  });
  const vars = [...demands.map((_, i) => `x${i}`), ...yIndex.map((_, j) => `y${j}`)];
  const upper = [...demands.map(() => 1), ...yIndex.map(([p, o]) => qty(o, p))];
  const lp = [
    "Minimize",
    ` obj: ${obj.join(" ")}`,
    "Subject To",
    ...cons,
    "Bounds",
    ...vars.map((v, i) => ` 0 <= ${v} <= ${upper[i]}`),
    "General",
    ` ${vars.join(" ")}`,
    "End",
  ].join("\n");
  const res = await solve(lp, { time_limit: 10 });
  const elapsed = performance.now() - started;
  const ok = res.Status === "Optimal" || res.Status === "Time limit reached";
  if (!ok) return plan("milp", [], [], elapsed, `no solution (${res.Status})`);
  const val = (v: string) => Math.round(res.Columns[v]?.Primal ?? 0);
  const restored = demands.filter((_, i) => val(`x${i}`) === 1);
  const flows = yIndex
    .map(([p, o, dst], j) => [p, o, dst, val(`y${j}`)] as [string, string, string, number])
    .filter((f) => f[3] > 0);
  return plan(
    "milp",
    restored,
    attributeTransfers(restored, flows, feasible),
    elapsed,
    res.Status === "Optimal" ? "optimal" : "time_limit",
  );
}

function attributeTransfers(restored: Demand[], flows: [string, string, string, number][], lanes: Map<string, number>) {
  const need = new Map<string, [string, string, number][]>();
  for (const d of [...restored].sort((a, b) => b.weight - a.weight))
    for (const [p, q] of d.parts) {
      const wos = d.workOrders.get(p)?.length ? (d.workOrders.get(p) as [string | null, number][]) : [[null, q] as [null, number]];
      for (const [wo, wq] of wos) {
        if (!need.has(k2(d.depot, p))) need.set(k2(d.depot, p), []);
        need.get(k2(d.depot, p))?.push([d.assetId, wo ?? "", wq]);
      }
    }
  const out: Transfer[] = [];
  const hours = (o: string, d: string) => lanes.get(k2(o, d)) as number;
  for (const [p, o, dest, q] of [...flows].sort((a, b) => tupleCmp([a[2], a[0], hours(a[1], a[2])], [b[2], b[0], hours(b[1], b[2])]))) {
    let remaining = q;
    const queue = need.get(k2(dest, p)) ?? [];
    while (remaining > 0 && queue.length) {
      const [asset, wo, wq] = queue[0] as [string, string, number];
      const take = Math.min(wq, remaining);
      out.push(transfer(p, o, dest, take, hours(o, dest), wo || null, asset));
      remaining -= take;
      if (take === wq) queue.shift();
      else queue[0] = [asset, wo, wq - take];
    }
    if (remaining > 0) out.push(transfer(p, o, dest, remaining, hours(o, dest), null, null));
  }
  return out;
}
const transfer = (p: string, o: string, d: string, q: number, h: number, wo: string | null, a: string | null): Transfer => ({
  partNumber: p,
  originDepotId: o,
  destinationDepotId: d,
  quantity: q,
  transitHours: h,
  workOrderId: wo,
  assetId: a,
});

function greedyPlan(demands: Demand[], available: Map<string, [string, string, number]>, lanes: Map<string, number>, horizon: number) {
  const started = performance.now();
  const feasible = new Map([...lanes].filter(([, h]) => h <= horizon));
  let stock = new Map([...available].map(([k, v]) => [k, v[2]]));
  const restored: Demand[] = [];
  const transfers: Transfer[] = [];
  const sum = (d: Demand) => [...d.parts.values()].reduce((s, q) => s + q, 0);
  for (const d of [...demands].sort((a, b) => tupleCmp([-a.weight, sum(a), a.assetId], [-b.weight, sum(b), b.assetId]))) {
    const tentative = new Map(stock);
    const moves: Transfer[] = [];
    let ok = true;
    for (const [p, q] of d.parts) {
      let remaining = q;
      const local = Math.min(remaining, tentative.get(k2(d.depot, p)) ?? 0);
      tentative.set(k2(d.depot, p), (tentative.get(k2(d.depot, p)) ?? 0) - local);
      remaining -= local;
      const origins = [...tentative]
        .map(([k, n]) => [...(k.split("\u0000") as [string, string]), n] as [string, string, number])
        .filter(([o, p2, n]) => p2 === p && n > 0 && o !== d.depot && feasible.has(k2(o, d.depot)))
        .map(([o]) => [feasible.get(k2(o, d.depot)) as number, o] as [number, string])
        .sort(tupleCmp);
      for (const [h, o] of origins) {
        if (remaining === 0) break;
        const take = Math.min(remaining, tentative.get(k2(o, p)) as number);
        tentative.set(k2(o, p), (tentative.get(k2(o, p)) as number) - take);
        remaining -= take;
        const wo = d.workOrders.get(p)?.length ? (d.workOrders.get(p)?.[0]?.[0] ?? null) : null;
        moves.push(transfer(p, o, d.depot, take, h, wo, d.assetId));
      }
      if (remaining > 0) {
        ok = false;
        break;
      }
    }
    if (ok) {
      stock = tentative;
      restored.push(d);
      transfers.push(...moves);
    }
  }
  return plan("greedy", restored, transfers, performance.now() - started);
}

// --- Actions (actions.py) ------------------------------------------------------------------------

const SKILL: Record<string, string> = { "RW-60": "rotary", "MTV-5T": "ground", "LTV-4": "ground", "GEN-60K": "power", "MHE-10K": "ground" };
const OPEN_STATUSES = ["open", "in_work", "awaiting_parts", "parts_in_transit"];
const STATUSES = ["FMC", "PMC", "NMCM", "NMCS"] as const;

interface Ctx {
  user: User;
  params: Record<string, unknown>;
  objects: Record<string, Props>;
  edits: Edit[];
  now: Date;
}
type ParamResult = { result: string; message: string; required?: boolean };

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

// --- the API ----------------------------------------------------------------------------------------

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

export class FleetApi {
  readonly store: Store;
  readonly log: LogRow[] = [];
  /** True once an Action has changed the data, so recorded plans no longer apply. */
  dirty = false;
  private readonly actions: Map<string, Spec["actionTypes"][number]>;
  readonly spec: Spec;
  readonly statics: Static;
  /** Recorded plans per horizon, or a loader for them (only the planner needs them). */
  readonly plans: Record<string, Json> | (() => Promise<Record<string, Json>>);
  readonly deps: Deps;

  constructor(spec: Spec, snapshot: Snapshot, statics: Static, plans: FleetApi["plans"], deps: Deps) {
    this.spec = spec;
    this.statics = statics;
    this.plans = plans;
    this.deps = deps;
    this.store = new Store(spec, snapshot);
    this.actions = new Map(spec.actionTypes.map((a) => [a.apiName, a]));
  }

  user(persona: string): User {
    const u = this.statics.personas.find((p) => p.username === persona);
    if (!u) throw new HttpError(401, { detail: "Not authenticated" });
    return u;
  }

  /** One request, as the HTTP API answers it: resolves with the body, throws HttpError. */
  async request(persona: string | null, method: string, url: string, body?: unknown): Promise<Json> {
    try {
      return await this.route(persona, method, url, body);
    } catch (e) {
      if (e instanceof OntologyError) {
        const notFound = e.message.includes("not found") || e.message.startsWith("Unknown");
        throw new HttpError(notFound ? 404 : 400, { errorCode: notFound ? "NOT_FOUND" : "INVALID_ARGUMENT", message: e.message });
      }
      throw e;
    }
  }

  private async route(persona: string | null, method: string, url: string, body: unknown): Promise<Json> {
    const u = new URL(url, "http://x");
    const parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const q = u.searchParams;
    const b = (body ?? {}) as Record<string, unknown>;
    const path = `/${parts.join("/")}`;
    if (method === "GET" && path === "/api/auth/personas") return this.statics.personas as unknown as Json;
    if (method === "POST" && path === "/api/auth/token") {
      const p = String(b.persona);
      if (!this.statics.personas.some((x) => x.username === p))
        throw invalidRequest(["body", "persona"], "Input should be 'analyst', 'planner', 'commander' or 'admin'");
      return { accessToken: `demo:${p}`, tokenType: "bearer", user: this.user(p) as unknown as Json };
    }
    const user = this.user(persona ?? "");
    if (method === "GET" && path === "/api/auth/me") return user as unknown as Json;
    if (path === "/api/pipeline/builds") return this.statics.builds;
    if (path === "/api/pipeline/lineage") return this.statics.lineage;
    if (path === "/api/pipeline/datasets") return this.statics.datasets;
    if (path === "/api/copilot/suggestions") return this.statics.suggestions;
    if (path === "/api/copilot/chat") return this.statics.chatMiss;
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
        return { value: await this.execute(kind as string, (b.parameters as Record<string, unknown>) ?? {}) };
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

  // --- functions -----------------------------------------------------------------------------

  async execute(name: string, args: Record<string, unknown>): Promise<Json> {
    if (name === "readinessScore") return this.fnReadinessScore(pyStr(args.assetId ?? ""), args.overrides as Record<string, unknown>);
    if (name === "fleetReadinessByDepot") return this.fnRollup((args.assetType as string | undefined) ?? null);
    if (name === "recommendPartTransfers") return this.fnRecommend(Number(args.horizonHours ?? 48));
    throw new OntologyError(`Unknown function ${pyRepr(name)}`);
  }

  private fnReadinessScore(assetId: string, overrides?: Record<string, unknown> | null): Json {
    const asset = this.store.get("Asset", assetId);
    if (!asset) throw new OntologyError(`Asset ${pyRepr(assetId)} not found`);
    const inputs: Record<string, unknown> = {
      status: asset.readinessStatus,
      mtbfRatio: asset.mtbfRatio ?? null,
      faultTrendRatio: asset.faultTrendRatio ?? null,
      pmOverdueDays: asset.pmOverdueDays ?? null,
    };
    const allowed = Object.keys(inputs);
    for (const [k, v] of Object.entries(overrides ?? {})) {
      if (!allowed.includes(k)) throw new OntologyError(`Unknown override ${pyRepr(k)}; allowed: ${pyRepr([...allowed].sort(cmp))}`);
      inputs[k] = v;
    }
    if (!STATUSES.includes(inputs.status as ReadinessStatus))
      throw new OntologyError(`status must be one of ('FMC', 'PMC', 'NMCM', 'NMCS')`);
    const s = readinessScore(
      inputs.status as ReadinessStatus,
      inputs.mtbfRatio as number | null,
      inputs.faultTrendRatio as number | null,
      inputs.pmOverdueDays as number | null,
    );
    return {
      assetId,
      inputs: inputs as Json,
      isWhatIf: Boolean(overrides && Object.keys(overrides).length),
      score: s.score,
      statusBase: s.statusBase,
      reliabilityPenalty: s.reliabilityPenalty,
      faultTrendPenalty: s.faultTrendPenalty,
      pmOverduePenalty: s.pmOverduePenalty,
    };
  }

  private fnRollup(assetType: string | null): Json {
    const rows = this.store.aggregate("Asset", assetType ? { assetType } : null, ["depotId", "readinessStatus"], [
      { op: "count" },
      { op: "avg", property: "readinessScore" },
    ]);
    const depots = new Map(this.store.search("Depot", null, null, 100).data.map((d) => [d.depotId as string, d]));
    const out = new Map<string, Record<string, Json> & { _s: number }>();
    for (const r of rows) {
      const g = r.group as Record<string, string>;
      const id = g.depotId as string;
      if (!out.has(id)) {
        const dp = depots.get(id);
        out.set(id, {
          depotId: id,
          name: dp?.name ?? null,
          latitude: dp?.latitude ?? null,
          longitude: dp?.longitude ?? null,
          total: 0,
          FMC: 0,
          PMC: 0,
          NMCM: 0,
          NMCS: 0,
          _s: 0,
        });
      }
      const d = out.get(id) as Record<string, number> & { _s: number };
      const n = r.$count as number;
      d[g.readinessStatus as string] = (d[g.readinessStatus as string] ?? 0) + n;
      d.total = (d.total as number) + n;
      d._s += ((r["avg:readinessScore"] as number | null) || 0) * n;
    }
    const result: Record<string, Json>[] = [...out.values()]
      .sort((x, y) => cmp(x.depotId as string, y.depotId as string))
      .map(({ _s, ...d }) => {
        const total = (d.total as number) || 1;
        return {
          ...d,
          missionCapableRate: pyRound(((d.FMC as number) + (d.PMC as number)) / total, 4),
          avgReadinessScore: pyRound(_s / total, 1),
        };
      });
    const fleetTotal = result.reduce((s, d) => s + (d.total as number), 0) || 1;
    const fleet = Object.fromEntries(STATUSES.map((s) => [s, result.reduce((t, d) => t + (d[s] as number), 0)]));
    return {
      assetType,
      fleet: {
        total: fleetTotal,
        ...fleet,
        missionCapableRate: pyRound(((fleet.FMC ?? 0) + (fleet.PMC ?? 0)) / fleetTotal, 4),
      },
      depots: result,
    };
  }

  private loadTransferProblem() {
    const wos = this.store.search("WorkOrder", { status: "awaiting_parts" }, null, 1000).data;
    const assets = this.store.getMany("Asset", [...new Set(wos.map((w) => w.assetId as string))].sort(cmp));
    const byAsset = new Map<string, Demand>();
    for (const w of wos) {
      const part = w.awaitingPartNumber as string | null;
      const qty = Math.trunc(Number(w.awaitingQty || 1));
      const a = assets.get(w.assetId as string);
      if (!part || !a) continue;
      if (!byAsset.has(w.assetId as string))
        byAsset.set(w.assetId as string, {
          assetId: w.assetId as string,
          depot: a.depotId as string,
          weight: Number(a.missionPriorityWeight || 1),
          parts: new Map(),
          workOrders: new Map(),
        });
      const e = byAsset.get(w.assetId as string) as Demand;
      e.parts.set(part, (e.parts.get(part) ?? 0) + qty);
      if (!e.workOrders.has(part)) e.workOrders.set(part, []);
      e.workOrders.get(part)?.push([w.workOrderId as string, qty]);
    }
    const demands = [...byAsset.values()].sort((x, y) => cmp(x.assetId, y.assetId));
    const needed = [...new Set(demands.flatMap((d) => [...d.parts.keys()]))].sort(cmp);
    const available = new Map<string, [string, string, number]>();
    if (needed.length)
      for (const p of this.store.search("InventoryPosition", { partNumber: { $in: needed } }, null, 1000).data)
        available.set(k2(p.depotId as string, p.partNumber as string), [
          p.depotId as string,
          p.partNumber as string,
          Math.trunc(Number(p.qtyAvailable || 0)),
        ]);
    const lanes = new Map(
      this.store
        .search("TransferLane", null, null, 1000)
        .data.map((l) => [k2(l.originDepotId as string, l.destinationDepotId as string), Number(l.transitHours)]),
    );
    return { demands, available, lanes };
  }

  /** Recorded plans while the data is as seeded; HiGHS in the browser once an Action changes it. */
  async fnRecommend(horizon: number, forceSolve = false): Promise<Json> {
    if (!(horizon >= 1 && horizon <= 24 * 14)) throw new OntologyError("horizonHours must be between 1 and 336");
    if (!this.dirty && !forceSolve) {
      const recorded = (typeof this.plans === "function" ? await this.plans() : this.plans)[String(horizon)];
      if (recorded) return recorded;
    }
    const { demands, available, lanes } = this.loadTransferProblem();
    const optimal = await optimizePlan(demands, available, lanes, horizon, this.deps.solve);
    const greedy = greedyPlan(demands, available, lanes, horizon);
    const parts = this.store.getMany("Part", [...new Set(optimal.transfers.map((t) => t.partNumber))].sort(cmp));
    for (const t of optimal.transfers) t.nomenclature = parts.get(t.partNumber)?.nomenclature ?? null;
    return {
      horizonHours: horizon,
      nmcsAssets: demands.length,
      recommended: optimal as unknown as Json,
      baseline: greedy as unknown as Json,
      improvement: {
        additionalAssetsRestored: optimal.restoredCount - greedy.restoredCount,
        additionalWeightedValue: pyRound(optimal.weightedValue - greedy.weightedValue, 3),
      },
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
    this.dirty = true;
    const out: Record<string, Json> = { validation, result: output, edits };
    if (opts.returnEdits === "NONE") delete out.edits;
    return out;
  }

  private write(actionType: string, user: User, params: unknown, status: string, edits: Json[], message: string | null, origin: string) {
    this.log.push({
      id: this.log.length + 1,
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
    const result: { parameters: Record<string, ParamResult>; criteria: Record<string, Json>[] } = { parameters: {}, criteria: [] };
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
      case "partCompatibleWithAsset":
        return !o.awaitingPartNumber || o.awaitingPartNumber.compatibleAssetType === o.asset?.assetType;
      case "sufficientStockAtOrigin": {
        const pos = this.store.get("InventoryPosition", `${p.fromDepot}|${p.part}`);
        return pos !== null && Math.trunc(Number(pos.qtyAvailable || 0)) >= Math.trunc(Number(p.quantity));
      }
      case "workOrderAwaitsPartAtDestination": {
        const wo = o.workOrder;
        return !wo || (wo.status === "awaiting_parts" && wo.awaitingPartNumber === p.part && wo.depotId === p.toDepot);
      }
      case "transferInTransit":
        return o.transfer?.status === "in_transit";
      case "workOrderNotOnSupplyHold":
        return o.workOrder?.status === "open" || o.workOrder?.status === "in_work";
      case "technicianQualified": {
        const wo = o.workOrder as Props;
        const tech = o.technician as Props;
        const asset = this.store.get("Asset", wo.assetId as string);
        const skill = asset ? SKILL[asset.assetType as string] : undefined;
        return tech.depotId === wo.depotId && tech.skill === skill && Boolean(wo.isOpen);
      }
    }
    throw new Error(`Unknown criterion ${name}`);
  }

  private newId(prefix: string, now: Date) {
    return `${prefix}${ymd(now)}-${this.deps.hex6().toUpperCase()}`;
  }

  private recomputeAsset(ctx: Ctx, assetId: string) {
    const asset = this.store.get("Asset", assetId);
    if (!asset) return;
    const open = this.store.search("WorkOrder", { assetId, status: { $in: OPEN_STATUSES } }, null, 200).data;
    const status = deriveStatus(
      open.map((w) => ({ workOrderType: w.workOrderType as string, status: w.status as string, priority: w.priority as number | null })),
    );
    const s = readinessScore(status, asset.mtbfRatio as number | null, asset.faultTrendRatio as number | null, asset.pmOverdueDays as number | null);
    const wasCapable = asset.readinessStatus === "FMC" || asset.readinessStatus === "PMC";
    const capable = status === "FMC" || status === "PMC";
    const awaiting = open.filter((w) => w.status === "awaiting_parts");
    const patch: Record<string, unknown> = {
      readinessStatus: status,
      missionCapable: capable,
      statusMismatch: asset.reportedStatus !== status,
      openWorkOrderCount: open.length,
      openAwaitingParts: awaiting.length,
      awaitingPartsQty: awaiting.reduce((t, w) => t + Math.trunc(Number(w.awaitingQty || 0)), 0),
      readinessScore: s.score,
      scoreStatusBase: s.statusBase,
      scoreReliabilityPenalty: s.reliabilityPenalty,
      scoreFaultTrendPenalty: s.faultTrendPenalty,
      scorePmOverduePenalty: s.pmOverduePenalty,
      lastUpdated: ctx.now,
    };
    if (capable) Object.assign(patch, { downSince: null, daysDown: null });
    else if (wasCapable) Object.assign(patch, { downSince: ctx.now, daysDown: 0 });
    const differs = Object.entries(patch).some(([k, v]) => k !== "lastUpdated" && (v instanceof Date || (asset[k] ?? null) !== v));
    if (differs) ctx.edits.push(this.store.modify("Asset", assetId, patch));
  }

  private adjustInventory(ctx: Ctx, depot: string, part: string, delta: number) {
    const pk = `${depot}|${part}`;
    const pos = this.store.get("InventoryPosition", pk);
    if (!pos) {
      if (delta < 0) throw new OntologyError(`No inventory position ${pk}`);
      ctx.edits.push(
        this.store.create("InventoryPosition", {
          positionId: pk,
          depotId: depot,
          partNumber: part,
          qtyOnHand: delta,
          qtyReserved: 0,
          qtyAvailable: delta,
          reorderPoint: 0,
          belowReorderPoint: false,
          snapshotAt: ctx.now,
        }),
      );
      return;
    }
    const onHand = Math.trunc(Number(pos.qtyOnHand || 0)) + delta;
    const available = Math.trunc(Number(pos.qtyAvailable || 0)) + delta;
    if (available < 0) throw new OntologyError(`Inventory at ${pk} would go negative`);
    ctx.edits.push(
      this.store.modify("InventoryPosition", pk, {
        qtyOnHand: onHand,
        qtyAvailable: available,
        belowReorderPoint: available < Math.trunc(Number(pos.reorderPoint || 0)),
        snapshotAt: ctx.now,
      }),
    );
  }

  private handle(handler: string, ctx: Ctx): Json {
    const { objects: o, params: p, now } = ctx;
    switch (handler) {
      case "create_work_order": {
        const asset = o.asset as Props;
        const part = o.awaitingPartNumber;
        const id = this.newId("WO-A", now);
        ctx.edits.push(
          this.store.create("WorkOrder", {
            workOrderId: id,
            assetId: asset.assetId,
            depotId: asset.depotId,
            workOrderType: p.workOrderType,
            faultCode: p.faultCode,
            priority: p.priority,
            status: part ? "awaiting_parts" : "open",
            openedAt: now,
            awaitingPartNumber: part ? part.partNumber : null,
            awaitingQty: p.awaitingQty || (part ? 1 : null),
            ingestedAt: now,
            isOpen: true,
            isLateArriving: false,
            ageDays: 0,
            notes: p.notes ?? null,
          }),
        );
        this.recomputeAsset(ctx, asset.assetId as string);
        return { workOrderId: id };
      }
      case "transfer_part": {
        const [part, origin, dest, qty] = [p.part as string, p.fromDepot as string, p.toDepot as string, Math.trunc(Number(p.quantity))];
        const lane = this.store.get("TransferLane", `${origin}->${dest}`);
        if (!lane) throw new OntologyError(`No transfer lane ${origin}->${dest}`);
        this.adjustInventory(ctx, origin, part, -qty);
        const id = this.newId("PT-", now);
        const eta = new Date(now.getTime() + Number(lane.transitHours) * 3_600_000);
        const wo = o.workOrder;
        ctx.edits.push(
          this.store.create("PartTransfer", {
            transferId: id,
            partNumber: part,
            originDepotId: origin,
            destinationDepotId: dest,
            quantity: qty,
            workOrderId: wo ? wo.workOrderId : null,
            status: "in_transit",
            requestedBy: ctx.user.username,
            requestedAt: now,
            eta,
            receivedAt: null,
          }),
        );
        if (wo) {
          ctx.edits.push(this.store.modify("WorkOrder", wo.workOrderId as string, { status: "parts_in_transit" }));
          this.recomputeAsset(ctx, wo.assetId as string);
        }
        return { transferId: id, eta: pyIso(eta) };
      }
      case "receive_part_transfer": {
        const t = o.transfer as Props;
        ctx.edits.push(this.store.modify("PartTransfer", t.transferId as string, { status: "received", receivedAt: now }));
        const woId = t.workOrderId as string | null;
        if (woId) {
          const wo = this.store.get("WorkOrder", woId);
          if (wo && wo.status === "parts_in_transit") {
            ctx.edits.push(this.store.modify("WorkOrder", woId, { status: "in_work" }));
            this.recomputeAsset(ctx, wo.assetId as string);
          }
        } else this.adjustInventory(ctx, t.destinationDepotId as string, t.partNumber as string, Math.trunc(Number(t.quantity)));
        return { transferId: t.transferId as string };
      }
      case "complete_work_order": {
        const wo = o.workOrder as Props;
        const note = p.notes as string | undefined;
        ctx.edits.push(
          this.store.modify("WorkOrder", wo.workOrderId as string, {
            status: "closed",
            closedAt: now,
            isOpen: false,
            laborHours: p.laborHours,
            partUsed: wo.awaitingPartNumber ?? null,
            notes: [wo.notes, note].filter(Boolean).join("\n") || null,
          }),
        );
        this.recomputeAsset(ctx, wo.assetId as string);
        return { workOrderId: wo.workOrderId as string };
      }
      case "assign_technician": {
        const wo = o.workOrder as Props;
        const tech = o.technician as Props;
        const previous = (wo.technicianId as string | null) ?? null;
        const patch: Record<string, unknown> = { technicianId: tech.technicianId };
        if (wo.status === "open") patch.status = "in_work";
        ctx.edits.push(this.store.modify("WorkOrder", wo.workOrderId as string, patch));
        if (previous !== tech.technicianId) {
          ctx.edits.push(
            this.store.modify("Technician", tech.technicianId as string, {
              openAssignments: Math.trunc(Number(tech.openAssignments || 0)) + 1,
            }),
          );
          if (previous) {
            const prev = this.store.get("Technician", previous);
            if (prev)
              ctx.edits.push(
                this.store.modify("Technician", previous, {
                  openAssignments: Math.max(0, Math.trunc(Number(prev.openAssignments || 0)) - 1),
                }),
              );
          }
        }
        this.recomputeAsset(ctx, wo.assetId as string);
        return { workOrderId: wo.workOrderId as string, technicianId: tech.technicianId as string };
      }
      case "update_asset_status": {
        const asset = o.asset as Props;
        const status = p.reportedStatus as string;
        ctx.edits.push(
          this.store.modify("Asset", asset.assetId as string, {
            reportedStatus: status,
            statusMismatch: status !== asset.readinessStatus,
            lastUpdated: now,
          }),
        );
        return { assetId: asset.assetId as string, reportedStatus: status };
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
