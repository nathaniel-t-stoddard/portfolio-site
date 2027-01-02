"use client";
import Link from "next/link";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  ViewTransition,
} from "react";
import { Squares } from "@/components/Squares";
import { gain, load, nyTime, type Summary } from "@/lib/forecast";
import type { Drawing } from "@/lib/squares";

export type ResultRow = {
  slug: string;
  name: string;
  line: string;
  drawing: Drawing;
  href: string;
  links: { label: string; href: string }[];
};

/**
 * The home page's list of results and the drawing beside it. Pointing at a row, or moving to it with
 * the keyboard, rearranges the squares into that result; following it opens the case study. On a
 * phone the drawing stays put and changes as the results scroll past it.
 */
export function Results({ rows }: { rows: ResultRow[] }) {
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const shown = useRef(0);
  const [on, setOn] = useState(0);
  const before = useRearrange(panel, on);
  const show = useCallback(
    (i: number) => {
      if (i === shown.current) return;
      shown.current = i;
      before();
      setOn(i);
    },
    [before],
  );

  useEffect(() => {
    const phone = matchMedia("(max-width: 1000px)");
    let frame = 0;
    const onScroll = () => {
      if (!phone.matches) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!panel.current || !list.current) return;
        const line =
          panel.current.getBoundingClientRect().bottom + innerHeight * 0.16;
        let current = 0;
        [...list.current.children].forEach((row, i) => {
          if (row.getBoundingClientRect().top < line) current = i;
        });
        show(current);
      });
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [show]);

  const score = useLiveScore();
  const live = rows.map((r) =>
    score && r.slug === "citibike-forecast" ? { ...r, ...graded(score) } : r,
  );
  // A short wait, so crossing other rows on the way to one doesn't play every drawing in between.
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);

  return (
    <>
      <ViewTransition name="panel" share="morph" default="none">
        <div className="panel" ref={panel}>
          <Squares
            key={live[on].slug}
            bars={live[on].drawing.bars}
            alt={live[on].drawing.alt}
          />
          <canvas />
        </div>
      </ViewTransition>
      <ol className="rows" ref={list} aria-label="Results">
        {live.map((r, i) => (
          <li key={r.slug} className={i === on ? "is-on" : undefined}>
            <Link
              className="row"
              href={r.href}
              onFocus={() => show(i)}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                clearTimeout(wait.current);
                wait.current = setTimeout(() => show(i), 90);
              }}
              onPointerLeave={() => clearTimeout(wait.current)}
            >
              <b>{r.name}</b>
              <span>{r.line}</span>
            </Link>
            <div className="note">
              <p>{r.drawing.note}</p>
              <p className="note-links">
                {r.links.map((l) => (
                  <a key={l.label} href={l.href}>
                    {l.label}
                    <span className="sr-only">: {r.name}</span>
                  </a>
                ))}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

/** The live score, once the page has settled. Until then, or if it fails, the row keeps its test result. */
function useLiveScore() {
  const [summary, setSummary] = useState<Summary | null>(null);
  useEffect(() => {
    const control = new AbortController();
    const start = setTimeout(() => {
      load<Summary>("summary.json", control.signal)
        .then(setSummary)
        .catch(() => {});
    }, 1200);
    return () => {
      clearTimeout(start);
      control.abort();
    };
  }, []);
  return summary;
}

/** The Citi Bike row as the live scoreboard has it, whether the model is ahead or behind. */
function graded(summary: Summary): { line: string; drawing: Drawing } | null {
  const s = summary.score.day["60"];
  if (!s) return null;
  const [mine, same] = [s.model.toFixed(2), s.no_change.toFixed(2)];
  const level = mine === same;
  const ahead = s.model < s.no_change;
  const by = `${Math.abs(gain(s)).toFixed(1)}%`;
  const day = new Date(summary.feed_at).toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    month: "long",
    day: "numeric",
  });
  const verdict = level
    ? "so the two are level"
    : `so my model is ${ahead ? "winning" : "losing"} by ${by}`;
  return {
    line: level
      ? `${mine}, level with ${same}`
      : `${mine}, ${ahead ? "beating" : "losing to"} ${same}`,
    drawing: {
      bars: [
        { n: Math.round(s.model * 100), big: mine, small: "my forecast" },
        {
          n: Math.round(s.no_change * 100),
          big: same,
          small: "assuming nothing changes",
          them: true,
        },
      ],
      note: `Bikes off on average, an hour ahead, at every station in New York over the 24 hours to ${nyTime(summary.feed_at)} on ${day}. Lower is better, ${verdict}. In the test at busy stations it won by 8.8%. One square is a hundredth of a bike.`,
      alt: `${mine} bikes off for my forecast next to ${same} for assuming nothing changes. Lower is better.`,
    },
  };
}

type Square = {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 1 solid, 0 hollow. */
  fill: number;
  /** 1 comparison color, 0 mine. */
  them: number;
  alpha: number;
};

/** Where every square on screen is right now, read from the stacks that are showing. */
function measure(panel: HTMLElement): Square[] {
  const origin = panel.getBoundingClientRect();
  const squares: Square[] = [];
  for (const svg of panel.querySelectorAll<SVGSVGElement>("svg.sq")) {
    const box = svg.getBoundingClientRect();
    const grid = svg.querySelector(".sq-gap");
    if (!box.width || !grid) continue;
    const n = Number(svg.dataset.n);
    const k = Number(svg.dataset.k);
    const solid = n - Number(svg.dataset.out);
    const size = box.width / k;
    const gap = Number.parseFloat(getComputedStyle(grid).strokeWidth) || 2;
    for (let i = 0; i < n; i++)
      squares.push({
        x: box.left - origin.left + (i % k) * size + gap / 2,
        y: box.bottom - origin.top - (Math.floor(i / k) + 1) * size + gap / 2,
        w: (size - gap) * Math.min(1, n - i),
        h: size - gap,
        fill: i < solid ? 1 : 0,
        them: Number(svg.dataset.them),
        alpha: 1,
      });
  }
  return squares;
}

const TIME = 620;
const STAGGER = 260;
const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
const mix = (a: Square, b: Square, e: number): Square => ({
  x: a.x + (b.x - a.x) * e,
  y: a.y + (b.y - a.y) * e,
  w: a.w + (b.w - a.w) * e,
  h: a.h + (b.h - a.h) * e,
  fill: a.fill + (b.fill - a.fill) * e,
  them: a.them + (b.them - a.them) * e,
  alpha: a.alpha + (b.alpha - a.alpha) * e,
});

function paint(ctx: CanvasRenderingContext2D, squares: Square[]) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  for (const s of squares) {
    if (s.alpha < 0.01 || s.w < 0.3) continue;
    const t = s.them;
    // From #14110f, mine, to white, the comparison.
    const color = `rgb(${20 + 235 * t},${17 + 238 * t},${15 + 240 * t})`;
    if (s.fill > 0.01) {
      ctx.globalAlpha = s.alpha * s.fill;
      ctx.fillStyle = color;
      ctx.fillRect(s.x, s.y, s.w, s.h);
    }
    if (s.fill < 0.99) {
      const line = s.h * 0.12;
      ctx.globalAlpha = s.alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = line;
      ctx.strokeRect(
        s.x + line / 2,
        s.y + line / 2,
        Math.max(0, s.w - line),
        s.h - line,
      );
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Moves the squares from one drawing to the next on a canvas laid over the panel. The drawings
 * themselves are plain SVG; the canvas only exists for the second the squares are in the air.
 * Returns a function to call just before the drawing changes.
 */
function useRearrange(panel: RefObject<HTMLElement | null>, drawing: number) {
  const from = useRef<Square[] | null>(null);
  const flying = useRef<Square[] | null>(null);
  const frame = useRef(0);
  const last = useRef(drawing);

  useLayoutEffect(() => {
    const start = from.current;
    from.current = null;
    if (last.current === drawing) return;
    last.current = drawing;
    const el = panel.current;
    const canvas = el?.querySelector("canvas");
    const ctx = canvas?.getContext("2d");
    if (!el || !canvas || !ctx || !start) return;

    const end = measure(el);
    const count = Math.max(start.length, end.length);
    const a: Square[] = [];
    const b: Square[] = [];
    for (let i = 0; i < count; i++) {
      // Extra squares split off from one that is already there, or shrink away where they stand.
      const s = start[i] ?? {
        ...start[Math.floor(i * 0.618 * (i % 7)) % start.length],
        alpha: 0,
      };
      a.push(s);
      b.push(
        end[i] ?? {
          ...s,
          x: s.x + s.w / 2,
          y: s.y + s.h / 2,
          w: 0,
          h: 0,
          alpha: 0,
        },
      );
    }
    const density = Math.min(3, devicePixelRatio || 1);
    canvas.width = Math.round(el.clientWidth * density);
    canvas.height = Math.round(el.clientHeight * density);
    ctx.setTransform(density, 0, 0, density, 0, 0);
    el.dataset.moving = "";
    paint(ctx, a);

    const began = performance.now();
    const step = (time: number) => {
      let busy = false;
      flying.current = a.map((s, i) => {
        const u = (time - began - (STAGGER * (i % 97)) / 97) / TIME;
        if (u < 1) busy = true;
        return mix(s, b[i], ease(Math.max(0, Math.min(1, u))));
      });
      if (busy) {
        paint(ctx, flying.current);
        frame.current = requestAnimationFrame(step);
        return;
      }
      flying.current = null;
      delete el.dataset.moving;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    frame.current = requestAnimationFrame(step);
  }, [panel, drawing]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return useCallback(() => {
    cancelAnimationFrame(frame.current);
    const el = panel.current;
    if (!el) return;
    // The canvas paints in the site's own colors, so it also sits out when the system sets them.
    if (
      matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)")
        .matches
    ) {
      from.current = null;
      return;
    }
    from.current = flying.current ?? measure(el);
  }, [panel]);
}
