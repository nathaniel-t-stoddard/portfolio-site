/** Shown only in the portfolio's recorded build: says what this is and links back. */
export function DemoBar() {
  return (
    <aside aria-label="About this demo" className="border-b border-hair bg-page text-xs text-ink-soft">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-1.5">
        <p>
          <strong className="font-semibold text-ink">Recorded demo.</strong> Every answer, refusal and trace here was
          recorded from the real platform: same corpus, same access rules. Switch personas to see what each one can
          reach.
        </p>
        <p className="flex gap-4">
          <a className="underline underline-offset-2 hover:text-ink" href="/work/secure-rag">
            ← Case study
          </a>
          <a
            className="underline underline-offset-2 hover:text-ink"
            href="https://github.com/nathaniel-t-stoddard/secure-rag-platform"
          >
            Source ↗
          </a>
        </p>
      </div>
    </aside>
  );
}
