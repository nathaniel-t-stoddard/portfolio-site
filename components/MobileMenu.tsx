"use client";
import { useRef, useState } from "react";
import { navLinks } from "@/lib/nav";
import { resumeRequest, site } from "@/lib/site";
import { Icon } from "./Icon";
import { SectionLink } from "./SectionLink";
import { ThemeToggle } from "./ThemeToggle";
import { IconButton } from "./ui";

const menu = "M4 7h16M4 12h16M4 17h16";
const close = "M6 6l12 12M18 6 6 18";

/** Under 768px the header collapses to this button; it opens a full-height sheet. */
export function MobileMenu() {
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const hide = () => sheet.current?.close();
  return (
    <>
      <IconButton
        className="menu-button"
        label="Menu"
        icon={menu}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          sheet.current?.showModal();
          setOpen(true);
        }}
      />
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: following a link closes the sheet; Escape is the native keyboard close */}
      <dialog
        ref={sheet}
        className="sheet"
        aria-label="Menu"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target === sheet.current || target.closest("a")) hide();
        }}
      >
        <div className="sheet-head">
          <span className="sheet-label">Menu</span>
          <IconButton label="Close menu" icon={close} onClick={hide} />
        </div>
        <nav aria-label="Sections">
          {navLinks.map((l) => (
            <SectionLink key={l.to} to={l.to}>
              {l.label}
            </SectionLink>
          ))}
        </nav>
        <ul className="sheet-links">
          <li>
            <a href={site.github}>GitHub</a>
          </li>
          <li>
            <a href={site.linkedin}>LinkedIn</a>
          </li>
          <li>
            <a
              href={site.resume || resumeRequest}
              download={
                site.resume ? "Nathaniel-Stoddard-Resume.pdf" : undefined
              }
            >
              {site.resume ? "Download résumé" : "Request résumé"}
            </a>
          </li>
        </ul>
        <div className="sheet-tools">
          <button
            type="button"
            className="ui-button ui-button-secondary"
            onClick={() => {
              hide();
              window.dispatchEvent(new Event("open-search"));
            }}
          >
            <Icon
              size={16}
              d="m21 21-4.3-4.3M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z"
            />
            <span>Search projects</span>
          </button>
          <ThemeToggle />
        </div>
      </dialog>
    </>
  );
}
