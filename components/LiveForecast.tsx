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
import { Figure, Panel } from "./ui";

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
      <header className="section-head section-head-row">
        <div>
          <p className="kicker">Live machine learning</p>
          <h2 id="forecast-title">
            A model scored in public, every five minutes
          </h2>
          <p className="section-lead">
            Real Citi Bike data, not a simulation. The offline test covers busy
            stations by day and leaves out the trucks that rebalance bikes; the
            live score covers every station with rebalancing included, so it is
            harder and the model can trail the no-change baseline there. Both
            are shown.
          </p>
        </div>
        <Link className="btn btn-secondary btn-sm" href="/forecast">
          Open the live forecast
        </Link>
      </header>
      <Panel variant="split" className="forecast-panel">
        <div className="forecast-intro">
          <p className="key-label">Citi Bike, New York</p>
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
          <p className="key-label">Biggest moves in the next hour</p>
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

/** How old the feed is, so a stalled job reads as stale instead of current. */
export function Freshness({ at, ranAt }: { at: string; ranAt?: string }) {
  const minutes = Math.max(
    0,
    Math.round((Date.now() - Date.parse(at)) / 60_000),
  );
  const fresh = minutes <= 15;
  return (
    <p className={`freshness ${fresh ? "is-fresh" : "is-stale"}`}>
      <span className="dot" aria-hidden="true" />
      {fresh ? "Live" : "Stale"}: station feed read{" "}
      {minutes < 1 ? "under a minute" : `${minutes} min`} ago
      {ranAt && <> · last successful run {nyTime(ranAt)} New York time</>}
      {!fresh && <> · the scheduled job may be delayed</>}
    </p>
  );
}

function Scores({ data }: { data: Summary }) {
  const s = data.score.day["60"];
  const updated = (
    <>
      <Freshness at={data.feed_at} ranAt={data.updated_at} />
      <p className="forecast-meta">
        {data.stations.toLocaleString("en-US")} stations · offline holdout: 8.8%
        lower error than no change at 60 minutes, busy stations ·{" "}
        <Link href="/forecast">method and full scoreboard</Link>
      </p>
    </>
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
          label={`live average 60-minute error, last 24 h (no change: ${s.no_change.toFixed(2)})`}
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
