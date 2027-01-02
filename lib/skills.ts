// What I can do, each with the places it can be checked: a job ("work") or a project of my own ("own").
import { site } from "@/lib/site";

export type Skill = {
  name: string;
  text: string;
  evidence: { label: string; href: string; at: "work" | "own" }[];
};

export const skills: Skill[] = [
  {
    name: "Enterprise data engineering",
    text: "Pipelines, entity resolution and incremental sync across systems that disagree.",
    evidence: [
      {
        label: "APIs into an on-premises data lake and Foundry at GDIT",
        href: "/experience",
        at: "work",
      },
      {
        label: "Entity resolution F1 0.934 across four systems",
        href: "/work/foundry-aml-investigations",
        at: "own",
      },
      {
        label: "Checkpointed sync and recovery in RollCall",
        href: "/work/rollcall",
        at: "own",
      },
    ],
  },
  {
    name: "Applied AI and intelligent automation",
    text: "Retrieval, agents and automation with evaluation and a person in the loop.",
    evidence: [
      {
        label: "~95% of manual tracking automated (estimated) at GDIT",
        href: "/experience",
        at: "work",
      },
      {
        label: "Permission-aware retrieval, 0 leaks in documented tests",
        href: "/work/secure-rag-platform",
        at: "own",
      },
      {
        label: "Exception agent that proposes, never decides",
        href: "/work/agentic-procure-to-pay",
        at: "own",
      },
    ],
  },
  {
    name: "Palantir Foundry",
    text: "Pipelines, Ontology modeling, Workshop apps, Quiver dashboards and AIP agents.",
    evidence: [
      {
        label: "Foundry pipelines and Ontology at U.S. Strategic Command",
        href: "/experience",
        at: "work",
      },
      {
        label: "Foundry pipelines, Workshop and AI agents at GDIT",
        href: "/experience",
        at: "work",
      },
      {
        label: "Foundry-shaped Ontology, Actions and Functions",
        href: "/work/foundry-fleet-readiness",
        at: "own",
      },
    ],
  },
  {
    name: "Machine learning and MLOps",
    text: "Models measured against baselines, promoted through gates, served and monitored.",
    evidence: [
      {
        label: "Champion, shadow challenger and drift monitor",
        href: "/work/mlops-predictive-maintenance",
        at: "own",
      },
      {
        label: "Forecasts scored live against a baseline",
        href: "/forecast",
        at: "own",
      },
      {
        label: "Predictive models in Python and R in the Air Force",
        href: "/experience",
        at: "work",
      },
    ],
  },
  {
    name: "Full-stack software engineering",
    text: "React, TypeScript, FastAPI and Postgres, shipped to production and operated.",
    evidence: [
      {
        label: "ChainReact and OKrunit, live products",
        href: "/work/chainreact",
        at: "own",
      },
      {
        label: "RollCall, React workspace over FastAPI",
        href: "/work/rollcall",
        at: "own",
      },
      {
        label: "A working web app for every engineering case study",
        href: "/work",
        at: "own",
      },
    ],
  },
  {
    name: "Architecture and technical leadership",
    text: "Designing for failure modes, writing decisions down and leading the people who build.",
    evidence: [
      {
        label: "Founded and led an Air Force data integration team",
        href: "/experience",
        at: "work",
      },
      {
        label: "Lead analytics delivery and mentor developers at GDIT",
        href: "/experience",
        at: "work",
      },
      {
        label: "Architecture decision records in each case-study repository",
        href: `${site.github}/foundry-fleet-readiness/tree/main/docs/adr`,
        at: "own",
      },
    ],
  },
];
