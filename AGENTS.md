<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## This repository

The portfolio site for Nathaniel Stoddard. Read README.md (map) and DESIGN.md (visual rules) first.

- Every figure must come from a project's committed reports; edit `lib/work.ts` (registry) or `lib/projects.ts` (case-study detail), never invent numbers.
- `lib/site.ts` holds personal links; leave unknown fields empty (they are hidden), don't fill placeholders.
- Case studies are prerendered whole (`instant = false` in `app/work/[slug]/page.tsx`); keep pages static.
- Verify with `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`; Lighthouse scored 97-100 on every
  category when last checked. Keep it there.
