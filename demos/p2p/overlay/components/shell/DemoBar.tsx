"use client";

import { resetDemo } from "@/lib/demo";

const DATA = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;

/** Shown only in the portfolio's demo build: says what this is, links back, and resets the data. */
export function DemoBar() {
  return (
    <>
      {["snapshot.json", "static.json"].map((f) => (
        <link key={f} rel="preload" as="fetch" crossOrigin="anonymous" href={`${DATA}/${f}`} />
      ))}
      <aside aria-label="About this demo" className="border-rule border-b bg-paper text-[13px] text-ink-soft">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-1.5">
          <p>
            <strong className="font-semibold text-ink">Demo.</strong> The API and its workflow worker run in your browser on the
            seeded invoices, and changes last until you close the tab. The agent runs its deterministic playbook, as the
            project does without a model key.
          </p>
          <p className="flex gap-4">
            <button
              type="button"
              className="underline underline-offset-2 hover:text-ink"
              onClick={() => {
                resetDemo();
                window.location.reload();
              }}
            >
              Reset data
            </button>
            <a className="underline underline-offset-2 hover:text-ink" href="/work/agentic-procure-to-pay">
              ← Case study
            </a>
            <a
              className="underline underline-offset-2 hover:text-ink"
              href="https://github.com/nathaniel-t-stoddard/agentic-procure-to-pay"
            >
              Source ↗
            </a>
          </p>
        </div>
      </aside>
    </>
  );
}
