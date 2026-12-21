import { experience } from "@/lib/experience";
import { Sculpture } from "./Sculpture";
import { SectionLink } from "./SectionLink";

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
        <p>I’m looking for fully remote senior roles in these areas.</p>
        <ul>
          {roles.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>
      <SectionLink to="home" className="back">
        Back to top ↑
      </SectionLink>
    </section>
  );
}
