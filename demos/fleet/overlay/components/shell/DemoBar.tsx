"use client";

import { resetDemo } from "@/lib/demo";

const DATA = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;
// Every screen's readiness strip reads these, so start fetching them with the HTML.
const PRELOAD = ["spec.json", "static.json", "objects/Asset.json", "objects/Depot.json"];

/** Shown only in the portfolio's demo build: says what this is, links back, and resets the data. */
export function DemoBar() {
  return (
    <>
      {PRELOAD.map((f) => (
        <link key={f} rel="preload" as="fetch" crossOrigin="anonymous" href={`${DATA}/${f}`} />
      ))}
      <aside aria-label="About this demo" className="shrink-0 border-b border-rule bg-panel text-[13px] text-ink-2">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-6 py-1.5">
          <p>
            <strong className="font-semibold text-ink">Demo.</strong> The platform&apos;s API runs in your browser on its
            seeded data, so searches, scores, plans and Actions work as they do on the server. Changes last until you
            close the tab. The copilot needs a live model, so it has no answers here.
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
            <a className="underline underline-offset-2 hover:text-ink" href="/work/foundry-fleet-readiness">
              ← Case study
            </a>
            <a
              className="underline underline-offset-2 hover:text-ink"
              href="https://github.com/nathaniel-t-stoddard/foundry-fleet-readiness"
            >
              Source ↗
            </a>
          </p>
        </div>
      </aside>
    </>
  );
}
