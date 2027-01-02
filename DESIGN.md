# Portfolio design

**Results are counted out in squares.** One square is one real thing: an alert, a question, a
student, a month in a job. A visitor sees how much better something is before reading a number, and
sees the misses too. Everything else on the page stays plain so the squares can be the picture.

The site is a portfolio for a Senior Data Scientist & Applied AI Engineer, so it leads with what was
measured, including where the work loses.

`/styleguide` shows every part in light and dark.

## What the squares mean

| Square | Means |
|---|---|
| Solid, main color | Mine |
| Solid, other color | What mine is measured against |
| Hollow | A miss, a tie, a case sent to a person, or something not done |

The pair of colors depends on the field behind it, and is set there as `--mine` and `--them`:

| Field | Mine | Compared with |
|---|---|---|
| Orange (`.panel`, `.contact`, `.hot`) | Ink | White |
| The page | Ink (white in dark mode) | Gray |
| Ink (`.band`) | White, orange for the focal one | Gray |

Rules for a drawing:

- Say what one square is in the note under it, unless the label already does.
- Draw the real count. If that is too many or too few squares to read, change the unit and say so
  ("four squares are one flight").
- Mine goes first. A result that loses is drawn the same way as one that wins.
- Every drawing has a sentence for people who can't see it (`alt` in `lib/results.ts`).
- If a project publishes nothing to count, show a screenshot and say why. Never fill the space with
  made-up squares.

## Color (`app/globals.css`)

Three colors never change: ink `#14110f`, orange `#ff4f00` and white.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ground` | #E9ECEE | #14110F | The page |
| `--text` | #14110F | #F4F5F6 | All text |
| `--raised` / `--inset` | #DDE1E4 / #FFFFFF | #2A2420 / #221D19 | Hover; inputs |
| `--band` | #14110F | #2A2420 | The ink field |
| `--rule` | ink, 18% | white, 22% | Lines between rows |
| `--other` | #757E83 | #8F8983 | The comparison squares on the page |

- Orange is a field or a shape. It is never text on the page: it only reaches 2.8:1 there. On
  orange, text is ink (6.1:1).
- There is one text color per field. Size, weight and position make the hierarchy, not gray text.
- No green for good or red for bad: solid and hollow already say it.
- The theme is saved in `localStorage` and applied by an inline script before first paint.

## Type

B612, drawn for aircraft cockpit screens so that figures can't be misread. B612 Mono is only for
code and identifiers. Both load through `next/font`. The share images use the files in
`assets/fonts/`, because image rendering can't read woff2.

| Style | Size | Use |
|---|---|---|
| h1 | clamp(2.6rem, min(5.6vw, 9.4vh), 7rem) | One per page |
| h2 | clamp(2rem, 3.9vw, 4.2rem) | Sections |
| h3 | clamp(1.4rem, 2vw, 2.1rem) | Inside a section |
| Figures | `--big`, set where the drawing sits | The number above a stack |
| Body | 1.0625rem / 1.5 | Everything else |

Two weights, 400 and 700. No uppercase labels above headings. B612 has no arrows, so links are
underlined words and external links say "(separate site)" to screen readers.

## Layout

- A first screen is a 58/42 split (`--split`): the orange field with one drawing, and the page with
  the heading. Under 1000px it stacks, heading first. It fills the window, except an upright one,
  where it stops at 92% of the width because the drawing can't grow any taller.
- The forecast's key sits under the logo, where the map is always water, so it never covers a station.
- Fields run edge to edge and alternate: page, ink, page, orange. There are no cards, borders around
  groups, shadows or rounded corners. Rows are separated by one line (`--rule`).
- The side margin is `--gut` and sections are `--space` apart. Above 1800px wide everything grows
  together.
- `components/Squares.tsx` arranges a drawing twice, for a wide box and a tall one, and a container
  query shows the one that fits. `--c` is the side of a square: the largest that fits both ways,
  rounded to a screen pixel.
- On a phone the home page's drawing stays at the top while the projects scroll under it, and
  changes with them.
- Nothing scrolls sideways from 320 to 2560px except strips and wide tables inside their own box.

## Parts

| Part | Where |
|---|---|
| `Squares`, `Stack` | One result in squares. Plain SVG: no script, prints, sharp at any size |
| `Results` | The home page's list of results; picking one moves the same squares into its picture |
| `Strip` | Pictures side by side with Back and Next; the squares show which one is current |
| `Study` | The one case-study template, with `OntologyExplorer`, `PersonaCompare`, `PipelineDemo`, `QueryDemo` |
| `components/forecast/` | The live station map, one square per station, and the live score |
| `.btn`, `.btn-line` | Filled for the main action, outlined for the rest |
| `Mark` | The N, seven squares by seven. The tab icon and share images use the same path |

Buttons and links say what happens: "Open the demo", "How I tested it", "Code".

## Motion

Squares travel from one picture to the next. That is the only decoration. Under
`prefers-reduced-motion` they are simply redrawn and transitions stop. Nothing loops.

## Content

- Figures come from each project's committed reports through `lib/results.ts`, `lib/projects.ts` and
  `lib/work.ts`. Don't type a number that no report contains.
- Write the way you would tell someone: what it does, then how well, then where it falls short.
- Simulations say so. Made-up data is called made-up. Personal projects are never presented as
  employer work.
- Unknown fields in `lib/site.ts` stay empty and their UI is hidden. No résumé PDF is published by
  choice: `site.resume` is empty, so the buttons open an email asking for the role.
- Compensation is never shown. Employer work is described only as it appears on the public résumé,
  with no restricted or proprietary detail.

## Avoid

Cards, pills, icons in rounded squares, gradients, glass, glows, small labels above headings, rows
of big statistics, arrows on buttons, logo walls, skill bars, stock illustrations, fake window
chrome, and "passionate", "cutting-edge", "seamless", "robust", "world-class".

## Behavior

- Pages are prerendered. What runs in the browser: the results list, strips, the pipeline
  simulation, the ontology and persona explorers, the live query, the forecast, search, the theme
  button and the phone menu. The drawings, facts and links are there without script.
- Focus is a 3px ring in the text color, orange on the ink field.
- Print and forced-colors modes keep the squares.
