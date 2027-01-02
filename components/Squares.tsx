import type { CSSProperties } from "react";
import {
  type Bar,
  columnsFor,
  gridPath,
  hollowPath,
  rowsFor,
  SPACE,
  stackPath,
} from "@/lib/squares";

/**
 * One stack of n squares, k across. Plain SVG, so it needs no script, prints and stays sharp at any
 * size. The data attributes are what components/home/Results.tsx reads to move the squares around.
 */
export function Stack({
  n,
  k,
  out = 0,
  them,
}: {
  n: number;
  k: number;
  out?: number;
  them?: boolean;
}) {
  const rows = rowsFor(n, k);
  return (
    <svg
      className={them ? "sq sq-them" : "sq"}
      viewBox={`0 0 ${k} ${rows}`}
      style={{ "--k": k, "--r": rows } as CSSProperties}
      data-n={n}
      data-k={k}
      data-out={out}
      data-them={them ? 1 : 0}
      aria-hidden="true"
    >
      <path className="sq-fill" d={stackPath(n, k)} />
      {out > 0 && <path className="sq-hole" d={hollowPath(n, out, k)} />}
      <path className="sq-gap" d={gridPath(k, rows)} />
    </svg>
  );
}

/** Roughly how wide a figure sets, in ems, so that it can shrink before it meets the next one. */
const ems = (text: string) =>
  [...text].reduce(
    (w, c) =>
      w + (/[.,]/.test(c) ? 0.26 : c === " " ? 0.27 : c === "%" ? 0.86 : 0.61),
    0,
  );

/** The stacks of one drawing, laid out for a box of roughly this shape. CSS sets the real size. */
function Layout({
  bars,
  box: [width, height],
  letter,
  className,
}: {
  bars: Bar[];
  box: [number, number];
  /** Average width of a letter in the small label, to know how many lines it takes. */
  letter: number;
  className?: string;
}) {
  const { k, size } = columnsFor(bars, width, height);
  // The same widths the styles give the labels: a little over the stack, except at the page's edge.
  const room = (i: number) =>
    i === bars.length - 1 ? k * size + 12 : (k + SPACE * 0.7) * size;
  const lines =
    bars.length === 1
      ? 1
      : Math.max(
          ...bars.map((b, i) => Math.ceil((b.small.length * letter) / room(i))),
        );
  return (
    <div
      className={["bars", className, bars.length === 1 && "bars-one"]
        .filter(Boolean)
        .join(" ")}
      style={
        {
          "--k": k,
          "--cols": bars.length * k + SPACE * (bars.length - 1),
          "--rows": Math.max(...bars.map((b) => rowsFor(b.n, k))),
          "--lines": lines,
          "--ems":
            bars.length === 1
              ? 0.01
              : Math.max(...bars.map((b) => ems(b.big))).toFixed(2),
        } as CSSProperties
      }
    >
      {bars.map((b) => (
        <div className="bar" key={b.big + b.small}>
          <p className="bar-label">
            <b>{b.big}</b>
            <span>{b.small}</span>
          </p>
          <Stack n={b.n} k={k} out={b.out} them={b.them} />
        </div>
      ))}
    </div>
  );
}

/**
 * A result counted out in squares. It is arranged twice, once for a wide box and once for a tall one,
 * and a container query shows whichever fits the space it is given. Where the space always has the
 * same shape, pass it as `box` and it is arranged once.
 */
export function Squares({
  bars,
  alt,
  box,
}: {
  bars: Bar[];
  alt: string;
  box?: [number, number];
}) {
  return (
    <div className="draw" role="img" aria-label={alt}>
      {box ? (
        <Layout bars={bars} box={box} letter={8.8} />
      ) : (
        <>
          <Layout
            className="bars-wide"
            bars={bars}
            box={[740, 490]}
            letter={8.8}
          />
          <Layout
            className="bars-tall"
            bars={bars}
            box={[350, 392]}
            letter={7}
          />
        </>
      )}
    </div>
  );
}
