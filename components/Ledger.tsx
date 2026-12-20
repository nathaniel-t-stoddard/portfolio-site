"use client";

import Link from "next/link";
import { useState } from "react";
import { type Lens, lenses, type Project } from "@/lib/projects";

// The project list, reorderable by the reader's role. Buttons, not links: nothing here needs a URL.
export function Ledger({ projects }: { projects: Project[] }) {
  const [lens, setLens] = useState<Lens | "all">("all");
  const active = lenses.find((l) => l.id === lens) ?? lenses[0];
  const shown =
    lens === "all"
      ? projects
      : projects
          .filter((p) => p.lensRank[lens] > 0)
          .sort((a, b) => a.lensRank[lens] - b.lensRank[lens]);

  return (
    <section
      id="systems"
      aria-labelledby="work-heading"
      className="mt-24 scroll-mt-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 border-ink border-b-2 pb-4">
        <h2 id="work-heading" className="font-semibold text-2xl">
          AI & data systems
        </h2>
        <fieldset className="flex flex-wrap items-center gap-2 text-sm">
          <legend className="sr-only">Order the projects for</legend>
          <span aria-hidden="true" className="mr-1 text-slate">
            Read as
          </span>
          {lenses.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={lens === l.id}
              onClick={() => setLens(l.id)}
              className="cursor-pointer rounded-full border border-rule px-3 py-1 text-ink transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
            >
              {l.label}
            </button>
          ))}
        </fieldset>
      </div>
      <p className="mt-3 text-slate text-sm" aria-live="polite">
        {active.blurb}
      </p>

      <ol className="mt-4">
        {shown.map((p) => (
          <li
            key={p.slug}
            className="grid gap-x-10 gap-y-4 border-rule border-b py-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
          >
            <div>
              <h3 className="font-semibold text-xl leading-snug">
                <Link
                  href={`/work/${p.slug}`}
                  className="text-ink no-underline hover:underline"
                >
                  {p.title}
                </Link>
              </h3>
              <p className="mt-3 text-slate">{p.summary}</p>
              <p className="mt-4 text-sm">
                <Link href={`/work/${p.slug}`}>
                  Read the case study
                  <span className="sr-only">: {p.title}</span>
                </Link>
              </p>
            </div>
            <dl className="grid content-start gap-5 sm:grid-cols-3 lg:pt-1">
              {p.highlights.map((h) => (
                <div
                  key={h.label}
                  className="flex flex-col-reverse justify-end gap-1.5"
                >
                  <dt className="text-slate text-sm leading-snug">{h.label}</dt>
                  <dd className="figure font-semibold text-xl">
                    <span className="marked">{h.value}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ol>
    </section>
  );
}
