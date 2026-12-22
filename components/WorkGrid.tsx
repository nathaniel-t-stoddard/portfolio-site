"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Item } from "@/lib/apps";
import { external } from "@/lib/href";
import { Icon } from "./Icon";
import { Preview } from "./PreviewDialog";

const categories = ["All", "Web apps", "AI & data"];
const motionOk = () =>
  typeof window !== "undefined" &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A project card. While hovered or focused it plays through its screenshots. */
function Tile({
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
  const out = external(p.href);
  return (
    <article
      className={`tile tint${index}`}
      onPointerEnter={start}
      onPointerLeave={stop}
    >
      <button
        type="button"
        className="screen"
        aria-label={`Preview ${p.name}`}
        onClick={() => open(p)}
        onFocus={start}
        onBlur={stop}
      >
        {(armed ? p.shots : p.shots.slice(0, 1)).map((s, i) => (
          <Image
            key={s.src}
            src={s.src}
            alt=""
            width={840}
            height={525}
            className={i === shown ? "on" : ""}
            sizes="(max-width:650px) 92vw, 420px"
            loading={index < 2 && i === 0 ? "eager" : "lazy"}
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
        <span className="peek">
          {p.shots.length} screens <b>⤢</b>
        </span>
      </button>
      <div className="caption">
        <h3>
          <a href={p.href}>
            {p.name}
            <span
              className="go"
              title={out ? "Opens a separate site" : "Opens on this site"}
            >
              <span aria-hidden="true">{out ? "↗" : "→"}</span>
              <span className="sr-only">
                {out ? "(separate site)" : "(on this site)"}
              </span>
            </span>
          </a>
        </h3>
        <p>{p.summary}</p>
        <ul className="meta" aria-label={`${p.name} tags`}>
          {p.tags.slice(0, 3).map((t) => (
            <li key={t}>
              <button
                type="button"
                aria-pressed={tag === t}
                aria-label={`Filter projects by ${t}`}
                onClick={() => onTag(tag === t ? "" : t)}
              >
                {t}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/** The projects section: category and tag filters, gallery or list view, and the preview dialog. */
export function WorkGrid({ items: all }: { items: Item[] }) {
  const tags = [...new Set(all.flatMap((p) => p.tags))].sort((a, b) =>
    a.localeCompare(b),
  );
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
    if (tagMenu.current) tagMenu.current.open = false;
  }
  const visible = all.filter(
    (p) =>
      (filter === "All" || p.category === filter) &&
      (!tag || p.tags.includes(tag)),
  );
  return (
    <>
      <section id="work">
        <div className="toolbar">
          <h2>
            Projects <sup>{visible.length}</sup>
          </h2>
          <div className="filters">
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setFilter(c)}
                aria-pressed={filter === c}
              >
                {c}
              </button>
            ))}
            <details className="tagmenu" ref={tagMenu}>
              <summary>
                <Icon size={15} d="M3 5h18M6 12h12m-8 7h4" />
                {tag ? "Tag" : "Tags"}
              </summary>
              <div>
                {tags.map((t) => (
                  <button
                    type="button"
                    key={t}
                    aria-pressed={tag === t}
                    onClick={() => pickTag(tag === t ? "" : t)}
                  >
                    {t}
                  </button>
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
                aria-pressed={list === !!i}
                aria-label={`${m} view`}
                onClick={() => setList(!!i)}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  {i ? (
                    <path d="M1 3H17M1 9H17M1 15H17" />
                  ) : (
                    <path d="M2 2h5v5H2zM11 2h5v5h-5zM2 11h5v5H2zM11 11h5v5h-5z" />
                  )}
                </svg>
              </button>
            ))}
          </div>
        </div>
        <p className="key" aria-live="polite">
          {tag
            ? `Showing ${visible.length} ${visible.length === 1 ? "project" : "projects"} tagged ${tag}. `
            : ""}
          <span aria-hidden="true">→</span> opens on this site ·{" "}
          <span aria-hidden="true">↗</span> opens a separate site
        </p>
        <div className={list ? "collection rows" : "collection"}>
          {visible.map((p) => (
            <Tile
              key={p.href}
              p={p}
              index={all.indexOf(p)}
              open={show}
              tag={tag}
              onTag={setTag}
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
