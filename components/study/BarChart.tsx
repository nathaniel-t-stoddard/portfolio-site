import type { Chart } from "@/lib/charts";

/**
 * A horizontal bar chart with every value labeled, so it reads without hover and without color.
 * Bars start at zero. The highlighted bar is this project's result; the rest are comparisons.
 */
export function BarChart({ chart }: { chart: Chart }) {
  const max = Math.max(...chart.bars.map((b) => b.value));
  return (
    <figure className="chart">
      <figcaption>
        <span className="chart-title">{chart.title}</span>
        <span className="chart-measure">
          Bars show {chart.measure}.{" "}
          {chart.better === "higher" ? "Higher" : "Lower"} is better.
        </span>
      </figcaption>
      <ul className="chart-bars">
        {chart.bars.map((b) => (
          <li key={b.label} className={b.emph ? "is-emph" : undefined}>
            <span className="chart-label">{b.label}</span>
            <span className="chart-track" aria-hidden="true">
              <span
                className="chart-fill"
                style={{ width: `${Math.max(1.5, (b.value / max) * 100)}%` }}
              />
            </span>
            <span className="chart-value">{b.display}</span>
          </li>
        ))}
      </ul>
      <p className="chart-note">{chart.note}</p>
    </figure>
  );
}
