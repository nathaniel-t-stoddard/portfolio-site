"use client";
import Image from "next/image";
import { type KeyboardEvent, useCallback, useRef, useState } from "react";
import type { Action, Item } from "@/lib/apps";
import { external } from "@/lib/href";
import { Icon, icons } from "./Icon";

/** The project preview inside the dialog: a captioned slideshow, the story and where to go next. */
export function Preview({ p, close }: { p: Item; close: () => void }) {
  const [{ i, dir }, setSlide] = useState({ i: 0, dir: 1 });
  const n = p.shots.length;
  const go = useCallback(
    (to: number, d = to > i ? 1 : -1) => setSlide({ i: (to + n) % n, dir: d }),
    [i, n],
  );
  const startX = useRef<number | null>(null);
  const primary: Action = {
    label: p.category === "Web apps" ? `Open ${p.name}` : "Read the case study",
    detail:
      p.category === "Web apps"
        ? external(p.href)
          ? `Visit ${p.href.replace("https://", "")}`
          : "The live demo, with synthetic records and no sign-in"
        : "The problem, the design decisions, measured results and limits",
    href: p.href,
    icon: external(p.href) ? "open" : "arrow",
  };
  function keys(e: KeyboardEvent) {
    if (n < 2) return;
    if (e.key === "ArrowRight") go(i + 1, 1);
    if (e.key === "ArrowLeft") go(i - 1, -1);
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: arrow keys page through the screenshots from anywhere in the preview
    <div className="preview" onKeyDown={keys}>
      <div className="bar">
        <div>
          <small>
            {p.category} · {p.tags.slice(0, 3).join(" · ")}
          </small>
          <h2>{p.name}</h2>
        </div>
        <button
          className="close"
          aria-label="Close"
          type="button"
          onClick={close}
        >
          <Icon d="M6 6l12 12M18 6 6 18" size={18} />
        </button>
      </div>
      <figure
        className="slides"
        onPointerDown={(e) => {
          startX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (startX.current === null) return;
          const dx = e.clientX - startX.current;
          startX.current = null;
          if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
        }}
      >
        <div className="stage" data-dir={dir > 0 ? "next" : "prev"}>
          {p.shots.map((s, k) => (
            <Image
              key={s.src}
              src={s.src}
              alt={k === i ? `${p.name}: ${s.caption}` : ""}
              aria-hidden={k !== i}
              className={k === i ? "on" : ""}
              width={1200}
              height={750}
              sizes="(max-width: 960px) 92vw, 880px"
            />
          ))}
        </div>
        {n > 1 && (
          <>
            <button
              type="button"
              className="nav prev"
              aria-label="Previous screenshot"
              onClick={() => go(i - 1, -1)}
            >
              <Icon d="m15 6-6 6 6 6" size={22} />
            </button>
            <button
              type="button"
              className="nav next"
              aria-label="Next screenshot"
              onClick={() => go(i + 1, 1)}
            >
              <Icon d="m9 6 6 6-6 6" size={22} />
            </button>
            <span className="count" aria-hidden="true">
              {i + 1} / {n}
            </span>
          </>
        )}
      </figure>
      <figcaption className="slide-caption" aria-live="polite">
        <b>{String(i + 1).padStart(2, "0")}</b>
        <span key={i}>{p.shots[i].caption}</span>
      </figcaption>
      {n > 1 && (
        <div className="pager">
          {p.shots.map((s, k) => (
            <button
              type="button"
              aria-label={`Screenshot ${k + 1} of ${n}`}
              key={s.src}
              onClick={() => go(k)}
              aria-pressed={i === k}
            />
          ))}
        </div>
      )}
      <section className="built">
        <h3>What I built</h3>
        <p>{p.detail}</p>
        <ul className="stack" aria-label="Tags">
          {p.tags.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
      <section className="explore">
        <h3>{p.category === "Web apps" ? "Try it" : "Go deeper"}</h3>
        <ul className="actions">
          {[primary, ...p.actions].map((a, k) => (
            <li key={a.label} className={k === 0 ? "lead" : undefined}>
              <a href={a.href} title={a.detail}>
                <span className="glyph">
                  <Icon d={icons[a.icon]} />
                </span>
                <span>
                  <b>
                    {a.label}
                    {external(a.href) && (
                      <span className="sr-only"> (separate site)</span>
                    )}
                  </b>
                  <small>{a.detail}</small>
                </span>
                <span className="chev" aria-hidden="true">
                  {external(a.href) ? "↗" : "→"}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
