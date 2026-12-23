import Image from "next/image";
import { caseRows } from "@/lib/apps";
import { Arrow, Figure, SectionHead } from "./ui";

/**
 * The Work section: one row per project with the two results that prove it, each row one
 * link. `children` is the screenshot gallery, closed until asked for.
 */
export function CaseStudies({ children }: { children?: React.ReactNode }) {
  return (
    <section id="work" className="cases" aria-labelledby="cases-title">
      <SectionHead id="cases-title" label="Work" />
      <ol className="case-list">
        {caseRows.map((p, n) => (
          <li key={p.href}>
            <a className="case" href={p.href}>
              <span className="case-index" aria-hidden="true">
                {String(n + 1).padStart(2, "0")}
              </span>
              <span className="case-thumb">
                <Image
                  src={p.shots[0].src}
                  alt=""
                  width={320}
                  height={200}
                  sizes="(max-width: 767px) 92vw, 160px"
                  loading="lazy"
                />
              </span>
              <span className="case-text">
                <span className="case-kind">
                  <span aria-hidden="true">{"// "}</span>
                  {p.kind}
                </span>
                <span className="case-title">{p.name}</span>
                <span className="case-summary">{p.summary}</span>
                <span className="case-tags">
                  {p.tags.slice(0, 3).map((t) => (
                    <span key={t} className="ui-tag">
                      {t}
                    </span>
                  ))}
                </span>
              </span>
              <div className="case-results">
                {p.results?.map((r) => (
                  <Figure key={r.value} value={r.value} label={r.label} small />
                ))}
              </div>
              <span className="case-arrow">
                <Arrow href={p.href} />
              </span>
            </a>
          </li>
        ))}
      </ol>
      {children}
      <p className="cases-note">
        Each AI and data benchmark comes from a command in the project’s
        repository, run on an M3 Pro laptop against synthetic or public data.
        Foundry projects run on a local emulator, not a Foundry stack.
      </p>
    </section>
  );
}
