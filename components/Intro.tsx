import { site } from "@/lib/site";
import { Icon, icons } from "./Icon";
import { QueryDemo } from "./QueryDemo";
import { SectionLink } from "./SectionLink";
import { KeyValue, MediaFrame } from "./ui";

// Every value here is a fact from lib/experience.ts, lib/site.ts or the projects themselves.
const identity = [
  { key: "Role", value: "Senior Data Scientist, GDIT" },
  { key: "Based", value: site.location },
  { key: "Experience", value: "Since 2017: U.S. Air Force, then GDIT" },
  { key: "Focus", value: "Data platforms, AI agents, full-stack apps" },
  { key: "Stack", value: "Foundry, Python, TypeScript, React, Postgres" },
];

/** The hero: what I do and where, the live RollCall console as proof, then the facts. */
export function Intro() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-text">
        <p className="hero-status">
          <span className="key-label">
            <span aria-hidden="true">&gt; </span>Availability
          </span>
          <span className="hero-status-value">
            <i aria-hidden="true" />
            {site.availability}
          </span>
        </p>
        <h1 id="hero-title">
          Building the systems <span className="nowrap">behind the</span>{" "}
          <em>decisions</em>.
        </h1>
        <p className="hero-lead">
          I design and ship data platforms, AI agents and the apps people run
          them through, from the interface to the database. Today I do it for
          U.S. Central Command at GDIT.
        </p>
        <div className="hero-actions">
          <SectionLink to="work" className="ui-button ui-button-primary">
            <span>View work</span>
            <Icon d={icons.arrow} size={16} />
          </SectionLink>
          <SectionLink to="about" className="ui-button ui-button-secondary">
            <span>About me</span>
          </SectionLink>
          {site.resume && (
            <a className="ui-button ui-button-secondary" href={site.resume}>
              <span>Download CV</span>
              <span aria-hidden="true">↓</span>
            </a>
          )}
        </div>
        <SectionLink to="work" className="hero-scroll">
          <span className="key-label">
            <span aria-hidden="true">&gt; </span>Scroll
          </span>
          <span className="hero-scroll-arrow" aria-hidden="true">
            ↓
          </span>
        </SectionLink>
      </div>
      <div className="hero-media">
        <MediaFrame>
          <QueryDemo />
        </MediaFrame>
        <KeyValue pairs={identity} />
      </div>
    </section>
  );
}
