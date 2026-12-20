import type { Metadata } from "next";
import Link from "next/link";
import { Ledger } from "@/components/Ledger";
import { projects } from "@/lib/projects";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const excerpt = [
  {
    figure: "0 leaks",
    claim:
      "A document assistant that never shows a reader a passage above their clearance",
    slug: "secure-rag-platform",
    command: "make eval",
  },
  {
    figure: "42 vs 223",
    claim:
      "Reviews an AML investigator needs to reach 80% of SARs, ranked queue vs rules",
    slug: "foundry-aml-investigations",
    command: "make eval",
  },
  {
    figure: "0 duplicates",
    claim:
      "ERP postings while the ERP failed one request in ten, across eight workers",
    slug: "agentic-procure-to-pay",
    command: "make bench",
  },
];

const principles = [
  {
    title: "Numbers come from commands",
    body: "Each figure is written by a benchmark or eval command and committed with its date, hardware and data size. Limitations sit next to results.",
  },
  {
    title: "Models propose, people decide",
    body: "Agents and copilots get read and propose tools only. Payments, filings and Actions need a person with the right role, enforced by the server.",
  },
  {
    title: "Security lives where it can't be skipped",
    body: "Row-level security in Postgres, signed access contexts, separation of duties as data, and evals that fail the build on a single leak.",
  },
  {
    title: "Runs on a laptop, deploys to the cloud",
    body: "Docker Compose brings up each system seeded. Terraform targets Cloud Run; the flagships also install with Helm, tested on kind in CI.",
  },
];

export default function Home() {
  return (
    <>
      <section className="pt-20 sm:pt-28" aria-labelledby="intro">
        <h1
          id="intro"
          className="max-w-4xl font-semibold text-3xl leading-[1.12] tracking-[-0.015em] sm:text-4xl"
        >
          I build AI and data systems for the people who have to act on them,
          and I measure every claim they make.
        </h1>
        <p className="prose-col mt-8 text-lg text-slate leading-relaxed">
          My background is military intelligence, data science and Palantir
          Foundry, with enterprise data integration, RAG agents and workflow
          automation along the way. Below are five systems built end to end:
          data, backend, frontend, tests, infrastructure and an honest account
          of what they do.
        </p>

        <ol
          className="mt-14 border-ink border-t-2"
          aria-label="Three measured results"
        >
          {excerpt.map((e, i) => (
            <li
              key={e.slug}
              className="grid items-baseline gap-x-8 gap-y-1 border-rule border-b py-5 sm:grid-cols-[11rem_minmax(0,1fr)_auto]"
            >
              <span className="figure font-semibold text-2xl">
                <span
                  className="marked marked-draw"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  {e.figure}
                </span>
              </span>
              <Link
                href={`/work/${e.slug}`}
                className="text-ink no-underline hover:underline"
              >
                {e.claim}
              </Link>
              <code className="font-mono text-slate text-xs">{e.command}</code>
            </li>
          ))}
        </ol>
      </section>

      <Ledger projects={projects} />

      <section className="mt-24" aria-labelledby="method">
        <h2 id="method" className="font-semibold text-2xl">
          How these are built
        </h2>
        <div className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {principles.map((p) => (
            <div key={p.title} className="prose-col">
              <h3 className="font-semibold">{p.title}</h3>
              <p className="mt-2 text-slate">{p.body}</p>
            </div>
          ))}
        </div>
        <p className="prose-col mt-10 text-slate">
          All data is synthetic or public, and labeled as such in every
          repository. <Link href="/about">More about me</Link>.
        </p>
      </section>
    </>
  );
}
