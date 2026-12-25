// Demo mode for the portfolio: the predictive-maintenance API, both models, the telemetry feed and the
// drift monitor run in the browser (lib/emulator, a port of the Python service checked against
// recorded traffic), over a snapshot of the seeded fleet. Everything that changes the data (people's
// decisions, each tick of the feed, each scheduled drift check) is kept in sessionStorage with the
// models' outputs and replayed on the next page load, so changes last until the tab closes; "Reset
// data" in the demo bar clears them.
import { HttpError, type Models, PdmApi, type Scores, type Snapshot } from "./emulator/api.ts";
import { Feed, type Scenario, type StreamData } from "./emulator/feed.ts";

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;
const JOURNAL = "pdm-demo.journal";
const RUNNING = "pdm-demo.feed";
/** seconds between ticks of the feed (the project's simulator defaults to one) */
export const TICK_SECONDS = 1.5;
/** the drift monitor's interval, in ticks (it checks every 30 s on the server) */
const CHECK_EVERY = 20;

type Entry =
  | { t: "req"; persona: string; path: string; body: unknown; now: number }
  | { t: "feed"; scenario: Scenario; now: number }
  | { t: "tick"; now: number; scores: Scores }
  | { t: "check"; now: number };

type Columns = Record<string, unknown[]>;
type DemoSnapshot = Omit<Snapshot, "cycles" | "predictions"> & { predictions: Columns };
interface Tensor {
  name: string;
  shape: number[];
  offset: number;
  length: number;
}
type Meta = Omit<Models, "challenger"> & { challenger: { meta: Models["challenger"]["meta"]; tensors: Tensor[] } };

let clock: number | null = null;

async function get(name: string): Promise<Response> {
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new HttpError(503, { detail: `Demo data missing: ${name}` });
  return res;
}
async function json<T>(name: string): Promise<T> {
  return (await (await get(name)).json()) as T;
}

function rows(cols: Columns): Record<string, unknown>[] {
  const keys = Object.keys(cols);
  const n = (cols[keys[0] as string] ?? []).length;
  const out: Record<string, unknown>[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const r: Record<string, unknown> = {};
    for (const k of keys) r[k] = (cols[k] as unknown[])[i];
    out[i] = r;
  }
  return out;
}

/** The predictions' columns that no response shows, filled in as the snapshot had them. */
function predictions(cols: Columns, meta: Meta): Record<string, unknown>[] {
  const kind = Object.fromEntries(meta.registry.versions.map((v) => [String(v.version), String(v.kind)]));
  return rows(cols).map((r, i) => ({ ...r, id: i + 1, model_kind: kind[String(r.model_version)], latency_ms: null, created_at: null }));
}

function journal(): Entry[] {
  try {
    return JSON.parse(sessionStorage.getItem(JOURNAL) ?? "[]") as Entry[];
  } catch {
    return [];
  }
}
function record(entry: Entry) {
  try {
    sessionStorage.setItem(JOURNAL, JSON.stringify([...journal(), entry]));
  } catch {
    // storage full: the change stays for this page only
  }
}

interface State {
  api: PdmApi;
  meta: Meta;
  stream: StreamData | null;
  feed: Feed | null;
  ticks: number;
}

let ready: Promise<State> | null = null;
function emulator(): Promise<State> {
  ready ??= (async () => {
    const entries = journal();
    // Replaying the feed or a drift check reads the sensor readings.
    const readings = entries.some((e) => e.t !== "req" || e.path === "/api/drift/run");
    const [snapshot, meta, statics, stream, cycles] = await Promise.all([
      json<DemoSnapshot>("snapshot.json"),
      json<Meta>("meta.json"),
      json<Record<string, unknown>>("static.json"),
      entries.some((e) => e.t === "feed") ? json<StreamData>("stream.json") : null,
      readings ? json<Columns>("cycles.json") : null,
    ]);
    const api = new PdmApi(
      { ...snapshot, cycles: cycles ? rows(cycles) : undefined, predictions: predictions(snapshot.predictions, meta) },
      { registry: meta.registry, champion: { meta: meta.champion.meta }, challenger: { meta: meta.challenger.meta } },
      statics,
      { now: () => clock ?? Date.now() },
    );
    // Replayed ticks reuse the scores they recorded, so the models themselves are not needed here.
    const state: State = { api, meta, stream, feed: null, ticks: 0 };
    for (const entry of entries) {
      clock = entry.now;
      try {
        apply(state, entry);
      } catch {
        // a refused request changed nothing the first time either
      }
    }
    clock = null;
    return state;
  })();
  return ready;
}

let cycleFile: Promise<void> | null = null;
/** Fetch the seeded sensor readings, the first time a request needs them. */
function loadCycles(s: State): Promise<void> {
  if (s.api.cyclesLoaded) return Promise.resolve();
  cycleFile ??= json<Columns>("cycles.json").then((c) => s.api.attachCycles(rows(c)));
  cycleFile.catch(() => {
    cycleFile = null;
  });
  return cycleFile;
}

let modelFiles: Promise<void> | null = null;
/** Fetch the champion's trees and the challenger's weights, the first time a request needs them. */
function loadModels(s: State): Promise<void> {
  modelFiles ??= (async () => {
    const [text, bin] = await Promise.all([get("lgbm.txt").then((r) => r.text()), get("cnn.bin").then((r) => r.arrayBuffer())]);
    const all = new Float32Array(bin);
    const weights = Object.fromEntries(
      s.meta.challenger.tensors.map((t) => [t.name, { shape: t.shape, values: all.subarray(t.offset, t.offset + t.length) }]),
    );
    s.api.attachModels(text, weights);
  })();
  modelFiles.catch(() => {
    modelFiles = null;
  });
  return modelFiles;
}
/** Requests that run a model: an engine's "why this estimate" and stateless scoring. */
const NEEDS_MODELS = /^\/api\/(engines\/[^/]+|predict)$/;
/** Requests that read the sensor readings: an engine's history and the drift check. */
const NEEDS_CYCLES = /^\/api\/(engines\/[^/]+|drift\/run)$/;

function apply(s: State, e: Entry): void {
  if (e.t === "req") s.api.request(`demo:${e.persona}`, "POST", e.path, e.body);
  else if (e.t === "feed") {
    s.feed = new Feed(s.stream as StreamData, e.scenario, s.api.engineStates());
    s.ticks = 0;
  } else if (e.t === "tick") {
    s.api.memo = e.scores;
    tick(s);
  } else s.api.monitor();
}

/** One tick of the feed: the batch, then the teardown reports of engines whose data ran out. */
function tick(s: State): boolean {
  const next = s.feed?.next();
  if (!next) return false;
  s.api.request("telemetry", "POST", "/api/telemetry/cycles", next.body);
  for (const o of next.outcomes)
    s.api.request("telemetry", "POST", `/api/telemetry/engines/${o.engine_id}/outcome`, {
      removed_cycle: o.removed_cycle,
      failure_cycle: o.failure_cycle,
    });
  s.ticks++;
  return true;
}

export function resetDemo() {
  sessionStorage.removeItem(JOURNAL);
  sessionStorage.removeItem(RUNNING);
}

export async function demoRequest(token: string | null, method: string, path: string, body: unknown): Promise<unknown> {
  const s = await emulator();
  const { api } = s;
  const route = new URL(path, "http://api").pathname;
  if (NEEDS_CYCLES.test(route)) await loadCycles(s);
  if (NEEDS_MODELS.test(route)) await loadModels(s);
  const persona = token?.startsWith("demo:") ? token.slice(5) : null;
  if (method !== "POST" || !persona) return api.request(token, method, path, body);
  const entry: Entry = { t: "req", persona, path, body, now: Date.now() };
  clock = entry.now;
  try {
    return api.request(token, method, path, body);
  } finally {
    clock = null;
    record(entry);
  }
}

// --------------------------------------------------------------------------- the feed, driven by the demo bar
export interface FeedStatus {
  running: boolean;
  scenario: Scenario | null;
  ticks: number;
  streaming: number;
  biased: number;
}

/** The scenario left running when the page was last open (the feed carries on across pages). */
export function runningScenario(): Scenario | null {
  return (sessionStorage.getItem(RUNNING) as Scenario | null) ?? null;
}

export async function feedStatus(): Promise<FeedStatus> {
  const s = await emulator();
  const scenario = runningScenario();
  return {
    running: scenario !== null && !!s.feed && !s.feed.done,
    scenario: s.feed?.scenario ?? null,
    ticks: s.ticks,
    streaming: s.feed?.remaining ?? 0,
    biased: s.feed?.biased.length ?? 0,
  };
}

/** Start streaming a scenario: the feed reads the fleet as it stands now, as the simulator does. */
export async function startFeed(scenario: Scenario): Promise<void> {
  const s = await emulator();
  s.stream ??= await json<StreamData>("stream.json");
  await Promise.all([loadCycles(s), loadModels(s)]);
  const entry: Entry = { t: "feed", scenario, now: Date.now() };
  clock = entry.now;
  apply(s, entry);
  clock = null;
  record(entry);
  sessionStorage.setItem(RUNNING, scenario);
}

export function stopFeed(): void {
  sessionStorage.removeItem(RUNNING);
}

/** Advance the running feed by one tick, with the drift monitor's check every so often. False when done. */
export async function step(): Promise<boolean> {
  const s = await emulator();
  if (!runningScenario() || !s.feed) return false;
  await Promise.all([loadCycles(s), loadModels(s)]);
  const now = Date.now();
  clock = now;
  try {
    if (!tick(s)) {
      stopFeed();
      return false;
    }
    record({ t: "tick", now, scores: s.api.lastScores });
    if (s.ticks % CHECK_EVERY === 0) {
      clock = now + 1;
      s.api.monitor();
      record({ t: "check", now: now + 1 });
    }
    return true;
  } finally {
    clock = null;
  }
}

export { HttpError };
