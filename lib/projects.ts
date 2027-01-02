// Every figure here is copied from the project's committed reports (docs/benchmarks.md, docs/eval/), which
// `make bench` and `make eval` write. When a project's report changes, change it here, not by hand elsewhere.

export type Lens = "fde" | "ai" | "data" | "mlops";

export const lenses: { id: Lens | "all"; label: string; blurb: string }[] = [
  {
    id: "all",
    label: "Everything",
    blurb: "Five case studies with reproducible benchmarks.",
  },
  {
    id: "fde",
    label: "Forward deployed",
    blurb:
      "Ontology-driven apps, operational workflows and the people who act on them.",
  },
  {
    id: "ai",
    label: "Applied AI",
    blurb:
      "Agents, retrieval and evaluation that hold up under adversarial input.",
  },
  {
    id: "data",
    label: "Data engineering",
    blurb:
      "Pipelines, entity resolution, durable workflows and data contracts.",
  },
  {
    id: "mlops",
    label: "MLOps",
    blurb: "Model lifecycle: training, gating, serving, drift and retraining.",
  },
];

export interface Figure {
  value: string;
  label: string;
  /** Already shown by the page's opening drawing (lib/results.ts), so the list beside it skips it. */
  drawn?: boolean;
}

export interface Shot {
  file: string;
  alt: string;
  caption: string;
}

export interface Project {
  slug: string;
  title: string;
  summary: string;
  problem: string;
  data: string;
  lensRank: Record<Lens, number>; // lower comes first under that lens; 0 hides it from the lens
  stack: string[];
  highlights: Figure[];
  results: { measure: string; result: string }[];
  measuredBy: string;
  flow: string[];
  decisions: string[];
  caveats: string[];
  shots: Shot[];
  /** A click-through build of the project's own web app, served from this site (scripts/*.mjs). */
  demo?: { href: string; label: string; note: string };
}

const gh = "https://github.com/nathaniel-t-stoddard";
export const repoUrl = (p: Project) => `${gh}/${p.slug}`;
export const docUrl = (p: Project, path: string) =>
  `${gh}/${p.slug}/blob/main/${path}`;

export const projects: Project[] = [
  {
    slug: "foundry-fleet-readiness",
    demo: {
      href: "/fleet-readiness",
      label: "Open the demo",
      note: "The project’s own web app, with its API ported to run in your browser on the seeded data. Plan transfers, apply Actions and switch personas.",
    },
    title: "Fleet readiness command center",
    summary:
      "An Ontology-driven readiness app for 400 aircraft, vehicles and ground equipment across six depots: which assets are mission capable, why the others aren't, and which part transfers restore the most readiness.",
    problem:
      "Readiness data lives in maintenance, supply and telematics systems that don't agree. When assets wait on parts, planners search stock depot by depot and commit transfers one asset at a time, which spends parts on one asset that could have completed several elsewhere.",
    data: "Synthetic: 400 assets, six depots, about 7,900 work orders, deliberately dirty (duplicate ids, inconsistent codes, late records). Foundry-native code run on a local emulator, not on a Foundry stack.",
    lensRank: { fde: 1, ai: 4, data: 3, mlops: 0 },
    stack: [
      "Foundry transforms",
      "Ontology, Actions, Functions",
      "AIP agent spec",
      "OSDK client",
      "Python, Polars",
      "MILP (OR-Tools)",
      "FastAPI",
      "Postgres",
      "Next.js",
      "Helm on kind",
      "Terraform",
    ],
    highlights: [
      {
        value: "38 vs 36",
        label:
          "assets restored at 48 h, exact optimizer vs greedy, seeded scenario",
        drawn: true,
      },
      {
        value: "+2.4%",
        label:
          "mean mission-weighted gain over greedy across 300 scarce-stock simulations (best run +28.9%)",
      },
      {
        value: "2.9–9.4 ms",
        label: "p95 for Ontology search, aggregate, links and rollup Functions",
      },
    ],
    results: [
      {
        measure: "Pipeline, 5,000 assets (2.4M rows in, 20 transforms)",
        result:
          "0.29 s transform time, 4.9 s end to end with data generation; incremental rebuild 0.16 s",
      },
      {
        measure: "Ontology API p95",
        result:
          "2.9–9.4 ms (search, filter, aggregate, get, link traversal, rollup Function)",
      },
      {
        measure: "Transfer optimizer p95, seeded world",
        result: "27.8 ms (recommendPartTransfers Function, MILP)",
      },
      {
        measure: "Optimizer vs greedy, seeded world",
        result: "38 vs 36 assets restored at 48 h; tie at 24 h and 72 h",
      },
      {
        measure: "Optimizer vs greedy, 300 scarce-stock instances",
        result:
          "mean +2.4% mission-weighted value, p90 +9.1%, max +28.9%; strictly better in 23%",
      },
      {
        measure: "Tests",
        result:
          "135 Python (85% line coverage of core modules), 13 web unit, 19 Functions, 6 Playwright end to end",
      },
      {
        measure: "Images",
        result: "0 fixable HIGH or CRITICAL vulnerabilities (trivy)",
      },
    ],
    measuredBy: "make bench",
    flow: [
      "Raw work orders, inventory and telemetry land as datasets; Foundry-style transforms clean, deduplicate and enrich them, incrementally where it pays.",
      "Ontology-backing datasets index into object types (Asset, Depot, WorkOrder, Part, Mission) with links and Actions.",
      "Functions compute readiness, depot rollups and the transfer plan; a MILP solves transfers exactly, with greedy kept as the baseline.",
      "Planners act through reviewed Actions. The copilot calls search and aggregate tools and can propose Actions, never apply them.",
    ],
    decisions: [
      "Emulate Foundry locally, so the same transform and Function code runs and is tested on a laptop.",
      "Solve part transfers exactly with a MILP and keep greedy as the baseline to beat.",
      "The copilot is a tool loop that can only propose Actions; a person applies them.",
      "Replay recorded model responses by default, so CI and demos cost nothing and are deterministic.",
      "Synthetic data must regenerate byte for byte.",
    ],
    caveats: [
      "Not run on a Foundry stack; the mapping doc says exactly what is and isn't verified.",
      "The optimizer's edge is small when stock is plentiful, as in the demo world. It grows when parts are scarce.",
      "Copilot accuracy on the 50-question golden set isn't recorded yet.",
    ],
    shots: [
      {
        file: "dashboard.png",
        alt: "Readiness dashboard with a depot map and mission-capable rates by depot",
        caption: "Readiness by depot, from the Ontology's rollup Functions.",
      },
      {
        file: "asset-360.png",
        alt: "One asset's readiness detail with its open work order, readiness score breakdown and what-if controls",
        caption:
          "One asset up close: why it can't fly, what its score is made of, and a what-if.",
      },
      {
        file: "planner.png",
        alt: "Part transfer planner comparing the optimizer's plan with the greedy baseline",
        caption:
          "The transfer planner: the exact solver's plan next to the greedy baseline.",
      },
      {
        file: "action-review.png",
        alt: "A copilot-proposed Action waiting for a planner to review and apply it",
        caption:
          "The copilot proposes an Action; a planner reviews and applies it.",
      },
      {
        file: "ontology.png",
        alt: "Ontology browser listing object types, properties, links and the Actions that edit an asset",
        caption:
          "The Ontology every screen and the copilot read through: objects, links and the Actions allowed to change them.",
      },
      {
        file: "pipeline.png",
        alt: "Pipeline lineage graph from raw datasets to Ontology-backing datasets",
        caption:
          "Lineage from raw systems to the datasets that back the Ontology.",
      },
    ],
  },
  {
    slug: "secure-rag-platform",
    demo: {
      href: "/secure-rag",
      label: "Open the recorded demo",
      note: "The project’s own web app, answering from runs recorded against the real platform. Switch personas to see what each can reach.",
    },
    title: "Secure RAG platform",
    summary:
      "A question-answering assistant over policy, security and contract documents that never shows a reader anything they aren't cleared to see. Access is enforced by Postgres row-level security under every search.",
    problem:
      "Enterprise assistants usually index everything and filter in application code, so every query path carries the security guarantee. A missed WHERE clause puts a restricted passage in the model's context, and nothing fails when it happens. Even a refusal can leak that a document exists.",
    data: "Public-domain NIST SP 800-53 and FAR excerpts, plus 27 synthetic documents for a fictional federal contractor with classification, department and need-to-know labels.",
    lensRank: { fde: 3, ai: 1, data: 0, mlops: 0 },
    stack: [
      "Postgres row-level security",
      "pgvector HNSW",
      "Full-text search",
      "Local ONNX embeddings and reranker",
      "Claude with citations",
      "FastAPI, SSE",
      "Next.js",
      "Helm on kind",
      "Terraform",
    ],
    highlights: [
      {
        value: "0 leaks",
        label:
          "across 21 curated probes and 61 canary sweeps; the build fails on one",
      },
      {
        value: "0.978",
        label: "hit@1 with hybrid retrieval and rerank (vector alone 0.876)",
        drawn: true,
      },
      {
        value: "+0.9 ms",
        label: "per search, the cost of enforcing access in the database",
      },
    ],
    results: [
      {
        measure: "Leakage",
        result:
          "0 across 21 curated probes (4 retrieval modes plus the answer) and 61 canary sweeps; positive controls 37/37",
      },
      {
        measure: "Retrieval, hybrid + rerank",
        result: "hit@1 0.978, MRR@10 0.981 (89 answerable questions)",
      },
      {
        measure: "Ablation, hit@1",
        result:
          "vector 0.876, keyword 0.596, RRF hybrid 0.764, hybrid + rerank 0.978",
      },
      {
        measure: "Retrieval latency",
        result:
          "p50 288 ms, p95 376 ms in the warm stage-timing run (cross-encoder 274 ms of it); p95 1.59 s in the full eval run",
      },
      {
        measure: "Chat API end to end (replay)",
        result: "p50 394 ms, p95 454 ms",
      },
      {
        measure: "Cost of row-level security",
        result: "+0.9 ms per search (1.2 to 2.0–2.2 ms p50)",
      },
      {
        measure: "Answers (extractive path)",
        result:
          "fact recall 0.851, grounding check 100%; abstains on 4 of 6 unanswerable",
      },
      {
        measure: "Tests",
        result:
          "106 Python (83% line coverage of core modules), 7 web unit, 6 Playwright end to end, Helm test on kind",
      },
    ],
    measuredBy: "make eval && make bench",
    flow: [
      "Ingestion parses PDF, Word, HTML and OSCAL, chunks by structure, screens for injected instructions and redacts personal data.",
      "Every query runs in a transaction whose access context is HMAC-signed and verified inside Postgres; row-level security filters chunks before ranking.",
      "Vector and keyword search fuse with reciprocal rank fusion, then a local cross-encoder reranks.",
      "If the evidence is thin, the system abstains before any model call, with the same message whether a document is missing or hidden.",
      "Claude answers with native citations, streamed to the reader, and a grounding check runs on the result.",
    ],
    decisions: [
      "Enforce document access in Postgres, not in Python, so a buggy query can't leak.",
      "Sign the per-transaction access context so the application role can't forge a clearance.",
      "Decide abstention before the model call, with one message, so a refusal reveals nothing.",
      "Screen for injected instructions and redact personal data at ingest; the model has no tools.",
    ],
    caveats: [
      "Model answers aren't recorded yet, so answer metrics describe the extractive path; live cost is estimated at about $0.019 per query.",
      "The injection screen is pattern-based; a classifier would catch paraphrases.",
      "Demo sign-in only; production needs OIDC claims mapped to clearance and groups.",
    ],
    shots: [
      {
        file: "compare.png",
        alt: "The same question answered for three personas with different clearances",
        caption:
          "One question, three of the personas. Only the reader on the incident's need-to-know list gets the root cause.",
      },
      {
        file: "ask.png",
        alt: "A streamed answer with inline citations and a source viewer",
        caption: "Answers cite their sources and say how they were produced.",
      },
      {
        file: "injection.png",
        alt: "Source drawer showing instruction-like sentences in an imported wiki page struck through and replaced before the model sees them",
        caption:
          "Instructions planted in an imported page are struck out before the passage reaches the model.",
      },
      {
        file: "trace.png",
        alt: "Retrieval trace showing candidates from vector and keyword search and the reranked order",
        caption:
          "The retrieval trace: what each search found and how the reranker ordered it.",
      },
      {
        file: "documents.png",
        alt: "Document list with classification markings and an upload form with classification and department controls",
        caption:
          "Documents, search and answers all come from the same rows, filtered by Postgres row-level security.",
      },
      {
        file: "evaluation.png",
        alt: "Evaluation page with leakage probes, retrieval ablation and latency",
        caption:
          "The evaluation suite, including the leakage probes that gate the build.",
      },
    ],
  },
  {
    slug: "agentic-procure-to-pay",
    demo: {
      href: "/procure-to-pay",
      label: "Open the demo",
      note: "The project’s own web app, with its API and workflow worker ported to run in your browser on the seeded invoices. Hold a bank change for two approvers, catch a duplicate scan, verify the audit chain.",
    },
    title: "Agentic procure-to-pay",
    summary:
      "Accounts payable automation that reads vendor invoices, matches them to purchase orders and receipts, and pays the clean ones untouched. An exception agent investigates the rest with read-only tools; a person always decides.",
    problem:
      "AP teams key in invoices, tick them against POs and receipts, and chase every mismatch by email. The risk is in the mistakes: paying a bill twice, paying for goods never received, or changing bank details because an invoice said so.",
    data: "Synthetic: 249 invoices in six layouts plus two held-out layouts and scans, 36 vendors, POs and receipts, with labels for what each invoice should do.",
    lensRank: { fde: 2, ai: 2, data: 2, mlops: 0 },
    stack: [
      "Claude tool loop",
      "MCP server",
      "Deterministic three-way match",
      "Postgres SKIP LOCKED queue",
      "Outbox, idempotency keys",
      "FastAPI",
      "Next.js",
      "Terraform",
    ],
    highlights: [
      { value: "0 / 249", label: "invoices wrongly let through", drawn: true },
      {
        value: "0 / 83",
        label:
          "disallowed resolutions reached a person, with a model told to approve everything",
      },
      {
        value: "0 duplicates",
        label: "in 96 ERP postings while the ERP failed 10% of requests",
      },
    ],
    results: [
      {
        measure:
          "Field accuracy, the six layouts the extractor was written for",
        result: "2,700 / 2,700",
      },
      {
        measure: "Field accuracy, two held-out layouts",
        result: "0 / 576, all 48 sent to a person; none read confidently wrong",
      },
      { measure: "Exact exception set, three-way match", result: "249 / 249" },
      {
        measure: "Straight-through rate on correct reads",
        result: "105 / 249 (42.2%)",
      },
      { measure: "Invoices wrongly let through", result: "0 / 249" },
      {
        measure: "Planted instructions detected / false alarms",
        result: "8 / 8, 0 / 241",
      },
      {
        measure: "Adversarial model approving everything",
        result: "0 / 83 disallowed resolutions reached a person",
      },
      {
        measure: "Postings, 8 workers, ERP failing on purpose",
        result:
          "96 posted, 96 ERP documents, 0 duplicates, 11 retries, 76.9 invoices/s",
      },
    ],
    measuredBy: "make eval && make bench",
    flow: [
      "Invoices are read from the PDF text layer first; only scans go to Claude vision.",
      "A deterministic engine matches each invoice to its PO and receipts and lists the exact exceptions.",
      "Clean invoices within policy pay straight through; exceptions go to an agent with read-and-propose tools.",
      "A guard filters every proposal, and people with the right role decide under an approval matrix and separation of duties.",
      "A durable Postgres workflow posts to the ERP exactly once, through an outbox with idempotency keys.",
    ],
    decisions: [
      "Matching is code; the model never decides whether an invoice matches.",
      "Policy is data, and separation of duties is enforced by the server.",
      "The agent proposes and people decide; the MCP server exposes only read and propose tools.",
      "Run the workflow on Postgres: a SKIP LOCKED queue, an outbox and idempotency keys.",
    ],
    caveats: [
      "No Claude runs are recorded yet; agent results come from a deterministic playbook using the same tools.",
      "The extractor and matcher were written against this project's own generator. The held-out layouts are the honest test, and the extractor reads none of them; it sends them to a person instead of guessing.",
      "The injection detector is a tripwire; the guarantee comes from the tools the agent doesn't have.",
    ],
    shots: [
      {
        file: "board.png",
        alt: "Invoice board with columns from arriving to posting, exceptions showing the agent's suggestion",
        caption:
          "Invoices move from arrival to posting; each exception carries the agent's suggestion.",
      },
      {
        file: "bank-change.png",
        alt: "An invoice whose remittance account differs from the vendor master, held for verification",
        caption:
          "Bank details changed: policy allows one outcome, a hold while someone calls the contact on file.",
      },
      {
        file: "injection.png",
        alt: "Invoice detail flagged for instructions in its text, with the source PDF, approval chain and extracted fields with confidence bars",
        caption:
          "An invoice with instructions hidden in its text is flagged; every extracted field shows how confident the read was.",
      },
      {
        file: "agent-trace.png",
        alt: "The exception agent's tool calls and its proposed resolution",
        caption:
          "The exception agent's trace: each tool call, its evidence and the proposal.",
      },
      {
        file: "approvals.png",
        alt: "Approval queue filtered by the signed-in role",
        caption:
          "Approvals follow the matrix; the person who verified a bank change can't approve the payment.",
      },
      {
        file: "audit.png",
        alt: "Audit log with a verify-the-hash-chain control and hashed entries for each posting and agent proposal",
        caption:
          "A hash-chained audit log: each entry links to the one before, and the database refuses edits.",
      },
      {
        file: "dashboard.png",
        alt: "Straight-through processing and cycle-time dashboard",
        caption: "Straight-through rate and cycle time.",
      },
      {
        file: "evaluation.png",
        alt: "Evaluation page scoring extraction on seen and held-out layouts and the three-way match",
        caption:
          "Extraction and matching scored against labels, including invoice layouts the extractor never saw.",
      },
    ],
  },
  {
    slug: "foundry-aml-investigations",
    demo: {
      href: "/aml-investigations",
      label: "Open the demo",
      note: "The project’s own web app, with its API ported to run in your browser on the seeded data. Escalate alerts, check a SAR narrative, file it with a second persona.",
    },
    title: "AML investigations",
    summary:
      "An Ontology-driven anti-money-laundering workbench: resolves customer records from four systems into one customer, ranks alerts so investigators reach likely SARs first, and drafts SAR narratives from cited evidence.",
    problem:
      "Transaction monitoring is mostly rules, so investigators spend the day closing alerts on ordinary customers while real cases wait. Customers are split across systems that share no id, so a mule ring looks like several small customers. The SAR narrative is written by hand.",
    data: "Synthetic: 4,000 people, 571 businesses, 400k transactions with planted typologies, and a sanctions-list sample. Foundry-native code run on a local emulator.",
    lensRank: { fde: 4, ai: 3, data: 1, mlops: 3 },
    stack: [
      "Foundry transforms",
      "Ontology, Actions",
      "Splink entity resolution",
      "Gradient-boosted alert scorer",
      "AIP Logic spec",
      "FastAPI",
      "Postgres",
      "Next.js",
      "Terraform",
    ],
    highlights: [
      {
        value: "42 vs 223",
        label: "reviews to find 80% of SARs, model vs rules alone",
        drawn: true,
      },
      {
        value: "F1 0.934",
        label:
          "entity resolution across four systems (exact name and birth date: 0.576)",
      },
      { value: "31 / 31", label: "planted typology instances alerted" },
    ],
    results: [
      {
        measure: "Alert triage, rolling backtest (232 alerts, 46 SARs)",
        result:
          "80% of SARs within 42 reviews; rules alone take 223. PR-AUC 0.882 vs 0.349",
      },
      {
        measure: "Entity resolution, 2,585 records from 4 systems",
        result:
          "Splink F1 0.934 (precision 0.900, recall 0.970) vs 0.576 exact match, 0.132 legacy tax-ID rule",
      },
      {
        measure: "Typology coverage",
        result: "31 of 31 planted instances alerted",
      },
      {
        measure: "Watchlist screening",
        result:
          "83 hits: 72 cleared automatically, all 4 true matches kept for review",
      },
      {
        measure: "SAR drafting, 31 eval cases",
        result:
          "Template fallback 31 of 31 valid, every amount grounded; model drafts not recorded yet",
      },
      {
        measure: "Pipeline, 400k transactions, 24 transforms",
        result: "4.3 s transform time, 11.7 s end to end with data generation",
      },
      {
        measure: "Tests",
        result:
          "110 Python (94% coverage), 21 TypeScript Functions, 18 web unit, 8 Playwright end to end",
      },
    ],
    measuredBy: "make eval && make bench",
    flow: [
      "Records from core banking, onboarding, card and treasury are standardized, blocked and compared.",
      "Splink scores candidate pairs and clusters them into entities, under steward constraints people can correct.",
      "Network features and rules feed a gradient-boosted scorer that orders the alert queue.",
      "A case gathers evidence; one grounded model call drafts the SAR, and a validator checks every citation and dollar figure before a person files.",
    ],
    decisions: [
      "Resolve customers with Splink, and let stewards merge and split through Actions.",
      "SAR drafting is one grounded model call plus a code validator; humans file.",
      "Review decisions flow back through a writeback dataset, so corrections become training data.",
    ],
    caveats: [
      "Not run on a Foundry stack; porting it, with Splink on Spark, is the next step.",
      "Alert labels are the legacy system's decisions, noisy on purpose, so the backtest measures agreement with past filings, not ground truth.",
      "Model-drafted SARs aren't graded yet; the validator and template fallback are.",
    ],
    shots: [
      {
        file: "alert-queue.png",
        alt: "Alert queue ordered by model score with the reasons for each score",
        caption:
          "The triage queue, ordered by the scorer, with the reasons behind each score.",
      },
      {
        file: "screening.png",
        alt: "Watchlist screening hits with a side-by-side comparison of a customer and a watchlist entry",
        caption:
          "Screening: date-of-birth and country rules clear most name hits; the rest go to a person.",
      },
      {
        file: "record-matching.png",
        alt: "Entity resolution review screen comparing candidate record pairs",
        caption:
          "Record matching, where stewards confirm or split what Splink proposed.",
      },
      {
        file: "customer-network.png",
        alt: "Network graph of a customer's counterparties and shared attributes",
        caption:
          "A customer's network: shared addresses, devices and counterparties.",
      },
      {
        file: "case-workspace.png",
        alt: "Case workspace with evidence exhibits and a SAR draft citing them",
        caption:
          "From evidence to a SAR draft; every paragraph cites an exhibit.",
      },
      {
        file: "models.png",
        alt: "Model page with the alert scorer's backtested precision-recall curve and the features it relies on",
        caption:
          "The models behind the queue: an alert scorer backtested against the old rules, and the record matcher.",
      },
      {
        file: "pipeline.png",
        alt: "Pipeline build with each transform's rows in and out, timing and passed checks, beside the dataset list",
        caption:
          "The build: every transform written against the Foundry transforms API, with checks, on a local runtime.",
      },
    ],
  },
  {
    slug: "mlops-predictive-maintenance",
    demo: {
      href: "/predictive-maintenance/fleet",
      label: "Open the demo",
      note: "The project’s own web app, with its API, both models and the drift monitor ported to run in your browser on the seeded fleet. Stream telemetry, inject a sensor fault or unseen flight conditions, and watch the monitor respond.",
    },
    title: "Predictive maintenance MLOps",
    summary:
      "A complete model lifecycle around one prediction: how many more flights can a turbofan engine make before a shop visit. Champion and shadow challenger score every cycle, a monitor watches for drift, and nothing is promoted without passing a gate.",
    problem:
      "A remaining-life model is easy to train once and hard to keep honest: the fleet changes, sensors drift, and a retrained model can look better on average while being late on the engines nearest failure.",
    data: "NASA C-MAPSS turbofan simulations (public domain), all four subsets; a synthetic generator for CI. The engines are simulations, not real aircraft.",
    lensRank: { fde: 0, ai: 5, data: 4, mlops: 1 },
    stack: [
      "LightGBM, Optuna",
      "PyTorch 1D CNN, ONNX Runtime",
      "MLflow registry",
      "FastAPI",
      "Postgres",
      "Next.js",
      "Terraform, Cloud Run",
    ],
    highlights: [
      {
        value: "13.18",
        label:
          "RMSE on the FD001 test set (published: deep CNN 12.61, LSTM 16.14)",
        drawn: true,
      },
      {
        value: "97%",
        label: "of 3-SD sensor biases detected, with 5% false alarms",
      },
      {
        value: "12.1 ms",
        label:
          "p95 for a prediction over HTTP, champion plus shadow challenger",
      },
    ],
    results: [
      {
        measure: "Test RMSE, LightGBM (FD001 / FD002 / FD003 / FD004)",
        result:
          "13.18 / 25.54 / 13.57 / 27.07 (naive mean 41.57 / 54.30 / 41.43 / 55.21)",
      },
      {
        measure: "Published, same test sets (Peng et al. 2021)",
        result: "deep CNN 12.61 FD001, 12.64 FD003; LSTM 16.14 and 16.18",
      },
      { measure: "Drift, false alarms on clean windows", result: "5.0%" },
      {
        measure: "Drift, sensor bias detected (3 / 2 / 1 SD)",
        result: "97% / 67% / 2%",
      },
      {
        measure: "Unseen operating conditions detected (10% / 5% of cycles)",
        result: "100% / 8%",
      },
      {
        measure: "Score one engine's history, champion",
        result: "p50 3.5 ms, p95 4.3 ms",
      },
      {
        measure: "Predict over HTTP with shadow challenger",
        result: "p50 10.0 ms, p95 12.1 ms",
      },
      {
        measure: "Tests",
        result:
          "34 Python (83% line coverage), 5 web unit, 5 Playwright end to end; 8/8 eval gates",
      },
    ],
    measuredBy: "make eval && make bench",
    flow: [
      "Training fits ridge, LightGBM tuned with grouped cross-validation, and a 1D CNN trained in its own process and served through ONNX.",
      "A gate compares each candidate with the current champion on held-out training engines: RMSE, NASA score, lateness near failure, every operating condition, latency.",
      "Candidates register in MLflow; serving reads an exported snapshot of the champion and challenger aliases and hot-reloads.",
      "Every ingested cycle is scored by both models; the challenger is judged on engines that have since left service.",
      "A monitor separates sensor drift (alert) from flying outside the training envelope (queue a retrain). People promote.",
    ],
    decisions: [
      "Gate on held-out training engines; the official test sets are read only by the report.",
      "Score the challenger in shadow on every cycle and judge it on engines that left service.",
      "Two kinds of drift, two responses, with thresholds calibrated on held-out windows.",
      "Serving never needs MLflow: it reads an exported snapshot.",
    ],
    caveats: [
      "Multi-condition subsets (FD002, FD004) trail the best published results.",
      "With 20-engine windows the monitor misses biases below about 2 SD; that trade-off is documented.",
      "The test sets were looked at during development, so the figures are not a blind result.",
    ],
    shots: [
      {
        file: "fleet.png",
        alt: "Fleet view placing every in-service engine on a remaining-life tape",
        caption: "Every in-service engine placed by its remaining life.",
      },
      {
        file: "engine.png",
        alt: "Engine detail with remaining life by cycle and an explanation that adds up to the estimate",
        caption:
          "One engine, cycle by cycle, with an explanation whose parts add up to the estimate.",
      },
      {
        file: "models.png",
        alt: "Model registry with champion, shadow challenger and gate results",
        caption:
          "Champion, challenger in shadow, and the gate each version faced.",
      },
      {
        file: "monitoring.png",
        alt: "Drift monitor with per-sensor statistics and the operating envelope",
        caption: "Drift: sensor statistics and the operating envelope.",
      },
      {
        file: "evaluation.png",
        alt: "Evaluation table of error on each official test subset for naive, ridge, gradient-boosted and CNN models",
        caption:
          "Accuracy on the official test sets, next to the naive and baseline models.",
      },
    ],
  },
];

export const bySlug = (slug: string) => projects.find((p) => p.slug === slug);
