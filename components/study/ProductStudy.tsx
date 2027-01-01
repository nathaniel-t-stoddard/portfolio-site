import Image from "next/image";
import { WorkLd } from "@/components/JsonLd";
import { Study } from "@/components/study/Study";
import type { Work } from "@/lib/work";

export type ProductFacts = {
  w: Work;
  figures: { value: string; label: string }[];
  hero: { file: string; caption: string; width: number; height: number };
  what: string[];
  flow?: { title: string; steps: string[] };
  security: string[];
  shots: { file: string; caption: string; width: number; height: number }[];
  next: { href: string; title: string };
};

/**
 * A product case study. No repository is linked for products, so this page states only what the
 * product's own public site says, and says what it leaves out.
 */
export function ProductStudy({
  w,
  figures,
  hero,
  what,
  flow,
  security,
  shots,
  next,
}: ProductFacts) {
  const sections = [
    { id: "problem", title: "The problem", body: <p>{w.problem}</p> },
    {
      id: "approach",
      title: "What it does",
      body: (
        <>
          <p>{w.solution}</p>
          <ul className="study-list">
            {what.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      ),
    },
    ...(flow
      ? [
          {
            id: "flow",
            title: flow.title,
            body: (
              <ol className="study-steps is-lifecycle">
                {flow.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            ),
          },
        ]
      : []),
    {
      id: "security",
      title: "Security model",
      body: (
        <ul className="study-list">
          {security.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      ),
    },
    {
      id: "role",
      title: "My role",
      body: <p>{w.role}</p>,
    },
    {
      id: "limits",
      title: "What this page doesn’t claim",
      body: (
        <ul className="study-list">
          <li>
            No public repository is linked, so the facts here come from the
            product’s own public site.
          </li>
          <li>
            No usage, customer or revenue figures are given, because none are
            published.
          </li>
          <li>No compliance certification is claimed.</li>
        </ul>
      ),
    },
    {
      id: "screens",
      title: "Screens",
      body: (
        <div className="study-shots">
          {shots.map((s) => (
            <figure key={s.file}>
              <Image
                src={`/work/${w.slug}/${s.file}`}
                alt={s.caption}
                width={s.width}
                height={s.height}
                sizes="(min-width: 1024px) 420px, 92vw"
              />
              <figcaption>{s.caption}</figcaption>
            </figure>
          ))}
        </div>
      ),
    },
  ];
  return (
    <>
      <WorkLd w={w} />
      <Study
        kicker="Product"
        title={w.name}
        morph={w.slug}
        lead={w.summary}
        status={{ label: w.status, live: true, note: w.subtitle }}
        actions={[
          { label: "Visit product", href: w.product ?? "", primary: true },
        ]}
        chips={w.tech}
        figures={figures}
        media={
          <figure className="study-hero">
            <div className="project-shot">
              <Image
                src={`/work/${w.slug}/${hero.file}`}
                alt={w.image.alt}
                width={hero.width}
                height={hero.height}
                loading="eager"
                fetchPriority="high"
                sizes="(min-width: 1280px) 1200px, 92vw"
              />
            </div>
            <figcaption>{hero.caption}</figcaption>
          </figure>
        }
        sections={sections}
        next={next}
      />
    </>
  );
}
