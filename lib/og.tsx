import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { markPath } from "@/components/Mark";
import { results } from "@/lib/results";
import {
  type Bar,
  columnsFor,
  gridPath,
  hollowPath,
  rowsFor,
  SPACE,
  stackPath,
} from "@/lib/squares";
import type { Work } from "@/lib/work";

// The picture a link shows when it is shared: the page's own first screen, with the result in squares
// on orange and the name beside it. Rendered at build time, from the same figures as the page.
export const ogSize = { width: 1200, height: 630 };

const INK = "#14110f";
const HOT = "#ff4f00";
const PANEL = 700;
const EDGE = 44;

// Read synchronously, once: that is what lets Next draw the cards at build time.
const font = (file: string) =>
  readFileSync(join(process.cwd(), "assets/fonts", file));
const regular = font("B612-Regular.ttf");
const bold = font("B612-Bold.ttf");

/** The two products publish no measured result, so their cards show the product. */
const pictures: Record<string, string> = {
  chainreact: "chainreact/product.jpg",
  okrunit: "okrunit/home.jpg",
};

function Drawn({ bars }: { bars: Bar[] }) {
  const width = PANEL - EDGE * 2;
  const label = 150;
  const height = ogSize.height - EDGE * 2 - label;
  const { k } = columnsFor(bars, width, height);
  const across = bars.length * k + SPACE * (bars.length - 1);
  const down = Math.max(...bars.map((b) => rowsFor(b.n, k)));
  const size = Math.floor(Math.min(width / across, height / down));
  // A digit is about half as wide as it is tall, so narrow stacks get smaller figures.
  const room = bars.length > 1 ? size * (k + SPACE) - 18 : width;
  const figure = Math.min(76, ...bars.map((b) => room / (b.big.length * 0.53)));
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: size * SPACE,
        height: "100%",
      }}
    >
      {bars.map((b) => (
        <div
          key={b.big + b.small}
          style={{
            display: "flex",
            flexDirection: "column",
            width: size * k,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: figure,
              fontWeight: 700,
              lineHeight: 1,
              letterSpacing: "-0.045em",
              whiteSpace: "nowrap",
            }}
          >
            {b.big}
          </div>
          <div
            style={{
              display: "flex",
              width: size * (k + 1),
              margin: "8px 0 16px",
              fontSize: 25,
              lineHeight: 1.2,
            }}
          >
            {b.small}
          </div>
          <svg
            width={size * k}
            height={size * rowsFor(b.n, k)}
            viewBox={`0 0 ${k} ${rowsFor(b.n, k)}`}
            aria-hidden="true"
          >
            <path fill={b.them ? "#ffffff" : INK} d={stackPath(b.n, k)} />
            {b.out ? <path fill={HOT} d={hollowPath(b.n, b.out, k)} /> : null}
            <path
              fill="none"
              stroke={HOT}
              strokeWidth={Math.max(0.08, 2 / size)}
              d={gridPath(k, rowsFor(b.n, k))}
            />
          </svg>
        </div>
      ))}
    </div>
  );
}

/** One share card: a drawing or a screenshot on the left, the words on the right. */
export function card({
  title,
  line,
  bars,
  picture,
}: {
  title: string;
  line: string;
  bars?: Bar[];
  picture?: string;
}) {
  const photo =
    picture &&
    readFileSync(join(process.cwd(), "public/work", picture), "base64");
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: "#e9ecee",
        color: INK,
        fontFamily: "B612",
      }}
    >
      <div
        style={{
          display: "flex",
          width: PANEL,
          height: "100%",
          padding: EDGE,
          background: HOT,
        }}
      >
        {bars && <Drawn bars={bars} />}
        {photo && (
          // biome-ignore lint/performance/noImgElement: this is drawn into a picture, not a page
          <img
            src={`data:image/jpeg;base64,${photo}`}
            alt=""
            width={PANEL - EDGE * 2}
            height={ogSize.height - EDGE * 2}
            style={{ objectFit: "cover", objectPosition: "left top" }}
          />
        )}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: ogSize.width - PANEL,
          padding: EDGE,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              columnGap: 14,
              fontSize: title.length > 20 ? 54 : 64,
              fontWeight: 700,
              lineHeight: 1.04,
              letterSpacing: "-0.035em",
            }}
          >
            {/* Word by word, so a name with hyphens doesn't break at one. */}
            {title.split(" ").map((word) => (
              <div key={word} style={{ display: "flex", whiteSpace: "nowrap" }}>
                {word}
              </div>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 22,
              fontSize: 30,
              lineHeight: 1.35,
            }}
          >
            {line}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            fontSize: 25,
          }}
        >
          <svg
            width="58"
            height="58"
            viewBox="0 0 48.7 48.7"
            aria-hidden="true"
          >
            <path fill={INK} d={markPath} />
          </svg>
          nathaniel-stoddard.com
        </div>
      </div>
    </div>,
    {
      ...ogSize,
      fonts: [
        { name: "B612", data: regular, weight: 400, style: "normal" },
        { name: "B612", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}

/** The card for one project. */
export function workCard(w: Work) {
  return card({
    title: w.name,
    line: results[w.slug]?.card ?? w.subtitle,
    bars: results[w.slug]?.drawing.bars,
    picture: pictures[w.slug],
  });
}
