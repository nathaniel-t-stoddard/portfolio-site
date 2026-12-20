# Design: the evidence ledger

The site exists to make a hiring manager believe five claims quickly. Every claim is a measured figure,
shown with the command that produced it and what it doesn't prove. That one idea carries the design.

## The device

A highlighter stroke (`.marked`) behind measured figures, like an analyst marking a report. It draws in
once on load in the hero and the case study header (`.marked-draw`), and never elsewhere. Reduced motion
turns it off. Nothing else on the site animates on its own.

## Tokens (app/globals.css)

| Token | Value | Role |
|---|---|---|
| paper | `#f3f5f2` | page background (cool, not cream) |
| sheet | `#fbfcfa` | image mats |
| ink | `#17212b` | text, heavy rules, pressed buttons |
| slate | `#55616c` | secondary text |
| rule | `#cbd2cf` | hairlines between rows |
| marker | `#f4dc48` | the highlighter, only behind measured figures |
| signal | `#0d6a58` | links and focus rings |

Type: Public Sans (the US Web Design System face) for everything, tabular figures for numbers. JetBrains
Mono only for real shell commands. Scale 1.25 from a 17px body.

## Rules

- Left-aligned rows separated by rules, not cards. A 2px ink rule opens a list; 1px rules separate rows.
- No all-caps labels, no eyebrows, no decorative numbering (the "How it works" list is a real sequence).
- Copy is plain sentence case, says what things do, and never claims more than the reports show.
- Every figure comes from a project's committed reports via `lib/projects.ts`; never type a new number.
