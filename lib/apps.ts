// Everything the home page lists: three web apps, then the five AI and data case studies.
// Case-study figures live in lib/projects.ts; this file holds only the gallery's copy and links.
import type { IconName } from "@/components/Icon";
import { docUrl, projects, repoUrl } from "@/lib/projects";
import { site } from "@/lib/site";

export type Shot = { src: string; caption: string };
export type Action = {
  label: string;
  detail: string;
  href: string;
  icon: IconName;
};
export type Result = { value: string; label: string };
export type Item = {
  name: string;
  category: "Web apps" | "AI & data";
  /** The card's kind line, shown as "// LABEL". */
  kind: string;
  /** Two results for the case-study rows. Values are copied from lib/projects.ts; labels are shortened, never changed in meaning. */
  results?: Result[];
  summary: string;
  href: string;
  shots: Shot[];
  tags: string[];
  detail: string;
  actions: Action[];
};

const rollcall = (file: string, caption: string): Shot => ({
  src: `/work/rollcall/${file}.png`,
  caption,
});
export const apps: Item[] = [
  {
    name: "RollCall",
    category: "Web apps",
    kind: "Live demo",
    results: [
      {
        value: "3 systems",
        label: "contracts, registrations and deposits reconciled",
      },
      {
        value: "Live API",
        label: "NYC Open Data and Neon, run from this page",
      },
    ],
    summary: "Reconcile enrollment, contracts and deposits.",
    href: "/rollcall",
    shots: [
      rollcall(
        "01-overview",
        "The overview: signed contracts, the students who need review and deposits against what’s expected.",
      ),
      rollcall(
        "02-review",
        "A case: Theo Brooks signed for grade 7, but the registrar has him in grade 6.",
      ),
      rollcall(
        "03-records",
        "Every case links to the source record each system sent, here his admissions contract.",
      ),
      rollcall(
        "04-family",
        "The Chen family: three children, three contracts and one shared family payment.",
      ),
      rollcall(
        "05-pipeline",
        "A simulated finance outage fails safely. The checkpoint holds until a retry succeeds.",
      ),
      rollcall(
        "06-sources",
        "One school search against NYC Open Data, Supabase and Neon, timed side by side.",
      ),
      rollcall(
        "07-dark",
        "The same workspace in dark mode, remembered per browser.",
      ),
    ],
    tags: ["React", "FastAPI", "PostgreSQL", "TypeScript"],
    detail:
      "A workspace for school registrars to investigate mismatched records. It reconciles contracts, registrations and deposits from three systems, then lets you follow each case to its source. Try a sync failure with synthetic data, or run the same directory search against NYC Open Data, Supabase and Neon.",
    actions: [
      {
        label: "Compare backends",
        detail: "Run one school query on NYC Open Data, Supabase and Neon",
        href: "/rollcall#sources",
        icon: "database",
      },
      {
        label: "Test a sync failure",
        detail: "Simulate a finance outage, then retry from the checkpoint",
        href: "/rollcall#pipeline",
        icon: "retry",
      },
      {
        label: "Trace a family",
        detail: "Three siblings, their records and one shared payment",
        href: "/rollcall#relationships/H01",
        icon: "family",
      },
      {
        label: "Source code",
        detail: "React, FastAPI and the tests on GitHub",
        href: `${site.github}/rollcall`,
        icon: "code",
      },
    ],
  },
  {
    name: "ChainReact",
    category: "Web apps",
    kind: "Live product",
    results: [
      { value: "1 sentence", label: "in, a running workflow out" },
      { value: "OAuth", label: "per provider, with workspace isolation" },
    ],
    summary: "Turn plain English into automated workflows.",
    href: "https://chainreact.app",
    shots: [
      {
        src: "/work/chainreact/product.jpg",
        caption:
          "Start with a sentence: say what should happen, in your own words.",
      },
      {
        src: "/work/chainreact/describe.jpg",
        caption:
          "No flowcharts or JSON. ChainReact reads the intent and drafts the workflow.",
      },
      {
        src: "/work/chainreact/plain-english.jpg",
        caption:
          "Built in plain English: tell it what should happen the way you would tell a teammate.",
      },
      {
        src: "/work/chainreact/examples.jpg",
        caption:
          "Real automations: failed payments, inbox triage, reviews and lead handoff.",
      },
      {
        src: "/work/chainreact/apps.jpg",
        caption:
          "It works with the tools small businesses already pay for, like Gmail, Slack and QuickBooks.",
      },
      {
        src: "/work/chainreact/security.jpg",
        caption:
          "OAuth connections, workspace isolation and private credentials keep accounts separate.",
      },
    ],
    tags: ["Next.js", "TypeScript", "Supabase", "Automation", "AI agents"],
    detail:
      "Describe a task like following up on overdue invoices. ChainReact connects the apps involved, builds the workflow and runs it in the background, with each connection authorized through the provider's own OAuth.",
    actions: [
      {
        label: "How it works",
        detail: "From one sentence to a running workflow",
        href: "https://chainreact.app/#how-it-works",
        icon: "flow",
      },
      {
        label: "Example automations",
        detail: "Payments, inbox triage, reviews and lead handoff",
        href: "https://chainreact.app/#examples",
        icon: "layers",
      },
      {
        label: "Security model",
        detail: "OAuth, workspace isolation and credential handling",
        href: "https://chainreact.app/security",
        icon: "shield",
      },
      {
        label: "Help center",
        detail: "Setup guides for each supported app",
        href: "https://chainreact.app/help",
        icon: "help",
      },
    ],
  },
  {
    name: "OKrunit",
    category: "Web apps",
    kind: "Live product",
    results: [
      {
        value: "HMAC-SHA256",
        label: "signed callback to the waiting workflow",
      },
      { value: "n8n, Zapier, Make", label: "pause until a person decides" },
    ],
    summary: "Review sensitive actions before AI agents run them.",
    href: "https://okrunit.com",
    shots: [
      {
        src: "/work/okrunit/home.jpg",
        caption:
          "Put a person between an AI agent and the actions that matter.",
      },
      {
        src: "/work/okrunit/hero-overview.webp",
        caption:
          "The dashboard shows what is pending, what was decided and the approval rate.",
      },
      {
        src: "/work/okrunit/n8n-node.webp",
        caption:
          "Inside n8n, the OKrunit node pauses the workflow until a decision comes back.",
      },
      {
        src: "/work/okrunit/requests-list.webp",
        caption:
          "Every request lands in one queue with its source, priority and status.",
      },
      {
        src: "/work/okrunit/routes-list.webp",
        caption:
          "Routes decide who approves each source and how many approvals it needs.",
      },
      {
        src: "/work/okrunit/connections-list.webp",
        caption:
          "Zapier, Make and n8n connect over OAuth, and scripts use scoped API keys.",
      },
      {
        src: "/work/okrunit/audit-log.webp",
        caption:
          "Each decision, token and webhook delivery is written to the audit log.",
      },
      {
        src: "/work/okrunit/analytics-dashboard.webp",
        caption:
          "Analytics track request volume, approval rate and time to decision.",
      },
    ],
    tags: ["API", "Webhooks", "Approvals", "AI agents", "Next.js"],
    detail:
      "Route actions from n8n, Zapier, Make or a custom API through a shared approval queue. A person approves or rejects each request before it executes, and the decision returns to the waiting workflow through a signed callback.",
    actions: [
      {
        label: "API reference",
        detail: "Create approvals, check status and use idempotency keys",
        href: "https://okrunit.com/docs/api",
        icon: "code",
      },
      {
        label: "Integrations",
        detail: "How Zapier, Make and n8n wait for a decision",
        href: "https://okrunit.com/docs/integrations",
        icon: "flow",
      },
      {
        label: "Webhooks and callbacks",
        detail: "Signed callback payloads with HMAC-SHA256",
        href: "https://okrunit.com/docs/webhooks",
        icon: "retry",
      },
      {
        label: "Getting started",
        detail: "The dashboard, routing rules and a first request",
        href: "https://okrunit.com/docs",
        icon: "doc",
      },
    ],
  },
];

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

const kinds: Record<string, string> = {
  "foundry-fleet-readiness": "Palantir Foundry",
  "foundry-aml-investigations": "Palantir Foundry",
  "secure-rag-platform": "Applied AI",
  "agentic-procure-to-pay": "Applied AI",
  "mlops-predictive-maintenance": "MLOps",
};

// Short labels for each project's first two highlights. Keep every qualifier that changes the meaning.
const short: Record<string, [string, string]> = {
  "foundry-fleet-readiness": [
    "best case over the greedy baseline (mean +2.4%)",
    "p95 for Ontology Functions",
  ],
  "secure-rag-platform": [
    "across 21 probes and 61 canary sweeps",
    "hit@1, hybrid + rerank (vector 0.876)",
  ],
  "agentic-procure-to-pay": [
    "invoices wrongly let through",
    "disallowed resolutions reached a person",
  ],
  "foundry-aml-investigations": [
    "reviews to find 80% of SARs, model vs rules",
    "entity resolution across four systems",
  ],
  "mlops-predictive-maintenance": [
    "RMSE on the FD001 test set",
    "3-SD sensor biases caught, 5% false alarms",
  ],
};

export const studies: Item[] = projects.map((p) => ({
  name: p.title,
  category: "AI & data" as const,
  kind: kinds[p.slug] ?? "AI & data",
  results: p.highlights.slice(0, 2).map((h, i) => ({
    value: h.value,
    label: short[p.slug]?.[i] ?? h.label,
  })),
  summary: descriptions[p.slug],
  href: `/work/${p.slug}`,
  shots: p.shots.map((s) => ({
    src: `/work/${p.slug}/${s.file}`,
    caption: s.caption,
  })),
  tags: tags[p.slug] ?? p.stack.slice(0, 4),
  detail: p.summary,
  actions: [
    ...(p.demo
      ? [
          {
            label: "Click-through demo",
            detail: "The project’s own web app, served from this site",
            href: p.demo.href,
            icon: "open" as const,
          },
        ]
      : []),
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
}));

export const items: Item[] = [...apps, ...studies];

/** The work rows: the live demo, the five studies in their page order, then the two products. */
export const caseRows: Item[] = [
  apps[0],
  ...studies,
  ...apps.slice(1).filter((a) => a.results),
];

/** What the header's search matches against: the words only, not screenshots or actions. */
export const searchEntries = items.map((p) => ({
  name: p.name,
  summary: p.summary,
  href: p.href,
  text: [p.name, p.summary, ...p.tags, p.detail].join(" ").toLowerCase(),
}));
