import type { Metadata } from "next";
import { icons } from "@/components/Icon";
import {
  Arrow,
  Button,
  Figure,
  FilterTag,
  IconButton,
  KeyValue,
  MediaFrame,
  Panel,
  SectionHead,
  Tag,
} from "@/components/ui";
import { projects } from "@/lib/projects";

// A hidden page for checking the shared components by eye in both themes.
// Not linked from the site, not in the sitemap, and marked noindex.
export const metadata: Metadata = {
  title: "Style guide",
  robots: { index: false, follow: false },
};

const rag =
  projects.find((p) => p.slug === "secure-rag-platform") ?? projects[0];
const search = "m21 21-4.3-4.3M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z";
const moon = "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z";

function Specimens() {
  return (
    <div className="sg-stack">
      <section className="sg-block">
        <SectionHead
          label="Section head"
          link={{ href: "/work", label: "View all" }}
        />
        <Panel>
          <p className="sg-note">Panel, default. Every section sits in one.</p>
        </Panel>
      </section>

      <section className="sg-block">
        <SectionHead label="Panels" />
        <div className="sg-row">
          <Panel variant="inset" className="sg-grow">
            <p className="sg-note">Inset, for code and nested blocks.</p>
          </Panel>
          <Panel
            as="a"
            href={`/work/${rag.slug}`}
            interactive
            className="sg-grow sg-link-panel"
          >
            <p className="sg-note">
              Interactive: hover raises the border <Arrow href="/work" />
            </p>
          </Panel>
        </div>
        <Panel variant="split" className="sg-gap">
          <div>
            <p className="sg-note">Split, left column (7 of 12).</p>
          </div>
          <div>
            <p className="sg-note">Right column (5 of 12).</p>
          </div>
        </Panel>
      </section>

      <section className="sg-block">
        <SectionHead label="Buttons" />
        <div className="sg-row">
          <Button variant="primary" href="/work" icon={icons.arrow}>
            View work
          </Button>
          <Button variant="secondary" href="/about">
            About me
          </Button>
          <Button
            variant="ghost"
            href="https://github.com/nathaniel-t-stoddard"
          >
            Source ↗
          </Button>
          <Button
            variant="filled"
            href="https://github.com/nathaniel-t-stoddard"
          >
            GitHub
          </Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
        </div>
        <div className="sg-row sg-gap">
          <IconButton label="Search" icon={search} />
          <IconButton label="Dark theme" icon={moon} aria-pressed={true} />
        </div>
      </section>

      <section className="sg-block">
        <SectionHead label="Tags and arrows" />
        <div className="sg-row">
          {rag.stack.slice(0, 3).map((t) => (
            <Tag key={t}>{t}</Tag>
          ))}
          <FilterTag selected={false}>Filter</FilterTag>
          <FilterTag selected>Selected filter</FilterTag>
        </div>
        <p className="sg-note sg-gap">
          <a href="/work">
            On this site <Arrow href="/work" />
          </a>
          {"  ·  "}
          <a href="https://chainreact.app">
            Another site <Arrow href="https://chainreact.app" />
          </a>
        </p>
      </section>

      <section className="sg-block">
        <SectionHead label="Figures" />
        <Panel>
          <div className="sg-figures">
            {rag.highlights.map((h) => (
              <Figure key={h.label} value={h.value} label={h.label} />
            ))}
          </div>
          <div className="sg-figures sg-gap">
            {rag.highlights.map((h) => (
              <Figure key={h.label} value={h.value} label={h.label} small />
            ))}
          </div>
        </Panel>
      </section>

      <section className="sg-block">
        <SectionHead label="Key values and frame" />
        <div className="sg-row sg-top">
          <Panel className="sg-grow">
            <KeyValue
              pairs={[
                { key: "Role", value: "Senior Data Scientist, GDIT" },
                { key: "Based", value: "United States · remote" },
                { key: "Focus", value: "Data platforms, AI agents, web apps" },
              ]}
            />
          </Panel>
          <Panel className="sg-grow">
            <KeyValue
              variant="stacked"
              pairs={[
                {
                  key: "Availability",
                  value: "Open to fully remote senior roles",
                },
                { key: "Results", value: rag.highlights[0]?.value ?? "" },
              ]}
            />
          </Panel>
        </div>
        <div className="sg-gap">
          <MediaFrame>
            <Panel variant="inset">
              <p className="sg-note">
                MediaFrame: corner brackets around the console.
              </p>
            </Panel>
          </MediaFrame>
        </div>
      </section>
    </div>
  );
}

export default function StyleGuide() {
  return (
    <div className="styleguide">
      <h1 className="mt-10 font-mono text-2xl">Style guide</h1>
      <p className="mt-2 text-slate">
        The shared components in components/ui, in the dark and light themes.
      </p>
      <div className="sg-themes">
        <div className="sg-theme">
          <p className="sg-theme-name">Dark</p>
          <Specimens />
        </div>
        <div className="sg-theme" data-theme="light">
          <p className="sg-theme-name">Light</p>
          <Specimens />
        </div>
      </div>
    </div>
  );
}
