import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description: `About ${site.name}: military intelligence, data science and Palantir Foundry.`,
  alternates: { canonical: "/about" },
};

const roles = [
  "Palantir Foundry and AIP forward deployed engineering",
  "AI and ML solutions architecture",
  "Applied and agentic AI engineering",
  "Senior data engineering and data architecture",
  "Enterprise AI integration and automation",
];

const evidence = [
  {
    skill: "React, TypeScript, FastAPI, Supabase and Neon",
    where: "RollCall school directory",
  },
  {
    skill: "Ontology design, transforms, Functions, Actions, OSDK",
    where: "Fleet readiness, AML investigations",
  },
  {
    skill: "Agents with human approval and audited tool loops",
    where: "Procure-to-pay, fleet readiness copilot",
  },
  {
    skill: "Retrieval, evaluation and access control for RAG",
    where: "Secure RAG platform",
  },
  {
    skill: "Entity resolution and pipelines at scale",
    where: "AML investigations (Splink), fleet readiness",
  },
  {
    skill: "Durable workflows, exactly-once integration, MCP",
    where: "Procure-to-pay",
  },
  {
    skill: "Model registry, promotion gates, drift, shadow serving",
    where: "Predictive maintenance MLOps",
  },
  {
    skill: "Terraform, Helm on Kubernetes, CI with security scans",
    where: "Five AI and data projects, including two with Helm",
  },
];

export default function About() {
  return (
    <article className="pt-16">
      <h1 className="font-semibold text-3xl tracking-[-0.01em] sm:text-4xl">
        About
      </h1>
      <div className="prose-col mt-8 space-y-5 text-lg leading-relaxed">
        <p>
          I'm {site.name}. My path runs through military intelligence, data
          science and Palantir Foundry, and my day-to-day work has been Python,
          SQL, enterprise data integration, RAG agents, workflow automation and
          technical leadership.
        </p>
        <p className="text-slate">
          The projects on this site are the work I want to be judged on: each
          one starts from a real operational problem, runs end to end, and
          states what its numbers do and don't prove.
        </p>
      </div>

      <section className="mt-16" aria-labelledby="looking">
        <h2 id="looking" className="font-semibold text-xl">
          What I'm looking for
        </h2>
        <p className="prose-col mt-4">Fully remote, senior roles in:</p>
        <ul className="prose-col mt-3 list-disc space-y-1.5 pl-5 marker:text-rule">
          {roles.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>

      <section className="mt-16" aria-labelledby="evidence">
        <h2 id="evidence" className="font-semibold text-xl">
          Skills and where to see them
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Skill</th>
                <th scope="col">Shown in</th>
              </tr>
            </thead>
            <tbody>
              {evidence.map((e) => (
                <tr key={e.skill}>
                  <td className="w-1/2 pr-6">{e.skill}</td>
                  <td className="text-slate">{e.where}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-6 text-sm">
          <Link href="/#work">See the work</Link> or{" "}
          <a href={site.github}>browse the code on GitHub</a>.
        </p>
      </section>
    </article>
  );
}
