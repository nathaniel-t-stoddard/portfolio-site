import type { Metadata } from "next";
import Link from "next/link";
import { ForecastExplorer } from "@/components/ForecastExplorer";
import { Figure, Panel, Tag } from "@/components/ui";
import { forecastRepo } from "@/lib/forecast";

export const metadata: Metadata = {
  title: "Live Citi Bike forecast",
  description:
    "Bike availability at every Citi Bike station in New York, 30 and 60 minutes ahead, scored in public against a no-change baseline.",
  alternates: { canonical: "/forecast" },
};

// Offline results, copied from docs/benchmarks.md in the forecast repository.
const offline = [
  {
    h: "30 min",
    slice: "Busy stations, daytime",
    model: "1.674",
    base: "1.761",
    gain: "4.9%",
  },
  {
    h: "60 min",
    slice: "Busy stations, daytime",
    model: "2.437",
    base: "2.672",
    gain: "8.8%",
  },
  {
    h: "30 min",
    slice: "All stations, all day",
    model: "0.740",
    base: "0.765",
    gain: "3.3%",
  },
  {
    h: "60 min",
    slice: "All stations, all day",
    model: "1.121",
    base: "1.195",
    gain: "6.2%",
  },
];

const links = [
  ["Source on GitHub", forecastRepo],
  ["Benchmark report", `${forecastRepo}/blob/main/docs/benchmarks.md`],
  ["The scheduled job", `${forecastRepo}/blob/main/.github/workflows/live.yml`],
  ["Published data", `${forecastRepo}/tree/data`],
];

export default function Forecast() {
  return (
    <article className="study forecast-page">
      <Panel large className="study-head">
        <p className="study-crumb">
          <Link href="/work">
            <span aria-hidden="true">← </span>All work
          </Link>
          <span aria-hidden="true">/</span>
          <span>
            <span aria-hidden="true">{"// "}</span>Live model
          </span>
        </p>
        <h1>Citi Bike availability, forecast live</h1>
        <p className="study-lead">
          Every 10 minutes a scheduled job reads Citi Bike’s public station
          feed, forecasts how many bikes each station will have in 30 and 60
          minutes, and scores its earlier forecasts against what actually
          happened. The baseline it has to beat is “the count won’t change”.
        </p>
        <ul className="study-stack" aria-label="Built with">
          {[
            "Python",
            "LightGBM",
            "DuckDB",
            "GitHub Actions",
            "GBFS feed",
            "Next.js",
          ].map((s) => (
            <li key={s}>
              <Tag>{s}</Tag>
            </li>
          ))}
        </ul>
        <div className="study-figures">
          <Figure
            value="8.8%"
            label="lower 60-minute error than “no change”, offline at busy stations"
          />
          <Figure
            value="10 min"
            label="between runs: score, forecast, publish"
          />
          <Figure
            value="13.8M"
            label="trips behind the model, September to November 2026"
          />
        </div>
      </Panel>

      <div className="forecast-live">
        <ForecastExplorer />
      </div>

      <div className="study-body">
        <div className="study-main">
          <section aria-labelledby="method" className="study-section">
            <h2 id="method">
              <span aria-hidden="true">01</span>How it works
            </h2>
            <ol className="study-steps">
              <li>
                Citi Bike publishes trips, not station counts. Three months of
                trips (13.8 million) become arrivals and departures per station
                per 15 minutes.
              </li>
              <li>
                A LightGBM model learns the change over the next 30 and 60
                minutes from time of day, day of week, holidays, the station’s
                usual flow for that slot, and its change over the last 30 and 60
                minutes. Two more models per horizon give the 10th and 90th
                percentiles, shown as the likely range.
              </li>
              <li>
                Live, the predicted change is added to each station’s current
                count and clipped to the docks it has.
              </li>
              <li>
                Each forecast is scored against the snapshot nearest its target
                time, within six minutes, or not at all. Scores, forecasts and
                snapshots are published to the repository’s data branch.
              </li>
            </ol>
          </section>

          <section aria-labelledby="offline" className="study-section">
            <h2 id="offline">
              <span aria-hidden="true">02</span>Offline results
            </h2>
            <p>
              Trained on trips from 31 August to 15 November 2026, tested on 16
              to 30 November, which the model never saw. Error is average bikes
              off in the net change.
            </p>
            <div className="study-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Horizon</th>
                    <th scope="col">Slice</th>
                    <th scope="col">Model</th>
                    <th scope="col">No change</th>
                    <th scope="col">Lower error</th>
                  </tr>
                </thead>
                <tbody>
                  {offline.map((r) => (
                    <tr key={r.h + r.slice}>
                      <td>{r.h}</td>
                      <td>{r.slice}</td>
                      <td>{r.model}</td>
                      <td>{r.base}</td>
                      <td>{r.gain}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="limits" className="study-section">
            <h2 id="limits">
              <span aria-hidden="true">03</span>What the numbers don’t show
            </h2>
            <ul className="study-list">
              <li>
                Citi Bike moves bikes by truck. Trip files don’t record that, so
                the offline figures leave it out; the live scoreboard includes
                it.
              </li>
              <li>
                No weather input yet: a sudden storm is invisible until riders
                react.
              </li>
              <li>
                “No change” is a strong baseline: most stations barely move in
                half an hour, so gains are single-digit percentages. The
                scoreboard also reports the stations whose count did move.
              </li>
              <li>
                Next: retrain on the live snapshots once two weeks are
                collected, so the model learns rebalancing too.
              </li>
            </ul>
          </section>
        </div>

        <aside className="study-rail" aria-label="Repository">
          <Panel>
            <p className="key-label">
              <span aria-hidden="true">&gt; </span>Repository
            </p>
            <ul className="rail-links">
              {links.map(([label, href]) => (
                <li key={label}>
                  <a href={href}>
                    {label}
                    <span className="sr-only"> (separate site)</span>
                    <span aria-hidden="true"> ↗</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="key-label">
              <span aria-hidden="true">&gt; </span>Data
            </p>
            <p className="rail-note">
              Citi Bike System Data and the GBFS station feed, used under Citi
              Bike’s data license agreement.
            </p>
          </Panel>
        </aside>
      </div>
    </article>
  );
}
