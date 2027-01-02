"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  ViewTransition,
} from "react";
import { Squares } from "@/components/Squares";
import {
  forecastRepo,
  type Live as LiveFile,
  load,
  nyTime,
  rows,
  type Station,
  type Summary,
} from "@/lib/forecast";
import { Scoreboard } from "./Scoreboard";
import { StationMap } from "./StationMap";

type Data = { live: LiveFile; summary: Summary; stations: Station[] };

/**
 * The live half of the forecast page: the city in squares, one station up close, and the scoreboard.
 * `intro` sits beside the map and `children` between the first screen and the scoreboard; both are
 * plain server-rendered content.
 */
export function Live({
  intro,
  children,
}: {
  intro: ReactNode;
  children: ReactNode;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, pick] = useState("");

  useEffect(() => {
    const control = new AbortController();
    Promise.all([
      load<LiveFile>("live.json", control.signal),
      load<Summary>("summary.json", control.signal),
    ])
      .then(([live, summary]) => {
        const stations = rows(live);
        setData({ live, summary, stations });
        pick(summary.featured[0]?.id ?? stations[0]?.id ?? "");
      })
      .catch(() => {
        if (!control.signal.aborted) setFailed(true);
      });
    return () => control.abort();
  }, []);

  const station = data?.stations.find((s) => s.id === picked);
  return (
    <>
      <section className="first study-first live" aria-labelledby="title">
        <div className="who">{intro}</div>
        <ViewTransition name="panel" share="morph" default="none">
          <div className="panel">
            {data && (
              <StationMap
                stations={data.stations}
                picked={picked}
                onPick={pick}
              />
            )}
            <div className="panel-note">
              {data ? (
                <>
                  <p>
                    One square is one station, {count(data.stations.length)} in
                    all.
                  </p>
                  <ul className="map-key">
                    <li className="gain">gaining bikes in the next hour</li>
                    <li className="loss">losing bikes</li>
                    <li className="same">about the same</li>
                  </ul>
                  <Freshness live={data.live} />
                </>
              ) : failed ? (
                <p>
                  The live data didn’t load. The job, its data and its history
                  are on <a href={forecastRepo}>GitHub</a>.
                </p>
              ) : (
                <p>
                  Loading every station’s forecast.
                  <noscript>
                    {" "}
                    This map needs JavaScript. Its data is on{" "}
                    <a href={forecastRepo}>GitHub</a>.
                  </noscript>
                </p>
              )}
            </div>
          </div>
        </ViewTransition>
        <div className="station" aria-busy={!data && !failed}>
          {data && <Finder stations={data.stations} onPick={pick} />}
          {data && station && (
            <StationCard s={station} at={data.live.feed_at} />
          )}
        </div>
      </section>
      {children}
      <Scoreboard summary={data?.summary ?? null} failed={failed} />
    </>
  );
}

const count = (n: number) => n.toLocaleString("en-US");

/** How old the feed is, so a stalled job reads as late instead of current. */
function Freshness({ live }: { live: LiveFile }) {
  const age = Date.now() - Date.parse(live.feed_at);
  const minutes = Math.max(0, Math.round(age / 60_000));
  const ago =
    minutes < 1
      ? "less than a minute ago"
      : minutes < 120
        ? `${minutes} minute${minutes === 1 ? "" : "s"} ago`
        : `${Math.round(minutes / 60)} hours ago`;
  return (
    <p>
      Counted {ago}, at {nyTime(live.feed_at)} in New York.
      {minutes > 15 && " The scheduled job is running late."}
    </p>
  );
}

/** Names that start with the words come first, then names with a street that does. */
const rank = (name: string, q: string) =>
  name.startsWith(q) ? 0 : name.includes(` ${q}`) ? 1 : 2;

function Finder({
  stations,
  onPick,
}: {
  stations: Station[];
  onPick: (id: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const found = useMemo(
    () =>
      q.length < 2
        ? []
        : stations
            .map((s) => ({ ...s, key: s.name.toLowerCase() }))
            .filter((s) => s.key.includes(q))
            .sort((a, b) => rank(a.key, q) - rank(b.key, q)),
    [stations, q],
  );
  const matches = found.slice(0, 6);
  const choose = (s?: Station) => {
    if (!s) return;
    onPick(s.id);
    setQuery("");
    input.current?.focus();
  };
  // The arrow keys walk from the box down through the matches and back.
  const walk = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const stops = [
      ...e.currentTarget.querySelectorAll<HTMLElement>("input, li button"),
    ];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const next = stops[at + (e.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    next.focus();
  };
  return (
    <form
      className="station-find"
      onSubmit={(e) => {
        e.preventDefault();
        choose(matches[0]);
      }}
      onKeyDown={walk}
    >
      <label htmlFor={id}>Find a station</label>
      <input
        ref={input}
        id={id}
        type="search"
        placeholder="8 Ave & W 31 St"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {matches.length > 0 && (
        <ul>
          {matches.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => choose(s)}>
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <output className={matches.length ? "sr-only" : undefined}>
        {q.length < 2
          ? ""
          : matches.length
            ? `${found.length} found. Enter picks ${matches[0].name}.`
            : `No station matches “${query.trim()}”.`}
      </output>
    </form>
  );
}

/** One station now, in half an hour and in an hour: every dock a square, hollow when it is empty. */
function StationCard({ s, at }: { s: Station; at: string }) {
  const docks = s.bikes + s.docks;
  const time = (minutes: number) =>
    nyTime(new Date(Date.parse(at) + minutes * 60_000).toISOString());
  const bar = (bikes: number, when: string) => {
    const full = Math.min(docks, Math.round(bikes));
    return {
      n: Math.max(1, docks),
      out: docks ? docks - full : 1,
      big: `${Math.round(bikes)}`,
      small: when,
    };
  };
  const bars = [
    bar(s.bikes, "now"),
    bar(s.p30, `at ${time(30)}`),
    bar(s.p60, `at ${time(60)}`),
  ];
  return (
    <div className="station-card">
      <div aria-live="polite">
        <h2>{s.name}</h2>
        <p>
          One square is one dock, solid when it holds a bike. In an hour it will
          likely have {Math.round(s.p60_lo)} to {Math.round(s.p60_hi)}.
        </p>
      </div>
      <Squares
        key={s.id}
        bars={bars}
        box={[430, 125]}
        alt={`${s.bikes} bikes in ${docks} docks now, about ${Math.round(s.p30)} in 30 minutes and ${Math.round(s.p60)} in an hour.`}
      />
    </div>
  );
}
