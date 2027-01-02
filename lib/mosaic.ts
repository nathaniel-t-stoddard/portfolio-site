export type Cell = { x: number; y: number };

/**
 * Gives every station its own square on a grid, as near as possible to where it really is, so
 * thousands of points become a map of whole squares with no overlaps. Stations that sit closest to
 * the middle of a square take it first; the rest move to the nearest free one.
 */
export function mosaic(points: { lat: number; lon: number }[], across: number) {
  const top = Math.max(...points.map((p) => p.lat));
  const bottom = Math.min(...points.map((p) => p.lat));
  const left = Math.min(...points.map((p) => p.lon));
  const right = Math.max(...points.map((p) => p.lon));
  // A degree east is shorter than a degree north, by the cosine of the latitude.
  const narrow = Math.cos((((top + bottom) / 2) * Math.PI) / 180);
  const size = ((right - left) * narrow) / (across - 1);

  const wanted = points
    .map((p, index) => {
      const x = ((p.lon - left) * narrow) / size;
      const y = (top - p.lat) / size;
      const off = Math.hypot(x - Math.round(x), y - Math.round(y));
      return { index, x, y, off };
    })
    .sort((a, b) => a.off - b.off);

  const taken = new Set<string>();
  const cells: Cell[] = new Array(points.length);
  for (const p of wanted) {
    const [cx, cy] = [Math.round(p.x), Math.round(p.y)];
    let best: (Cell & { away: number }) | null = null;
    // Search outward ring by ring, until no farther ring could hold a nearer square.
    for (let ring = 0; !best || ring <= best.away + 1; ring++)
      for (let y = cy - ring; y <= cy + ring; y++)
        for (let x = cx - ring; x <= cx + ring; x++) {
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== ring) continue;
          if (taken.has(`${x},${y}`)) continue;
          const away = Math.hypot(x - p.x, y - p.y);
          if (!best || away < best.away) best = { x, y, away };
        }
    taken.add(`${best.x},${best.y}`);
    cells[p.index] = { x: best.x, y: best.y };
  }

  const x0 = Math.min(...cells.map((c) => c.x));
  const y0 = Math.min(...cells.map((c) => c.y));
  const placed = cells.map((c) => ({ x: c.x - x0, y: c.y - y0 }));
  return {
    cells: placed,
    width: Math.max(...placed.map((c) => c.x)) + 1,
    height: Math.max(...placed.map((c) => c.y)) + 1,
  };
}
