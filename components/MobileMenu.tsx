"use client";
import { useRef } from "react";
import { Icon } from "./Icon";
import { SectionLink } from "./SectionLink";
import { ThemeToggle } from "./ThemeToggle";
import { IconButton } from "./ui";

const menu = "M4 7h16M4 12h16M4 17h16";
const close = "M6 6l12 12M18 6 6 18";

/** Under 768px the header collapses to this button; it opens a full-height sheet. */
export function MobileMenu() {
  const sheet = useRef<HTMLDialogElement>(null);
  const hide = () => sheet.current?.close();
  return (
    <>
      <IconButton
        className="menu-button"
        label="Menu"
        icon={menu}
        aria-haspopup="dialog"
        onClick={() => sheet.current?.showModal()}
      />
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: following a link closes the sheet; Escape is the native keyboard close */}
      <dialog
        ref={sheet}
        className="sheet"
        aria-label="Menu"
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
          <SectionLink to="work">
            <span aria-hidden="true">01</span> Work
          </SectionLink>
          <SectionLink to="about">
            <span aria-hidden="true">02</span> About
          </SectionLink>
          <SectionLink to="experience">
            <span aria-hidden="true">03</span> Experience
          </SectionLink>
        </nav>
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
