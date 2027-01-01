# Portfolio design

The site should read like a senior engineer's product: calm dark surfaces, one blue accent,
sans-serif type, and every claim backed by a figure, a working demo or a link to code. It is a
portfolio for a Senior Data Scientist & Applied AI Engineer, so it leads with outcomes and
evidence, not decoration.

## Principles

1. **Evidence over adjectives.** Each project card shows a problem, a solution, the author's role
   and two measured outcomes. Numbers come only from committed reports (see Content).
2. **One accent per view.** `--accent` marks the primary action and the focal data point. Measured
   results use `--success`. Warnings are status only.
3. **Sans for people, mono for metadata.** Geist sets everything read as text, including headings.
   Geist Mono is only for small metadata: kickers, status pills, ids, timestamps and table numbers.
4. **Honest labels.** Every demo says what it is: live product, live app, browser demo or
   recorded demo, and what data it uses. Simulations say "Simulation". Personal projects are never
   presented as employer work.
5. **Quiet motion.** Only transform, opacity and color transition. Nothing loops.

## Tokens (`app/globals.css`)

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | #090B10 | #FAFBFC | Page |
| `--bg-2`, `--panel` | #10141C | #F2F4F7 / #FFFFFF | Insets; cards and panels |
| `--panel-2` | #151A24 | #F2F4F7 | Raised insets, chips, hover |
| `--line` / `--line-strong` | #1F2633 / #2C3545 | #E3E7ED / #CBD2DC | Borders |
| `--ink` | #F5F7FA | #0B0F17 | Headings, primary text |
| `--ink-2` | #A7B0C0 | #465163 | Body |
| `--ink-3` | #8A94A6 | #5A6577 | Labels, metadata |
| `--accent` | #82ADFF | #2456C7 | Primary action, focal value |
| `--success` | #5DD6A0 | #0B7A50 | Measured outcomes, live status |
| `--warn` / `--danger` | #F2B84B / #F47A75 | #8A5A00 / #B3261E | Status only |
| `--focus` | #A9C7FF | #2456C7 | Focus rings |

Every text token reaches 4.5:1 on `--bg`, `--panel` and `--panel-2` in both themes. The theme is
saved in `localStorage` and applied by an inline script before first paint.

## Type

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| Display | clamp(40px, 6vw, 68px) / 1.02, −0.04em | 600 | Hero name |
| H2 | clamp(28px, 3.4vw, 40px) / 1.12, −0.025em | 600 | Section titles |
| H3 | 19–24px / 1.2 | 600 | Project and card titles |
| Lead | 17–18px / 1.55 | 400 | Section leads, hero statement |
| Body | 15–16px / 1.6 | 400 | Prose |
| Kicker | Mono 12px uppercase, 0.08em | 500 | Section kicker above an H2 |
| Meta | Mono 11–12px | 500 | Status pills, ids, timestamps |

Body never goes below 15px; nothing a person must read goes below 12.5px.

## Layout

- Content 1200px max, padding `clamp(16px, 4vw, 40px)`. Sections are 72–128px apart.
- Cards: 1px `--line`, 14–16px radius, `--panel`. Buttons and inputs: 8px radius.
- Flagships are full-width rows (screenshot beside text, alternating sides). Other projects are a
  two-column card grid that becomes one column under 768px.
- The hero has one faint grid and accent glow behind it. No other background decoration.
- Checked at 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 and 2560px with no horizontal overflow.

## Components

- `components/home/` builds the home page; `components/study/Study.tsx` is the one case-study
  template (header, numbered sections, sticky table of contents) and every case study uses it.
- Buttons: `.btn` with `.btn-primary`, `.btn-secondary` or `.btn-ghost`; `.btn-sm` for compact.
  Labels say what happens: "Launch demo", "Read case study", "Visit product". An external link
  shows ↗ and says "(separate site)" to screen readers.
- Charts (`BarChart`) start at zero, label every value, highlight only this project's result
  and sit beside the full results table, so color is never the only carrier of meaning.

## Avoid

Terminal prompts and fake window chrome (`>`, `//`, `$`, traffic lights), neon gradients, glass
panels, skill percentage bars, logo walls, invented metrics or testimonials, stock illustrations,
"passionate", "cutting-edge", "leveraging", "seamless", "robust", "world-class".

## Content

- Figures come from each project's committed reports via `lib/projects.ts` and `lib/work.ts`.
  Charts in `lib/charts.ts` reuse those figures and add none.
- Unknown fields in `lib/site.ts` stay empty and their UI is hidden. The published résumé
  (`public/resume/`) leaves out the phone number and clearance details; if `site.resume` is empty
  the buttons fall back to "Request résumé" by email.
- Compensation is never shown. Employer work is described only as it appears on the public
  résumé, with no restricted or proprietary detail.

## Behavior

- Pages are prerendered. Only the pipeline simulation, live forecast, ontology explorer, API
  console, search, theme toggle and mobile menu hydrate.
- Focus is a visible 2px `--focus` ring. Under `prefers-reduced-motion` transitions stop.
- Lighthouse: 98–100 performance, 100 accessibility, best practices and SEO when last measured.
