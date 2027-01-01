import Link from "next/link";
import type { ReactNode } from "react";
import { ViewTransition } from "react";
import { TocSpy } from "./TocSpy";

export type StudySection = { id: string; title: string; body: ReactNode };
export type StudyAction = { label: string; href: string; primary?: boolean };

/**
 * The one case-study template: header with status, actions and headline figures, then numbered
 * sections beside a sticky table of contents. Every case study, engineering or product, uses it.
 */
export function Study({
  kicker,
  title,
  lead,
  status,
  actions,
  chips,
  figures,
  media,
  sections,
  rail,
  next,
  morph,
}: {
  kicker: string;
  title: string;
  lead: string;
  status?: { label: string; live?: boolean; note?: string };
  actions: StudyAction[];
  chips: string[];
  figures: { value: string; label: string }[];
  media?: ReactNode;
  sections: StudySection[];
  rail?: ReactNode;
  next?: { href: string; title: string };
  /** The project slug, when a home card shares this page's hero and title for a view transition. */
  morph?: string;
}) {
  return (
    <article className="study">
      <div className="read-progress" aria-hidden="true" />
      <header className="study-head">
        <p className="study-crumb">
          <Link href="/work">
            <span aria-hidden="true">← </span>All work
          </Link>
          <span aria-hidden="true">/</span>
          <span>{kicker}</span>
        </p>
        {status && (
          <p className="project-meta">
            <span
              className={`status ${status.live ? "status-live" : "status-demo"}`}
            >
              {status.label}
            </span>
            {status.note && (
              <span className="project-demotype">{status.note}</span>
            )}
          </p>
        )}
        <h1>
          {morph ? (
            <ViewTransition
              name={`title-${morph}`}
              share="morph"
              default="none"
            >
              <span>{title}</span>
            </ViewTransition>
          ) : (
            title
          )}
        </h1>
        <p className="study-lead">{lead}</p>
        <div className="project-actions">
          {actions.map((a) => {
            const external = a.href.startsWith("http");
            return (
              <a
                key={a.label}
                className={`btn ${a.primary ? "btn-primary" : "btn-secondary"}`}
                href={a.href}
              >
                {a.label}
                {external && (
                  <>
                    <span aria-hidden="true">↗</span>
                    <span className="sr-only"> (separate site)</span>
                  </>
                )}
              </a>
            );
          })}
        </div>
        <ul className="chips" aria-label="Built with">
          {chips.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {figures.length > 0 && (
          <dl className="study-figures">
            {figures.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      {morph && media ? (
        <ViewTransition name={`shot-${morph}`} share="morph" default="none">
          <div>{media}</div>
        </ViewTransition>
      ) : (
        media
      )}

      <div className="study-body">
        <div className="study-main">
          {sections.map((s, i) => (
            <section
              key={s.id}
              aria-labelledby={`${s.id}-title`}
              className="study-section"
            >
              <h2 id={s.id}>
                <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <span className="heading-title" id={`${s.id}-title`}>
                  {s.title}
                </span>
                {/* A link to this section, for sharing it; the section's name comes from the title alone. */}
                <a
                  className="heading-anchor"
                  href={`#${s.id}`}
                  aria-label={`Link to the ${s.title} section`}
                >
                  #
                </a>
              </h2>
              {s.body}
            </section>
          ))}
        </div>
        <aside className="study-rail" aria-label="On this page">
          <div className="rail-card">
            <p className="key-label">On this page</p>
            <ol className="rail-toc">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.title}</a>
                </li>
              ))}
            </ol>
            <TocSpy />
            {rail}
          </div>
        </aside>
      </div>

      {next && (
        <Link className="study-next" href={next.href}>
          <span className="key-label">Next case study</span>
          <span className="study-next-title">
            {next.title} <span aria-hidden="true">→</span>
          </span>
        </Link>
      )}
    </article>
  );
}

/** Repository links and the reproduce command, for the rail. */
export function RailLinks({
  links,
  command,
}: {
  links: [string, string][];
  command?: string;
}) {
  return (
    <>
      <p className="key-label">Repository</p>
      <ul className="rail-links">
        {links.map(([label, href]) => (
          <li key={label}>
            <a href={href}>
              {label}
              <span className="sr-only"> (separate site)</span>
              <span aria-hidden="true"> ↗</span>
            </a>
          </li>
        ))}
      </ul>
      {command && (
        <>
          <p className="key-label">Reproduce the numbers</p>
          <pre className="rail-command">
            <code>{command}</code>
          </pre>
        </>
      )}
    </>
  );
}
