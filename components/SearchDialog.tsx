"use client";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { external } from "@/lib/href";
import { Icon } from "./Icon";

export type Entry = {
  name: string;
  summary: string;
  href: string;
  text: string;
};

// The shortcut hint names the key the visitor actually has: ⌘ on Apple devices, Ctrl elsewhere.
const noSubscribe = () => () => {};
const shortcutLabel = () =>
  /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

/** Typing in a field shouldn't open search; "/" is only a shortcut elsewhere. */
function typing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * The header's Search button and its dialog: a combobox over the projects and sections.
 * ⌘K, Ctrl K, "/" or the mobile menu opens it; arrow keys move, Enter opens, Escape closes.
 */
export function SearchDialog({ entries }: { entries: Entry[] }) {
  const router = useRouter();
  const id = useId();
  const keys = useSyncExternalStore(noSubscribe, shortcutLabel, () => "⌘ K");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const search = (value: string) => {
    setQuery(value);
    setActive(0);
  };
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const open = useCallback(() => {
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
    if (external(href)) window.open(href, "_blank", "noopener");
    else router.push(href);
  };
  return (
    <>
      <button type="button" className="search" onClick={open}>
        <Icon
          size={16}
          d="m21 21-4.3-4.3M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z"
        />
        Search <kbd>{keys}</kbd>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop clicks close it; Escape is the native keyboard equivalent */}
      <dialog
        ref={dialog}
        aria-label="Search projects"
        className="finder"
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="bar">
          <h2>Find a project</h2>
          <button
            className="close"
            aria-label="Close"
            type="button"
            onClick={close}
          >
            <Icon d="M6 6l12 12M18 6 6 18" size={18} />
          </button>
        </div>
        <input
          ref={input}
          placeholder="Search by project or technology"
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
              const next = (current + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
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
        <div id={`${id}-list`} role="listbox" aria-label="Results">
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
              {p.name}
              <small>{p.summary}</small>
              <span aria-hidden="true">{external(p.href) ? "↗" : "→"}</span>
            </a>
          ))}
        </div>
        {!matches.length && <p>No matches. Try “React” or “AI”.</p>}
        <p className="sr-only" aria-live="polite">
          {q
            ? `${matches.length} ${matches.length === 1 ? "result" : "results"}`
            : ""}
        </p>
        <p className="finder-keys" aria-hidden="true">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> to move
          </span>
          <span>
            <kbd>↵</kbd> to open
          </span>
          <span>
            <kbd>esc</kbd> to close
          </span>
        </p>
      </dialog>
    </>
  );
}
