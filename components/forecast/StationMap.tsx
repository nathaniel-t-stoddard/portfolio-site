import { type CSSProperties, useMemo, useState } from "react";
import type { Station } from "@/lib/forecast";
import { mosaic } from "@/lib/mosaic";

const kinds = ["same", "gain", "loss"] as const;
const kindOf = (s: Station) => {
  const change = s.p60 - s.bikes;
  return change >= 1 ? "gain" : change <= -1 ? "loss" : "same";
};

/** New York in squares, one for each station, showing which ones the model expects to fill or empty. */
export function StationMap({
  stations,
  picked,
  onPick,
}: {
  stations: Station[];
  picked: string;
  onPick: (id: string) => void;
}) {
  const map = useMemo(() => mosaic(stations, 64), [stations]);
  const paths = useMemo(
    () =>
      kinds.map((kind) => ({
        kind,
        d: stations
          .map((s, i) =>
            kindOf(s) === kind
              ? `M${map.cells[i].x + 0.06} ${map.cells[i].y + 0.06}h.88v.88h-.88z`
              : "",
          )
          .join(""),
      })),
    [stations, map],
  );
  const [hover, setHover] = useState<number | null>(null);

  /** The station nearest the pointer, or none when it is over open water. */
  const nearest = (e: React.PointerEvent | React.MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * map.width - 0.5;
    const y = ((e.clientY - box.top) / box.height) * map.height - 0.5;
    let best = { index: -1, away: 2.5 };
    map.cells.forEach((c, index) => {
      const away = Math.hypot(c.x - x, c.y - y);
      if (away < best.away) best = { index, away };
    });
    return best.index < 0 ? null : best.index;
  };
  const at = stations.findIndex((s) => s.id === picked);
  const tip = hover === null ? null : stations[hover];

  return (
    <div
      className="map"
      style={{ "--w": map.width, "--h": map.height } as CSSProperties}
    >
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: clicking a square is a mouse shortcut; the station search is the keyboard path to the same data */}
      <svg
        viewBox={`0 0 ${map.width} ${map.height}`}
        role="img"
        aria-label="Map of every Citi Bike station, one square each, showing which are expected to gain or lose bikes in the next hour. The station search has the same data."
        onPointerMove={(e) => setHover(nearest(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const index = nearest(e);
          if (index !== null) onPick(stations[index].id);
        }}
      >
        {paths.map((p) => (
          <path key={p.kind} className={`map-${p.kind}`} d={p.d} />
        ))}
        {[at, hover ?? -1].map(
          (index, i) =>
            index >= 0 && (
              <rect
                // biome-ignore lint/suspicious/noArrayIndexKey: the first is the picked station, the second the one under the pointer
                key={i}
                className={i ? "map-hover" : "map-picked"}
                x={map.cells[index].x - 0.6}
                y={map.cells[index].y - 0.6}
                width="2.2"
                height="2.2"
              />
            ),
        )}
      </svg>
      {tip && hover !== null && (
        <p
          className="map-tip"
          style={
            {
              "--x": map.cells[hover].x,
              "--y": map.cells[hover].y,
            } as CSSProperties
          }
        >
          <b>{tip.name}</b> {tip.bikes} now, about {Math.round(tip.p60)} in an
          hour
        </p>
      )}
    </div>
  );
}
