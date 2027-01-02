import type { Metadata } from "next";
import { Live } from "@/components/forecast/Live";
import { WorkLd } from "@/components/JsonLd";
import { Squares } from "@/components/Squares";
import {
  Check,
  Next,
  Pair,
  Part,
  Points,
  Steps,
} from "@/components/study/Study";
import { forecastRepo } from "@/lib/forecast";
import { results } from "@/lib/results";
import { after, bySlug } from "@/lib/work";

export const metadata: Metadata = {
  title: "Live Citi Bike forecast",
  description:
    "Bike availability at every Citi Bike station in New York, 30 and 60 minutes ahead, scored in public against a no-change baseline.",
  alternates: { canonical: "/forecast" },
};

const w = bySlug("citibike-forecast");
const { drawing } = results["citibike-forecast"];

// Offline results, copied from docs/benchmarks.md in the forecast repository.
const offline = [
  ["Busy stations by day", "30 min", "1.674", "1.761", "4.9%"],
  ["Busy stations by day", "60 min", "2.437", "2.672", "8.8%"],
  ["All stations all day", "30 min", "0.740", "0.765", "3.3%"],
  ["All stations all day", "60 min", "1.121", "1.195", "6.2%"],
];

const how = [
  "Citi Bike publishes trips, not station counts. Three months of trips (13.8 million) become arrivals and departures per station per 15 minutes.",
  "A LightGBM model learns the change over the next 30 and 60 minutes from time of day, day of week, holidays, the station’s usual flow for that slot, and its change over the last 30 and 60 minutes. Two more models per horizon give the 10th and 90th percentiles, shown as the likely range.",
  "Live, the predicted change is added to each station’s current count and clipped to the docks it has.",
  "Each forecast is scored against the snapshot nearest its target time, within six minutes, or not at all. Scores, forecasts and snapshots are published to the repository’s data branch.",
];

export default function Forecast() {
  return (
    <article>
      {w && <WorkLd w={w} />}
      <Live
        intro={
          <>
            <h1 id="title">Citi Bike, forecast live</h1>
            <p className="lead">
              Every five minutes this predicts how many bikes each station in
              New York will have, then marks its earlier answers in public.
            </p>
          </>
        }
      >
        <div className="after-first">
          <Steps
            id="method"
            title="How it works"
            steps={how.map((s) => ({ key: s, text: s }))}
          />
        </div>
      </Live>
      <section id="results" aria-labelledby="results-title">
        <div className="hot measured">
          <div>
            <h2 id="results-title">Measured before it went live</h2>
            <div className="measured-how">
              <p>
                Trained on trips from 31 August to 15 November 2026 and tested
                on 16 to 30 November, which the model never saw.
              </p>
            </div>
          </div>
          <figure>
            <Squares bars={drawing.bars} alt={drawing.alt} />
            <figcaption>
              <h3>An hour ahead, at busy stations by day</h3>
              <p>
                Bikes off on average in the net change, so lower is better. One
                square is a hundredth of a bike.
              </p>
            </figcaption>
          </figure>
        </div>
        <div className="scroller offline">
          <table className="figures">
            <caption className="sr-only">
              Average bikes off in the two-week test
            </caption>
            <thead>
              <tr>
                <th scope="col">Tested at</th>
                <th scope="col">Ahead</th>
                <th scope="col">Mine</th>
                <th scope="col">No change</th>
                <th scope="col">Lower error</th>
              </tr>
            </thead>
            <tbody>
              {offline.map(([label, ...cells]) => (
                <tr key={label + cells[0]}>
                  <th scope="row">{label}</th>
                  {cells.map((c) => (
                    <td key={c}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <Pair
        parts={[
          {
            id: "limits",
            title: "What the numbers don’t show",
            body: (
              <Points
                hollow
                items={[
                  "Citi Bike moves bikes by truck. Trip files don’t record that, so the test figures leave it out; the live scoreboard includes it.",
                  "No weather input yet: a sudden storm is invisible until riders react.",
                  "“No change” is a strong baseline: most stations barely move in half an hour, so gains are single-digit percentages. The scoreboard also reports the stations whose count did move.",
                ]}
              />
            ),
          },
          {
            id: "next",
            title: "What comes next",
            body: (
              <p>
                Retrain on the live snapshots once two weeks are collected, so
                the model learns how the trucks move bikes too.
              </p>
            ),
          },
        ]}
      />
      <Check
        links={[
          { label: "Code", href: forecastRepo },
          {
            label: "Benchmark report",
            href: `${forecastRepo}/blob/main/docs/benchmarks.md`,
          },
          {
            label: "The scheduled job",
            href: `${forecastRepo}/blob/main/.github/workflows/live.yml`,
          },
          { label: "Published data", href: `${forecastRepo}/tree/data` },
        ]}
        stack={[
          "Python",
          "LightGBM",
          "DuckDB",
          "GitHub Actions",
          "the GBFS feed",
          "Next.js",
        ]}
      />
      <Part id="license" title="Where the data comes from">
        <p>
          Citi Bike System Data and the GBFS station feed, used under Citi
          Bike’s data license agreement.
        </p>
      </Part>
      <Next slug={after("citibike-forecast")} />
    </article>
  );
}
