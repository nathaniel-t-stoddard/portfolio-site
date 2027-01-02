import type { Metadata } from "next";
import { IconButton } from "@/components/IconButton";
import { Mark } from "@/components/Mark";
import { Squares } from "@/components/Squares";
import { Points, Steps } from "@/components/study/Study";
import { results } from "@/lib/results";

// A hidden page for checking the shared parts by eye in both themes.
// Not linked from the site, not in the sitemap, and marked noindex.
export const metadata: Metadata = {
  title: "Style guide",
  robots: { index: false, follow: false },
};

const fixed = [
  ["ink", "text, buttons, my squares"],
  ["hot", "one field per screen"],
  ["white", "what mine is measured against"],
];
const perTheme = [
  ["ground", "the page"],
  ["raised", "a row under the pointer"],
  ["inset", "inputs"],
  ["band", "a section in ink"],
  ["other", "the comparison, off orange"],
];

const miss = results["secure-rag-platform"].drawing;
const many = results["secure-rag-platform"].more[0];

function Swatches({ of }: { of: string[][] }) {
  return (
    <ul className="guide-colors">
      {of.map(([name, use]) => (
        <li key={name}>
          <i style={{ background: `var(--${name})` }} />
          <b>--{name}</b>
          <span>{use}</span>
        </li>
      ))}
    </ul>
  );
}

function Parts({ theme }: { theme: "light" | "dark" }) {
  return (
    <div className="guide-theme" data-theme={theme}>
      <div className="part">
        <h2>{theme === "light" ? "Light" : "Dark"}</h2>
        <div>
          <p>
            Every part below is the one the site uses. Body text is B612, with a{" "}
            <a href="/styleguide">link</a> and <code>code in B612 Mono</code>.
          </p>
        </div>
      </div>
      <div className="guide-row">
        <Mark />
        <button type="button" className="btn">
          Main action
        </button>
        <button type="button" className="btn btn-line">
          Second action
        </button>
        <button type="button" className="btn" disabled>
          Disabled
        </button>
        <button type="button" className="link-button">
          Small action
        </button>
        <IconButton
          label="Search"
          icon="M13 13l5 5M14.5 8.25a6.25 6.25 0 1 1-12.5 0 6.25 6.25 0 0 1 12.5 0Z"
        />
      </div>
      <Swatches of={fixed} />
      <Swatches of={perTheme} />
      <div className="guide-draw">
        <Squares bars={miss.bars} alt={miss.alt} />
      </div>
      <div className="hot guide-draw">
        <Squares bars={miss.bars} alt={miss.alt} />
      </div>
      <div className="band guide-draw">
        <Squares bars={many.bars} alt={many.alt} />
      </div>
      <Steps
        id={`steps-${theme}`}
        title={`Steps fill one by one, in ${theme}`}
        steps={["First", "Second", "Third"].map((s) => ({ key: s, text: s }))}
      />
      <div className="pair">
        <div>
          <h3>Solid points</h3>
          <Points items={["Something that was decided", "And another"]} />
        </div>
        <div>
          <h3>Hollow points</h3>
          <Points hollow items={["Something that is missing", "And another"]} />
        </div>
      </div>
    </div>
  );
}

export default function StyleGuide() {
  return (
    <div className="guide">
      <div className="part">
        <h1>Style guide</h1>
        <p>
          Results are counted out in squares. Solid is mine, the other color is
          what mine is measured against, and hollow is a miss. The rules are in
          DESIGN.md.
        </p>
      </div>
      <Parts theme="light" />
      <Parts theme="dark" />
    </div>
  );
}
