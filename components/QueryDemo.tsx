"use client";
import { useState } from "react";
export function QueryDemo() {
  const [source, setSource] = useState("nyc");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  async function run() {
    setBusy(true);
    setResult("");
    try {
      const start = performance.now();
      const response = await fetch(`/rollcall/api?source=${source}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw Error();
      const { rows } = await response.json();
      if (!Array.isArray(rows)) throw Error();
      setResult(
        `${response.status} OK · ${rows.length} schools · ${Math.round(performance.now() - start)} ms`,
      );
    } catch {
      setResult("Request failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="console"
      aria-label="Try RollCall’s school directory API"
    >
      <div className="tabs">
        <strong>
          <b>TS</b> rollcall.ts
        </strong>
        <fieldset className="sources" aria-label="Data source">
          {[
            ["nyc", "NYC Open Data"],
            ["neon", "Neon"],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              disabled={busy}
              aria-pressed={source === id}
              onClick={() => {
                setSource(id);
                setResult("");
              }}
            >
              {label}
            </button>
          ))}
        </fieldset>
      </div>
      <pre>
        <code>
          <span className="comment">{"// Query the school directory"}</span>
          <span>
            <i>const</i> url = <em>"/rollcall/api?source={source}"</em>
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
        </code>
      </pre>
      <div className="run">
        <output>
          {busy ? "Fetching schools…" : result || "Ready to query"}
        </output>
        <button type="button" disabled={busy} onClick={run}>
          ▷ Run
        </button>
      </div>
    </section>
  );
}
