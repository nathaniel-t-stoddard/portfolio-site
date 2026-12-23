"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  type Featured,
  forecastRepo,
  gain,
  load,
  nyTime,
  type Summary,
} from "@/lib/forecast";
import { Figure, Panel, SectionHead } from "./ui";

type State =
  | { kind: "idle" }
  | { kind: "ready"; data: Summary }
  | { kind: "failed" };

/**
 * The live model on the home page. Loads the published summary only when it scrolls near
 * the viewport, so it costs nothing on first paint.
 */
export function LiveForecast() {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const control = new AbortController();
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        load<Summary>("summary.json", control.signal)
          .then((data) => setState({ kind: "ready", data }))
          .catch((e: unknown) => {
            if (!control.signal.aborted) setState({ kind: "failed" });
            return e;
          });
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      control.abort();
    };
  }, []);

  return (
    <section ref={ref} className="forecast" aria-labelledby="forecast-title">
      <SectionHead
        id="forecast-title"
        label="Live model"
        link={{ href: "/forecast", label: "Open the forecast" }}
      />
      <Panel variant="split" className="forecast-panel">
        <div className="forecast-intro">
          <p className="key-label">
            <span aria-hidden="true">&gt; </span>Citi Bike, New York
          </p>
          <h3>
            Bikes at every station, 30 and 60 minutes ahead, scored against what
            happened.
          </h3>
          {state.kind === "ready" ? (
            <Scores data={state.data} />
          ) : state.kind === "failed" ? (
            <p className="forecast-note">
              The live data didn’t load. The job and its history are on{" "}
              <a href={forecastRepo}>GitHub</a>.
            </p>
          ) : (
            <p className="forecast-note" aria-busy="true">
              Loading the latest forecast…
            </p>
          )}
        </div>
        <div>
          <p className="key-label">
            <span aria-hidden="true">&gt; </span>Biggest moves in the next hour
          </p>
          {state.kind === "ready" ? (
            <ul className="movers">
              {state.data.featured.map((s) => (
                <Mover key={s.id} s={s} at={state.data.feed_at} />
              ))}
            </ul>
          ) : (
            <ul className="movers" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <li key={i} className="mover-skeleton" />
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </section>
  );
}

function Scores({ data }: { data: Summary }) {
  const s = data.score.day["60"];
  const updated = (
    <p className="forecast-meta">
      Updated {nyTime(data.feed_at)} New York time ·{" "}
      {data.stations.toLocaleString("en-US")} stations ·{" "}
      <Link href="/forecast">method and full scoreboard</Link>
    </p>
  );
  if (!s) {
    return (
      <>
        <p className="forecast-note">
          Live scoring starts an hour after the first forecast. Offline, on two
          weeks it never saw, the model’s 60-minute error was 8.8% lower than
          “no change” at busy stations.
        </p>
        {updated}
      </>
    );
  }
  const g = gain(s);
  return (
    <>
      <div className="forecast-figures">
        <Figure
          value={`${s.model.toFixed(2)} bikes`}
          label={`average 60-minute error, last 24 h (no change: ${s.no_change.toFixed(2)})`}
        />
        <Figure
          value={`${Math.abs(g).toFixed(1)}% ${g >= 0 ? "better" : "worse"}`}
          label={`than assuming nothing changes, over ${s.n.toLocaleString("en-US")} forecasts`}
        />
      </div>
      {updated}
    </>
  );
}

function Mover({ s, at }: { s: Featured; at: string }) {
  const room = s.bikes + s.docks || 1;
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / room) * 100))}%`;
  const later = nyTime(new Date(Date.parse(at) + 3_600_000).toISOString());
  const up = s.p60 >= s.bikes;
  return (
    <li className="mover">
      <span className="mover-name">{s.name}</span>
      <span className="mover-figures">
        {s.bikes} now <span aria-hidden="true">→</span>
        <span className="sr-only">, about</span>{" "}
        <b className={up ? "up" : "down"}>{Math.round(s.p60)}</b> by {later}
        <span className="mover-range">
          {" "}
          (likely {Math.round(s.p60_lo)}–{Math.round(s.p60_hi)})
        </span>
      </span>
      <span className="mover-bar" aria-hidden="true">
        <span
          className="mover-range-bar"
          style={{
            left: pct(s.p60_lo),
            width: `calc(${pct(s.p60_hi)} - ${pct(s.p60_lo)})`,
          }}
        />
        <span className="mover-now" style={{ left: pct(s.bikes) }} />
        <span
          className={`mover-next ${up ? "up" : "down"}`}
          style={{ left: pct(s.p60) }}
        />
      </span>
    </li>
  );
}
