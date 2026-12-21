import { experience } from "@/lib/experience";
import { Sculpture } from "./Sculpture";
import { SectionLink } from "./SectionLink";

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

export function About() {
  return (
    <section id="about">
      <div className="story">
        <div>
          <h2>
            About me<span>.</span>
          </h2>
          <p>
            I’m a Senior Data Scientist at GDIT and a U.S. Air Force veteran. I
            started out analyzing intelligence for mission planners, then moved
            into building the tools analysts use every day.
          </p>
          <p>
            At work, I build data pipelines and operational apps in Palantir
            Foundry. In my own projects, I use React and TypeScript to build
            tools like RollCall and OKrunit.
          </p>
        </div>
        <div className="wire">
          <Sculpture />
        </div>
      </div>
      <section id="experience" className="profile-block">
        <h2>
          Experience<span>.</span>
        </h2>
        <ol>
          {experience.map((job) => (
            <li key={job.title}>
              <div className="dates">{job.dates}</div>
              <div className="position">
                <h3>{job.title}</h3>
                <div className="employer">
                  {job.company} <span>{job.location}</span>
                </div>
                {job.work.map((text) => (
                  <p key={text}>{text}</p>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="profile-block">
        <h2>
          Skills and projects<span>.</span>
        </h2>
        <dl>
          {evidence.map((e) => (
            <div key={e.skill}>
              <dt>{e.skill}</dt>
              <dd>{e.where}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="profile-block interests">
        <h2>
          Roles I’m interested in<span>.</span>
        </h2>
        <p>
          I’m looking for fully remote senior roles. These titles overlap, so
          here is how I read each one and where my work shows it.
        </p>
        <ul className="roles">
          {roles.map((r) => (
            <li key={r.title}>
              <h3>{r.title}</h3>
              <p>{r.note}</p>
              <small>{r.where}</small>
            </li>
          ))}
        </ul>
      </section>
      <SectionLink to="home" className="back">
        Back to top ↑
      </SectionLink>
    </section>
  );
}
