"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { type FeedStatus, feedStatus, resetDemo, runningScenario, startFeed, step, stopFeed, TICK_SECONDS } from "@/lib/demo";
import type { Scenario } from "@/lib/emulator/feed";

const DATA = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;
const SCENARIOS: { value: Scenario; label: string }[] = [
  { value: "none", label: "Fleet as recorded" },
  { value: "sensor_bias", label: "Sensor fault on 30% of engines" },
  { value: "new_conditions", label: "New routes (unseen conditions)" },
];

/**
 * Shown only in the portfolio's demo build: says what this is, drives the telemetry feed and the drift
 * monitor (separate processes on the server), links back, and resets the data.
 */
export function DemoBar() {
  const client = useQueryClient();
  const [scenario, setScenario] = useState<Scenario>("none");
  const [status, setStatus] = useState<FeedStatus | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const resume = runningScenario();
    if (resume) setScenario(resume);
    let alive = true;
    const loop = async () => {
      if (!alive) return;
      if (runningScenario()) {
        await step();
        // the pages poll every 10-30 s; refresh them as the data moves
        client.invalidateQueries();
      }
      setStatus(await feedStatus());
      timer.current = window.setTimeout(loop, TICK_SECONDS * 1000);
    };
    void feedStatus().then((s) => alive && setStatus(s));
    timer.current = window.setTimeout(loop, TICK_SECONDS * 1000);
    return () => {
      alive = false;
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [client]);

  const running = status?.running ?? false;
  return (
    <>
      {["snapshot.json", "meta.json"].map((f) => (
        <link key={f} rel="preload" as="fetch" crossOrigin="anonymous" href={`${DATA}/${f}`} />
      ))}
      <aside aria-label="About this demo" className="border-rule border-b bg-panel text-[13px] text-muted">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-8 py-2.5">
          <p>
            <strong className="font-semibold text-text">Demo.</strong> The API, both models and the drift monitor run in
            your browser on the seeded fleet, and changes last until you close the tab. Retraining requests are queued but
            not run: training needs the platform&apos;s pipeline.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="flex items-center gap-2">
              <span>Telemetry feed</span>
              <select
                className="field w-64 max-w-full"
                value={scenario}
                disabled={running}
                onChange={(e) => setScenario(e.target.value as Scenario)}
              >
                {SCENARIOS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="rounded-md border border-rule px-3 py-1 font-semibold text-text hover:bg-panel-2"
              onClick={async () => {
                if (running) stopFeed();
                else await startFeed(scenario);
                setStatus(await feedStatus());
              }}
            >
              {running ? "Stop feed" : "Start feed"}
            </button>
            <span className="num" aria-live="polite">
              {status && status.ticks > 0
                ? `${running ? "Streaming" : "Stopped"}: ${status.ticks} ${status.ticks === 1 ? "cycle" : "cycles"} per engine sent, ${status.streaming} engines with data left${status.biased ? `, ${status.biased} with a biased sensor` : ""}`
                : "One cycle per engine every 1.5 s; the drift monitor checks every 20."}
            </span>
            <span className="ml-auto flex gap-4">
              <button
                type="button"
                className="underline underline-offset-2 hover:text-text"
                onClick={() => {
                  resetDemo();
                  window.location.reload();
                }}
              >
                Reset data
              </button>
              <a className="underline underline-offset-2 hover:text-text" href="/work/mlops-predictive-maintenance">
                ← Case study
              </a>
              <a
                className="underline underline-offset-2 hover:text-text"
                href="https://github.com/nathaniel-t-stoddard/mlops-predictive-maintenance"
              >
                Source ↗
              </a>
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
