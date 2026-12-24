// Demo mode for the portfolio: the platform's API runs in the browser (lib/emulator, a port of its
// Python Ontology emulator checked against recorded traffic), over a snapshot of the seeded data.
// Object types load the first time a request reaches them, so a page fetches only what it reads.
// Actions change that copy only. Each one is kept in sessionStorage and replayed on the next page
// load, so changes last until the tab closes; "Reset data" in the demo bar clears them.
import { FleetApi, HttpError, type HighsSolution, MissingType, type Spec } from "./emulator/emulator.ts";

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;
const JOURNAL = "fleet-demo.actions";

interface Entry {
  persona: string;
  path: string;
  body: unknown;
  now: number;
  hexes: string[];
}

let replaying: Entry | null = null;
let current: Entry | null = null;

async function json<T>(name: string): Promise<T> {
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new HttpError(503, { message: `Demo data missing: ${name}` });
  return (await res.json()) as T;
}

type Highs = { solve: (lp: string, options: Record<string, unknown>) => HighsSolution };
let highs: Promise<Highs> | null = null;
function loadHighs(): Promise<Highs> {
  highs ??= new Promise<Highs>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `${BASE}/highs.js`;
    s.onload = () => {
      const w = window as unknown as { Module?: (o: object) => Promise<Highs> };
      const factory = w.Module; // a `var` global: it stays, harmlessly
      if (!factory) return reject(new Error("HiGHS did not load"));
      factory({ locateFile: (f: string) => `${BASE}/${f}` }).then(resolve, reject);
    };
    s.onerror = () => reject(new Error("HiGHS did not load"));
    document.head.append(s);
  });
  return highs;
}

const hex6 = () => {
  if (replaying) return replaying.hexes.shift() ?? "000000";
  const h = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("");
  current?.hexes.push(h);
  return h;
};

function journal(): Entry[] {
  try {
    return JSON.parse(sessionStorage.getItem(JOURNAL) ?? "[]") as Entry[];
  } catch {
    return [];
  }
}

type Snap = ConstructorParameters<typeof FleetApi>[1][string];
const loading = new Map<string, Promise<void>>();
function load(api: FleetApi, type: string): Promise<void> {
  let p = loading.get(type);
  if (!p) {
    p = json<Snap>(`objects/${type}.json`).then((snap) => api.store.addType(type, snap));
    loading.set(type, p);
  }
  return p;
}
const loadAll = (api: FleetApi) => Promise.all(api.spec.objectTypes.map((t) => load(api, t.apiName)));

/** Reads retry once per type they turn out to need; nothing has changed when MissingType is thrown. */
async function read(api: FleetApi, persona: string | null, method: string, path: string, body: unknown) {
  for (;;) {
    try {
      return await api.request(persona, method, path, body);
    } catch (e) {
      if (!(e instanceof MissingType)) throw e;
      await load(api, e.type);
    }
  }
}

let ready: Promise<FleetApi> | null = null;
function emulator(): Promise<FleetApi> {
  ready ??= (async () => {
    const [spec, statics] = await Promise.all([
      json<Spec>("spec.json"),
      json<ConstructorParameters<typeof FleetApi>[2]>("static.json"),
    ]);
    let recorded: Promise<Record<string, never>> | null = null;
    const plans = () => (recorded ??= json<Record<string, never>>("plans.json"));
    const api = new FleetApi(spec, {}, statics, plans, {
      now: () => new Date(replaying?.now ?? current?.now ?? Date.now()),
      hex6,
      solve: async (lp, options) => (await loadHighs()).solve(lp, options),
    });
    const saved = journal();
    if (saved.length) await loadAll(api);
    for (const entry of saved) {
      replaying = { ...entry, hexes: [...entry.hexes] };
      await api.request(entry.persona, "POST", entry.path, entry.body).catch(() => undefined);
    }
    replaying = null;
    return api;
  })();
  return ready;
}

export function resetDemo() {
  sessionStorage.removeItem(JOURNAL);
}

export async function demoRequest(token: string | null, method: string, path: string, body: unknown): Promise<unknown> {
  const api = await emulator();
  const persona = token?.startsWith("demo:") ? token.slice(5) : null;
  const opts = (body as { options?: { mode?: string } } | undefined)?.options;
  const writes = method === "POST" && /\/actions\/[^/]+\/apply$/.test(path) && opts?.mode !== "VALIDATE_ONLY";
  if (!writes) return read(api, persona, method, path, body);
  await loadAll(api); // Actions read and write across types, and must see all of them
  current = { persona: persona ?? "", path, body, now: Date.now(), hexes: [] };
  const entry = current;
  try {
    return await api.request(persona, method, path, body);
  } finally {
    current = null;
    sessionStorage.setItem(JOURNAL, JSON.stringify([...journal(), entry]));
  }
}

export { HttpError };
