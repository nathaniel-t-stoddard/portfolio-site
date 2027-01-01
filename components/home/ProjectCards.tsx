import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import type { Work } from "@/lib/work";

/** The actions a project has, in a fixed order; only those with a working destination are shown. */
export function ProjectActions({ w, compact }: { w: Work; compact?: boolean }) {
  const size = compact ? " btn-sm" : "";
  const study = w.caseStudy !== w.demo?.href;
  return (
    <div className="project-actions">
      {w.demo && (
        <a className={`btn btn-primary${size}`} href={w.demo.href}>
          {w.demo.label}
        </a>
      )}
      {w.product && (
        <a className={`btn btn-primary${size}`} href={w.product}>
          Visit product
          <span className="sr-only"> (opens {new URL(w.product).host})</span>
          <span aria-hidden="true"> ↗</span>
        </a>
      )}
      {study && (
        <Link className={`btn btn-secondary${size}`} href={w.caseStudy}>
          Read case study
        </Link>
      )}
      {w.github && (
        <a className={`btn btn-ghost${size}`} href={w.github}>
          GitHub<span className="sr-only"> repository for {w.name}</span>
          <span aria-hidden="true"> ↗</span>
        </a>
      )}
    </div>
  );
}

/** Deployment status and what the demo or data is. */
export function ProjectMeta({ w }: { w: Work }) {
  return (
    <p className="project-meta">
      <span
        className={`status ${w.status.startsWith("Live") ? "status-live" : "status-demo"}`}
      >
        {w.status}
      </span>
      <span className="project-demotype">{w.demoType}</span>
    </p>
  );
}

function Shot({
  w,
  sizes,
  priority,
}: {
  w: Work;
  sizes: string;
  priority?: boolean;
}) {
  return (
    // The screenshot also opens the case study, so it is one more way in rather than a dead picture.
    <Link className="project-shot" href={w.caseStudy} tabIndex={-1}>
      {/* Shares a name with the case study's hero, so the picture glides into place on navigation. */}
      <ViewTransition name={`shot-${w.slug}`} share="morph" default="none">
        <Image
          src={w.image.src}
          alt={w.image.alt}
          width={1440}
          height={900}
          sizes={sizes}
          priority={priority}
          loading={priority ? undefined : "lazy"}
        />
      </ViewTransition>
    </Link>
  );
}

/** Flagship: a large row with the screenshot, the problem, the solution and my role. */
export function Flagship({ w, index }: { w: Work; index: number }) {
  return (
    <article
      className={`flagship${index % 2 ? " is-flipped" : ""}`}
      aria-labelledby={`fl-${w.slug}`}
    >
      <Shot w={w} sizes="(min-width: 1024px) 640px, 100vw" />
      <div className="flagship-body">
        <ProjectMeta w={w} />
        <h3 id={`fl-${w.slug}`} className="project-title">
          <Link href={w.caseStudy}>
            <ViewTransition
              name={`title-${w.slug}`}
              share="morph"
              default="none"
            >
              <span>{w.name}</span>
            </ViewTransition>
          </Link>
        </h3>
        <p className="project-subtitle">{w.subtitle}</p>
        <p className="project-summary">{w.summary}</p>
        <dl className="flagship-facts">
          <div>
            <dt>Problem</dt>
            <dd>{w.problem}</dd>
          </div>
          <div>
            <dt>Solution</dt>
            <dd>{w.solution}</dd>
          </div>
          <div>
            <dt>My role</dt>
            <dd>{w.role}</dd>
          </div>
        </dl>
        <div className="flagship-outcomes">
          {[w.outcome, w.secondary].filter(Boolean).map((s) => (
            <p key={s?.value} className="outcome">
              <strong>{s?.value}</strong>
              <span>{s?.label}</span>
            </p>
          ))}
        </div>
        <ul className="chips" aria-label="Technologies">
          {w.tech.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <ProjectActions w={w} />
      </div>
    </article>
  );
}

/** Additional projects and products: a card with the screenshot, one outcome and the actions. */
export function ProjectCard({ w }: { w: Work }) {
  return (
    <article className="pcard" aria-labelledby={`pc-${w.slug}`}>
      <Shot
        w={w}
        sizes="(min-width: 1024px) 420px, (min-width: 640px) 50vw, 100vw"
      />
      <div className="pcard-body">
        <ProjectMeta w={w} />
        <h3 id={`pc-${w.slug}`} className="project-title">
          <Link href={w.caseStudy}>
            <ViewTransition
              name={`title-${w.slug}`}
              share="morph"
              default="none"
            >
              <span>{w.name}</span>
            </ViewTransition>
          </Link>
        </h3>
        <p className="project-subtitle">{w.subtitle}</p>
        <p className="project-summary">{w.summary}</p>
        <p className="outcome">
          <strong>{w.outcome.value}</strong>
          <span>{w.outcome.label}</span>
        </p>
        <ul className="chips" aria-label="Technologies">
          {w.tech.slice(0, 5).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <ProjectActions w={w} compact />
      </div>
    </article>
  );
}
