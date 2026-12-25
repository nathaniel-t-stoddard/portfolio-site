// Demo mode for the portfolio: the procure-to-pay API and its worker run in the browser
// (lib/emulator, a port of the Python service checked against recorded traffic), over a snapshot of
// the seeded database and mock ERP. Decisions change that copy only. Each one is kept in
// sessionStorage and replayed on the next page load, so changes last until the tab closes;
// "Reset data" in the demo bar clears them.
import { HttpError, P2pApi, type Snapshot, type Statics } from "./emulator/api.ts";

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;
const JOURNAL = "p2p-demo.actions";

interface Entry {
  persona: string;
  path: string;
  body: unknown;
  key?: string;
  now: number;
}

/** The clock of the request being applied, live or replayed from the journal. */
let clock: number | null = null;

async function json<T>(name: string): Promise<T> {
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new HttpError(503, { detail: `Demo data missing: ${name}` });
  return (await res.json()) as T;
}

function journal(): Entry[] {
  try {
    return JSON.parse(sessionStorage.getItem(JOURNAL) ?? "[]") as Entry[];
  } catch {
    return [];
  }
}

let ready: Promise<P2pApi> | null = null;
function emulator(): Promise<P2pApi> {
  ready ??= (async () => {
    const [snapshot, statics] = await Promise.all([json<Snapshot>("snapshot.json"), json<Statics>("static.json")]);
    const api = new P2pApi(snapshot, statics, { now: () => clock ?? Date.now() });
    for (const entry of journal()) {
      clock = entry.now;
      try {
        api.request(`demo:${entry.persona}`, "POST", entry.path, entry.body, entry.key);
      } catch {
        // a refused request changed nothing the first time either
      }
    }
    clock = null;
    return api;
  })();
  return ready;
}

export function resetDemo() {
  sessionStorage.removeItem(JOURNAL);
}

export async function demoRequest(
  token: string | null,
  method: string,
  path: string,
  body: unknown,
  key?: string,
): Promise<unknown> {
  const api = await emulator();
  const persona = token?.startsWith("demo:") ? token.slice(5) : null;
  if (method !== "POST" || !persona) return api.request(token, method, path, body, key);
  const entry: Entry = { persona, path, body, key, now: Date.now() };
  clock = entry.now;
  try {
    return api.request(token, method, path, body, key);
  } finally {
    clock = null;
    sessionStorage.setItem(JOURNAL, JSON.stringify([...journal(), entry]));
  }
}

/** The invoice's PDF, served as a static file (the API serves it from Postgres). */
export async function demoDocument(path: string): Promise<string> {
  const api = await emulator();
  const id = decodeURIComponent(/\/api\/invoices\/([^/]+)\/document$/.exec(path)?.[1] ?? "");
  const inv = api.db.invoices.find((r) => r.id === id);
  const doc = inv && api.db.documents.find((d) => d.id === inv.document_id);
  if (!doc) throw new HttpError(404, { detail: "No such invoice" });
  return `${BASE}/pdf/${doc.filename}`;
}

export { HttpError };
