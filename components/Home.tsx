import { About } from "@/components/About";
import { Backdrop } from "@/components/Backdrop";
import { Gallery } from "@/components/Gallery";
import type { Section } from "@/components/SectionLink";
import { docUrl, projects, repoUrl } from "@/lib/projects";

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

// Short filter tags, each drawn from the project's stack in lib/projects.ts.
const tags: Record<string, string[]> = {
  "foundry-fleet-readiness": [
    "Palantir Foundry",
    "AI agents",
    "Optimization",
    "FastAPI",
    "Next.js",
    "Terraform",
  ],
  "secure-rag-platform": [
    "RAG",
    "PostgreSQL",
    "Security",
    "FastAPI",
    "Next.js",
    "Terraform",
  ],
  "agentic-procure-to-pay": [
    "AI agents",
    "MCP",
    "Workflows",
    "FastAPI",
    "Next.js",
    "Terraform",
  ],
  "foundry-aml-investigations": [
    "Palantir Foundry",
    "Entity resolution",
    "Machine learning",
    "FastAPI",
    "Next.js",
    "Terraform",
  ],
  "mlops-predictive-maintenance": [
    "MLOps",
    "Machine learning",
    "PyTorch",
    "FastAPI",
    "Next.js",
    "Terraform",
  ],
};

/** The one-page home, rendered at / and at each section's own URL. */
export function Home({ section }: { section?: Section }) {
  return (
    <Gallery
      section={section}
      backdrop={<Backdrop />}
      about={<About />}
      studies={projects.map((p) => ({
        name: p.title,
        category: "AI & data" as const,
        summary: descriptions[p.slug],
        href: `/work/${p.slug}`,
        shots: p.shots.map((s) => ({
          src: `/work/${p.slug}/${s.file}`,
          caption: s.caption,
        })),
        tags: tags[p.slug] ?? p.stack.slice(0, 4),
        detail: p.summary,
        actions: [
          {
            label: "Measured results",
            detail: "Every figure, with the command that produced it",
            href: `/work/${p.slug}#results`,
            icon: "chart",
          },
          {
            label: "How it works",
            detail: "The flow from raw data to the screen",
            href: `/work/${p.slug}#how`,
            icon: "flow",
          },
          {
            label: "Architecture",
            detail: "Components, data stores and trade-offs",
            href: docUrl(p, "docs/architecture.md"),
            icon: "layers",
          },
          {
            label: "Source code",
            detail: "The repository, tests and benchmark scripts",
            href: repoUrl(p),
            icon: "code",
          },
        ],
      }))}
    />
  );
}
