// Demo mode for the portfolio: every API call is answered from responses recorded against the
// real platform (demos/secure-rag/record.py), so the app runs as static files with no backend.
// A persona's token is "demo:<username>"; each persona has an index of its recorded responses,
// and the bodies are shared blobs.
import { ApiError, getToken } from "./api";
import type { ChatEvent } from "./types";

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;
type Index = Record<string, [number, string]>;
const indexes = new Map<string, Promise<Index>>();

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new ApiError(res.status, `Demo data missing: ${url}`, null);
  return (await res.json()) as T;
}

function index(persona: string): Promise<Index> {
  let p = indexes.get(persona);
  if (!p) {
    p = json<Index>(`${BASE}/${persona}.json`);
    indexes.set(persona, p);
  }
  return p;
}

function key(path: string): string {
  return path
    .replace(/^\/api\/v1\//, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function personaOf(token: string | null | undefined): string {
  return token?.startsWith("demo:") ? token.slice(5) : "engineer";
}

async function recorded<T>(persona: string, name: string): Promise<T> {
  const entry = (await index(persona))[name];
  if (!entry) throw new ApiError(404, "Not part of this recorded demo", null);
  const [status, blob] = entry;
  const body = await json<unknown>(`${BASE}/blobs/${blob}.json`);
  if (status >= 400) {
    const detail = (body as { detail?: string } | null)?.detail;
    throw new ApiError(status, typeof detail === "string" ? detail : `Request failed (${status})`, body);
  }
  return body as T;
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal; token?: string | null } = {},
): Promise<T> {
  if (path === "/api/v1/auth/demo-login") {
    const { username } = init.body as { username: string };
    return recorded<T>(username, "auth_demo_login");
  }
  if (path === "/api/v1/auth/personas") return recorded<T>("_", "auth_personas");
  const method = init.method ?? (init.body === undefined && !init.form ? "GET" : "POST");
  if (method !== "GET")
    throw new ApiError(
      403,
      "Uploads are turned off in this recorded demo. Run the platform locally to ingest your own files.",
      null,
    );
  const token = init.token === undefined ? getToken() : init.token;
  return recorded<T>(personaOf(token), key(path));
}

async function qkey(question: string): Promise<string> {
  const bytes = new TextEncoder().encode(question.trim().toLowerCase());
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

async function streamText(index: number, text: string, onEvent: (e: ChatEvent) => void, signal?: AbortSignal) {
  const words = text.split(/(?<=\s)/);
  for (let i = 0; i < words.length; i += 3) {
    await sleep(16, signal);
    onEvent({ event: "text", data: { index, text: words.slice(i, i + 3).join("") } });
  }
}

/** Replays a recorded answer stream, paced like the real one: sources first, then the text. */
export async function streamChat(
  question: string,
  onEvent: (e: ChatEvent) => void,
  opts: { token?: string | null; signal?: AbortSignal } = {},
): Promise<void> {
  const token = opts.token === undefined ? getToken() : opts.token;
  let events: ChatEvent[];
  try {
    events = await recorded<ChatEvent[]>(personaOf(token), `chat_${await qkey(question)}`);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) throw e;
    await sleep(250, opts.signal);
    onEvent({
      event: "error",
      data: {
        message:
          "This demo replays answers recorded from the real platform, so it knows only the suggested questions. Pick one, or run the platform locally to ask anything.",
      },
    } as ChatEvent);
    return;
  }
  const streamed = events.some((e) => e.event === "text");
  for (const e of events) {
    if (e.event === "retrieval") await sleep(380, opts.signal);
    if (e.event === "text") await streamText(e.data.index, e.data.text, onEvent, opts.signal);
    else {
      // Replay-mode answers arrive whole in the final event; stream their text first.
      if (e.event === "final" && !streamed)
        for (const [i, b] of e.data.blocks.entries()) await streamText(i, b.text, onEvent, opts.signal);
      onEvent(e);
    }
  }
}
