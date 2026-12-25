"use client";

import { resetDemo } from "@/lib/demo";

const DATA = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo`;
// The alert queue (the first screen) needs these before anything else.
const PRELOAD = ["spec.json", "static.json", "objects/Alert.json"];

/** Shown only in the portfolio's demo build: says what this is, links back, and resets the data. */
export function DemoBar() {
  return (
    <>
      {PRELOAD.map((f) => (
        <link key={f} rel="preload" as="fetch" crossOrigin="anonymous" href={`${DATA}/${f}`} />
      ))}
      <aside aria-label="About this demo" className="border-b border-rule bg-paper text-[13px] text-ink-2">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-1.5">
          <p>
            <strong className="font-semibold text-ink">Demo.</strong> The platform&apos;s API runs in your browser on its
            seeded data, so the queue, networks, SAR checks and Actions work as they do on the server. Changes last until
            you close the tab. Drafts come from the offline template, since model drafts need a live model.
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
            <a className="underline underline-offset-2 hover:text-ink" href="/work/foundry-aml-investigations">
              ← Case study
            </a>
            <a
              className="underline underline-offset-2 hover:text-ink"
              href="https://github.com/nathaniel-t-stoddard/foundry-aml-investigations"
            >
              Source ↗
            </a>
          </p>
        </div>
      </aside>
    </>
  );
}
