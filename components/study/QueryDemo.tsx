"use client";
import { useState } from "react";
import { Squares } from "@/components/Squares";
import type { Drawing } from "@/lib/squares";

type Source = "nyc" | "neon";
type Mode = Source | "compare";
type School = { borough: string; total_students: number };
type Answer = { line: string; drawing: Drawing };

const names: Record<Source, string> = { nyc: "NYC Open Data", neon: "Neon" };
const modes: [Mode, string][] = [
  ["nyc", "NYC Open Data"],
  ["neon", "Neon"],
  ["compare", "Compare the two"],
];
const borough = (b: string) =>
  b === "STATEN IS" ? "Staten Island" : b.charAt(0) + b.slice(1).toLowerCase();
const count = (n: number) => n.toLocaleString("en-US");

async function get(source: Source) {
  const url = `/rollcall/api?source=${source}`;
  const ask = () =>
    fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20000) });
  try {
    const first = await ask();
    if (first.ok) return first;
  } catch {}
  // One retry after a short pause: a cold gateway sometimes refuses the first connection.
  await new Promise((r) => setTimeout(r, 800));
  return ask();
}

async function query(source: Source) {
  const start = performance.now();
  const response = await get(source);
  if (!response.ok) throw Error();
  const { rows } = (await response.json()) as { rows: School[] };
  if (!Array.isArray(rows)) throw Error();
  return {
    rows,
    status: response.status,
    ms: Math.round(performance.now() - start),
  };
}

/** One source: every school a square, stacked by borough. */
async function schools(source: Source): Promise<Answer> {
  const { rows, status, ms } = await query(source);
  const counts = new Map<string, number>();
  for (const r of rows)
    if (r.borough !== "UNREPORTED")
      counts.set(r.borough, (counts.get(r.borough) ?? 0) + 1);
  const boroughs = [...counts].sort((a, b) => b[1] - a[1]);
  const students = rows.reduce((n, r) => n + (r.total_students || 0), 0);
  return {
    line: `${status} OK from ${names[source]} in ${count(ms)} ms: ${count(rows.length)} schools and ${count(students)} students. One square is one school.`,
    drawing: {
      bars: boroughs.map(([b, n]) => ({ n, big: `${n}`, small: borough(b) })),
      note: "",
      alt: `Schools by borough: ${boroughs.map(([b, n]) => `${borough(b)} ${n}`).join(", ")}.`,
    },
  };
}

/** Both sources, one after the other: every ten milliseconds a square. */
async function race(): Promise<Answer> {
  const runs = [];
  for (const source of ["nyc", "neon"] as const)
    runs.push({ source, ...(await query(source)) });
  const fastest = Math.min(...runs.map((r) => r.ms));
  return {
    line: `The same ${count(runs[0].rows.length)}-row query, timed in your browser. One square is 10 milliseconds.`,
    drawing: {
      bars: runs.map((r) => ({
        n: Math.max(0.5, r.ms / 10),
        big: `${count(r.ms)} ms`,
        small: names[r.source],
        them: r.ms !== fastest,
      })),
      note: "",
      alt: runs.map((r) => `${names[r.source]} took ${r.ms} ms`).join(", "),
    },
  };
}

const code = (mode: Mode) =>
  mode === "compare"
    ? `for (const source of ["nyc", "neon"]) {
  const t = performance.now();
  await fetch(\`/rollcall/api?source=\${source}\`);
  console.log(source, performance.now() - t);
}`
    : `const url = "/rollcall/api?source=${mode}";
const res = await fetch(url);
const { rows } = await res.json();
console.log(rows.length);`;

/** RollCall's school directory, asked live through its deployed gateway. */
export function QueryDemo() {
  const [mode, setMode] = useState<Mode>("nyc");
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const [answer, setAnswer] = useState<Answer | null>(null);
  async function run() {
    if (state === "busy") return;
    setState("busy");
    setAnswer(null);
    try {
      setAnswer(await (mode === "compare" ? race() : schools(mode)));
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  return (
    <section id="live" className="band query" aria-labelledby="live-title">
      <div>
        <h2 id="live-title">Try it on live data</h2>
        <p>
          Separate from the made-up enrollment records, RollCall reads a public
          dataset, the 2017 New York City high school directory, through two
          different paths. Run it here: the request goes to the same deployed
          gateway.
        </p>
        <fieldset>
          <legend className="sr-only">Where to ask</legend>
          {modes.map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={mode === id}
              aria-disabled={state === "busy"}
              onClick={() => {
                if (state === "busy") return;
                setMode(id);
                setAnswer(null);
                setState("idle");
              }}
            >
              {label}
            </button>
          ))}
        </fieldset>
        <pre>
          <code>{code(mode)}</code>
        </pre>
        <button
          type="button"
          className="btn"
          aria-disabled={state === "busy"}
          onClick={run}
        >
          {state === "busy" ? "Asking" : "Run it"}
        </button>
        <p className="query-fine">
          NYC Open Data is read live through FastAPI with a five-minute cache.
          Neon is queried with a dedicated read-only role. The app also offers a
          Supabase path through its JavaScript SDK with a read-only row policy.
          A provider failure is shown as a failure; another source is never
          substituted.
        </p>
      </div>
      <div className="query-answer">
        <p aria-live="polite">
          {answer?.line ??
            (state === "busy"
              ? mode === "compare"
                ? "Asking NYC Open Data, then Neon."
                : `Asking ${names[mode]}.`
              : state === "failed"
                ? "The request failed, and nothing was put in its place. Try again."
                : "Every school in the answer becomes a square.")}
        </p>
        {answer ? (
          <Squares
            key={answer.line}
            bars={answer.drawing.bars}
            alt={answer.drawing.alt}
          />
        ) : (
          <div
            className={state === "busy" ? "query-empty is-busy" : "query-empty"}
            aria-hidden="true"
          />
        )}
      </div>
    </section>
  );
}
