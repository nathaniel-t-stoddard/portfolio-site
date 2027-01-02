"use client";
import { useRef, useState } from "react";
import { navLinks } from "@/lib/nav";
import { site } from "@/lib/site";
import { Mark } from "./Mark";
import { SectionLink } from "./SectionLink";
import { ThemeToggle } from "./ThemeToggle";

/** On a phone the section links, search and theme sit behind this button, in a full-screen sheet. */
export function MobileMenu() {
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const hide = () => sheet.current?.close();
  return (
    <>
      <button
        type="button"
        className="btn btn-line menu-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          sheet.current?.showModal();
          setOpen(true);
        }}
      >
        Menu
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: following a link closes the sheet; Escape is the native keyboard close */}
      <dialog
        ref={sheet}
        className="sheet hot"
        aria-label="Menu"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) hide();
        }}
      >
        <div className="sheet-head">
          <Mark />
          <button type="button" className="btn btn-line" onClick={hide}>
            Close
          </button>
        </div>
        <nav aria-label="Main">
          {navLinks.map((l) => (
            <SectionLink key={l.to} to={l.to}>
              {l.label}
            </SectionLink>
          ))}
        </nav>
        <div className="sheet-foot">
          <button
            type="button"
            className="link-button"
            onClick={() => {
              hide();
              window.dispatchEvent(new Event("open-search"));
            }}
          >
            Search
          </button>
          <a href={site.github}>GitHub</a>
          <a href={site.linkedin}>LinkedIn</a>
          <ThemeToggle />
        </div>
      </dialog>
    </>
  );
}
