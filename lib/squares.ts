// The geometry behind every drawing on the site: results are counted out in squares, stacked in
// columns. Solid squares in the main color are mine, the comparison color is what they are measured
// against, and a hollow square is a miss or a case that went to a person.
export type Bar = {
  /** How many squares. A fraction draws part of the last one. */
  n: number;
  /** How many of them are hollow. */
  out?: number;
  /** The figure printed above the squares, and the words under it. */
  big: string;
  small: string;
  /** Drawn in the comparison color. */
  them?: boolean;
};

export type Drawing = {
  bars: Bar[];
  /** What is being counted, and what one square is. */
  note: string;
  /** The same picture in words, for anyone who can't see it. */
  alt: string;
};

/** Empty columns between two stacks, in squares. */
export const SPACE = 2;

export const rowsFor = (n: number, k: number) => Math.ceil(n / k - 1e-9);

/** The number of squares across that makes them biggest in a box of this shape. */
export function columnsFor(bars: Bar[], width: number, height: number) {
  const count = bars.length;
  const most = Math.max(...bars.map((b) => b.n));
  let best = { k: 1, size: 0 };
  for (let k = Math.min(3, Math.ceil(most)); k <= 40; k++) {
    const size = Math.min(
      width / (count * k + SPACE * (count - 1)),
      height / rowsFor(most, k),
    );
    if (size > best.size) best = { k, size };
  }
  return best;
}

/** Outline of a stack: full rows at the bottom, then the rest of the squares from the left. */
export function stackPath(n: number, k: number) {
  const rows = rowsFor(n, k);
  const full = Math.floor(n / k + 1e-9);
  if (full === rows) return `M0 0H${k}V${rows}H0z`;
  const rest = +(n - full * k).toFixed(3);
  return `M0 ${rows}V0H${rest}V1H${k}V${rows}z`;
}

/** The lines between the squares. Drawn in the background color, they become the gaps. */
export function gridPath(k: number, rows: number) {
  let d = "";
  for (let x = 0; x <= k; x++) d += `M${x} 0V${rows}`;
  for (let y = 0; y <= rows; y++) d += `M0 ${y}H${k}`;
  return d;
}

/** The middles cut out of the last `out` squares, which are the top ones. */
export function hollowPath(n: number, out: number, k: number) {
  const rows = rowsFor(n, k);
  let d = "";
  for (let i = n - out; i < n; i++) {
    const x = +((i % k) + 0.15).toFixed(2);
    const y = +(rows - 1 - Math.floor(i / k) + 0.15).toFixed(2);
    d += `M${x} ${y}h.7v.7h-.7z`;
  }
  return d;
}
