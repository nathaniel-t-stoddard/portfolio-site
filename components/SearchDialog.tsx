"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { IconButton } from "./IconButton";

export type Entry = {
  name: string;
  summary: string;
  /** The measured result, or what it is when there is none. */
  line: string;
  href: string;
  text: string;
};

/** Typing in a field shouldn't open search; "/" is only a shortcut elsewhere. */
function typing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * The header's Search button and its dialog: a combobox over the projects.
 * ⌘K, Ctrl K, "/" or the mobile menu opens it; arrow keys move, Enter opens, Escape closes.
 */
export function SearchDialog({ entries }: { entries: Entry[] }) {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const search = (value: string) => {
    setQuery(value);
    setActive(0);
  };
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const open = useCallback(() => {
    if (dialog.current?.open) return;
    setQuery("");
    setActive(0);
    dialog.current?.showModal();
    requestAnimationFrame(() => input.current?.focus());
  }, []);
  const close = useCallback(() => dialog.current?.close(), []);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      const palette = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
      const slash =
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !typing(e.target) &&
        !dialog.current?.open;
      if (palette || slash) {
        e.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", shortcut);
    // The mobile menu asks for search with this event.
    window.addEventListener("open-search", open);
    return () => {
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("open-search", open);
    };
  }, [open]);
  const q = query.trim().toLowerCase();
  const matches = entries.filter((p) => p.text.includes(q));
  const current = Math.min(active, matches.length - 1);
  const go = (href: string) => {
    close();
    router.push(href);
  };
  return (
    <>
      <IconButton
        label="Search"
        icon="M13 13l5 5M14.5 8.25a6.25 6.25 0 1 1-12.5 0 6.25 6.25 0 0 1 12.5 0Z"
        aria-keyshortcuts="Meta+K Control+K /"
        onClick={open}
      />
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop clicks close it; Escape is the native keyboard equivalent */}
      <dialog
        ref={dialog}
        aria-label="Search projects"
        className="finder"
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="finder-head">
          <input
            ref={input}
            placeholder="Find a project or a tool"
            aria-label="Search projects"
            role="combobox"
            aria-expanded={matches.length > 0}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={
              matches.length ? `${id}-${current}` : undefined
            }
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              const n = matches.length;
              if (!n) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const next =
                  (current + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
                setActive(next);
                document
                  .getElementById(`${id}-${next}`)
                  ?.scrollIntoView({ block: "nearest" });
              } else if (e.key === "Home" || e.key === "End") {
                e.preventDefault();
                setActive(e.key === "Home" ? 0 : n - 1);
              } else if (e.key === "Enter") {
                e.preventDefault();
                go(matches[current].href);
              }
            }}
          />
          <button type="button" className="btn btn-line" onClick={close}>
            Close
          </button>
        </div>
        <div id={`${id}-list`} role="listbox" aria-label="Projects">
          {matches.map((p, i) => (
            <a
              href={p.href}
              key={p.href}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === current}
              tabIndex={-1}
              onMouseMove={() => setActive(i)}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                go(p.href);
              }}
            >
              <b>{p.name}</b>
              <span>{p.line}</span>
              <small>{p.summary}</small>
            </a>
          ))}
        </div>
        {!matches.length && (
          <p className="finder-none">
            Nothing matches “{query.trim()}”. Try “React”, “Postgres” or “AI”.
          </p>
        )}
        <p className="sr-only" aria-live="polite">
          {q
            ? `${matches.length} ${matches.length === 1 ? "result" : "results"}`
            : ""}
        </p>
      </dialog>
    </>
  );
}
