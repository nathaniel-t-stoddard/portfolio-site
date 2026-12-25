// The predictive-maintenance API, ported from backend/app (api/routes.py, serving/fleet.py,
// serving/models.py, monitoring/drift_job.py, db/session.py) to run in the browser on the seeded fleet.
// Tables live in memory; the telemetry feed, scoring (champion and challenger in shadow), alerts, drift
// checks, maintenance decisions and the hash-chained audit log work as they do on the server. Model
// registry changes and retraining runs need MLflow and the training pipeline: promotion answers as the
// registry would, and retraining requests are queued but never picked up.

import { HttpError, iso, jsonbText, npMean, npRound, npSum, pyFixed, pyRound, sha256Hex, textUs, usText } from "./core.ts";
import { compare, type Reference } from "./drift.ts";
import { Cnn, featureNames, LightGbm, type Norm, Preprocessor, type PreprocessorDict, type Raw, SENSORS, tabular, windowFor } from "./models.ts";

type Rec = Record<string, unknown>;
type Role = "planner" | "reliability" | "ml_engineer" | "admin";

const PERSONAS: Record<string, { username: string; display_name: string; title: string; roles: Role[] }> = {
  dwhitfield: { username: "dwhitfield", display_name: "Dana Whitfield", title: "Maintenance planner", roles: ["planner"] },
  praman: { username: "praman", display_name: "Priya Raman", title: "Reliability engineer", roles: ["reliability"] },
  tortega: { username: "tortega", display_name: "Tomás Ortega", title: "ML engineer", roles: ["ml_engineer"] },
  kmorgan: { username: "kmorgan", display_name: "Kai Morgan", title: "Platform admin", roles: ["admin"] },
};
const SOURCE_PREFIX: Record<string, number> = { FD001: 1, FD002: 2, FD003: 3, FD004: 4, synthetic: 9, "synthetic-shifted": 8 };
const SETTINGS = {
  rul_cap: 125,
  maintenance_threshold: 30,
  drift_window_cycles: 2000,
  psi_warn: 0.1,
  psi_alert: 0.25,
  ks_alpha: 0.01,
  envelope_alert: 0.05,
  auto_retrain: true,
  latency_budget_ms: 50.0,
  model_name: "turbofan-rul-fd001",
};
const MAX_BATCH_CYCLES = 20_000;
const MAX_ENGINE_CYCLES = 2_000;
const READING_COLUMNS = ["setting1", "setting2", "setting3", ...SENSORS];

export { HttpError };

// --------------------------------------------------------------------------- rows
interface Engine {
  id: string;
  source_unit: number;
  source: string;
  aircraft: string;
  position: number;
  status: string;
  installed_at: number;
  last_cycle: number;
  removed_cycle: number | null;
  failure_cycle: number | null;
  updated_at: number;
}
interface Cycle {
  cycle: number;
  received_at: number;
  /** setting1..3, s1..s21 */
  v: Float64Array;
}
interface Prediction {
  id: number;
  engine_id: string;
  cycle: number;
  alias: "champion" | "challenger";
  model_version: string;
  model_kind: string;
  rul: number;
  latency_ms: number | null;
  created_at: number;
}
interface Alert {
  id: number;
  created_at: number;
  kind: string;
  severity: string;
  engine_id: string | null;
  title: string;
  details: Rec;
  acknowledged_by: string | null;
  acknowledged_at: number | null;
}
interface DriftRow {
  id: number;
  created_at: number;
  model_version: string;
  status: string;
  rows: number;
  max_psi: number;
  outside_envelope: number;
  report: Rec;
}
interface RetrainRow {
  id: number;
  created_at: number;
  requested_by: string;
  reason: string;
  status: string;
  started_at: number | null;
  finished_at: number | null;
  result: Rec | null;
}
interface Action {
  id: number;
  engine_id: string;
  action: string;
  planned_cycle: number | null;
  note: string;
  rul_at_decision: number | null;
  model_version: string | null;
  actor: string;
  created_at: number;
}
interface AuditRow {
  id: number;
  at: number;
  actor: string;
  action: string;
  subject: string | null;
  details: Rec;
  text: string;
  prev_hash: string;
  hash: string;
}

export interface Snapshot {
  engines: Rec[];
  /** the sensor readings; the browser fetches them when a request first needs them (attachCycles) */
  cycles?: Rec[];
  predictions: Rec[];
  drift_reports: Rec[];
  alerts: Rec[];
  retrain_requests: Rec[];
  maintenance_actions: Rec[];
  audit_log: Rec[];
  sequences: Record<string, number>;
}
interface BundleMeta {
  kind: string;
  version: string;
  cap: number;
  preprocessor: PreprocessorDict;
  reference: Reference;
}
type Weights = Record<string, { shape: number[]; values: ArrayLike<number> }>;
/** The model bundles. The browser fetches the LightGBM text and the CNN's weights only when a request needs
 * them (attachModels); the metadata (preprocessing, drift reference) comes with the tables. */
export interface Models {
  registry: Rec & { versions: Rec[]; aliases: Record<string, string> };
  champion: { meta: BundleMeta; model?: string };
  challenger: { meta: BundleMeta; weights?: Weights };
}
export interface Options {
  /** the clock, in milliseconds since the epoch */
  now: () => number;
  /** the MLflow UI link the registry page shows (none in the browser) */
  mlflowUi?: string | null;
}

interface User {
  username: string;
  display_name: string;
  roles: Role[];
}
function has(u: User, ...roles: string[]): boolean {
  return u.roles.includes("admin") || roles.some((r) => u.roles.includes(r as Role));
}
function requireRole(u: User, ...roles: string[]): void {
  if (!has(u, ...roles)) throw new HttpError(403, { detail: `Requires one of: ${roles.join(", ")}` });
}
const notFound = (detail: string) => new HttpError(404, { detail });
const conflict = (detail: string) => new HttpError(409, { detail });

// --------------------------------------------------------------------------- request validation (pydantic's messages)
type Loc = (string | number)[];
interface Issue {
  type: string;
  loc: Loc;
  msg: string;
  input: unknown;
  ctx?: Rec;
}
class Check {
  issues: Issue[] = [];
  missing(loc: Loc, parent: unknown) {
    this.issues.push({ type: "missing", loc, msg: "Field required", input: parent });
  }
  str(v: unknown, loc: Loc, o: { pattern?: string; min?: number; max?: number } = {}): string | undefined {
    if (typeof v !== "string") {
      this.issues.push({ type: "string_type", loc, msg: "Input should be a valid string", input: v });
      return undefined;
    }
    if (o.min !== undefined && [...v].length < o.min) {
      const s = o.min === 1 ? "character" : "characters";
      this.issues.push({ type: "string_too_short", loc, msg: `String should have at least ${o.min} ${s}`, input: v, ctx: { min_length: o.min } });
    } else if (o.max !== undefined && [...v].length > o.max) {
      const s = o.max === 1 ? "character" : "characters";
      this.issues.push({ type: "string_too_long", loc, msg: `String should have at most ${o.max} ${s}`, input: v, ctx: { max_length: o.max } });
    } else if (o.pattern !== undefined && !new RegExp(o.pattern, "u").test(v)) {
      this.issues.push({ type: "string_pattern_mismatch", loc, msg: `String should match pattern '${o.pattern}'`, input: v, ctx: { pattern: o.pattern } });
    }
    return v;
  }
  int(v: unknown, loc: Loc, o: { ge?: number; le?: number } = {}): number | undefined {
    let n: number | undefined;
    if (typeof v === "number" && Number.isInteger(v)) n = v;
    else if (typeof v === "string" && /^\s*[+-]?\d+\s*$/.test(v)) n = Number(v);
    if (n === undefined) {
      const frac = typeof v === "number" && Number.isFinite(v);
      this.issues.push(
        frac
          ? { type: "int_from_float", loc, msg: "Input should be a valid integer, got a number with a fractional part", input: v }
          : { type: "int_parsing", loc, msg: "Input should be a valid integer, unable to parse string as an integer", input: v },
      );
      return undefined;
    }
    if (o.ge !== undefined && n < o.ge) {
      this.issues.push({ type: "greater_than_equal", loc, msg: `Input should be greater than or equal to ${o.ge}`, input: v, ctx: { ge: o.ge } });
      return undefined;
    }
    if (o.le !== undefined && n > o.le) {
      this.issues.push({ type: "less_than_equal", loc, msg: `Input should be less than or equal to ${o.le}`, input: v, ctx: { le: o.le } });
      return undefined;
    }
    return n;
  }
  float(v: unknown, loc: Loc): number | undefined {
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
    this.issues.push({ type: "float_parsing", loc, msg: "Input should be a valid number, unable to parse string as a number", input: v });
    return undefined;
  }
  list(v: unknown, loc: Loc, min: number, max: number): unknown[] | undefined {
    if (!Array.isArray(v)) {
      this.issues.push({ type: "list_type", loc, msg: "Input should be a valid list", input: v });
      return undefined;
    }
    const item = (n: number) => (n === 1 ? "item" : "items");
    if (v.length < min) {
      this.issues.push({ type: "too_short", loc, msg: `List should have at least ${min} ${item(min)} after validation, not ${v.length}`, input: v, ctx: { field_type: "List", min_length: min, actual_length: v.length } });
      return undefined;
    }
    if (v.length > max) {
      this.issues.push({ type: "too_long", loc, msg: `List should have at most ${max} ${item(max)} after validation, not ${v.length}`, input: v, ctx: { field_type: "List", max_length: max, actual_length: v.length } });
      return undefined;
    }
    return v;
  }
  obj(v: unknown, loc: Loc): Rec | undefined {
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Rec;
    this.issues.push({ type: "model_attributes_type", loc, msg: "Input should be a valid dictionary or object to extract attributes from", input: v });
    return undefined;
  }
  done(): void {
    if (this.issues.length) throw new HttpError(422, { detail: this.issues });
  }
}

interface ReadingIn {
  cycle: number;
  v: Float64Array;
}
function readings(c: Check, v: unknown, loc: Loc): ReadingIn[] {
  const list = c.list(v, loc, 1, MAX_ENGINE_CYCLES) ?? [];
  const out: ReadingIn[] = [];
  list.forEach((r, i) => {
    const o = c.obj(r, [...loc, i]);
    if (!o) return;
    const at = (k: string): unknown => {
      if (!(k in o)) c.missing([...loc, i, k], o);
      return o[k];
    };
    const cyc = "cycle" in o ? c.int(o.cycle, [...loc, i, "cycle"], { ge: 1, le: 100_000 }) : (at("cycle"), undefined);
    const s = ["setting1", "setting2", "setting3"].map((k) => (k in o ? c.float(o[k], [...loc, i, k]) : (at(k), undefined)));
    let sensors: (number | undefined)[] = [];
    if ("sensors" in o) {
      const sl = c.list(o.sensors, [...loc, i, "sensors"], 21, 21);
      if (sl) {
        sensors = sl.map((x, k) => c.float(x, [...loc, i, "sensors", k]));
        if (sensors.every((x) => x !== undefined) && sensors.some((x) => !Number.isFinite(x as number)))
          c.issues.push({ type: "value_error", loc: [...loc, i, "sensors"], msg: "Value error, sensor values must be finite", input: sl, ctx: { error: {} } });
      }
    } else at("sensors");
    if (cyc !== undefined && s.every((x) => x !== undefined) && sensors.length === 21)
      out.push({ cycle: cyc, v: Float64Array.from([...(s as number[]), ...(sensors as number[])]) });
  });
  return out;
}

// --------------------------------------------------------------------------- the service
function riskBand(rul: number | null, threshold: number): string {
  if (rul === null) return "unknown";
  if (rul <= threshold / 2) return "critical";
  if (rul <= threshold) return "plan";
  if (rul <= threshold * 2) return "watch";
  return "healthy";
}
function aircraftFor(source: string, unit: number): [string, number] {
  const n = String(Math.floor((unit - 1) / 2) + 101).padStart(3, "0");
  return [`N${SOURCE_PREFIX[source]}${n}PM`, ((unit - 1) % 2) + 1];
}
const clip = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);
const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export interface Scores {
  champion: number[];
  challenger: number[];
}

export interface IngestRow {
  engine_id: string;
  source: string;
  unit: number;
  cycle: number;
  v: Float64Array;
}

/** Python's json.dumps(..., sort_keys=True) then jsonb: what audit_append hashes is the jsonb text. */
function auditText(details: Rec): string {
  return jsonbText(details);
}

export class PdmApi {
  private engines = new Map<string, Engine>();
  private cycles = new Map<string, Cycle[]>();
  private predictions: Prediction[] = [];
  /** per engine, per alias: predictions in cycle order */
  private predBy = new Map<string, Prediction[]>();
  private predKeys = new Set<string>();
  private alerts: Alert[] = [];
  private drift: DriftRow[] = [];
  private retrain: RetrainRow[] = [];
  private actions: Action[] = [];
  private auditLog: AuditRow[] = [];
  private seq: Record<string, number>;
  private champion: { meta: BundleMeta; pre: Preprocessor; gbm: LightGbm | null; features: string[] };
  private challenger: { meta: BundleMeta; pre: Preprocessor; cnn: Cnn | null };
  private lastUs = 0;
  private tx = 0;
  /** both models' raw outputs in the last ingest, in the order computed (the demo journals them) */
  lastScores: Scores = { champion: [], challenger: [] };
  /** outputs to reuse instead of running the models again (replaying the journal) */
  memo: Scores | null = null;

  constructor(
    snap: Snapshot,
    private readonly models: Models,
    private readonly statics: Rec,
    private readonly opts: Options,
  ) {
    const t = (v: unknown) => (v ? textUs(String(v)) : null);
    for (const r of snap.engines) {
      this.engines.set(String(r.id), {
        id: String(r.id),
        source_unit: Number(r.source_unit),
        source: String(r.source),
        aircraft: String(r.aircraft),
        position: Number(r.position),
        status: String(r.status),
        installed_at: t(r.installed_at) as number,
        last_cycle: Number(r.last_cycle),
        removed_cycle: (r.removed_cycle as number | null) ?? null,
        failure_cycle: (r.failure_cycle as number | null) ?? null,
        updated_at: t(r.updated_at) as number,
      });
    }
    if (snap.cycles) this.attachCycles(snap.cycles);
    for (const r of snap.predictions) {
      this.addPrediction({
        id: Number(r.id),
        engine_id: String(r.engine_id),
        cycle: Number(r.cycle),
        alias: r.alias as "champion",
        model_version: String(r.model_version),
        model_kind: String(r.model_kind),
        rul: Number(r.rul),
        latency_ms: (r.latency_ms as number | null) ?? null,
        created_at: t(r.created_at) as number,
      });
    }
    const json = (v: unknown) => (typeof v === "string" ? (JSON.parse(v) as Rec) : ((v ?? {}) as Rec));
    this.alerts = snap.alerts.map((r) => ({
      id: Number(r.id),
      created_at: t(r.created_at) as number,
      kind: String(r.kind),
      severity: String(r.severity),
      engine_id: (r.engine_id as string | null) ?? null,
      title: String(r.title),
      details: json(r.details),
      acknowledged_by: (r.acknowledged_by as string | null) ?? null,
      acknowledged_at: t(r.acknowledged_at),
    }));
    this.drift = snap.drift_reports.map((r) => ({
      id: Number(r.id),
      created_at: t(r.created_at) as number,
      model_version: String(r.model_version),
      status: String(r.status),
      rows: Number(r.rows),
      max_psi: Number(r.max_psi),
      outside_envelope: Number(r.outside_envelope),
      report: json(r.report),
    }));
    this.retrain = snap.retrain_requests.map((r) => ({
      id: Number(r.id),
      created_at: t(r.created_at) as number,
      requested_by: String(r.requested_by),
      reason: String(r.reason),
      status: String(r.status),
      started_at: t(r.started_at),
      finished_at: t(r.finished_at),
      result: r.result ? json(r.result) : null,
    }));
    this.actions = snap.maintenance_actions.map((r) => ({
      id: Number(r.id),
      engine_id: String(r.engine_id),
      action: String(r.action),
      planned_cycle: (r.planned_cycle as number | null) ?? null,
      note: String(r.note ?? ""),
      rul_at_decision: (r.rul_at_decision as number | null) ?? null,
      model_version: (r.model_version as string | null) ?? null,
      actor: String(r.actor),
      created_at: t(r.created_at) as number,
    }));
    this.auditLog = snap.audit_log.map((r) => ({
      id: Number(r.id),
      at: t(r.at) as number,
      actor: String(r.actor),
      action: String(r.action),
      subject: (r.subject as string | null) ?? null,
      details: json(r.details),
      text: String(r.details),
      prev_hash: String(r.prev_hash),
      hash: String(r.hash),
    }));
    this.seq = { ...snap.sequences };
    const cm = models.champion.meta;
    const pre = new Preprocessor(cm.preprocessor);
    this.champion = { meta: cm, pre, gbm: null, features: featureNames(pre.sensors, pre.nRegimes) };
    const hm = models.challenger.meta;
    this.challenger = { meta: hm, pre: new Preprocessor(hm.preprocessor), cnn: null };
    this.attachModels(models.champion.model, models.challenger.weights);
    this.lastUs = this.latest();
  }

  private hasCycles = false;
  /** The seeded sensor readings (once). */
  attachCycles(rows: Rec[]): void {
    if (this.hasCycles) return;
    this.hasCycles = true;
    const seeded = new Map<string, Cycle[]>();
    for (const r of rows) {
      const id = String(r.engine_id);
      let list = seeded.get(id);
      if (!list) seeded.set(id, (list = []));
      list.push({ cycle: Number(r.cycle), received_at: textUs(String(r.received_at)), v: Float64Array.from(READING_COLUMNS, (c) => Number(r[c])) });
    }
    for (const [id, list] of seeded) {
      list.sort((a, b) => a.cycle - b.cycle);
      this.cycles.set(id, list);
    }
    for (const list of this.cycles.values()) for (const c of list) this.lastUs = Math.max(this.lastUs, c.received_at);
  }
  get cyclesLoaded(): boolean {
    return this.hasCycles;
  }
  private needCycles(): void {
    if (!this.hasCycles) throw new HttpError(503, { detail: "The sensor readings are not loaded" });
  }

  attachModels(lgbm?: string, weights?: Weights): void {
    if (lgbm && !this.champion.gbm) this.champion.gbm = new LightGbm(lgbm);
    if (weights && !this.challenger.cnn) this.challenger.cnn = new Cnn(weights, this.challenger.meta.cap);
  }
  get modelsLoaded(): boolean {
    return !!this.champion.gbm && !!this.challenger.cnn;
  }
  private gbm(): LightGbm {
    if (!this.champion.gbm) throw new HttpError(503, { detail: "No champion model is loaded" });
    return this.champion.gbm;
  }
  private cnn(): Cnn {
    if (!this.challenger.cnn) throw new HttpError(503, { detail: "No challenger model is loaded" });
    return this.challenger.cnn;
  }

  /** The latest time in the data (microseconds) */
  latest(): number {
    let m = 0;
    for (const e of this.engines.values()) m = Math.max(m, e.installed_at, e.updated_at);
    for (const a of this.alerts) m = Math.max(m, a.created_at, a.acknowledged_at ?? 0);
    for (const r of this.auditLog) m = Math.max(m, r.at);
    for (const r of this.drift) m = Math.max(m, r.created_at);
    for (const list of this.cycles.values()) for (const c of list) m = Math.max(m, c.received_at);
    return m;
  }

  // ------------------------------------------------------------------------- clock, ids, audit
  private begin(): void {
    const us = Math.round(this.opts.now() * 1000);
    this.tx = Math.max(us, this.lastUs + 1);
    this.lastUs = this.tx;
  }
  /** clock_timestamp(): later than anything before it in this request */
  private clockNow(): number {
    this.lastUs += 1;
    return this.lastUs;
  }
  private nextId(table: string): number {
    this.seq[table] = (this.seq[table] ?? 0) + 1;
    return this.seq[table] as number;
  }
  private audit(actor: string, action: string, subject: string | null, details: Rec = {}): void {
    const at = this.clockNow();
    const prev = this.auditLog.at(-1)?.hash ?? "genesis";
    const text = auditText(details);
    const hash = sha256Hex(`${prev}|${actor}|${action}|${subject ?? ""}|${text}|${usText(at)}`);
    this.auditLog.push({ id: this.nextId("audit_log"), at, actor, action, subject, details: JSON.parse(text) as Rec, text, prev_hash: prev, hash });
  }
  verify(): { intact: boolean; rows: number } {
    let prev = "genesis";
    for (const r of this.auditLog) {
      const want = sha256Hex(`${prev}|${r.actor}|${r.action}|${r.subject ?? ""}|${r.text}|${usText(r.at)}`);
      if (r.prev_hash !== prev || r.hash !== want) return { intact: false, rows: this.auditLog.length };
      prev = r.hash;
    }
    return { intact: true, rows: this.auditLog.length };
  }

  private addPrediction(p: Prediction): boolean {
    const key = `${p.engine_id}|${p.cycle}|${p.alias}|${p.model_version}`;
    if (this.predKeys.has(key)) return false;
    this.predKeys.add(key);
    this.predictions.push(p);
    const k = `${p.engine_id}|${p.alias}`;
    let list = this.predBy.get(k);
    if (!list) this.predBy.set(k, (list = []));
    // kept in cycle order (then insertion order)
    let i = list.length;
    while (i > 0 && (list[i - 1] as Prediction).cycle > p.cycle) i--;
    list.splice(i, 0, p);
    return true;
  }
  private latestPrediction(id: string, alias: string): Prediction | undefined {
    return this.predBy.get(`${id}|${alias}`)?.at(-1);
  }

  // ------------------------------------------------------------------------- requests
  /** A request as the browser app makes it. `token` is the persona's token, or "telemetry" for the feed. */
  request(token: string | null, method: string, rawPath: string, body: unknown = null): unknown {
    const url = new URL(rawPath, "http://api");
    const path = url.pathname;
    const qs = url.searchParams;
    if (path === "/api/auth/personas" && method === "GET") return Object.values(PERSONAS).map((p) => ({ ...p, roles: [...p.roles] }));
    if (path === "/api/auth/token" && method === "POST") {
      const c = new Check();
      const o = c.obj(body ?? {}, ["body"]) ?? {};
      if (!("username" in o)) c.missing(["body", "username"], o);
      const u = "username" in o ? c.str(o.username, ["body", "username"]) : undefined;
      c.done();
      const p = PERSONAS[u as string];
      if (!p) throw notFound("Unknown persona");
      return { access_token: `demo:${p.username}`, token_type: "bearer", user: { ...p, roles: [...p.roles] } };
    }
    if (path.startsWith("/api/telemetry/")) {
      if (token !== "telemetry") throw new HttpError(401, { detail: "Missing or invalid telemetry token" });
      this.begin();
      return this.telemetry(method, path, body);
    }
    if (!token) throw new HttpError(401, { detail: "Missing bearer token" });
    const name = token.startsWith("demo:") ? token.slice(5) : "";
    const p = PERSONAS[name];
    if (!p) throw new HttpError(401, { detail: "Invalid or expired token" });
    this.begin();
    return this.route({ username: p.username, display_name: p.display_name, roles: p.roles }, method, path, qs, body);
  }

  private telemetry(method: string, path: string, body: unknown): unknown {
    let m: RegExpExecArray | null;
    if (method === "GET" && path === "/api/telemetry/engines")
      return this.sortedEngines().map((e) => ({ id: e.id, source: e.source, source_unit: e.source_unit, status: e.status, last_cycle: e.last_cycle }));
    if (method === "POST" && path === "/api/telemetry/cycles") {
      const rows = this.ingestBody(body);
      if (rows.length > MAX_BATCH_CYCLES) throw new HttpError(413, { detail: `At most ${MAX_BATCH_CYCLES} cycles per batch` });
      return this.ingest(rows);
    }
    if (method === "POST" && (m = /^\/api\/telemetry\/engines\/([^/]+)\/outcome$/.exec(path))) {
      const c = new Check();
      const o = c.obj(body, ["body"]) ?? {};
      if (!("removed_cycle" in o)) c.missing(["body", "removed_cycle"], o);
      const removed = "removed_cycle" in o ? c.int(o.removed_cycle, ["body", "removed_cycle"], { ge: 1 }) : undefined;
      const failure = o.failure_cycle == null ? null : c.int(o.failure_cycle, ["body", "failure_cycle"], { ge: 1 });
      c.done();
      return this.recordOutcome(decodeURIComponent(m[1] as string), removed as number, failure ?? null, "telemetry");
    }
    throw notFound("Not Found");
  }

  private ingestBody(body: unknown): IngestRow[] {
    const c = new Check();
    const o = c.obj(body, ["body"]) ?? {};
    if (!("engines" in o)) c.missing(["body", "engines"], o);
    const list = "engines" in o ? (c.list(o.engines, ["body", "engines"], 1, 500) ?? []) : [];
    const rows: IngestRow[] = [];
    list.forEach((e, i) => {
      const eo = c.obj(e, ["body", "engines", i]);
      if (!eo) return;
      const field = (k: string) => {
        if (!(k in eo)) c.missing(["body", "engines", i, k], eo);
        return k in eo;
      };
      const id = field("engine_id") ? c.str(eo.engine_id, ["body", "engines", i, "engine_id"], { pattern: "^ESN-\\d{5}$" }) : undefined;
      const source = field("source")
        ? c.str(eo.source, ["body", "engines", i, "source"], { pattern: "^(FD00[1-4]|synthetic|synthetic-shifted)$" })
        : undefined;
      const unit = field("unit") ? c.int(eo.unit, ["body", "engines", i, "unit"], { ge: 1, le: 9999 }) : undefined;
      const rs = field("readings") ? readings(c, eo.readings, ["body", "engines", i, "readings"]) : [];
      for (const r of rs) rows.push({ engine_id: id as string, source: source as string, unit: unit as number, cycle: r.cycle, v: r.v });
    });
    c.done();
    return rows;
  }

  private sortedEngines(): Engine[] {
    return [...this.engines.values()].sort((a, b) => cmpStr(a.id, b.id));
  }

  /** fleet.history: the engines' full histories as one raw frame, unit = position of the id in sorted order */
  private history(ids: string[]): { raw: Raw[]; id: string[] } {
    const sorted = [...new Set(ids)].filter((id) => this.cycles.get(id)?.length).sort(cmpStr);
    const raw: Raw[] = [];
    const id: string[] = [];
    sorted.forEach((eid, k) => {
      for (const c of this.cycles.get(eid) ?? []) {
        raw.push({ unit: k + 1, cycle: c.cycle, v: c.v });
        id.push(eid);
      }
    });
    return { raw, id };
  }

  ingest(rows: IngestRow[]): Rec {
    this.needCycles();
    if (!rows.length) return { inserted: 0, engines: [] };
    const now = this.tx;
    // ensure_engines, in (engine_id, source, unit) order
    const seen = new Map<string, IngestRow>();
    for (const r of rows) seen.set(`${r.engine_id}\u0000${r.source}\u0000${r.unit}`, r);
    for (const key of [...seen.keys()].sort()) {
      const r = seen.get(key) as IngestRow;
      if (this.engines.has(r.engine_id)) continue;
      const [aircraft, position] = aircraftFor(r.source, r.unit);
      this.engines.set(r.engine_id, {
        id: r.engine_id,
        source_unit: r.unit,
        source: r.source,
        aircraft,
        position,
        status: "in_service",
        installed_at: now,
        last_cycle: 0,
        removed_cycle: null,
        failure_cycle: null,
        updated_at: now,
      });
    }
    const fresh: { engine_id: string; cycle: number }[] = [];
    for (const r of rows) {
      let list = this.cycles.get(r.engine_id);
      if (!list) this.cycles.set(r.engine_id, (list = []));
      if (list.some((c) => c.cycle === r.cycle)) continue;
      let i = list.length;
      while (i > 0 && (list[i - 1] as Cycle).cycle > r.cycle) i--;
      list.splice(i, 0, { cycle: r.cycle, received_at: now, v: r.v });
      fresh.push({ engine_id: r.engine_id, cycle: r.cycle });
    }
    if (!fresh.length) return { inserted: 0, engines: [] };
    const ids = [...new Set(fresh.map((f) => f.engine_id))].sort(cmpStr);
    for (const id of ids) {
      const e = this.engines.get(id) as Engine;
      e.last_cycle = Math.max(...(this.cycles.get(id) ?? []).map((c) => c.cycle));
      e.updated_at = now;
    }
    const isNew = new Set(fresh.map((f) => `${f.engine_id}|${f.cycle}`));
    const { raw, id: rowId } = this.history(ids);

    // champion: features over the whole frame (the cumulative sums depend on it), scored for the new rows
    const t0 = performance.now();
    const ch = this.champion;
    const norm = ch.pre.normalise(raw);
    const keyOf = (n: Norm, i: number) => `${rowId[n.from[i] as number]}|${n.cycle[i]}`;
    const champRows: number[] = [];
    for (let i = 0; i < norm.unit.length; i++) if (isNew.has(keyOf(norm, i))) champRows.push(i);
    const memo = this.memo;
    this.memo = null;
    const reuse = memo && memo.champion.length === champRows.length ? memo.champion : null;
    const feats = reuse ? [] : tabular(norm, ch.pre.sensors, ch.pre.nRegimes, champRows);
    const champRaw = champRows.map((_, k) => (reuse ? (reuse[k] as number) : this.gbm().predict(feats[k] as Float64Array)));
    const champ = champRows.map((i, k) => ({
      engine_id: rowId[norm.from[i] as number] as string,
      cycle: norm.cycle[i] as number,
      rul: clip(champRaw[k] as number, 0, ch.meta.cap),
    }));
    const champMs = performance.now() - t0;

    // challenger: the CNN's windows for the new rows, in features.windows order
    const t1 = performance.now();
    const hc = this.challenger;
    const normC = ch.pre === hc.pre ? norm : hc.pre.normalise(raw);
    const chall: { engine_id: string; cycle: number; rul: number }[] = [];
    const cnnRows: number[] = [];
    let start = 0;
    const n = normC.unit.length;
    for (let i = 1; i <= n; i++) {
      if (i < n && normC.unit[i] === normC.unit[start]) continue;
      const len = i - start;
      const order =
        len >= 30
          ? [...Array.from({ length: len - 29 }, (_, k) => start + 29 + k), ...Array.from({ length: 29 }, (_, k) => start + k)]
          : [i - 1];
      for (const r of order) if (isNew.has(keyOf(normC, r))) cnnRows.push(r);
      start = i;
    }
    const reuseC = memo && memo.challenger.length === cnnRows.length ? memo.challenger : null;
    const challRaw = cnnRows.map((r, k) => {
      const y = reuseC ? (reuseC[k] as number) : this.cnn().predict(windowFor(normC, r), hc.pre.sensors.length);
      chall.push({ engine_id: rowId[normC.from[r] as number] as string, cycle: normC.cycle[r] as number, rul: clip(y, 0, hc.meta.cap) });
      return y;
    });
    this.lastScores = { champion: champRaw, challenger: challRaw };
    const challMs = performance.now() - t1;

    let latest: [string, number][] = [];
    for (const [alias, scored, ms, meta] of [
      ["champion", champ, champMs, ch.meta],
      ["challenger", chall, challMs, hc.meta],
    ] as const) {
      if (!scored.length) continue;
      for (const s of scored)
        this.addPrediction({
          id: this.nextId("predictions"),
          engine_id: s.engine_id,
          cycle: s.cycle,
          alias,
          model_version: meta.version,
          model_kind: meta.kind,
          rul: s.rul,
          latency_ms: ms / ids.length,
          created_at: now,
        });
      if (alias === "champion") {
        const byCycle = scored.map((s, i) => [s, i] as const).sort((a, b) => a[0].cycle - b[0].cycle || a[1] - b[1]);
        const last = new Map<string, number>();
        for (const [s] of byCycle) last.set(s.engine_id, -1);
        // groupby(...).tail(1) keeps each engine's last row, in the sorted frame's order
        const tail = new Map<string, number>();
        byCycle.forEach(([s], k) => tail.set(s.engine_id, k));
        latest = byCycle.filter(([s], k) => tail.get(s.engine_id) === k).map(([s]) => [s.engine_id, s.rul]);
      }
    }
    const alerts = this.lowRulAlerts(latest);
    return { inserted: fresh.length, engines: latest.map(([e, r]) => ({ engine_id: e, rul: pyRound(r, 1) })), alerts };
  }

  private lowRulAlerts(latest: [string, number][]): number {
    const th = SETTINGS.maintenance_threshold;
    let created = 0;
    for (const [e, r] of latest) {
      if (r > th) continue;
      const engine = this.engines.get(e);
      if (!engine || engine.status !== "in_service") continue;
      // Postgres draws the id before ON CONFLICT DO NOTHING finds the engine's open alert
      const id = this.nextId("alerts");
      if (this.alerts.some((a) => a.engine_id === e && a.kind === "low_rul" && a.acknowledged_at === null)) continue;
      this.alerts.push({
        id,
        created_at: this.tx,
        kind: "low_rul",
        severity: r <= th / 2 ? "critical" : "warning",
        engine_id: e,
        title: `${e}: about ${pyFixed(r, 0)} cycles of life left`,
        details: { rul: pyRound(r, 1), threshold: th, model_version: this.champion.meta.version },
        acknowledged_by: null,
        acknowledged_at: null,
      });
      created++;
    }
    return created;
  }

  private ackLowRul(engineId: string, actor: string): void {
    for (const a of this.alerts)
      if (a.engine_id === engineId && a.kind === "low_rul" && a.acknowledged_at === null) {
        a.acknowledged_by = actor;
        a.acknowledged_at = this.tx;
      }
  }

  private recordOutcome(eid: string, removed: number, failure: number | null, actor: string): Rec {
    const status = failure !== null && failure <= removed ? "failed" : "removed";
    const e = this.engines.get(eid);
    if (!e) throw notFound("Unknown engine");
    e.status = status;
    e.removed_cycle = removed;
    e.failure_cycle = failure;
    e.updated_at = this.tx;
    this.ackLowRul(eid, actor);
    this.audit(actor, "engine_outcome", eid, { status, removed_cycle: removed, failure_cycle: failure });
    return { engine_id: eid, status };
  }

  // ------------------------------------------------------------------------- people
  private route(user: User, method: string, path: string, qs: URLSearchParams, body: unknown): unknown {
    let m: RegExpExecArray | null;
    if (method === "GET") {
      if (path === "/api/me") return { ...PERSONAS[user.username], roles: [...user.roles] };
      if (path === "/api/fleet") return this.fleet();
      if ((m = /^\/api\/engines\/([^/]+)$/.exec(path))) {
        const d = this.engineDetail(decodeURIComponent(m[1] as string));
        if (!d) throw notFound("Unknown engine");
        return d;
      }
      if (path === "/api/alerts") return this.listAlerts(qs);
      if (path === "/api/registry") return this.registry();
      if (path === "/api/shadow") return this.shadow();
      if (path === "/api/drift") return this.driftReports(qs);
      if (path === "/api/retrain") return this.retrainList();
      if (path === "/api/audit") {
        requireRole(user, "ml_engineer", "reliability");
        return this.auditList(qs);
      }
      if (path === "/api/evaluation") return { latest: this.statics.latest ?? null, bench: this.statics.bench ?? null };
    }
    if (method === "POST") {
      if (path === "/api/predict") return this.predict(user, body);
      if ((m = /^\/api\/engines\/([^/]+)\/maintenance$/.exec(path))) return this.maintenance(user, decodeURIComponent(m[1] as string), body);
      if ((m = /^\/api\/alerts\/([^/]+)\/ack$/.exec(path))) {
        const c = new Check();
        const id = c.int(decodeURIComponent(m[1] as string), ["path", "alert_id"]);
        c.done();
        return this.ack(user, id as number);
      }
      if (path === "/api/registry/promote") return this.promote(user, body);
      if (path === "/api/drift/run") {
        requireRole(user, "reliability", "ml_engineer");
        const report = this.runCheck(user.username);
        if (!report) throw conflict("Not enough recent data, or no champion with a drift reference");
        return report;
      }
      if (path === "/api/retrain") {
        const c = new Check();
        const o = c.obj(body, ["body"]) ?? {};
        if (!("reason" in o)) c.missing(["body", "reason"], o);
        const reason = "reason" in o ? c.str(o.reason, ["body", "reason"], { min: 3, max: 300 }) : undefined;
        c.done();
        requireRole(user, "ml_engineer");
        const rid = this.requestRetrain(user.username, reason as string);
        if (rid === null) throw conflict("A retraining run is already queued or running");
        return { id: rid, status: "pending" };
      }
    }
    throw notFound("Not Found");
  }

  private fleet(): Rec {
    const th = SETTINGS.maintenance_threshold;
    const out = this.sortedEngines().map((e) => {
      const c = this.latestPrediction(e.id, "champion");
      const s = this.latestPrediction(e.id, "challenger");
      const agoCycle = Math.max(e.last_cycle - 20, 1);
      const ago = this.predBy.get(`${e.id}|champion`)?.find((p) => p.cycle === agoCycle);
      const rul = c ? c.rul : null;
      const open = this.alerts.filter((a) => a.engine_id === e.id && a.acknowledged_at === null).length;
      return {
        id: e.id,
        aircraft: e.aircraft,
        position: e.position,
        status: e.status,
        last_cycle: e.last_cycle,
        source: e.source,
        removed_cycle: e.removed_cycle,
        failure_cycle: e.failure_cycle,
        rul: rul === null ? null : pyRound(rul, 1),
        challenger_rul: s ? pyRound(s.rul, 1) : null,
        rul_20_cycles_ago: ago ? pyRound(ago.rul, 1) : null,
        band: e.status === "in_service" || e.status === "maintenance_scheduled" ? riskBand(rul, th) : e.status,
        open_alerts: open,
        model_version: c ? c.model_version : null,
      };
    });
    const active = out.filter((e) => e.status === "in_service" || e.status === "maintenance_scheduled");
    const counts = Object.fromEntries(["critical", "plan", "watch", "healthy"].map((b) => [b, active.filter((e) => e.band === b).length]));
    return { threshold: th, engines: out, counts, in_service: active.length, retired: out.length - active.length };
  }

  private engineRow(e: Engine): Rec {
    return {
      id: e.id,
      source_unit: e.source_unit,
      source: e.source,
      aircraft: e.aircraft,
      position: e.position,
      status: e.status,
      installed_at: iso(usText(e.installed_at)),
      last_cycle: e.last_cycle,
      removed_cycle: e.removed_cycle,
      failure_cycle: e.failure_cycle,
      updated_at: iso(usText(e.updated_at)),
    };
  }

  /** Bundle.explain for one engine: SHAP values of its latest prediction, top 8, the rest, the baseline */
  private explain(raw: Raw[]): Rec[] {
    const ch = this.champion;
    const norm = ch.pre.normalise(raw);
    const last = norm.unit.length - 1;
    const [x] = tabular(norm, ch.pre.sensors, ch.pre.nRegimes, [last]) as [Float64Array];
    const phi = this.gbm().contrib(x, ch.features.length);
    const ranked = ch.features
      .map((f, i) => ({ f, c: phi[i] as number, v: x[i] as number, i }))
      .sort((a, b) => Math.abs(b.c) - Math.abs(a.c) || a.i - b.i);
    const top = ranked.slice(0, 8);
    const rest = ranked.slice(8);
    let other = 0;
    for (const r of rest) other += r.c;
    return [
      ...top.map((r) => ({ feature: r.f, contribution: r.c, value: r.v })),
      { feature: "other", contribution: other, value: rest.length },
      { feature: "baseline", contribution: phi[ch.features.length] as number, value: 0 },
    ];
  }

  private engineDetail(eid: string): Rec | null {
    const e = this.engines.get(eid);
    if (!e) return null;
    this.needCycles();
    const hist = this.cycles.get(eid) ?? [];
    const preds = this.predictions.filter((p) => p.engine_id === eid).sort((a, b) => a.cycle - b.cycle || a.id - b.id);
    const sensors = this.champion.pre.sensors;
    const explanation = hist.length ? this.explain(hist.map((c) => ({ unit: 1, cycle: c.cycle, v: c.v }))) : [];
    const truth =
      e.failure_cycle === null ? null : hist.map((c) => ({ cycle: c.cycle, rul: Math.min((e.failure_cycle as number) - c.cycle, SETTINGS.rul_cap) }));
    const latest = [...preds].reverse().find((p) => p.alias === "champion");
    const idx = (s: string) => 3 + SENSORS.indexOf(s);
    return {
      engine: this.engineRow(e),
      sensors: [...sensors],
      band: riskBand(latest ? latest.rul : null, SETTINGS.maintenance_threshold),
      history: { cycle: hist.map((c) => c.cycle), ...Object.fromEntries(sensors.map((s) => [s, hist.map((c) => npRound(c.v[idx(s)] as number, 4))])) },
      predictions: preds.map((p) => ({ cycle: p.cycle, alias: p.alias, rul: p.rul, model_version: p.model_version })),
      truth,
      explanation,
      explained_by: this.champion.meta.kind,
      actions: this.actions
        .filter((a) => a.engine_id === eid)
        .sort((a, b) => b.id - a.id)
        .map((a) => ({
          action: a.action,
          planned_cycle: a.planned_cycle,
          note: a.note,
          rul_at_decision: a.rul_at_decision,
          model_version: a.model_version,
          actor: a.actor,
          created_at: iso(usText(a.created_at)),
        })),
      alerts: this.alerts
        .filter((a) => a.engine_id === eid)
        .sort((a, b) => b.id - a.id)
        .slice(0, 20)
        .map((a) => ({
          id: a.id,
          kind: a.kind,
          severity: a.severity,
          title: a.title,
          created_at: iso(usText(a.created_at)),
          acknowledged_by: a.acknowledged_by,
          acknowledged_at: a.acknowledged_at === null ? null : iso(usText(a.acknowledged_at)),
        })),
      threshold: SETTINGS.maintenance_threshold,
      cap: SETTINGS.rul_cap,
    };
  }

  private shadow(): Rec {
    const th = SETTINGS.maintenance_threshold;
    if (!this.predictions.length) return { pairs: [], agreement: null };
    // the version pairs scored on the same cycles
    const champAt = new Map<string, string>();
    const challAt = new Map<string, string>();
    for (const p of this.predictions) {
      const m = p.alias === "champion" ? champAt : challAt;
      const k = `${p.engine_id}|${p.cycle}`;
      if (!m.has(k)) m.set(k, p.model_version);
    }
    const pairKeys = new Set<string>();
    for (const [k, cv] of champAt) {
      const sv = challAt.get(k);
      if (sv !== undefined) pairKeys.add(JSON.stringify([cv, sv]));
    }
    const pairsSorted = [...pairKeys].map((k) => JSON.parse(k) as [string, string]).sort((a, b) => cmpStr(a[0], b[0]) || cmpStr(a[1], b[1]));
    const pairs: Rec[] = [];
    for (const [cv, sv] of pairsSorted) {
      const chall = new Map<string, number>();
      for (const p of this.predictions)
        if (p.alias === "challenger" && p.model_version === sv) {
          const k = `${p.engine_id}|${p.cycle}`;
          if (!chall.has(k)) chall.set(k, p.rul);
        }
      const both: { e: string; cycle: number; rul: number; ch: number; failure: number | null }[] = [];
      for (const p of this.predictions) {
        if (p.alias !== "champion" || p.model_version !== cv) continue;
        const ch = chall.get(`${p.engine_id}|${p.cycle}`);
        if (ch === undefined) continue;
        both.push({ e: p.engine_id, cycle: p.cycle, rul: p.rul, ch, failure: this.engines.get(p.engine_id)?.failure_cycle ?? null });
      }
      const known = both.filter((b) => b.failure !== null);
      const absDiff = Float64Array.from(both, (b) => Math.abs(b.rul - b.ch));
      const disagree = both.filter((b) => b.rul <= th !== b.ch <= th).length;
      const entry: Rec = {
        champion: cv,
        challenger: sv,
        cycles: both.length,
        engines: new Set(both.map((b) => b.e)).size,
        mean_abs_diff: pyRound(npMean(absDiff), 2),
        band_disagreement: pyRound(disagree / both.length, 4),
      };
      if (known.length) {
        const y = known.map((k) => Math.min((k.failure as number) - k.cycle, SETTINGS.rul_cap));
        const near = y.map((v) => v <= th * 2);
        const score = (pred: number[]) => {
          const nearT = y.filter((_, i) => near[i]);
          const nearP = pred.filter((_, i) => near[i]);
          return {
            rmse: rmse(y, pred),
            rmse_near_failure: nearT.length ? rmse(nearT, nearP) : null,
            late_share: lateShare(y, pred),
          };
        };
        const champion: Rec = score(known.map((k) => k.rul));
        const challenger: Rec = score(known.map((k) => k.ch));
        // each engine's last known cycle, ordered by cycle
        const lastAt = new Map<string, number>();
        known.forEach((k, i) => {
          const j = lastAt.get(k.e);
          if (j === undefined || (known[j] as { cycle: number }).cycle <= k.cycle) lastAt.set(k.e, i);
        });
        const last = [...lastAt.values()].map((i) => known[i] as (typeof known)[number]).sort((a, b) => a.cycle - b.cycle);
        const yLast = last.map((k) => Math.min((k.failure as number) - k.cycle, 1e6));
        champion.nasa_score_at_removal = nasaScore(yLast, last.map((k) => k.rul));
        challenger.nasa_score_at_removal = nasaScore(yLast, last.map((k) => k.ch));
        entry.outcomes = { engines: new Set(known.map((k) => k.e)).size, cycles: known.length, champion, challenger };
      }
      pairs.push(entry);
    }
    return { pairs, threshold: th, cap: SETTINGS.rul_cap };
  }

  private alertRow(a: Alert): Rec {
    return {
      id: a.id,
      created_at: iso(usText(a.created_at)),
      kind: a.kind,
      severity: a.severity,
      engine_id: a.engine_id,
      title: a.title,
      details: structuredClone(a.details),
      acknowledged_by: a.acknowledged_by,
      acknowledged_at: a.acknowledged_at === null ? null : iso(usText(a.acknowledged_at)),
    };
  }

  private listAlerts(qs: URLSearchParams): Rec[] {
    const c = new Check();
    const openOnly = qs.has("open_only") ? parseBool(c, qs.get("open_only") as string, ["query", "open_only"]) : true;
    const limit = qs.has("limit") ? c.int(qs.get("limit"), ["query", "limit"]) : 100;
    c.done();
    const n = clip(limit as number, 1, 500);
    return this.alerts
      .filter((a) => !openOnly || a.acknowledged_at === null)
      .sort((a, b) => b.id - a.id)
      .slice(0, n)
      .map((a) => this.alertRow(a));
  }

  private ack(user: User, id: number): Rec {
    const a = this.alerts.find((x) => x.id === id);
    if (!a) throw notFound("Unknown alert");
    const who: Record<string, string[]> = {
      low_rul: ["planner"],
      drift: ["reliability", "ml_engineer"],
      envelope: ["ml_engineer"],
      retrain: ["ml_engineer"],
      promotion: ["ml_engineer"],
    };
    requireRole(user, ...(who[a.kind] as string[]));
    if (a.acknowledged_at === null) {
      a.acknowledged_by = user.username;
      a.acknowledged_at = this.tx;
    }
    this.audit(user.username, "alert_ack", `alert:${id}`);
    return { id, acknowledged_by: user.username };
  }

  private maintenance(user: User, eid: string, body: unknown): Rec {
    const c = new Check();
    const o = c.obj(body, ["body"]) ?? {};
    if (!("action" in o)) c.missing(["body", "action"], o);
    const action = "action" in o ? c.str(o.action, ["body", "action"], { pattern: "^(schedule|cancel)$" }) : undefined;
    const planned = o.planned_cycle == null ? null : (c.int(o.planned_cycle, ["body", "planned_cycle"], { ge: 1 }) ?? null);
    const note = "note" in o ? c.str(o.note, ["body", "note"], { max: 500 }) : "";
    c.done();
    requireRole(user, "planner");
    const e = this.engines.get(eid);
    if (!e) throw notFound("Unknown engine");
    if (action === "schedule" && e.status !== "in_service") throw conflict(`Engine is ${e.status.replaceAll("_", " ")}`);
    if (action === "cancel" && e.status !== "maintenance_scheduled") throw conflict("No maintenance is scheduled for this engine");
    if (action === "schedule" && planned !== null && planned <= e.last_cycle)
      throw new HttpError(422, { detail: "Planned cycle must be after the engine's latest cycle" });
    const latest = this.latestPrediction(eid, "champion");
    const status = action === "schedule" ? "maintenance_scheduled" : "in_service";
    e.status = status;
    e.updated_at = this.tx;
    this.actions.push({
      id: this.nextId("maintenance_actions"),
      engine_id: eid,
      action: action as string,
      planned_cycle: planned,
      note: note as string,
      rul_at_decision: latest ? latest.rul : null,
      model_version: latest ? latest.model_version : null,
      actor: user.username,
      created_at: this.tx,
    });
    if (action === "schedule") this.ackLowRul(eid, user.username);
    this.audit(user.username, `maintenance_${action}`, eid, { action, planned_cycle: planned, note });
    return { engine_id: eid, status };
  }

  private registry(): Rec {
    const reg = structuredClone(this.models.registry) as Rec;
    const bundle = (b: { meta: BundleMeta }) => ({
      version: b.meta.version,
      kind: b.meta.kind,
      sensors: [...b.meta.preprocessor.sensors],
      regimes: b.meta.preprocessor.centers.length,
    });
    return {
      ...reg,
      mode: "mlflow",
      mlflow_ui: this.opts.mlflowUi ?? null,
      serving: { champion: bundle(this.champion), challenger: bundle(this.challenger) },
      latency_budget_ms: SETTINGS.latency_budget_ms,
    };
  }

  private promote(user: User, body: unknown): Rec {
    const c = new Check();
    const o = c.obj(body, ["body"]) ?? {};
    if (!("version" in o)) c.missing(["body", "version"], o);
    const version = "version" in o ? c.str(o.version, ["body", "version"], { pattern: "^\\d{1,6}$" }) : undefined;
    c.done();
    requireRole(user, "ml_engineer");
    const reg = this.models.registry;
    const entry = reg.versions.find((v) => v.version === version);
    if (!entry) throw notFound(`${SETTINGS.model_name} has no version ${version}`);
    if (reg.aliases.challenger !== version) throw conflict(`v${version} is not the challenger; only the challenger can be promoted`);
    if (!(entry.gate as Rec | undefined)?.passed) throw conflict(`v${version} failed the promotion gate`);
    // a challenger that passed its gate would be promoted through MLflow; this registry is a snapshot
    throw conflict("This demo serves the registry as a snapshot; promoting needs MLflow and the platform's model store");
  }

  private driftReports(qs: URLSearchParams): Rec {
    const c = new Check();
    const limit = qs.has("limit") ? c.int(qs.get("limit"), ["query", "limit"]) : 50;
    c.done();
    const n = clip(limit as number, 1, 500);
    const rows = [...this.drift].sort((a, b) => b.id - a.id).slice(0, n);
    const latest = rows[0] ? structuredClone(this.drift.reduce((m, r) => (r.id > m.id ? r : m)).report) : null;
    return {
      history: rows.reverse().map((r) => ({
        id: r.id,
        created_at: iso(usText(r.created_at)),
        model_version: r.model_version,
        status: r.status,
        rows: r.rows,
        max_psi: r.max_psi,
        outside_envelope: r.outside_envelope,
      })),
      latest,
    };
  }

  /** drift_job.run_check: the most recent cycles across the fleet against the champion's reference */
  runCheck(actor: string): Rec | null {
    this.needCycles();
    const all: { e: string; c: Cycle }[] = [];
    for (const [e, list] of this.cycles) for (const c of list) all.push({ e, c });
    all.sort((a, b) => b.c.received_at - a.c.received_at || cmpStr(a.e, b.e) || b.c.cycle - a.c.cycle);
    const win = all.slice(0, SETTINGS.drift_window_cycles);
    if (win.length < 200) return null;
    const ids = [...new Set(win.map((w) => w.e))].sort(cmpStr);
    const code = new Map(ids.map((id, i) => [id, i + 1]));
    const raw: Raw[] = win.map((w) => ({ unit: code.get(w.e) as number, cycle: w.c.cycle, v: w.c.v }));
    const ch = this.champion;
    const norm = ch.pre.normalise(raw);
    const report: Rec = compare(
      ch.meta.reference,
      {
        settings: win.map((w) => [w.c.v[0] as number, w.c.v[1] as number, w.c.v[2] as number]),
        cycle: norm.cycle,
        norm: Object.fromEntries(ch.pre.sensors.map((s, k) => [s, norm.x[k] as Float64Array])),
      },
      SETTINGS,
    );
    report.engines = ids.length;
    const prev = this.drift.reduce<DriftRow | null>((m, r) => (!m || r.id > m.id ? r : m), null);
    const envelope = (report.outside_envelope as number) >= SETTINGS.envelope_alert;
    report.cause = envelope ? "envelope" : report.status === "alert" ? "sensors" : null;
    const rid = this.nextId("drift_reports");
    this.drift.push({
      id: rid,
      created_at: this.tx,
      model_version: ch.meta.version,
      status: report.status as string,
      rows: report.rows as number,
      max_psi: report.max_psi as number,
      outside_envelope: report.outside_envelope as number,
      report: structuredClone(report),
    });
    report.id = rid;
    const newly =
      report.status === "alert" && (prev === null || prev.status !== "alert" || (prev.report.cause ?? null) !== report.cause);
    if (!newly) return report;
    const pct = `${pyFixed((report.outside_envelope as number) * 100, 0)}%`;
    if (envelope) {
      this.alerts.push({
        id: this.nextId("alerts"),
        created_at: this.tx,
        kind: "envelope",
        severity: "critical",
        engine_id: null,
        title: `${pct} of recent cycles flown outside the model's training conditions`,
        details: { report_id: rid, model_version: ch.meta.version },
        acknowledged_by: null,
        acknowledged_at: null,
      });
      if (SETTINGS.auto_retrain)
        report.retrain_request = this.requestRetrain(
          actor,
          `drift report #${rid}: ${pct} of recent cycles outside the training operating envelope`,
        );
    } else {
      const top = (report.sensors as { sensor: string; status: string }[]).filter((s) => s.status === "alert").map((s) => s.sensor).slice(0, 4);
      this.alerts.push({
        id: this.nextId("alerts"),
        created_at: this.tx,
        kind: "drift",
        severity: "warning",
        engine_id: null,
        title: `Sensor drift on ${top.join(", ")}: check calibration before trusting estimates`,
        details: { report_id: rid, sensors: top, model_version: ch.meta.version },
        acknowledged_by: null,
        acknowledged_at: null,
      });
    }
    this.audit(actor, "drift_alert", `drift_report:${rid}`, { cause: report.cause });
    return report;
  }

  /** The drift monitor's scheduled check (the demo runs it every so often while the feed streams). */
  monitor(): Rec | null {
    this.begin();
    return this.runCheck("drift-monitor");
  }

  private requestRetrain(actor: string, reason: string): number | null {
    // the id is drawn before the one-active-request index refuses the insert
    const id = this.nextId("retrain_requests");
    if (this.retrain.some((r) => r.status === "pending" || r.status === "running")) return null;
    this.retrain.push({ id, created_at: this.tx, requested_by: actor, reason, status: "pending", started_at: null, finished_at: null, result: null });
    this.audit(actor, "retrain_requested", `retrain:${id}`, { reason });
    return id;
  }

  private retrainList(): Rec[] {
    const t = (v: number | null) => (v === null ? null : iso(usText(v)));
    return [...this.retrain]
      .sort((a, b) => b.id - a.id)
      .slice(0, 50)
      .map((r) => ({
        id: r.id,
        created_at: t(r.created_at),
        requested_by: r.requested_by,
        reason: r.reason,
        status: r.status,
        started_at: t(r.started_at),
        finished_at: t(r.finished_at),
        result: r.result,
      }));
  }

  private auditList(qs: URLSearchParams): Rec[] {
    const c = new Check();
    const limit = qs.has("limit") ? c.int(qs.get("limit"), ["query", "limit"]) : 100;
    c.done();
    return [...this.auditLog]
      .sort((a, b) => b.id - a.id)
      .slice(0, clip(limit as number, 1, 500))
      .map((r) => ({ id: r.id, at: iso(usText(r.at)), actor: r.actor, action: r.action, subject: r.subject, details: structuredClone(r.details) }));
  }

  /** POST /api/predict: score histories sent in the request, nothing stored */
  private predict(user: User, body: unknown): Rec {
    const c = new Check();
    const o = c.obj(body, ["body"]) ?? {};
    if (!("engines" in o)) c.missing(["body", "engines"], o);
    const list = "engines" in o ? (c.list(o.engines, ["body", "engines"], 1, 500) ?? []) : [];
    const engines: { id: string; rs: ReadingIn[] }[] = [];
    list.forEach((e, i) => {
      const eo = c.obj(e, ["body", "engines", i]);
      if (!eo) return;
      if (!("engine_id" in eo)) c.missing(["body", "engines", i, "engine_id"], eo);
      const id = "engine_id" in eo ? c.str(eo.engine_id, ["body", "engines", i, "engine_id"], { min: 1, max: 64 }) : undefined;
      if (!("readings" in eo)) c.missing(["body", "engines", i, "readings"], eo);
      const rs = "readings" in eo ? readings(c, eo.readings, ["body", "engines", i, "readings"]) : [];
      engines.push({ id: id as string, rs });
    });
    c.done();
    const raw: Raw[] = [];
    engines.forEach((e, i) => {
      for (const r of e.rs) raw.push({ unit: i + 1, cycle: r.cycle, v: r.v });
    });
    if (raw.length > MAX_BATCH_CYCLES) throw new HttpError(413, { detail: `At most ${MAX_BATCH_CYCLES} cycles per request` });
    const t0 = performance.now();
    const ch = this.champion;
    const norm = ch.pre.normalise(raw);
    const lastRows: number[] = [];
    for (let i = 0; i < norm.unit.length; i++) if (i === norm.unit.length - 1 || norm.unit[i + 1] !== norm.unit[i]) lastRows.push(i);
    const feats = tabular(norm, ch.pre.sensors, ch.pre.nRegimes, lastRows);
    const preds = lastRows.map((i, k) => ({
      engine_id: (engines[(norm.unit[i] as number) - 1] as { id: string }).id,
      cycle: norm.cycle[i] as number,
      rul: pyRound(clip(this.gbm().predict(feats[k] as Float64Array), 0, ch.meta.cap), 2),
    }));
    const ms = performance.now() - t0;
    const out: Rec = { model: { version: ch.meta.version, kind: ch.meta.kind }, predictions: preds, latency_ms: pyRound(ms, 2) };
    if (has(user, "ml_engineer")) {
      const hc = this.challenger;
      const normC = hc.pre.normalise(raw);
      out.shadow = {
        version: hc.meta.version,
        kind: hc.meta.kind,
        rul: lastRows.map((i) => pyRound(clip(this.cnn().predict(windowFor(normC, i), hc.pre.sensors.length), 0, hc.meta.cap), 2)),
      };
    }
    return out;
  }

  // ------------------------------------------------------------------------- for the in-browser feed
  engineStates(): { id: string; status: string; last_cycle: number }[] {
    return this.sortedEngines().map((e) => ({ id: e.id, status: e.status, last_cycle: e.last_cycle }));
  }
}

function parseBool(c: Check, v: string, loc: Loc): boolean | undefined {
  const s = v.toLowerCase();
  if (["true", "1", "yes", "on", "t", "y"].includes(s)) return true;
  if (["false", "0", "no", "off", "f", "n"].includes(s)) return false;
  c.issues.push({ type: "bool_parsing", loc, msg: "Input should be a valid boolean, unable to interpret input", input: v });
  return undefined;
}

function rmse(t: number[], p: number[]): number {
  const sq = Float64Array.from(t, (v, i) => ((p[i] as number) - v) ** 2);
  return Math.sqrt(npMean(sq));
}
function lateShare(t: number[], p: number[], margin = 10): number {
  if (!t.length) return 0;
  let n = 0;
  t.forEach((v, i) => {
    if ((p[i] as number) - v > margin) n++;
  });
  return n / t.length;
}
function nasaScore(t: number[], p: number[]): number {
  const terms = Float64Array.from(t, (v, i) => {
    const d = (p[i] as number) - v;
    return d < 0 ? Math.exp(-d / 13) - 1 : Math.exp(d / 10) - 1;
  });
  return npSum(terms);
}
