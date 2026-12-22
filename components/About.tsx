import { experience } from "@/lib/experience";
import { docUrl, projects, repoUrl } from "@/lib/projects";
import { Panel, SectionHead } from "./ui";

// Broad role families, not title variants. Each says how it differs and where the work shows it.
const roles = [
  {
    title: "Forward deployed engineer",
    note: "Embedded with a customer, turning their data and workflows into apps they use. Palantir Foundry and AIP are where I do this today.",
    where: "Fleet readiness, AML investigations",
  },
  {
    title: "AI and data solutions architect",
    note: "Designs the whole system and makes the trade-offs before the build starts, then stays to see them hold.",
    where: "Architecture docs and ADRs in every case study",
  },
  {
    title: "Applied AI engineer",
    note: "Builds LLM features: retrieval, agents and tool use, with evaluations that gate each release.",
    where: "Secure RAG, procure-to-pay",
  },
  {
    title: "Data engineer",
    note: "Pipelines, entity resolution and data contracts that other teams can build on.",
    where: "AML investigations, RollCall",
  },
  {
    title: "Machine learning engineer",
    note: "Takes models to production and keeps them honest: registry, promotion gates, serving and drift.",
    where: "Predictive maintenance",
  },
  {
    title: "Full-stack engineer",
    note: "Ships product features from the React interface through the API to the database.",
    where: "RollCall, ChainReact, OKrunit",
  },
  {
    title: "Data scientist",
    note: "Models and analysis that answer an operational question, explained to the people who act on it.",
    where: "Current role at GDIT",
  },
  {
    title: "Automation and integration engineer",
    note: "Connects business systems and AI agents, with a person approving the actions that matter.",
    where: "OKrunit, ChainReact, procure-to-pay",
  },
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

const p = (slug: string) =>
  projects.find((x) => x.slug === slug) ?? projects[0];

// How the work is done, each line linked to a place it can be checked.
const practices = [
  {
    text: "Benchmarks committed with the code",
    href: docUrl(p("secure-rag-platform"), "docs/benchmarks.md"),
  },
  {
    text: "Every figure has a command that reproduces it",
    href: "/work/secure-rag-platform#results",
  },
  {
    text: "A person approves the actions that matter",
    href: "https://okrunit.com",
  },
  {
    text: "Architecture decisions written down",
    href: docUrl(p("foundry-fleet-readiness"), "docs/architecture.md"),
  },
  {
    text: "Tests and security scans in CI",
    href: repoUrl(p("agentic-procure-to-pay")),
  },
];

/** About: who I am, the roles I fit, the skills with their proof, and how I work. */
export function About() {
  return (
    <section id="about" className="about reveal" aria-labelledby="about-title">
      <SectionHead id="about-title" label="About" />
      <div className="about-story">
        <p>
          I’m a Senior Data Scientist at GDIT and a U.S. Air Force veteran. I
          started out analyzing intelligence for mission planners, then moved
          into building the tools analysts use every day.
        </p>
        <p>
          At work, I build data pipelines and operational apps in Palantir
          Foundry. In my own projects, I use React and TypeScript to build tools
          like RollCall and OKrunit.
        </p>
      </div>
      <div className="capabilities">
        <Panel>
          <h3 className="panel-title">
            <span aria-hidden="true">{"</> "}</span>Roles I fit
          </h3>
          <p className="panel-note">
            Fully remote, senior. The titles overlap, so here is how I read
            each.
          </p>
          <ul className="roles">
            {roles.map((r) => (
              <li key={r.title}>
                <details>
                  <summary>
                    <span className="role-title">{r.title}</span>
                    <span className="role-where">{r.where}</span>
                  </summary>
                  <p>{r.note}</p>
                </details>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <h3 className="panel-title">
            <span aria-hidden="true">{"[ ] "}</span>Proven skills
          </h3>
          <p className="panel-note">Each skill, and where to see it.</p>
          <dl className="evidence">
            {evidence.map((e) => (
              <div key={e.skill}>
                <dt>{e.skill}</dt>
                <dd>{e.where}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel>
          <h3 className="panel-title">
            <span aria-hidden="true">{">_ "}</span>How I work
          </h3>
          <p className="panel-note">
            Habits you can check in the repositories.
          </p>
          <ul className="practices">
            {practices.map((x) => (
              <li key={x.text}>
                <a href={x.href}>
                  {x.text}
                  {x.href.startsWith("http") && (
                    <span className="sr-only"> (separate site)</span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </section>
  );
}

/** Experience as a timeline: the current role has the accent dot. */
export function Experience() {
  return (
    <section
      id="experience"
      className="experience reveal"
      aria-labelledby="experience-title"
    >
      <SectionHead id="experience-title" label="Experience" />
      <Panel large>
        <ol className="timeline">
          {experience.map((job, i) => (
            <li key={job.title} className={i === 0 ? "current" : undefined}>
              <p className="timeline-dates">{job.dates}</p>
              <div className="timeline-body">
                <h3>{job.title}</h3>
                <p className="timeline-org">
                  {job.company} <span>· {job.location}</span>
                </p>
                {job.work.map((text) => (
                  <p key={text}>{text}</p>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </Panel>
    </section>
  );
}
