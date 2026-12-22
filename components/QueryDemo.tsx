"use client";
import { useEffect, useState } from "react";

type Source = "nyc" | "neon";
type Mode = Source | "compare";
type School = { borough: string; total_students: number };
type Single = {
  kind: "single";
  source: Source;
  status: number;
  ms: number;
  schools: number;
  students: number;
  boroughs: [string, number][];
};
type Compare = {
  kind: "compare";
  runs: { source: Source; ms: number; schools: number }[];
};
const names: Record<Source, string> = { nyc: "NYC Open Data", neon: "Neon" };
const modes: [Mode, string][] = [
  ["nyc", "NYC Open Data"],
  ["neon", "Neon"],
  ["compare", "Compare"],
];
const borough = (b: string) =>
  b === "STATEN IS" ? "Staten Island" : b.charAt(0) + b.slice(1).toLowerCase();

async function query(source: Source) {
  const start = performance.now();
  const response = await fetch(`/rollcall/api?source=${source}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error();
  const { rows } = (await response.json()) as { rows: School[] };
  if (!Array.isArray(rows)) throw Error();
  return {
    rows,
    status: response.status,
    ms: Math.round(performance.now() - start),
  };
}

export type RunEvent = { ok: boolean; ms: number; source: string; at: string };

/** Tells the live system panel what the last run measured. */
function announce(detail: RunEvent) {
  window.dispatchEvent(new CustomEvent<RunEvent>("rollcall:run", { detail }));
}
const now = () => new Date().toTimeString().slice(0, 8);

/** Counts up to a figure once, unless the reader prefers reduced motion. */
function Figure({ value, suffix = "" }: { value: number; suffix?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 750);
      setShown(Math.round(value * (1 - (1 - k) ** 3)));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      {shown.toLocaleString("en-US")}
      {suffix}
    </>
  );
}

export function QueryDemo() {
  const [mode, setMode] = useState<Mode>("nyc");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Single | Compare | null>(null);
  const [failed, setFailed] = useState(false);
  async function run() {
    setBusy(true);
    setResult(null);
    setFailed(false);
    try {
      if (mode === "compare") {
        const runs = [];
        for (const source of ["nyc", "neon"] as const) {
          const r = await query(source);
          runs.push({ source, ms: r.ms, schools: r.rows.length });
        }
        setResult({ kind: "compare", runs });
        announce({
          ok: true,
          ms: runs[0].ms,
          source: names[runs[0].source],
          at: now(),
        });
      } else {
        const { rows, status, ms } = await query(mode);
        const counts = new Map<string, number>();
        for (const r of rows)
          if (r.borough !== "UNREPORTED")
            counts.set(r.borough, (counts.get(r.borough) ?? 0) + 1);
        setResult({
          kind: "single",
          source: mode,
          status,
          ms,
          schools: rows.length,
          students: rows.reduce((n, r) => n + (r.total_students || 0), 0),
          boroughs: [...counts].sort((a, b) => b[1] - a[1]),
        });
        announce({ ok: true, ms, source: names[mode], at: now() });
      }
    } catch {
      setFailed(true);
      announce({ ok: false, ms: 0, source: "", at: now() });
    } finally {
      setBusy(false);
    }
  }
  const single = result?.kind === "single" ? result : null;
  const compare = result?.kind === "compare" ? result : null;
  const slowest = compare ? Math.max(...compare.runs.map((r) => r.ms)) : 1;
  const fastest = compare ? Math.min(...compare.runs.map((r) => r.ms)) : 0;
  const most = single ? Math.max(...single.boroughs.map((b) => b[1])) : 1;
  return (
    <section
      className="console"
      aria-label="Try RollCall’s school directory API"
    >
      <div className="tabs">
        <strong>
          <span className="lights" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <b>TS</b> rollcall.ts
        </strong>
        <span className={busy ? "live busy" : "live"}>
          <i aria-hidden="true" />
          {busy ? "Running" : "Live API"}
        </span>
      </div>
      <fieldset className="sources" aria-label="What to run">
        {modes.map(([id, label]) => (
          <button
            type="button"
            key={id}
            disabled={busy}
            aria-pressed={mode === id}
            onClick={() => {
              setMode(id);
              setResult(null);
              setFailed(false);
            }}
          >
            {label}
          </button>
        ))}
      </fieldset>
      <pre>
        {mode === "compare" ? (
          <code key="compare">
            <span className="comment">
              {"// Time one query on two backends"}
            </span>
            <span>
              <i>for</i> (<i>const</i> source <i>of</i> [<em>"nyc"</em>,{" "}
              <em>"neon"</em>]) {"{"}
            </span>
            <span>
              {"  "}
              <i>const</i> t = performance.<b>now</b>();
            </span>
            <span>
              {"  "}
              <i>await</i> <b>fetch</b>(
              <em>`/rollcall/api?source=${"{source}"}`</em>);
            </span>
            <span>
              {"  "}console.<b>log</b>(source, performance.<b>now</b>() - t);
            </span>
            <span>{"}"}</span>
          </code>
        ) : (
          <code key="single">
            <span className="comment">{"// Query the school directory"}</span>
            <span>
              <i>const</i> url = <em>"/rollcall/api?source={mode}"</em>
              {";"}
            </span>
            <span>
              <i>const</i> res = <i>await</i> <b>fetch</b>(url);
            </span>
            <span>
              <i>const</i> {"{ rows }"} = <i>await</i> res.<b>json</b>();
            </span>
            <span>
              console.<b>log</b>(rows.length);
            </span>
            <span className="comment result">
              {single
                ? `// → ${single.status} OK · ${single.schools} rows · ${single.ms} ms`
                : busy
                  ? "// waiting for the response…"
                  : " "}
            </span>
          </code>
        )}
      </pre>
      <div className="results" aria-live="polite">
        {busy ? (
          <div className="loading">
            <span />
            <span />
            <span />
            <p>
              {mode === "compare"
                ? "Querying NYC Open Data, then Neon…"
                : `GET /rollcall/api?source=${mode}`}
            </p>
          </div>
        ) : single ? (
          <>
            <dl className="stats">
              <div>
                <dt>Status</dt>
                <dd className="ok">{single.status} OK</dd>
              </div>
              <div>
                <dt>Schools</dt>
                <dd>
                  <Figure value={single.schools} />
                </dd>
              </div>
              <div>
                <dt>Round trip</dt>
                <dd>
                  <Figure value={single.ms} suffix=" ms" />
                </dd>
              </div>
              <div>
                <dt>Students</dt>
                <dd>
                  <Figure value={single.students} />
                </dd>
              </div>
            </dl>
            <ul
              className="bars"
              aria-label={`Schools by borough from ${names[single.source]}`}
            >
              {single.boroughs.map(([b, n], i) => (
                <li key={b} style={{ animationDelay: `${i * 70}ms` }}>
                  <span>{borough(b)}</span>
                  <i style={{ width: `${(n / most) * 100}%` }} />
                  <b>{n}</b>
                </li>
              ))}
            </ul>
          </>
        ) : compare ? (
          <ul className="bars race" aria-label="Round trip by backend">
            {compare.runs.map((r, i) => (
              <li key={r.source} style={{ animationDelay: `${i * 90}ms` }}>
                <span>{names[r.source]}</span>
                <i
                  className={r.ms === fastest ? "win" : undefined}
                  style={{ width: `${(r.ms / slowest) * 100}%` }}
                />
                <b>
                  {r.ms} ms{r.ms === fastest && <small> fastest</small>}
                </b>
              </li>
            ))}
            <li className="note">
              Same {compare.runs[0].schools}-row query, timed in your browser.
            </li>
          </ul>
        ) : (
          <p className="idle">
            {failed ? (
              "Request failed. Try again."
            ) : (
              <>
                <span aria-hidden="true">$</span> Press Run to call the live API
                <span className="caret" aria-hidden="true" />
              </>
            )}
          </p>
        )}
      </div>
      <div className="run">
        <small>
          {mode === "compare"
            ? "Two requests, one after the other"
            : `Source · ${names[mode]}`}
        </small>
        <button type="button" disabled={busy} onClick={run}>
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 4v16l13-8Z" fill="currentColor" />
          </svg>
          {busy ? "Running" : "Run"}
        </button>
      </div>
    </section>
  );
}
