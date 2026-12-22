# Portfolio design: terminal studio

The site reads like a well-made engineering tool: bordered panels on a quiet grid, monospace
labels, one mint accent, and every claim backed by a figure, a live call or a link to code.
The full plan (reference teardown, section specs, phases, open questions) lives in the
"Portfolio redesign plan: terminal studio" doc. This file is the short set of rules code must follow.

## Principles

When two rules conflict, the earlier one wins.

1. **Evidence over decoration.** Every element proves something (a figure, a live call, a link to
   code) or helps someone find it. Decoration that proves nothing is cut.
2. **One accent, one focal point per view.** Mint marks the single most important thing in each
   panel: the headline word, the primary action, a positive result. Everything else is grayscale.
3. **The grid is the brand.** Panels, gutters and baselines align across the page. Alignment
   carries the engineering feel; effects do not.
4. **Mono for machines, sans for people.** Geist Mono sets labels, indices, numbers, code,
   navigation and the hero headline. Anything read as a sentence is Geist.
5. **Motion answers input.** Things move on hover, focus, scroll into view or click. Nothing loops
   forever except a typed cursor and the small status pings.
6. **Fast and accessible are features.** WCAG 2.2 AA, full keyboard use, reduced motion, and
   Lighthouse 97+ on every category are release criteria.

## Tokens

All tokens are CSS custom properties at the top of `app/globals.css`: `:root` is dark (default) and
`<html data-theme="light">` switches to light (set by the home page's theme toggle). Components read tokens, never raw hex. The
Tailwind names (`paper`, `sheet`, `ink`, `slate`, `rule`) are aliases of these tokens.

| Token | Dark | Light | Role |
|---|---|---|---|
| `--bg` | #0A0E13 | #F5F7F6 | Page background |
| `--panel` | #0E141B | #FFFFFF | Panels and cards |
| `--panel-2` | #131A22 | #F0F3F2 | Insets: code, inputs, tags, hover rows |
| `--line` | #1C2530 | #DCE2E0 | Panel borders and dividers |
| `--line-strong` | #2A3644 | #C3CCC9 | Hover borders, frame brackets |
| `--ink` | #E6EDF3 | #0F1A16 | Headings and primary text |
| `--ink-2` | #A3AFBC | #43514B | Body text and descriptions |
| `--ink-3` | #7A8694 | #5E6B66 | Labels, metadata, line numbers |
| `--accent` | #3DDC97 | #08754E | The one accent: focal word, primary action, good result |
| `--accent-soft` | 12% accent | 8% accent | Selected tag, highlight behind a figure |
| `--on-accent` | #04140D | #FFFFFF | Text on a solid accent fill |
| `--warn` / `--danger` | #F2B84B / #F2706B | #8F5C00 / #B3261E | Status only |
| `--focus` | #7CC4FF | #1A5FB4 | Focus rings only |
| `--syntax`, `--syntax-2` | violet / blue | violet / blue | Console code only, never chrome |

Every text token reaches 4.5:1 on `--bg`, `--panel` and `--panel-2` in both themes (light accent
and amber were darkened from the plan's first values to pass). Recheck any new pair.

Spacing `--s-1`…`--s-9`: 4, 8, 12, 16, 24, 32, 48, 64, 96. Radius: panels `--r-panel` 10px,
controls `--r-control` 6px, media frame `--r-frame` 12px. Motion: `--dur-1` 120ms (color),
`--dur-2` 200ms (small transforms), `--dur-3` 320ms (dialogs, menus), `--ease`.

## Type

Geist and Geist Mono through `next/font/google`, self-hosted, `display: swap`, one variable file each.

| Style | Family | Size / line height | Weight | Use |
|---|---|---|---|---|
| Display | Mono | clamp(40px, 5vw, 68px) / 1.08, −0.03em | 500 | Hero headline |
| Title L | Mono | 28px / 1.2 | 500 | Case-study titles |
| Title M | Mono | 18px / 1.35 | 500 | Card and row titles |
| Section label | Mono | 13px uppercase, 0.08em | 500 | `// SELECTED WORK` |
| Key label | Mono | 11px uppercase, 0.1em | 500 | `> ROLE`, `> RESULTS` |
| Lead | Sans | 18px / 1.6 | 400 | Hero statement |
| Body | Sans | 16px / 1.65 | 400 | Prose |
| Small | Sans | 14px / 1.55 | 400 | Card descriptions, captions |
| Data / Figure | Mono, tabular | 13px / 22px | 400 / 500 | Tags, tables / result values |

Body never goes below 16px; nothing a person must read goes below 13px (key labels at 11px are
uppercase and paired with readable values). Paragraphs stay 52–72 characters wide.

## Layout and surfaces

- Content 1280px max, page padding `clamp(16px, 4vw, 48px)`, 12 columns, 24px gutters (16px under 1024px).
- Panels: 1px `--line`, 10px radius, `--panel` fill, 24px padding, 16px between panels, 96px
  between sections (64px on phones). Dark has no drop shadows; light may add `0 1px 2px #0F1A160F`.
- Background: a still 64px grid at about 4% ink, masked out down the first screen (`.backdrop`).
  It never animates.
- Icons: Lucide, 1.5 stroke, `currentColor`. Arrows: → stays on this site, ↗ opens another site.
- Links in prose are ink text with an accent underline; blue is reserved for focus.

## Components

Build pages from `components/ui` before writing new CSS: `Panel` (default, inset, split),
`SectionHead`, `KeyValue` (inline, stacked), `Button` (primary, secondary, ghost, filled for
GitHub only), `IconButton`, `Tag` and `FilterTag`, `Arrow`, `Figure` and `MediaFrame`. Their
styles are the `.ui-*` block in `app/globals.css`. Check a change on `/styleguide`, which shows
every variant in both themes. A new variant goes on that page too.

## Terminal conventions

Use sparingly, and hide the decoration from screen readers (`aria-hidden` on `//`, `>`, `01`).

| Convention | Use for | Never |
|---|---|---|
| `// LABEL` | Section labels | Inside paragraphs |
| `> KEY` | Key–value keys | As bullet points |
| `01` | Ordered cards and rows | Unordered content |
| `_` cursor | The one CTA headline | More than once per page |
| Underscores in words | Nowhere | `VIEW_ALL_PROJECTS`, `.EXE` |

## Content

- Every figure comes from a project's committed reports via `lib/projects.ts`. No skill
  percentages, invented user counts or fake logs; system panels show real build or API data.
- Unknown personal fields in `lib/site.ts` stay empty and their UI is hidden.
- First person, plain words, a number or a name in each claim, sentence case. No "passionate",
  "cutting-edge", "leveraging", "seamless", "robust" or "world-class".
- Buttons say what happens ("Open RollCall", "Read the case study"). Errors name the cause and the next step.

## Behavior

- Keep the sticky navigation, ⌘K and `/` search, the live RollCall console beside the intro on
  desktop and below it on mobile, accessible project previews, and the compact list view.
- Only transform and opacity animate. Under `prefers-reduced-motion` transforms and cycling stop;
  the console keeps a manual pause control.
- Focus is a visible 2px `--focus` ring via `:focus-visible`. Dialogs trap focus and return it.
- Pages are server-rendered and static; only the console, search, filters, preview dialog and
  theme toggle are client islands. Case studies stay fully prerendered.
- Budget: LCP ≤ 2.0s and TBT ≤ 150ms on mobile, CLS ≤ 0.02, home JS ≤ 110 KB and CSS ≤ 18 KB
  compressed, ≤ 4 font files.
- Avoid animation names that Tailwind already defines (`ping`, `pulse`, `spin`, `bounce`):
  Tailwind's keyframes win and silently replace ours.
