# Portfolio site

![Nathaniel Stoddard, Senior Data Scientist and Applied AI Engineer](docs/social-preview.png)

The portfolio of Nathaniel Stoddard, Senior Data Scientist and Applied AI Engineer: three flagship
projects, four more engineering projects, two products and a live model, each with a working demo or
product and results copied from the project's own reports. Next.js 16 (App Router, Cache Components),
plain CSS on Tailwind's reset, every page prerendered. Results are drawn in squares: one square is
one real thing, solid is this project's result, hollow is a miss. [DESIGN.md](DESIGN.md) has the rules.

[Live site](https://nathaniel-stoddard.com)

## Run

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build        # static prerender of every page
pnpm lint         # Biome
pnpm exec tsc --noEmit
```

## Where things live

| Path | What |
|---|---|
| `lib/work.ts` | The registry: every project in display order with tier (flagship, engineering, product), copy, role, outcomes, status label, screenshot and links. The home page, search, focus views, the sitemap and case-study navigation all read it |
| `lib/projects.ts` | Case-study detail for the five engineering repos: problem, data, flow, decisions, results, caveats, screenshots. Figures are copied from each repo's `docs/benchmarks.md` and `docs/eval/` |
| `lib/results.ts` | The drawings: what each project measured as counts of squares, for the home page and the case studies. Same sources |
| `lib/squares.ts`, `components/Squares.tsx` | How a count becomes a picture: the geometry, and the part that draws it |
| `lib/fleet-ontology.ts`, `lib/rag-personas.ts` | Data for the Fleet ontology explorer (from the repo's `ontology.yaml`) and the Secure RAG persona comparison (from the recorded demo fixtures) |
| `lib/site.ts`, `lib/experience.ts`, `lib/skills.ts` | Name, role, links, availability; the jobs and their calendars; what each skill can be checked against. Empty fields are hidden, never filled with placeholders |
| `app/layout.tsx` | Site shell: fonts, theme script, skip link, `Header` and `Footer` |
| `app/page.tsx`, `components/Home.tsx` | The home page in order: name and measured results, career, projects, about. Contact is the site's footer |
| `components/home/` | `Sections.tsx` (each home section), `Results.tsx` (the results list, and the squares that move from one picture to the next) |
| `app/{work,about,experience,contact}/page.tsx` | The home page opened at a section, so sections have clean URLs |
| `app/focus/[focus]/page.tsx` | Focus views: `/?focus=foundry\|ai\|data\|ml\|fullstack\|architecture` is rewritten here (see `next.config.ts`); same content, different lead projects |
| `components/study/` | The one case-study template (`Study.tsx`) and its parts: `OntologyExplorer`, `PersonaCompare`, `PipelineDemo` (the 10-stage simulation on the Fleet page, deterministic synthetic data), `QueryDemo` (the live query on the RollCall page), `ProductStudy` |
| `app/work/[slug]/page.tsx` | Case studies for the five engineering repos |
| `app/work/{rollcall,chainreact,okrunit}/page.tsx` | RollCall (from its README) and the two products (from their public sites only) |
| `app/forecast/page.tsx`, `components/forecast/`, `lib/forecast.ts`, `lib/mosaic.ts` | The live Citi Bike model: data from the `data` branch of citibike-forecast, with feed freshness shown, and the map that gives each station a square |
| `components/JsonLd.tsx`, `app/sitemap.ts` | Structured data and the sitemap |
| `lib/og.tsx`, `app/**/opengraph-image.tsx`, `assets/fonts/` | The share images, drawn at build time. `docs/social-preview.png` is a copy of the home page's |
| `app/globals.css`, `app/site.css` | Tokens and shared styles; the shell, home and case-study styles |
| `public/work/<slug>/` | Screenshots copied from each repo's `docs/images/` or captured from the live product pages |
| `DESIGN.md`, `app/styleguide/page.tsx` | The visual rules, and every part on one page |

## Updating a project

When a project's eval or benchmark changes, copy the new figures from its committed reports into
`lib/projects.ts` and replace its screenshots from `docs/images/`. Don't type numbers that no report
contains.

## Deploy

Vercel, from this directory: `vercel deploy --prod`. Served at https://nathaniel-stoddard.com (www redirects to it). No environment variables are needed.

## License

MIT

## Local RollCall preview

The portfolio serves a bundled Vite frontend at /rollcall with hash-based navigation.
Its API requests go through /rollcall/api to the existing hosted RollCall API.
The public directory also contacts Supabase directly when selected. Internet access
is required for these features. No backend credentials are needed in the portfolio.

To refresh the bundle use the sibling RollCall checkout with the updated run report API, run npm ci in
that checkout and then run node scripts/rollcall.mjs ../rollcall here. The script
replaces public/rollcall. Keep both the app and its supporting assets together.

For local-only testing, start the Rollcall gateway from its root with
`python3 -m uvicorn api.index:app --host 127.0.0.1 --port 8136`. In the portfolio
use `ROLLCALL_LOCAL=1 pnpm build` and `ROLLCALL_LOCAL=1 pnpm start -H 127.0.0.1 -p 3847`.
This mode uses the local API for enrollment and NYC data and the existing public
Rollcall API for directory configuration and Neon. Supabase uses its public SDK.
Rebuild without ROLLCALL_LOCAL for hosted environments. The hosted gateway needs
report=1 support before the updated frontend can display simulated outage details.

## Secure RAG demo

/secure-rag is the Secure RAG platform's own Next.js web app, built as a static export that
answers from responses recorded against the real platform. Nothing in that repository is
changed: `scripts/secure-rag.mjs` copies its `frontend/`, swaps the two network functions
(`api` and `streamChat`) for `demos/secure-rag/overlay/lib/demo.ts`, adds the demo bar,
prerenders every document and trace page, and writes the export to `public/secure-rag`.

To refresh it:

1. Start the platform: Postgres with `docker compose up -d db`, then `alembic upgrade head`,
   `rag-seed` and the API with `RATE_LIMIT_PER_MINUTE=100000 CHAT_RATE_LIMIT_PER_MINUTE=100000`.
   Empty `query_traces` first so each persona's activity holds only the recorded questions.
2. From the platform checkout: `uv run --frozen python ../portfolio-site/demos/secure-rag/record.py http://localhost:8103 frontend`.
   It records every persona's responses, refusals included, into `demos/secure-rag/fixtures`.
3. `pnpm install` in the platform's `frontend/`, then here: `node scripts/secure-rag.mjs ../secure-rag-platform/frontend`.

The demo knows only the suggested and compare questions; anything else gets a message saying so.

## Fleet readiness demo

/fleet-readiness is the Fleet Readiness platform's own Next.js web app, built the same way, but
instead of replaying responses it runs the platform's API in the browser:
`demos/fleet/overlay/lib/emulator/emulator.ts` ports the Python Ontology emulator (search,
aggregate and links, the three Functions with the transfer optimizer on HiGHS compiled to
WebAssembly, and all six Actions with their validation and audit log) over a snapshot of the
seeded objects. Visitors' Actions are kept in sessionStorage and replayed on each page load;
"Reset data" in the demo bar clears them. Object types load the first time a request needs them,
and the solver loads only once an Action has changed the data (until then the planner shows plans
recorded from the real API). The copilot gives the platform's own offline reply, because the
project has no recorded model answers yet.

The port is checked, not trusted: `demos/fleet/record.py` records real requests and responses
(reads on the seeded data, then a scripted run of every Action, refusals included) into
`demos/fleet/fixtures/parity.json.gz`, and `demos/fleet/parity.mjs` replays them through the port.
`scripts/fleet.mjs` runs that check before it builds and stops on any difference.

To refresh it:

1. Start the platform: `docker compose up -d db`, `uv run --frozen fleet-pipeline`, and the API
   with `RATE_LIMIT_PER_MINUTE=1000000 uv run --frozen uvicorn app.main:app --app-dir backend --port 8101`.
2. From the platform checkout: `uv run --frozen python ../portfolio-site/demos/fleet/record.py http://localhost:8101`.
   It reseeds the database before and after recording.
3. `pnpm install` in the platform's `frontend/`, then here: `node scripts/fleet.mjs ../foundry-fleet-readiness`.

## AML investigations demo

/aml-investigations is the AML Investigations platform's own web app, built the same way as the
Fleet demo: `demos/aml/overlay/lib/emulator/emulator.ts` ports the Python Ontology emulator
(search, aggregate and links, the five Functions, all eleven Actions with their validation, four-eyes
check and audit log, and the offline template SAR drafter) over a snapshot of the seeded objects.
The narrative checks are the project's own TypeScript port of its validator (`sar.ts`, copied in at
build). The 144k transactions are split into 64 shards by customer with an id index, so a screen
loads only the customers it shows. The case and customer screens are one exported page each, built
for the id `_`; the rewrites in `next.config.ts` serve it for every id, and the page reads the id from
the address. Drafts come from the platform's offline template, because the project has no recorded
model drafts yet.

The port is checked the same way: `demos/aml/record.py` records real traffic into
`demos/aml/fixtures/parity.json.gz`, and `demos/aml/parity.mjs` replays it through a port that starts
with nothing loaded, so the check also covers which types and shards each request loads.
`scripts/aml.mjs` runs it before building.

To refresh it:

1. Start the platform: `docker compose up -d db`, `uv run --frozen aml-pipeline`,
   `uv run --frozen aml-bench` (the model page shows its entity-resolution results), and the API with
   `RATE_LIMIT_PER_MINUTE=1000000 uv run --frozen uvicorn app.main:app --app-dir backend --port 8102`.
2. From the platform checkout: `uv run --frozen python ../portfolio-site/demos/aml/record.py http://localhost:8102`.
   It reseeds the database before and after recording.
3. `pnpm install` in the platform's `frontend/`, then here: `node scripts/aml.mjs ../foundry-aml-investigations`.

## Procure-to-pay demo

/procure-to-pay is the procure-to-pay project's own web app, built the same way. Here the port
covers a service and its worker rather than an emulator: `demos/p2p/overlay/lib/emulator/api.ts`
holds the API routes, the workflow service (state transitions, approval chains and separation of
duties, idempotency keys, the hash-chained audit log), the worker's steps and the mock ERP, over
in-memory copies of the Postgres tables. `domain.ts` ports the policy, request validation, the
three-way match engine, the guard and the agent's deterministic playbook with its tools. `core.ts`
copies the Python and Postgres behaviour the responses depend on: decimal arithmetic, rounding,
fuzzy matching, jsonb text and SHA-256. After each request that writes, the worker runs every
queued job and relays the outbox, the way a worker that keeps up would. Invoice PDFs are served
as static files under `public/procure-to-pay/demo/pdf`, which `next.config.ts` lets the app frame.
Uploads are turned off. The demo build also patches three things in the app: the page is at least
one screen tall and the persona menu has a fixed width (both prevent layout shift), and the
breadcrumb link is underlined.

`demos/p2p/record.py` records real traffic, about 670 requests covering every resolution, approval
kind and refusal. `demos/p2p/parity.mjs` replays it and also recomputes the seeded audit log's
hash chain. `scripts/p2p.mjs` runs that check before building.

To refresh it:

1. Start the project's stack on a fresh database: Postgres, `alembic upgrade head`, `mock-erp`,
   `p2p-seed`, `p2p-worker`, and the API on port 8104 with `ENVIRONMENT=local CHAOS_FAILURE_RATE=0
   SMTP_HOST= RATE_LIMIT_PER_MINUTE=1000000`. Wait for the job queue to drain.
2. From the project checkout: `uv run --frozen python ../portfolio-site/demos/p2p/record.py http://localhost:8104`.
3. `pnpm install` in the project's `frontend/`, then here: `node scripts/p2p.mjs ../agentic-procure-to-pay`.

## Predictive maintenance demo

/predictive-maintenance is the predictive-maintenance project's own web app, built the same way.
`demos/mlops/overlay/lib/emulator/api.ts` ports the API routes, the fleet service (ingest, scoring
by the champion and the shadow challenger, low-life alerts, the fleet, engine and shadow views),
the drift job and the hash-chained audit log over in-memory tables. `models.ts` ports the
preprocessing and features, reads the LightGBM model text and walks its trees (with TreeSHAP for
the "why this estimate" bars), and runs the CNN from the weights in its ONNX file. `drift.ts`
ports PSI and SciPy's two-sample KS test with its exact p-value. `feed.ts` ports the telemetry
simulator and its three scenarios. `core.ts` copies the NumPy, Python and Postgres behaviour the
answers depend on: pairwise summation, rounding, jsonb text and SHA-256. The demo bar drives the
feed and runs the drift monitor every 20 ticks, as the separate processes do on the server.
Promotion answers as the registry does (the challenger failed its gate); retraining requests are
queued but never run.

`demos/mlops/record.py` records the seeded data, the model files, the simulator's data and real
traffic, including the project's own simulator streaming each scenario through the API with drift
checks in between. `demos/mlops/parity.mjs` replays it and regenerates every simulator batch with
`feed.ts`. Features, LightGBM scores, SHAP values, drift statistics and p-values match the server
exactly; values from the CNN, which runs in float32 on the server, agree to a thousandth of a cycle.
`scripts/mlops.mjs` runs that check before building.

The demo ships readings from NASA's C-MAPSS turbofan simulations (`demos/mlops/fixtures` and
`public/predictive-maintenance/demo`).

To refresh it:

1. In the project checkout: `make data-public`, `make train`, start Postgres
   (`docker compose -p pdm up -d db`), `make migrate`, `make seed`, then the API on port 8105 with
   `RATE_LIMIT_PER_MINUTE=1000000`. Run no simulator, drift monitor or retraining worker.
2. From the project checkout: `uv run --frozen python ../portfolio-site/demos/mlops/record.py http://localhost:8105`.
   The recording changes the data: reset and seed again to record twice.
3. `pnpm install` in the project's `frontend/`, then here: `node scripts/mlops.mjs ../mlops-predictive-maintenance`.

## Release checks

Run `pnpm check:release` without ROLLCALL_LOCAL in a clean build folder.
This generates the Next.js types, runs lint and type checks, builds the portfolio
and verifies the actual routes and static entry assets. Rebuild the Rollcall
bundle first if its source changed. Never upload a local .next directory.

Update rollcall-nts first. Before releasing the portfolio, verify that
`/api?after=1&outage=1&report=1` returns a failed simulation report with cursor 1,
three Finance 503 responses and two retries. If it returns gateway 502, stop
and check the gateway version. Once the frontend is live, test the portfolio
path with the browser scripts in the Rollcall project. Roll back the portfolio
first if both releases need reverting.
