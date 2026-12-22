"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { external } from "@/lib/href";
import { Icon } from "./Icon";

export type Entry = {
  name: string;
  summary: string;
  href: string;
  text: string;
};

/** The header's Search button and its dialog; ⌘K, Ctrl K or the mobile menu opens it. */
export function SearchDialog({ entries }: { entries: Entry[] }) {
  const [query, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const open = useCallback(() => {
    search("");
    dialog.current?.showModal();
    requestAnimationFrame(() => input.current?.focus());
  }, []);
  const close = useCallback(() => dialog.current?.close(), []);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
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
  return (
    <>
      <button type="button" className="search" onClick={open}>
        <Icon
          size={16}
          d="m21 21-4.3-4.3M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z"
        />
        Search <kbd>⌘ K</kbd>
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
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[0])
              location.assign(matches[0].href);
          }}
        />
        {matches.map((p) => (
          <a href={p.href} key={p.href}>
            {p.name}
            <small>{p.summary}</small>
            <span aria-hidden="true">{external(p.href) ? "↗" : "→"}</span>
          </a>
        ))}
        {!matches.length && <p>No matches. Try “React” or “AI”.</p>}
      </dialog>
    </>
  );
}
