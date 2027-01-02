import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkLd } from "@/components/JsonLd";
import { OntologyExplorer } from "@/components/study/OntologyExplorer";
import { PersonaCompare } from "@/components/study/PersonaCompare";
import { PipelineDemo } from "@/components/study/PipelineDemo";
import {
  Check,
  Hero,
  Measured,
  Next,
  Opening,
  Pair,
  Part,
  type Picture,
  Pictures,
  Points,
  Steps,
} from "@/components/study/Study";
import { clip } from "@/lib/clip";
import { bySlug, docUrl, projects, repoUrl } from "@/lib/projects";
import { results } from "@/lib/results";
import { after, bySlug as workBySlug } from "@/lib/work";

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
        description: clip(p.summary),
        alternates: { canonical: `/work/${p.slug}` },
      }
    : {};
}

export default async function CaseStudy({ params }: PageProps<"/work/[slug]">) {
  const { slug } = await params;
  const p = bySlug(slug);
  const w = workBySlug(slug);
  if (!p || !w) notFound();
  const { drawing } = results[slug];
  const [hero, ...more] = p.shots.map(
    (s): Picture => ({
      src: `/work/${p.slug}/${s.file}`,
      alt: s.alt,
      caption: s.caption,
      width: 2880,
      height: 1800,
    }),
  );

  return (
    <article>
      <WorkLd w={w} />
      <Opening
        title={p.title}
        lead={p.summary}
        actions={[
          ...(p.demo ? [{ label: p.demo.label, href: p.demo.href }] : []),
          { label: "Code", href: repoUrl(p) },
        ]}
        // The drawing already shows one of the headline figures, so the list holds the others.
        facts={[
          ...p.highlights.filter((h) => !h.drawn),
          { value: w.status, label: w.demoType },
        ]}
        drawing={drawing}
      />
      <Hero {...hero} />
      <Pair
        parts={[
          { id: "problem", title: "The problem", body: <p>{p.problem}</p> },
          {
            id: "approach",
            title: "What I built",
            body: (
              <>
                <p>{w.solution}</p>
                <p>{w.role}</p>
              </>
            ),
          },
        ]}
      />
      <Steps
        id="how"
        title="How it works"
        steps={p.flow.map((s) => ({ key: s, text: s }))}
      />
      {slug === "foundry-fleet-readiness" && <PipelineDemo />}
      {slug === "foundry-fleet-readiness" && (
        <OntologyExplorer
          source={docUrl(p, "foundry/ontology/ontology.yaml")}
        />
      )}
      {slug === "secure-rag-platform" && <PersonaCompare />}
      <Part id="data" title="The data">
        <p>{p.data}</p>
      </Part>
      <Measured slug={slug} rows={p.results}>
        <p>
          Measured on an M3 Pro laptop. The{" "}
          <a href={docUrl(p, "docs/benchmarks.md")}>benchmark report</a> has the
          method, the hardware and the full tables.
        </p>
      </Measured>
      <Pair
        parts={[
          {
            id: "decisions",
            title: "Decisions worth defending",
            body: (
              <>
                <Points items={p.decisions} />
                <p>
                  The{" "}
                  <a href={`${repoUrl(p)}/tree/main/docs/adr`}>
                    decision records
                  </a>{" "}
                  give the alternatives and the trade-offs.
                </p>
              </>
            ),
          },
          {
            id: "limits",
            title: "What the numbers don’t show",
            body: <Points items={p.caveats} hollow />,
          },
        ]}
      />
      <Pictures name={w.name} pictures={more} />
      <Check
        links={[
          { label: "Code", href: repoUrl(p) },
          { label: "Architecture", href: docUrl(p, "docs/architecture.md") },
          {
            label: "Decision records",
            href: `${repoUrl(p)}/tree/main/docs/adr`,
          },
          { label: "Benchmark report", href: docUrl(p, "docs/benchmarks.md") },
        ]}
        command={p.measuredBy}
        stack={p.stack}
      />
      <Next slug={after(slug)} />
    </article>
  );
}
