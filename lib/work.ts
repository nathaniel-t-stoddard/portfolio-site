// The one ordered list of everything the site shows: home sections, focus views, search, sitemap and
// case-study navigation all read it. Case-study figures come from lib/projects.ts (copied from each
// project's committed reports); figures for RollCall and the Citi Bike forecast come from their READMEs
// and the live scoreboard. Never write a number here that a report doesn't contain.
import { projects } from "@/lib/projects";
import { site } from "@/lib/site";

export type Tier = "flagship" | "engineering" | "product";
export type Focus =
  | "foundry"
  | "ai"
  | "data"
  | "ml"
  | "fullstack"
  | "architecture";

export interface Stat {
  value: string;
  label: string;
}

export interface Work {
  slug: string;
  name: string;
  tier: Tier;
  /** One line under the title: what it is. */
  subtitle: string;
  /** One plain sentence under its picture on the home page. */
  plain: string;
  /** Two sentences for the case study's opening and for search. */
  summary: string;
  problem: string;
  solution: string;
  /** What I did, stated plainly. */
  role: string;
  tech: string[];
  /** The representative measured outcome, and a second figure. */
  outcome: Stat;
  secondary?: Stat;
  image: { src: string; alt: string };
  /** How it is deployed: "Live", "Live product", "Browser demo"... */
  status: string;
  /** What the demo or data really is, so no one mistakes a simulation for production. */
  demoType: string;
  demo?: { href: string; label: string };
  /** Internal case study path. */
  caseStudy: string;
  github?: string;
  product?: string;
}

const gh = (repo: string) => `${site.github}/${repo}`;
const p = (slug: string) => {
  const found = projects.find((x) => x.slug === slug);
  if (!found) throw new Error(`No project ${slug}`);
  return found;
};

export const work: Work[] = [
  {
    slug: "foundry-fleet-readiness",
    name: "Fleet Readiness Command Center",
    tier: "flagship",
    subtitle: "Operational readiness planning on a Foundry-style ontology",
    plain:
      "Shows why vehicles and aircraft are stuck waiting on parts, and recommends transfers for a planner to approve.",
    summary:
      "Integrates maintenance, inventory and telematics data for 400 aircraft, vehicles and ground equipment across six depots. It explains why assets are down and recommends part transfers that planners approve through governed Actions.",
    problem: p("foundry-fleet-readiness").problem,
    solution:
      "Foundry-style transforms clean and deduplicate three disagreeing sources into an Ontology of assets, work orders, parts and depots. A mixed-integer optimizer plans transfers across depots, and an AI copilot can propose Actions but never apply them.",
    role: "Designed and built it end to end: data model, pipeline, optimizer, API, web app, infrastructure and benchmarks.",
    tech: [
      "Foundry transforms",
      "Ontology, Actions, Functions",
      "Python, Polars",
      "OR-Tools MILP",
      "FastAPI",
      "PostgreSQL",
      "Next.js",
      "Helm, Terraform",
    ],
    outcome: {
      value: "38 vs 36",
      label:
        "assets restored at 48 hours, optimizer vs greedy in the seeded scenario; they tie at 24 and 72 hours",
    },
    secondary: {
      value: "+2.4%",
      label:
        "mean mission-weighted value over greedy across 300 scarce-stock simulations",
    },
    image: {
      src: "/work/foundry-fleet-readiness/dashboard.png",
      alt: "Fleet readiness dashboard with mission-capable rates by depot and the assets waiting on parts",
    },
    status: "Browser demo",
    demoType: "Local Foundry emulator, synthetic data",
    demo: { href: "/fleet-readiness", label: "Launch demo" },
    caseStudy: "/work/foundry-fleet-readiness",
    github: gh("foundry-fleet-readiness"),
  },
  {
    slug: "secure-rag-platform",
    name: "Secure RAG Platform",
    tier: "flagship",
    subtitle: "Permission-aware retrieval with citations and evaluation",
    plain:
      "Answers questions from company documents, using only what the person asking is cleared to read.",
    summary:
      "A question-answering assistant over policy, security and contract documents that only retrieves what the reader is cleared to see. Access is enforced by Postgres row-level security under every search, and an evaluation suite fails the build on a single leak.",
    problem: p("secure-rag-platform").problem,
    solution:
      "Hybrid vector and full-text search with a local reranker runs inside a database session scoped to the reader, so restricted passages never reach the model. Answers cite their sources and say whether they were generated or extracted.",
    role: "Designed and built it end to end: access model, retrieval, evaluation harness, API, web app and deployment.",
    tech: [
      "PostgreSQL row-level security",
      "pgvector",
      "Full-text search",
      "ONNX reranker",
      "Claude with citations",
      "FastAPI",
      "Next.js",
      "Helm, Terraform",
    ],
    outcome: {
      value: "0.978",
      label:
        "hit@1 with hybrid search and rerank (vector alone 0.876), 89 answerable questions",
    },
    secondary: {
      value: "0 leaks",
      label:
        "observed across 21 curated probes and 61 canary sweeps in the documented tests",
    },
    image: {
      src: "/work/secure-rag-platform/compare.png",
      alt: "Two personas asking the same question side by side, each getting answers only from documents they may open",
    },
    status: "Recorded demo",
    demoType:
      "Recorded from the real platform; answers are extractive quotes, no live model calls",
    demo: { href: "/secure-rag", label: "Launch demo" },
    caseStudy: "/work/secure-rag-platform",
    github: gh("secure-rag-platform"),
  },
  {
    slug: "rollcall",
    name: "RollCall",
    tier: "flagship",
    subtitle: "Enrollment reconciliation across simulated vendor systems",
    plain:
      "Finds students whose contract, registration and deposit don’t agree, before the first day of school.",
    summary:
      "An enrollment review workspace that reconciles contracts, registrations and deposits from three simulated vendor systems, so a registrar can investigate discrepancies before the first day of school.",
    problem:
      "Admissions, the registrar and finance each keep their own record of a student. They disagree on grades, amounts and identifiers, and an outage in one system can silently leave the others out of date.",
    solution:
      "A FastAPI gateway pulls paged, rate-limited and sometimes malformed vendor data, normalizes and reconciles it in Python, and syncs incrementally from a checkpoint that survives failures. A React workspace lets a person review each case against its source records.",
    role: "Designed and built it end to end: vendor simulators, reconciliation, sync and recovery, React workspace, tests and deployment.",
    tech: [
      "React",
      "TypeScript",
      "FastAPI",
      "PostgreSQL",
      "Supabase",
      "Neon",
      "Playwright",
    ],
    outcome: {
      value: "3 systems",
      label:
        "contracts, registrations and deposits reconciled with checkpointed incremental sync",
    },
    secondary: {
      value: "Live API",
      label:
        "one school query run against NYC Open Data and Neon through the deployed gateway",
    },
    image: {
      src: "/work/rollcall/01-overview.png",
      alt: "RollCall overview with signed contracts, cases for review and deposits against what is expected",
    },
    status: "Live app",
    demoType: "Synthetic enrollment records, live public school directory",
    demo: { href: "/rollcall", label: "Launch app" },
    caseStudy: "/work/rollcall",
    github: gh("rollcall"),
  },
  {
    slug: "foundry-aml-investigations",
    name: "AML Investigations",
    tier: "engineering",
    subtitle:
      "Entity resolution, alert triage and SAR drafts checked for citations",
    plain:
      "Puts the bank alerts most likely to matter first, then drafts the report with every claim cited.",
    summary:
      "An anti-money-laundering workbench on a Foundry-style ontology. It resolves customers across four systems, ranks alerts so investigators reach likely SARs first, and drafts SAR narratives that must cite their evidence.",
    problem: p("foundry-aml-investigations").problem,
    solution:
      "Splink entity resolution joins customer records that share no id; network features and rules feed a gradient-boosted scorer that orders the queue; the narrative is drafted from exhibits and checked by code.",
    role: "Designed and built it end to end: synthetic bank, pipeline, models, ontology, API and web app.",
    tech: [
      "Foundry transforms",
      "Ontology, Actions",
      "Splink",
      "Gradient boosting",
      "FastAPI",
      "Next.js",
    ],
    outcome: {
      value: "42 vs 223",
      label:
        "reviews to find 80% of SARs, model vs rules alone (about 81% fewer), synthetic backtest",
    },
    secondary: {
      value: "F1 0.934",
      label:
        "entity resolution across four systems (exact name and birth date: 0.576)",
    },
    image: {
      src: "/work/foundry-aml-investigations/alert-queue.png",
      alt: "Alert queue ordered by model score with the reasons behind each score",
    },
    status: "Browser demo",
    demoType: "Local Foundry emulator, synthetic bank data",
    demo: { href: "/aml-investigations", label: "Launch demo" },
    caseStudy: "/work/foundry-aml-investigations",
    github: gh("foundry-aml-investigations"),
  },
  {
    slug: "agentic-procure-to-pay",
    name: "Agentic Procure-to-Pay",
    tier: "engineering",
    subtitle: "Invoice matching with an exception agent and human approval",
    plain:
      "Reads invoices, matches them to orders and receipts, pays the clean ones and asks a person about the rest.",
    summary:
      "Accounts payable automation that reads invoices, matches them to purchase orders and receipts, and pays the clean ones untouched. An exception agent investigates the rest with read-only tools; a person always decides.",
    problem: p("agentic-procure-to-pay").problem,
    solution:
      "A deterministic three-way match decides what is clean. The agent proposes, the server enforces an approval matrix and separation of duties, and an outbox with idempotency keys posts each invoice to the ERP exactly once.",
    role: "Designed and built it end to end: extraction, matching, agent tools, workflow worker, ERP integration and evaluations.",
    tech: [
      "Claude tool use",
      "MCP server",
      "PostgreSQL queue",
      "Outbox pattern",
      "FastAPI",
      "Next.js",
    ],
    outcome: {
      value: "0 / 249",
      label: "invoices wrongly let through in the seeded evaluation",
    },
    secondary: {
      value: "0 duplicates",
      label:
        "in 96 ERP postings while the ERP failed 10% of requests on purpose",
    },
    image: {
      src: "/work/agentic-procure-to-pay/board.png",
      alt: "Invoice board grouped by stage: needs entry, exceptions, pending approval and posted",
    },
    status: "Browser demo",
    demoType:
      "Workflow ported to the browser, synthetic invoices; agent results from the deterministic playbook",
    demo: { href: "/procure-to-pay", label: "Launch demo" },
    caseStudy: "/work/agentic-procure-to-pay",
    github: gh("agentic-procure-to-pay"),
  },
  {
    slug: "mlops-predictive-maintenance",
    name: "Predictive Maintenance MLOps",
    tier: "engineering",
    subtitle: "Remaining-life models with gates, shadow serving and drift",
    plain:
      "Estimates how many more flights an engine has before a shop visit, and notices when its own data drifts.",
    summary:
      "Estimates how many more flights a turbofan engine can make before a shop visit. A champion model decides, a challenger runs in shadow, a monitor watches for drift, and nothing is promoted without passing a gate.",
    problem: p("mlops-predictive-maintenance").problem,
    solution:
      "LightGBM and a 1D CNN are trained per dataset, registered in MLflow and served side by side. Population stability and KS tests detect drift; retraining is queued only for new operating conditions, not for a faulty sensor.",
    role: "Designed and built it end to end: training, registry and gates, serving, drift monitor, web app and deployment.",
    tech: [
      "LightGBM",
      "PyTorch, ONNX",
      "MLflow",
      "FastAPI",
      "PostgreSQL",
      "Next.js",
      "Cloud Run",
    ],
    outcome: {
      value: "13.18",
      label:
        "test RMSE on NASA FD001 (naive mean 41.57; published deep CNN 12.61)",
    },
    secondary: {
      value: "97%",
      label: "of 3-SD sensor biases detected, with 5% false alarms",
    },
    image: {
      src: "/work/mlops-predictive-maintenance/monitoring.png",
      alt: "Model monitoring with per-sensor drift against the warn and alert levels",
    },
    status: "Browser demo",
    demoType:
      "Models and drift monitor ported to the browser, NASA C-MAPSS simulations",
    demo: { href: "/predictive-maintenance/fleet", label: "Launch demo" },
    caseStudy: "/work/mlops-predictive-maintenance",
    github: gh("mlops-predictive-maintenance"),
  },
  {
    slug: "citibike-forecast",
    name: "Live Citi Bike Forecast",
    tier: "engineering",
    subtitle: "Station-level forecasts scored in public every five minutes",
    plain:
      "Predicts the bikes at every station in New York, then grades itself in public every five minutes.",
    summary:
      "Forecasts bikes at every Citi Bike station in New York 30 and 60 minutes ahead, then scores each forecast against what happened and against a no-change baseline.",
    problem:
      "Riders and rebalancing crews need to know where bikes will be, not where they are. A forecast is only worth trusting if it is scored continuously against a simple baseline, including on the days it loses.",
    solution:
      "LightGBM models trained on 13.8 million trips predict each station's net change with a range. A scheduled GitHub Actions job reads the live feed every five minutes, scores due forecasts and publishes the scoreboard.",
    role: "Designed and built it end to end: data preparation, models, scheduled job, scoreboard and the page on this site.",
    tech: ["Python", "LightGBM", "GBFS feed", "GitHub Actions", "TypeScript"],
    outcome: {
      value: "Every 5 min",
      label:
        "scored live against a no-change baseline, with losses shown as plainly as wins",
    },
    secondary: {
      value: "8.8%",
      label:
        "lower 60-minute error than no-change offline, busy stations, no truck rebalancing",
    },
    image: {
      src: "/work/citibike-forecast/forecast.png",
      alt: "Live forecast page: every station in New York as one square, beside one station with its bikes now, in 30 minutes and in an hour",
    },
    status: "Live",
    demoType: "Live public data, scored continuously",
    demo: { href: "/forecast", label: "Open live forecast" },
    caseStudy: "/forecast",
    github: gh("citibike-forecast"),
  },
  {
    slug: "chainreact",
    name: "ChainReact",
    tier: "product",
    subtitle: "Plain-English workflow automation for small businesses",
    plain:
      "Turns one sentence into a running workflow for a small business. You can sign up today.",
    summary:
      "Describe what should happen and ChainReact builds the automation, connects the apps involved and runs it in the background, with each connection authorized through the provider's own OAuth.",
    problem:
      "Small businesses pay for tools like Gmail, Slack, Stripe and QuickBooks but rarely have time to wire them together. Flowchart builders still assume the user thinks in triggers and JSON.",
    solution:
      "An AI drafts the workflow from a sentence; the user reviews it before it runs. Connections use each provider's OAuth with the scopes needed, and workspaces keep accounts, runs and credentials separate.",
    role: "Designed and built the product: interface, backend, integrations and security model.",
    tech: ["Next.js", "TypeScript", "Supabase", "OAuth", "AI agents"],
    outcome: {
      value: "1 sentence",
      label: "in, a reviewed and running workflow out",
    },
    secondary: {
      value: "Server-side",
      label: "role checks for view, edit, run and manage per workspace",
    },
    image: {
      src: "/work/chainreact/product.jpg",
      alt: "ChainReact home page: describe what should happen and it builds the automation",
    },
    status: "Live product",
    demoType: "Public product",
    caseStudy: "/work/chainreact",
    product: "https://chainreact.app",
  },
  {
    slug: "okrunit",
    name: "OKrunit",
    tier: "product",
    subtitle: "Human approval for automations and AI agents",
    plain:
      "Pauses an automation before it does something risky and asks a person first. You can sign up today.",
    summary:
      "An approval gateway that pauses a Zapier, Make, n8n or GitHub Actions workflow, asks the right people, and sends their decision back to the waiting automation with a signed callback.",
    problem:
      "Automations and AI agents increasingly take actions that matter: refunds, deploys, messages to customers. Teams want a person in the loop for those, without rebuilding every workflow around an approval step.",
    solution:
      "A REST API and platform nodes create approval requests; rules route them to approvers in Slack, Teams, email or the dashboard; decisions return through HMAC-signed callbacks, with idempotency keys and an audit trail.",
    role: "Designed and built the product: interface, backend, integrations and security model.",
    tech: [
      "TypeScript",
      "REST API",
      "OAuth 2.0 with PKCE",
      "Webhooks",
      "n8n node",
    ],
    outcome: {
      value: "HMAC-SHA256",
      label: "signed callbacks deliver each decision to the waiting workflow",
    },
    secondary: {
      value: "Audit trail",
      label: "of every approval, rejection and configuration change",
    },
    image: {
      src: "/work/okrunit/hero-overview.webp",
      alt: "OKrunit dashboard with pending requests, recent decisions and the approval rate",
    },
    status: "Live product",
    demoType: "Public product",
    caseStudy: "/work/okrunit",
    product: "https://okrunit.com",
  },
];

export const bySlug = (slug: string) => work.find((w) => w.slug === slug);
/** The project a case study leads on to: the next one in the site's order, round to the first. */
export const after = (slug: string) =>
  work[(work.findIndex((w) => w.slug === slug) + 1) % work.length].slug;
export const tier = (t: Tier, list: Work[] = work) =>
  list.filter((w) => w.tier === t);

/** Personalized views (/?focus=…): which three lead, and the line that frames them. */
export const focuses: Record<
  Focus,
  { label: string; lead: string; lead3: [string, string, string] }
> = {
  foundry: {
    label: "Palantir Foundry",
    lead: "Ontology design, Foundry-style pipelines and the operational apps built on them, the patterns I use at work, rebuilt here on synthetic data.",
    lead3: [
      "foundry-fleet-readiness",
      "foundry-aml-investigations",
      "rollcall",
    ],
  },
  ai: {
    label: "Applied AI",
    lead: "Retrieval, agents and evaluation that hold up under adversarial input, with a person deciding what matters.",
    lead3: [
      "secure-rag-platform",
      "agentic-procure-to-pay",
      "mlops-predictive-maintenance",
    ],
  },
  data: {
    label: "Data engineering",
    lead: "Integrating systems that disagree: normalization, entity resolution, incremental sync and recovery.",
    lead3: [
      "rollcall",
      "foundry-aml-investigations",
      "foundry-fleet-readiness",
    ],
  },
  ml: {
    label: "Machine learning",
    lead: "Models evaluated against baselines, promoted through gates, served and monitored for drift.",
    lead3: [
      "mlops-predictive-maintenance",
      "citibike-forecast",
      "secure-rag-platform",
    ],
  },
  fullstack: {
    label: "Full-stack engineering",
    lead: "Products shipped end to end, from the database and API to the interface people use.",
    lead3: ["rollcall", "chainreact", "okrunit"],
  },
  architecture: {
    label: "Architecture",
    lead: "Systems designed around their failure modes, with the decisions and trade-offs written down.",
    lead3: [
      "foundry-fleet-readiness",
      "secure-rag-platform",
      "agentic-procure-to-pay",
    ],
  },
};
export const isFocus = (v: unknown): v is Focus =>
  typeof v === "string" && v in focuses;

/** The list reordered for a focus: its three lead as flagships, the rest keep their order. */
export function ordered(focus?: Focus): {
  flagship: Work[];
  engineering: Work[];
  product: Work[];
} {
  if (!focus)
    return {
      flagship: tier("flagship"),
      engineering: tier("engineering"),
      product: tier("product"),
    };
  const lead = focuses[focus].lead3.map((s) => bySlug(s) as Work);
  const rest = work.filter((w) => !lead.includes(w));
  return {
    flagship: lead,
    engineering: rest.filter((w) => w.tier !== "product"),
    product: rest.filter((w) => w.tier === "product"),
  };
}
