# Portfolio site

The portfolio of Nathaniel Stoddard: RollCall and five AI and data systems, each with a case study built from the
project's own measured results. Next.js 16 (App Router, Cache Components), Tailwind v4, fully static.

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
| `app/page.tsx` | Home: interactive sculpture, RollCall feature and project ledger |
| `components/Ledger.tsx` | The project list with role lenses (client component, no URL state) |
| `app/work/[slug]/page.tsx` | Case study template, prerendered per project |
| `app/about/page.tsx` | Background, target roles, skills and where each is shown |
| `public/work/<slug>/` | Screenshots copied from each repo's `docs/images/` |
| `DESIGN.md` | The visual system |

## Updating a project

When a project's eval or benchmark changes, copy the new figures from its committed reports into
`lib/projects.ts` and replace its screenshots from `docs/images/`. Don't type numbers that no report
contains.

## Deploy

Vercel, from this directory: `vercel deploy --prod`. Served at https://nathaniel-stoddard.com (www redirects to it). No environment variables are needed.

## License

MIT
