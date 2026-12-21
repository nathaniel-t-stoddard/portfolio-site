import { Gallery } from "@/components/Gallery";
import type { Section } from "@/components/SectionLink";
import { projects } from "@/lib/projects";

const descriptions: Record<string, string> = {
  "foundry-fleet-readiness": "Plan maintenance and see which aircraft can fly.",
  "secure-rag-platform":
    "Ask questions across documents with permission-aware retrieval.",
  "agentic-procure-to-pay":
    "Match invoices and investigate exceptions with an AI agent.",
  "foundry-aml-investigations":
    "Trace transactions and rank alerts for investigators.",
  "mlops-predictive-maintenance":
    "Predict engine life and monitor model drift.",
};

/** The one-page home, rendered at / and at each section's own URL. */
export function Home({ section }: { section?: Section }) {
  return (
    <Gallery
      section={section}
      studies={projects.map((p) => ({
        name: p.title,
        category: "AI & data",
        summary: descriptions[p.slug],
        href: `/work/${p.slug}`,
        shots: p.shots.map((s) => `/work/${p.slug}/${s.file}`),
        tags: p.stack.slice(0, 3),
        detail: p.summary,
      }))}
    />
  );
}
