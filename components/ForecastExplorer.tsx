"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  forecastRepo,
  gain,
  type Live,
  load,
  nyTime,
  rows,
  type Score,
  type Station,
  type Summary,
} from "@/lib/forecast";
import { Freshness } from "./LiveForecast";
import { Panel } from "./ui";

type Data = { live: Live; summary: Summary; stations: Station[] };

/** The live forecast page: station map, search, one station's forecast, and the scoreboard. */
export function ForecastExplorer() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, pick] = useState<string>("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const control = new AbortController();
    Promise.all([
      load<Live>("live.json", control.signal),
      load<Summary>("summary.json", control.signal),
    ])
      .then(([live, summary]) => {
        const stations = rows(live);
        setData({ live, summary, stations });
        pick((p) => p || summary.featured[0]?.id || stations[0]?.id || "");
      })
      .catch(() => {
        if (!control.signal.aborted) setFailed(true);
      });
    return () => control.abort();
  }, []);

  const station = data?.stations.find((s) => s.id === picked);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!data || q.length < 2) return [];
    return data.stations
      .filter((s) => s.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [data, query]);

  if (failed)
    return (
      <Panel className="fx-message">
        <p>
          The live data didn’t load. The job, its data branch and its history
          are on <a href={forecastRepo}>GitHub</a>.
        </p>
      </Panel>
    );
  if (!data)
    return (
      <Panel className="fx-message" aria-busy="true">
        <p>Loading every station’s forecast…</p>
      </Panel>
    );

  return (
    <>
      <Freshness at={data.live.feed_at} ranAt={data.live.updated_at} />
      <div className="fx-grid">
        <Panel className="fx-map-panel">
          <div className="fx-map-head">
            <p className="key-label">Next hour, every station</p>
            <ul className="fx-legend" aria-label="Map key">
              <li>
                <i className="gain" aria-hidden="true" /> gaining bikes
              </li>
              <li>
                <i className="loss" aria-hidden="true" /> losing bikes
              </li>
              <li>
                <i className="flat" aria-hidden="true" /> about the same
              </li>
            </ul>
          </div>
          <StationMap stations={data.stations} picked={picked} onPick={pick} />
          <p className="fx-caption">
            {data.stations.length.toLocaleString("en-US")} stations at{" "}
            {nyTime(data.live.feed_at)} New York time. Dot size is the predicted
            change. Click a dot or search for a station.
          </p>
        </Panel>
        <div className="fx-side">
          <Panel>
            <label className="key-label" htmlFor="fx-search">
              Find a station
            </label>
            <input
              id="fx-search"
              className="fx-search"
              type="search"
              placeholder="e.g. 8 Ave & W 31 St"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {matches.length > 0 && (
              <ul className="fx-matches">
                {matches.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => {
                        pick(s.id);
                        setQuery("");
                      }}
                    >
                      {s.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {query.trim().length >= 2 && matches.length === 0 && (
              <p className="fx-empty">No station matches “{query}”.</p>
            )}
          </Panel>
          {station && <StationCard s={station} at={data.live.feed_at} />}
        </div>
      </div>
      <Scoreboard summary={data.summary} />
    </>
  );
}

function StationMap({
  stations,
  picked,
  onPick,
}: {
  stations: Station[];
  picked: string;
  onPick: (id: string) => void;
}) {
  const geo = useMemo(() => {
    const lats = stations.map((s) => s.lat);
    const lons = stations.map((s) => s.lon);
    const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
    const [minLon, maxLon] = [Math.min(...lons), Math.max(...lons)];
    const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const w = 460; // small viewBox, so dots and strokes keep a readable size when scaled
    const h = Math.round(((maxLat - minLat) / ((maxLon - minLon) * k)) * w);
    const pad = 10;
    return {
      w: w + pad * 2,
      h: h + pad * 2,
      x: (lon: number) => pad + ((lon - minLon) / (maxLon - minLon)) * w,
      y: (lat: number) => pad + ((maxLat - lat) / (maxLat - minLat)) * h,
    };
  }, [stations]);
  const sel = stations.find((s) => s.id === picked);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: clicking a dot is a mouse shortcut; the station search above is the keyboard path to the same data
    <svg
      className="fx-map"
      onClick={(e) => {
        const id = (e.target as Element).getAttribute("data-id");
        if (id) onPick(id);
      }}
      viewBox={`0 0 ${geo.w} ${geo.h}`}
      role="img"
      aria-label="Map of Citi Bike stations colored by predicted change in the next hour. Use the station search for the same data."
    >
      {stations.map((s) => {
        const d = s.p60 - s.bikes;
        const kind = d >= 1 ? "gain" : d <= -1 ? "loss" : "flat";
        const r = Math.min(7, 1.8 + Math.sqrt(Math.abs(d)) * 0.9);
        return (
          <circle
            key={s.id}
            className={`fx-dot ${kind}`}
            cx={geo.x(s.lon)}
            cy={geo.y(s.lat)}
            r={r}
            data-id={s.id}
          >
            <title>{`${s.name}: ${s.bikes} now, about ${Math.round(s.p60)} in an hour`}</title>
          </circle>
        );
      })}
      {sel && (
        <circle
          className="fx-picked"
          cx={geo.x(sel.lon)}
          cy={geo.y(sel.lat)}
          r={8}
        />
      )}
    </svg>
  );
}

function StationCard({ s, at }: { s: Station; at: string }) {
  const room = s.bikes + s.docks || 1;
  const t = (m: number) =>
    nyTime(new Date(Date.parse(at) + m * 60_000).toISOString());
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / room) * 100))}%`;
  const rowsFor = [
    { label: "Now", at: t(0), v: s.bikes, lo: s.bikes, hi: s.bikes },
    { label: "In 30 min", at: t(30), v: s.p30, lo: s.p30_lo, hi: s.p30_hi },
    { label: "In 60 min", at: t(60), v: s.p60, lo: s.p60_lo, hi: s.p60_hi },
  ];
  return (
    <Panel className="fx-card" aria-live="polite">
      <p className="key-label">Station</p>
      <h2>{s.name}</h2>
      <p className="fx-card-sub">
        {s.bikes} bikes and {s.docks} open docks now
      </p>
      <dl className="fx-steps">
        {rowsFor.map((r) => (
          <div key={r.label}>
            <dt>
              {r.label} <span>{r.at}</span>
            </dt>
            <dd>
              <b>{Math.round(r.v)}</b>
              {r.label !== "Now" && (
                <span className="fx-range">
                  likely {Math.round(r.lo)}–{Math.round(r.hi)}
                </span>
              )}
              <span className="fx-bar" aria-hidden="true">
                <span
                  className="fx-bar-range"
                  style={{
                    left: pct(r.lo),
                    width: `calc(${pct(r.hi)} - ${pct(r.lo)})`,
                  }}
                />
                <span className="fx-bar-mark" style={{ left: pct(r.v) }} />
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function Scoreboard({ summary }: { summary: Summary }) {
  const cells: { label: string; key: "day" | "week"; h: "30" | "60" }[] = [
    { label: "30 min, last 24 h", key: "day", h: "30" },
    { label: "60 min, last 24 h", key: "day", h: "60" },
    { label: "30 min, last 7 days", key: "week", h: "30" },
    { label: "60 min, last 7 days", key: "week", h: "60" },
  ];
  const any = cells.some((c) => summary.score[c.key][c.h]);
  return (
    <section className="fx-score" aria-labelledby="fx-score-title">
      <h2 id="fx-score-title">Live scoreboard</h2>
      <p className="fx-lead">
        Every forecast is checked against the count Citi Bike reports at its
        target time. The baseline is “no change”: the count when the forecast
        was made. Errors are average bikes off. Unlike the offline test (busy
        stations by day), this covers every station and includes the trucks that
        rebalance bikes, which the training data never saw, so the model can
        lose here. The planned fix is retraining on the live snapshots once two
        weeks are collected.
      </p>
      {any ? (
        <div className="study-table">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Forecast</th>
                <th scope="col">Model</th>
                <th scope="col">No change</th>
                <th scope="col">Difference</th>
                <th scope="col">Where the count moved</th>
                <th scope="col">In range</th>
              </tr>
            </thead>
            <tbody>
              {cells.map((c) => (
                <ScoreRow
                  key={c.label}
                  label={c.label}
                  s={summary.score[c.key][c.h]}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Panel className="fx-message">
          <p>
            Scoring starts an hour after the first forecast. Check back soon.
          </p>
        </Panel>
      )}
      {summary.score.hourly_60.length > 1 && (
        <HourlyChart data={summary.score.hourly_60} />
      )}
    </section>
  );
}

function ScoreRow({ label, s }: { label: string; s: Score }) {
  if (!s)
    return (
      <tr>
        <td>{label}</td>
        <td colSpan={5}>Not enough forecasts scored yet</td>
      </tr>
    );
  const g = gain(s);
  return (
    <tr>
      <td>{label}</td>
      <td>{s.model.toFixed(2)}</td>
      <td>{s.no_change.toFixed(2)}</td>
      <td>
        {Math.abs(g).toFixed(1)}% {g >= 0 ? "better" : "worse"}
      </td>
      <td>
        {s.moved_model !== null && s.moved_no_change !== null
          ? `${s.moved_model.toFixed(2)} vs ${s.moved_no_change.toFixed(2)} (${s.moved_n.toLocaleString("en-US")})`
          : "–"}
      </td>
      <td>{Math.round(s.in_range * 100)}%</td>
    </tr>
  );
}

/** Model vs "no change", 60-minute error by hour. Two lines, labelled at their ends. */
function HourlyChart({ data }: { data: Summary["score"]["hourly_60"] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at its rendered width, so axis text stays at its CSS size on any screen.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(1200);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setW(Math.max(280, Math.round(e.contentRect.width))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 600 ? 220 : 300;
  const m = { t: 16, r: 96, b: 30, l: 44 };
  const max =
    Math.max(...data.flatMap((d) => [d.model, d.no_change])) * 1.15 || 1;
  const x = (i: number) =>
    m.l + (i / Math.max(1, data.length - 1)) * (W - m.l - m.r);
  const y = (v: number) => m.t + (1 - v / max) * (H - m.t - m.b);
  const line = (k: "model" | "no_change") =>
    data
      .map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`)
      .join("");
  const ticks = [0, max / 2, max].map((v) => Math.round(v * 10) / 10);
  const last = data.length - 1;
  const h = hover ?? last;
  // End labels: keep at least 16 units apart, the lower line's label below.
  let yModel = y(data[last].model) + 4;
  let yBase = y(data[last].no_change) + 4;
  if (Math.abs(yModel - yBase) < 16) {
    const mid = (yModel + yBase) / 2;
    const modelBelow = data[last].model <= data[last].no_change;
    yModel = mid + (modelBelow ? 8 : -8);
    yBase = mid + (modelBelow ? -8 : 8);
  }
  return (
    <figure className="fx-chart">
      <figcaption className="key-label">
        60-minute error by hour, last 24 h
      </figcaption>
      <div ref={box}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Line chart of hourly 60-minute forecast error, model versus no change. The table below has the same figures."
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - box.left) / box.width) * W;
            const i = Math.round(((px - m.l) / (W - m.l - m.r)) * last);
            setHover(Math.max(0, Math.min(last, i)));
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                className="fx-grid-line"
                x1={m.l}
                x2={W - m.r}
                y1={y(t)}
                y2={y(t)}
              />
              <text
                className="fx-axis"
                x={m.l - 8}
                y={y(t) + 4}
                textAnchor="end"
              >
                {t}
              </text>
            </g>
          ))}
          {[0, Math.floor(last / 2), last].map((i) => (
            <text
              key={i}
              className="fx-axis"
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
            >
              {nyTime(data[i].hour)}
            </text>
          ))}
          <path className="fx-line base" d={line("no_change")} />
          <path className="fx-line model" d={line("model")} />
          <text
            className="fx-end model"
            x={x(last) + 8}
            y={y(data[last].model) + 4}
          >
            Model
          </text>
          <text
            className="fx-end"
            x={x(last) + 8}
            y={y(data[last].no_change) + 4}
          >
            No change
          </text>
          <line
            className="fx-cross"
            x1={x(h)}
            x2={x(h)}
            y1={m.t}
            y2={H - m.b}
          />
          <circle
            className="fx-pt base"
            cx={x(h)}
            cy={y(data[h].no_change)}
            r={4}
          />
          <circle
            className="fx-pt model"
            cx={x(h)}
            cy={y(data[h].model)}
            r={4}
          />
        </svg>
      </div>
      <p className="fx-readout" aria-live="polite">
        {nyTime(data[h].hour)}: model {data[h].model.toFixed(2)}, no change{" "}
        {data[h].no_change.toFixed(2)} bikes off (
        {data[h].n.toLocaleString("en-US")} forecasts)
      </p>
      <details className="fx-table">
        <summary>Show as a table</summary>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Hour (New York)</th>
              <th scope="col">Model</th>
              <th scope="col">No change</th>
              <th scope="col">Forecasts</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.hour}>
                <td>{nyTime(d.hour)}</td>
                <td>{d.model.toFixed(2)}</td>
                <td>{d.no_change.toFixed(2)}</td>
                <td>{d.n.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
