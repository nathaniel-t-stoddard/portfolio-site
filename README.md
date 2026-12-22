# Portfolio site

The portfolio of Nathaniel Stoddard: RollCall, ChainReact, OKrunit and five AI and data systems with case studies built from the
project's own measured results. Next.js 16 (App Router, Cache Components), Tailwind v4, static portfolio and a RollCall API rewrite.

## Run

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build        # static prerender of every page
pnpm lint         # Biome
```

## Where things live

| Path | What |
|---|---|
| `lib/projects.ts` | Every project: summary, flow, decisions, results, caveats, screenshots. Figures are copied from each repo's `docs/benchmarks.md` and `docs/eval/` |
| `lib/site.ts` | Name, links, contact. Empty fields are hidden, never filled with placeholders |
| `app/page.tsx` | Home with live RollCall query, filterable gallery and inline About section |
| `app/{work,about,experience}/page.tsx` | The same home page opened at a section, so sections have clean URLs instead of `/#work` |
| `components/SectionLink.tsx` | Section links: smooth scroll, `history.pushState` URL updates, Back/Forward, and upgrading old `/#section` links |
| `app/opengraph-image.tsx` | Social preview card, generated at build time |
| `lib/apps.ts` | Everything the gallery lists: RollCall, ChainReact and OKrunit (copy, screenshots, links), plus a card for each case study built from `lib/projects.ts` |
| `components/Home.tsx` | The home page shell, a server component. Static sections ship as HTML; only the islands below hydrate |
| `components/Header.tsx` | Sticky header (server), holding the `SearchDialog` (⌘K) and `ThemeToggle` islands |
| `components/WorkGrid.tsx`, `PreviewDialog.tsx` | Projects section: filters, tags, gallery or list view, and the screenshot preview dialog |
| `components/ui/` | Shared building blocks: Panel, SectionHead, KeyValue, Button, IconButton, Tag, Arrow, Figure, MediaFrame. Server components, token-only styles |
| `app/styleguide/page.tsx` | Hidden page showing every `components/ui` variant in both themes. Not linked, not in the sitemap, `noindex` |
| `components/Intro.tsx`, `QueryDemo.tsx`, `Backdrop.tsx` | Home intro, the live query console (NYC Open Data, Neon or both) and the still grid behind the intro |
| `app/work/[slug]/page.tsx` | Case study template, prerendered per project |
| `components/About.tsx` | Background, target roles, skills and where each is shown |
| `public/work/<slug>/` | Screenshots copied from each repo's `docs/images/`. ChainReact and OKrunit shots are captured from their live public pages and docs. File names are numbered or new when an image changes, because optimized images are cached by URL |
| `DESIGN.md` | The visual system |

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
