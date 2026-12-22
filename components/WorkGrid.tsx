"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Item } from "@/lib/apps";
import { Icon } from "./Icon";
import { Preview } from "./PreviewDialog";
import { Arrow, FilterTag } from "./ui";

const categories = ["All", "Web apps", "AI & data"];
const motionOk = () =>
  typeof window !== "undefined" &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches;
const plus = "M12 5v14M5 12h14";

/**
 * A project card. The title link covers the whole card; the + button and tags sit above it.
 * While hovered or focused the screenshot steps through the project's shots.
 */
function ProjectCard({
  p,
  index,
  open,
  tag,
  onTag,
}: {
  p: Item;
  index: number;
  open: (p: Item) => void;
  tag: string;
  onTag: (t: string) => void;
}) {
  const [shown, setShown] = useState(0);
  const [hot, setHot] = useState(false);
  const [armed, arm] = useState(false);
  useEffect(() => {
    if (!hot || p.shots.length < 2 || !motionOk()) return;
    const timer = setInterval(
      () => setShown((i) => (i + 1) % p.shots.length),
      1500,
    );
    return () => clearInterval(timer);
  }, [hot, p.shots.length]);
  const start = () => {
    arm(true);
    setHot(true);
  };
  const stop = () => {
    setHot(false);
    setShown(0);
  };
  return (
    <article
      className="card"
      onPointerEnter={start}
      onPointerLeave={stop}
      onFocus={start}
      onBlur={stop}
    >
      <div className="card-top">
        <span className="card-index" aria-hidden="true">
          {String(index + 1).padStart(2, "0")}
        </span>
        <button
          type="button"
          className="card-plus"
          aria-label={`Preview ${p.name}`}
          onClick={() => open(p)}
        >
          <Icon d={plus} size={16} />
        </button>
      </div>
      <p className="card-kind">
        <span aria-hidden="true">{"// "}</span>
        {p.kind}
      </p>
      <h3>
        <a className="card-link" href={p.href}>
          {p.name}
        </a>
      </h3>
      <p className="card-text">{p.summary}</p>
      <div className="card-shot">
        {(armed ? p.shots : p.shots.slice(0, 1)).map((s, i) => (
          <Image
            key={s.src}
            src={s.src}
            alt=""
            width={840}
            height={525}
            className={i === shown ? "on" : ""}
            sizes="(max-width: 767px) 92vw, (max-width: 1023px) 46vw, 400px"
            loading="lazy"
          />
        ))}
        {armed && p.shots.length > 1 && (
          <span className="ticks" aria-hidden="true">
            {p.shots.map((s, i) => (
              <i
                key={s.src}
                className={i === shown ? "on" : i < shown ? "done" : ""}
              />
            ))}
          </span>
        )}
      </div>
      <div className="card-foot">
        <ul aria-label={`${p.name} tags`}>
          {p.tags.slice(0, 3).map((t) => (
            <li key={t}>
              <FilterTag
                selected={tag === t}
                aria-label={`Filter projects by ${t}`}
                onClick={() => onTag(tag === t ? "" : t)}
              >
                {t}
              </FilterTag>
            </li>
          ))}
        </ul>
        <Arrow href={p.href} />
      </div>
    </article>
  );
}

/**
 * Selected work: three featured cards, then "All projects" opens the full gallery with
 * category and tag filters, a list view and the preview dialog.
 */
export function WorkGrid({
  items: all,
  featured,
}: {
  items: Item[];
  featured: string[];
}) {
  const tags = [...new Set(all.flatMap((p) => p.tags))].sort((a, b) =>
    a.localeCompare(b),
  );
  const [full, setFull] = useState(false);
  const [filter, setFilter] = useState("All");
  const [tag, setTag] = useState("");
  const [list, setList] = useState(false);
  const [selected, select] = useState<Item | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const tagMenu = useRef<HTMLDetailsElement>(null);
  const show = useCallback((item: Item) => {
    // Render the preview before opening, so the dialog focuses its first control, not itself.
    flushSync(() => select(item));
    dialog.current?.showModal();
  }, []);
  const close = useCallback(() => dialog.current?.close(), []);
  function pickTag(t: string) {
    setTag(t);
    if (t) setFull(true);
    if (tagMenu.current) tagMenu.current.open = false;
  }
  const visible = full
    ? all.filter(
        (p) =>
          (filter === "All" || p.category === filter) &&
          (!tag || p.tags.includes(tag)),
      )
    : featured.flatMap((href) => all.filter((p) => p.href === href));
  return (
    <>
      <section id="work" className="work" aria-labelledby="work-title">
        <div className="ui-section-head">
          <h2 id="work-title">
            <span aria-hidden="true">{"// "}</span>
            {full ? "All projects" : "Selected work"}
          </h2>
          <button
            type="button"
            className="section-toggle"
            aria-expanded={full}
            aria-controls="work-grid"
            onClick={() => {
              setFull(!full);
              if (full) {
                setTag("");
                setFilter("All");
              }
            }}
          >
            {full ? (
              "Show selected"
            ) : (
              <>
                All projects ({all.length}){" "}
                <span className="ui-arrow" aria-hidden="true">
                  →
                </span>
              </>
            )}
          </button>
        </div>
        {full && (
          <div className="toolbar">
            <div className="filters">
              {categories.map((c) => (
                <FilterTag
                  key={c}
                  selected={filter === c}
                  onClick={() => setFilter(c)}
                >
                  {c}
                </FilterTag>
              ))}
              <details className="tagmenu" ref={tagMenu}>
                <summary className="ui-tag ui-tag-filter">
                  <Icon size={14} d="M3 5h18M6 12h12m-8 7h4" />
                  {tag ? "Tag" : "Tags"}
                </summary>
                <div>
                  {tags.map((t) => (
                    <FilterTag
                      key={t}
                      selected={tag === t}
                      onClick={() => pickTag(tag === t ? "" : t)}
                    >
                      {t}
                    </FilterTag>
                  ))}
                </div>
              </details>
              {tag && (
                <button
                  type="button"
                  className="tagchip"
                  aria-label={`Remove the ${tag} filter`}
                  onClick={() => setTag("")}
                >
                  {tag} <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
            <div className="modes">
              {["Gallery", "List"].map((m, i) => (
                <button
                  key={m}
                  type="button"
                  className="ui-icon-button"
                  aria-pressed={list === !!i}
                  aria-label={`${m} view`}
                  onClick={() => setList(!!i)}
                >
                  <Icon
                    size={16}
                    d={
                      i
                        ? "M3 6h18M3 12h18M3 18h18"
                        : "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"
                    }
                  />
                </button>
              ))}
            </div>
          </div>
        )}
        <p className="key" aria-live="polite">
          {tag
            ? `Showing ${visible.length} ${visible.length === 1 ? "project" : "projects"} tagged ${tag}. `
            : ""}
          <span aria-hidden="true">→</span> opens on this site ·{" "}
          <span aria-hidden="true">↗</span> opens a separate site
        </p>
        <div
          id="work-grid"
          className={full && list ? "collection rows" : "collection"}
        >
          {visible.map((p, n) => (
            <ProjectCard
              key={p.href}
              p={p}
              index={n}
              open={show}
              tag={tag}
              onTag={pickTag}
            />
          ))}
        </div>
        {!visible.length && (
          <div className="empty">
            <p>
              No {filter === "All" ? "" : `${filter.toLowerCase()} `}projects
              are tagged {tag}.
            </p>
            <button
              type="button"
              className="ui-button ui-button-secondary"
              onClick={() => {
                setTag("");
                setFilter("All");
              }}
            >
              Show all projects
            </button>
          </div>
        )}
      </section>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop clicks close it; Escape is the native keyboard equivalent */}
      <dialog
        ref={dialog}
        aria-label={selected?.name ?? "Project preview"}
        className="detail"
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        {selected && <Preview key={selected.name} p={selected} close={close} />}
      </dialog>
    </>
  );
}
