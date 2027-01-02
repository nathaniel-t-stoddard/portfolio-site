import { Squares } from "@/components/Squares";
import { forecastRepo, gain, type Score, type Summary } from "@/lib/forecast";
import { HourlyChart } from "./HourlyChart";

const spans: { label: string; key: "day" | "week"; h: "30" | "60" }[] = [
  { label: "Last 24 hours", key: "day", h: "30" },
  { label: "Last 24 hours", key: "day", h: "60" },
  { label: "Last 7 days", key: "week", h: "30" },
  { label: "Last 7 days", key: "week", h: "60" },
];

/** Every forecast marked against what happened, and against assuming nothing would change. */
export function Scoreboard({
  summary,
  failed,
}: {
  summary: Summary | null;
  failed: boolean;
}) {
  const s = summary?.score.day["60"];
  const scored =
    summary && spans.some(({ key, h }) => summary.score[key][h] !== null);
  return (
    <section id="score" className="band score" aria-labelledby="score-title">
      <div className="score-top">
        <div>
          <h2 id="score-title">{s ? verdict(s) : "Graded in public"}</h2>
          <p>
            Every forecast is checked against the count Citi Bike reports at the
            time it was for, and against the simplest guess there is: that
            nothing changes. Errors are bikes off on average, so lower is
            better.
          </p>
          <p>
            The test below covers busy stations by day. This covers every
            station, and the trucks that move bikes around, which the training
            data never saw, so the model can lose here. The planned fix is to
            train it again on these live counts.
          </p>
        </div>
        {s ? (
          <figure>
            <Squares
              bars={[
                {
                  n: Math.round(s.model * 100),
                  big: s.model.toFixed(2),
                  small: "my forecast",
                },
                {
                  n: Math.round(s.no_change * 100),
                  big: s.no_change.toFixed(2),
                  small: "assuming nothing changes",
                  them: true,
                },
              ]}
              alt={`Over the last 24 hours, an hour ahead: ${s.model.toFixed(2)} bikes off for my forecast and ${s.no_change.toFixed(2)} for assuming nothing changes.`}
            />
            <figcaption>
              An hour ahead, over the last 24 hours and{" "}
              {s.n.toLocaleString("en-US")} forecasts. One square is a hundredth
              of a bike.
            </figcaption>
          </figure>
        ) : (
          <p className="score-wait">
            {failed ? (
              <>
                The live scores didn’t load. They are also on{" "}
                <a href={forecastRepo}>GitHub</a>.
              </>
            ) : summary ? (
              "Scoring starts an hour after the first forecast. Check back soon."
            ) : (
              <>
                Loading the live scores.
                <noscript> They need JavaScript.</noscript>
              </>
            )}
          </p>
        )}
      </div>
      {summary && summary.score.hourly_60.length > 1 && (
        <HourlyChart hours={summary.score.hourly_60} />
      )}
      {summary && scored && (
        // biome-ignore lint/a11y/noNoninteractiveTabindex: on a phone this table scrolls sideways, so the arrow keys need to reach it
        <section className="scroller" tabIndex={0} aria-label="Live scores">
          <table className="figures figures-wide">
            <thead>
              <tr>
                <th scope="col">Scored over</th>
                <th scope="col">Ahead</th>
                <th scope="col">Mine</th>
                <th scope="col">No change</th>
                <th scope="col">Difference</th>
                <th scope="col">Where the count moved</th>
                <th scope="col">Inside the likely range</th>
              </tr>
            </thead>
            <tbody>
              {spans.map(({ label, key, h }) => (
                <Row
                  key={key + h}
                  label={label}
                  ahead={`${h} min`}
                  s={summary.score[key][h]}
                />
              ))}
            </tbody>
          </table>
        </section>
      )}
    </section>
  );
}

function verdict(s: NonNullable<Score>) {
  if (s.model.toFixed(2) === s.no_change.toFixed(2))
    return "Today it’s level with assuming nothing changes.";
  const by = `${Math.abs(gain(s)).toFixed(1)}%`;
  return s.model < s.no_change
    ? `Today my model is winning by ${by}.`
    : `Today my model is losing by ${by}.`;
}

function Row({ label, ahead, s }: { label: string; ahead: string; s: Score }) {
  if (!s)
    return (
      <tr>
        <th scope="row">{label}</th>
        <td>{ahead}</td>
        <td colSpan={5}>Not enough forecasts scored yet</td>
      </tr>
    );
  const g = gain(s);
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{ahead}</td>
      <td>{s.model.toFixed(2)}</td>
      <td>{s.no_change.toFixed(2)}</td>
      <td>
        {Math.abs(g).toFixed(1)}% {g >= 0 ? "better" : "worse"}
      </td>
      <td>
        {s.moved_model !== null && s.moved_no_change !== null
          ? `${s.moved_model.toFixed(2)} against ${s.moved_no_change.toFixed(2)}`
          : "Not scored"}
      </td>
      <td>{Math.round(s.in_range * 100)}%</td>
    </tr>
  );
}
