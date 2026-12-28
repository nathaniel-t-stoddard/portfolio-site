import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { WorkLd } from "@/components/JsonLd";
import { BarChart } from "@/components/study/BarChart";
import { OntologyExplorer } from "@/components/study/OntologyExplorer";
import { PersonaCompare } from "@/components/study/PersonaCompare";
import { RailLinks, Study, type StudySection } from "@/components/study/Study";
import { charts } from "@/lib/charts";
import { bySlug, docUrl, projects, repoUrl } from "@/lib/projects";
import { work, bySlug as workBySlug } from "@/lib/work";

// Every case study is prerendered whole: the content depends on the slug, so there is no shared shell to stream
// into, and readers usually arrive from a link rather than a client navigation.
export const instant = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/work/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = bySlug(slug);
  return p
    ? {
        title: p.title,
        description: p.summary,
        alternates: { canonical: `/work/${p.slug}` },
        openGraph: { images: [`/work/${p.slug}/${p.shots[0].file}`] },
      }
    : {};
}

// Lifecycle projects read as a sequence of stages; the rest as an architecture walk-through.
const lifecycle = new Set([
  "agentic-procure-to-pay",
  "mlops-predictive-maintenance",
]);

export default async function CaseStudy({ params }: PageProps<"/work/[slug]">) {
  const { slug } = await params;
  const p = bySlug(slug);
  const w = workBySlug(slug);
  if (!p || !w) notFound();
  const [hero, ...more] = p.shots;
  // Next in the site's own order, skipping anything without a case study of this template.
  const order = work.filter(
    (x) =>
      projects.some((q) => q.slug === x.slug) ||
      x.caseStudy.startsWith("/work/"),
  );
  const after =
    order[(order.findIndex((x) => x.slug === slug) + 1) % order.length];

  const sections: StudySection[] = [
    { id: "problem", title: "The problem", body: <p>{p.problem}</p> },
    {
      id: "approach",
      title: "Approach and my role",
      body: (
        <>
          <p>{w.solution}</p>
          <p className="study-role">
            <strong>My role.</strong> {w.role}
          </p>
        </>
      ),
    },
    { id: "data", title: "The data", body: <p>{p.data}</p> },
    {
      id: "how",
      title: lifecycle.has(slug) ? "The lifecycle" : "How it works",
      body: (
        <ol
          className={`study-steps ${lifecycle.has(slug) ? "is-lifecycle" : ""}`}
        >
          {p.flow.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      ),
    },
  ];
  if (slug === "foundry-fleet-readiness")
    sections.push({
      id: "explore",
      title: "Explore the ontology",
      body: (
        <>
          <p>
            Nine object types, eleven links, six Actions and three Functions,
            read from the repository’s{" "}
            <a href={docUrl(p, "foundry/ontology/ontology.yaml")}>
              ontology definition
            </a>
            . Pick a type to see what links to it and which governed operations
            can change it.
          </p>
          <OntologyExplorer />
        </>
      ),
    });
  if (slug === "secure-rag-platform")
    sections.push({
      id: "explore",
      title: "Same question, six personas",
      body: <PersonaCompare />,
    });
  sections.push(
    {
      id: "results",
      title: "Measured results",
      body: (
        <>
          {(charts[slug] ?? []).map((c) => (
            <BarChart key={c.title} chart={c} />
          ))}
          <div className="study-table">
            <table className="data-table">
              <caption className="sr-only">All measured results</caption>
              <thead>
                <tr>
                  <th scope="col">Measure</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {p.results.map((r) => (
                  <tr key={r.measure}>
                    <td>{r.measure}</td>
                    <td>{r.result}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="study-aside">
            Produced by <code>{p.measuredBy}</code> on an M3 Pro laptop. Method,
            hardware and full tables are in the{" "}
            <a href={docUrl(p, "docs/benchmarks.md")}>
              benchmark report<span className="sr-only"> (separate site)</span>
            </a>
            .
          </p>
        </>
      ),
    },
    {
      id: "decisions",
      title: "Decisions worth defending",
      body: (
        <>
          <ul className="study-list">
            {p.decisions.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <p className="study-aside">
            <a href={`${repoUrl(p)}/tree/main/docs/adr`}>
              The architecture decision records
              <span className="sr-only"> (separate site)</span>
            </a>{" "}
            give the alternatives and trade-offs.
          </p>
        </>
      ),
    },
    {
      id: "limits",
      title: "What the numbers don’t show",
      body: (
        <ul className="study-list">
          {p.caveats.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      ),
    },
    {
      id: "screens",
      title: "More of the app",
      body: (
        <div className="study-shots">
          {more.map((s) => (
            <figure key={s.file}>
              <Image
                src={`/work/${p.slug}/${s.file}`}
                alt={s.alt}
                width={2880}
                height={1800}
                sizes="(min-width: 1024px) 420px, 92vw"
              />
              <figcaption>{s.caption}</figcaption>
            </figure>
          ))}
        </div>
      ),
    },
  );

  const actions = [
    ...(p.demo
      ? [{ label: p.demo.label, href: p.demo.href, primary: true }]
      : []),
    { label: "Source on GitHub", href: repoUrl(p), primary: !p.demo },
    { label: "Benchmark report", href: docUrl(p, "docs/benchmarks.md") },
  ];

  return (
    <>
      <WorkLd w={w} />
      <Study
        kicker={w.tier === "flagship" ? "Flagship case study" : "Case study"}
        title={p.title}
        lead={p.summary}
        status={{
          label: w.status,
          live: w.status.startsWith("Live"),
          note: w.demoType,
        }}
        actions={actions}
        chips={p.stack}
        figures={p.highlights}
        media={
          <figure className="study-hero">
            <div className="project-shot">
              <Image
                src={`/work/${p.slug}/${hero.file}`}
                alt={hero.alt}
                width={2880}
                height={1800}
                loading="eager"
                fetchPriority="high"
                sizes="(min-width: 1280px) 1200px, 92vw"
              />
            </div>
            <figcaption>{hero.caption}</figcaption>
          </figure>
        }
        sections={sections}
        rail={
          <RailLinks
            links={[
              ["Source", repoUrl(p)],
              ["Architecture", docUrl(p, "docs/architecture.md")],
              ["Decision records", `${repoUrl(p)}/tree/main/docs/adr`],
              ["Benchmark report", docUrl(p, "docs/benchmarks.md")],
            ]}
            command={p.measuredBy}
          />
        }
        next={after && { href: after.caseStudy, title: after.name }}
      />
    </>
  );
}
