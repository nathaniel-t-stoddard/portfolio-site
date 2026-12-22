"use client";
import { useEffect, useState } from "react";
import type { RunEvent } from "./QueryDemo";

/** The system log's API line. Empty until the visitor presses Run in the console. */
export function LiveLine() {
  const [run, setRun] = useState<RunEvent | null>(null);
  useEffect(() => {
    const listen = (e: Event) => setRun((e as CustomEvent<RunEvent>).detail);
    window.addEventListener("rollcall:run", listen);
    return () => window.removeEventListener("rollcall:run", listen);
  }, []);
  return (
    <li aria-live="polite">
      {run ? (
        <>
          <time>{run.at}</time>
          <span>
            {run.ok ? (
              <>
                RollCall API reachable: {run.source} answered in{" "}
                <b>{run.ms} ms</b>
              </>
            ) : (
              <span className="log-bad">
                RollCall API did not answer. Try Run again.
              </span>
            )}
          </span>
        </>
      ) : (
        <>
          <time className="log-empty">--:--:--</time>
          <span className="log-empty">
            RollCall API: not run yet. Press Run in the console.
          </span>
        </>
      )}
    </li>
  );
}
