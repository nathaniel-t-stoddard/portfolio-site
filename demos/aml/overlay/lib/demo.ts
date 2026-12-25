// Demo mode for the portfolio: the platform's API runs in the browser (lib/emulator, a port of its
// Python Ontology emulator checked against recorded traffic), over a snapshot of the seeded data.
// Object types load the first time a request reaches them, and transactions load in shards by
// customer, so a page fetches only what it reads. Actions change that copy only. Each one is kept
// in sessionStorage and replayed on the next page load, so changes last until the tab closes;
// "Reset data" in the demo bar clears them.
import { AmlApi, HttpError, MissingType, type ShardIndex, type Spec } from "./emulator/emulator.ts";

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;
const JOURNAL = "aml-demo.actions";

interface Entry {
  persona: string;
  path: string;
  body: unknown;
  now: number;
  hexes: string[];
}

/** The Action being applied (its clock and ids), live or replayed from the journal. */
let current: { entry: Entry; replay: boolean; used: number } | null = null;

async function json<T>(name: string): Promise<T> {
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new HttpError(503, { message: `Demo data missing: ${name}` });
  return (await res.json()) as T;
}

const hex = (n: number) => {
  if (current?.replay) return current.entry.hexes[current.used++] ?? "0".repeat(n);
  const h = Array.from(crypto.getRandomValues(new Uint8Array(Math.ceil(n / 2))), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, n);
  if (current) {
    current.entry.hexes[current.used++] = h;
  }
  return h;
};

function journal(): Entry[] {
  try {
    return JSON.parse(sessionStorage.getItem(JOURNAL) ?? "[]") as Entry[];
  } catch {
    return [];
  }
}

type Snap = ConstructorParameters<typeof AmlApi>[1][string];
const loading = new Map<string, Promise<void>>();
function once(key: string, f: () => Promise<void>): Promise<void> {
  let p = loading.get(key);
  if (!p) {
    p = f().catch((e) => {
      loading.delete(key);
      throw e;
    });
    loading.set(key, p);
  }
  return p;
}
function load(api: AmlApi, e: MissingType): Promise<unknown> {
  const t = e.type;
  if (e.shards === "index")
    return once(`${t}:index`, async () => api.store.setShardIndex(t, await json<ShardIndex>(`objects/${t}/index.json`)));
  if (e.shards)
    return Promise.all(
      e.shards.map((s) => once(`${t}:${s}`, async () => api.store.addShard(t, s, await json<Snap>(`objects/${t}/${s}.json`)))),
    );
  return once(t, async () => api.store.addType(t, await json<Snap>(`objects/${t}.json`)));
}

/**
 * Requests retry once per type or shard they turn out to need. Nothing has changed when
 * MissingType is thrown (an Action's edits are rolled back), and a retried Action reuses the
 * clock and ids of its first attempt.
 */
async function run(api: AmlApi, persona: string | null, method: string, path: string, body: unknown) {
  for (;;) {
    if (current) current.used = 0;
    try {
      return await api.request(persona, method, path, body);
    } catch (e) {
      if (!(e instanceof MissingType)) throw e;
      await load(api, e);
    }
  }
}

let ready: Promise<AmlApi> | null = null;
function emulator(): Promise<AmlApi> {
  ready ??= (async () => {
    const [spec, statics] = await Promise.all([
      json<Spec>("spec.json"),
      json<ConstructorParameters<typeof AmlApi>[2]>("static.json"),
    ]);
    const api = new AmlApi(spec, {}, statics, {
      now: () => new Date(current?.entry.now ?? Date.now()),
      hex,
    });
    for (const entry of journal()) {
      current = { entry, replay: true, used: 0 };
      await run(api, entry.persona, "POST", entry.path, entry.body).catch(() => undefined);
    }
    current = null;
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
  if (!writes) return run(api, persona, method, path, body);
  const entry: Entry = { persona: persona ?? "", path, body, now: Date.now(), hexes: [] };
  current = { entry, replay: false, used: 0 };
  try {
    return await run(api, persona, method, path, body);
  } finally {
    current = null;
    sessionStorage.setItem(JOURNAL, JSON.stringify([...journal(), entry]));
  }
}

export { HttpError };
