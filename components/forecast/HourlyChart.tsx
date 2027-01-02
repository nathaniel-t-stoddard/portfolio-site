import { useEffect, useRef, useState } from "react";
import { nyTime, type Summary } from "@/lib/forecast";

type Hour = Summary["score"]["hourly_60"][number];
const series = [
  { key: "no_change", label: "no change" },
  { key: "model", label: "my forecast" },
] as const;

/** The error in each of the last 24 hours, as two stepped lines with a readout and a table. */
export function HourlyChart({ hours }: { hours: Hour[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1200);
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at its real width, so the text keeps its size on any screen.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) =>
      setWidth(Math.max(280, Math.round(e.contentRect.width))),
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const small = width < 620;
  const height = small ? 240 : 320;
  const m = { t: 14, r: small ? 98 : 110, b: 32, l: 34 };
  const top =
    Math.ceil(Math.max(...hours.flatMap((h) => [h.model, h.no_change])) * 2) /
    2;
  const step = (width - m.l - m.r) / hours.length;
  const x = (i: number) => m.l + i * step;
  const y = (v: number) => m.t + (1 - v / top) * (height - m.t - m.b);
  const line = (key: "model" | "no_change") =>
    hours
      .map((h, i) => `${i ? "L" : "M"}${x(i)} ${y(h[key])}H${x(i + 1)}`)
      .join("");
  const ticks = Array.from({ length: top * 2 + 1 }, (_, i) => i / 2);
  const every = small ? 8 : 4;

  const end = hours[hours.length - 1];
  // Labels sit at the ends of their lines, pushed apart when the lines finish close together.
  const ends = { model: y(end.model), no_change: y(end.no_change) };
  const gap = 20;
  if (Math.abs(ends.model - ends.no_change) < gap) {
    const middle = (ends.model + ends.no_change) / 2;
    const below = end.model <= end.no_change ? 1 : -1;
    ends.model = middle + (below * gap) / 2;
    ends.no_change = middle - (below * gap) / 2;
  }
  const at = hours[hover ?? hours.length - 1];

  return (
    <figure className="hourly">
      <figcaption>
        <h3>Hour by hour</h3>
        <p aria-live="off">
          {nyTime(at.hour)}: mine {at.model.toFixed(2)}, no change{" "}
          {at.no_change.toFixed(2)}, from {at.n.toLocaleString("en-US")}{" "}
          forecasts
        </p>
      </figcaption>
      <div ref={box}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Bikes off on average, an hour ahead, for each hour of the last day. The table below has the same figures."
          onPointerMove={(e) => {
            const left = e.currentTarget.getBoundingClientRect().left;
            const i = Math.floor((e.clientX - left - m.l) / step);
            setHover(Math.max(0, Math.min(hours.length - 1, i)));
          }}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <path
                className="hourly-rule"
                d={`M${m.l} ${y(t)}H${width - m.r}`}
              />
              <text x={m.l - 10} y={y(t) + 5} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {hours.map(
            (h, i) =>
              i % every === 0 && (
                <text key={h.hour} x={x(i)} y={height - 8}>
                  {nyTime(h.hour).replace(":00", "")}
                </text>
              ),
          )}
          {hover !== null && (
            <rect
              className="hourly-here"
              x={x(hover)}
              y={m.t}
              width={step}
              height={height - m.t - m.b}
            />
          )}
          {series.map((s) => (
            <g key={s.key}>
              <path className={`hourly-${s.key}`} d={line(s.key)} />
              <text x={width - m.r + 10} y={ends[s.key] + 5}>
                {s.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <details>
        <summary>Every hour in a table</summary>
        <table className="figures">
          <thead>
            <tr>
              <th scope="col">Hour in New York</th>
              <th scope="col">Mine</th>
              <th scope="col">No change</th>
              <th scope="col">Forecasts</th>
            </tr>
          </thead>
          <tbody>
            {hours.map((h) => (
              <tr key={h.hour}>
                <th scope="row">{nyTime(h.hour)}</th>
                <td>{h.model.toFixed(2)}</td>
                <td>{h.no_change.toFixed(2)}</td>
                <td>{h.n.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
