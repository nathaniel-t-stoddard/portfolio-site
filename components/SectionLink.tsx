"use client";
import { type MouseEvent, type ReactNode, useEffect } from "react";

// The home page's sections each have a real URL (/work, /about, /experience, /contact) instead of a #fragment.
// Each path is also its own route (app/work/page.tsx, ...), so a shared or reloaded link lands on the section.
export const sections = {
  home: "/",
  work: "/work",
  about: "/about",
  experience: "/experience",
  contact: "/contact",
} as const;
export type Section = keyof typeof sections;

function sectionFor(pathname: string): Section | undefined {
  const path = pathname.replace(/\/+$/, "") || "/";
  return (Object.keys(sections) as Section[]).find((s) => sections[s] === path);
}

function scrollToSection(section: Section, smooth: boolean) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior = smooth && !reduce ? "smooth" : "instant";
  const target = section === "home" ? null : document.getElementById(section);
  if (!target) {
    window.scrollTo({ top: 0, behavior });
    return;
  }
  target.scrollIntoView({ behavior, block: "start" });
  // Pictures above can load while a long smooth scroll is under way, which leaves the target short of
  // the top. Re-align once the scroll settles.
  if (behavior === "smooth") {
    let done = false;
    const realign = () => {
      if (done) return;
      done = true;
      window.removeEventListener("scrollend", realign);
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      if (Math.abs(target.getBoundingClientRect().top - margin) > 4)
        target.scrollIntoView({ behavior: "instant", block: "start" });
    };
    window.addEventListener("scrollend", realign);
    setTimeout(realign, 2000);
  }
  // Move keyboard focus with the scroll, as following a #fragment link would.
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}

/** A link to a home page section: scrolls in place and updates the URL without reloading. */
export function SectionLink({
  to,
  className,
  children,
  ...rest
}: {
  to: Section;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    // Let the browser handle new-tab, new-window and download clicks.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    // In the phone menu, close it first: nothing behind an open menu can take focus.
    e.currentTarget.closest("dialog")?.close();
    // On other pages (a case study, 404) the sections aren't here: navigate normally. Contact is the
    // exception, because it ends every page.
    if (!document.getElementById("home")) {
      if (to !== "contact") return;
      e.preventDefault();
      scrollToSection(to, true);
      return;
    }
    e.preventDefault();
    if (window.location.pathname !== sections[to])
      window.history.pushState(null, "", sections[to]);
    scrollToSection(to, true);
  }
  return (
    <a href={sections[to]} className={className} onClick={onClick} {...rest}>
      {children}
    </a>
  );
}

/** Scrolls to the section a route was opened at, upgrades old /#section links and follows Back/Forward. */
export function useSectionRouting(initial?: Section) {
  useEffect(() => {
    const legacy = window.location.hash.slice(1);
    const fromHash = Object.hasOwn(sections, legacy)
      ? (legacy as Section)
      : undefined;
    if (fromHash) window.history.replaceState(null, "", sections[fromHash]);
    const start = fromHash ?? initial;
    // Wait a frame so this runs after the router's own scroll handling.
    if (start && start !== "home")
      requestAnimationFrame(() => scrollToSection(start, false));

    function onPopState() {
      const section = sectionFor(window.location.pathname);
      if (section) scrollToSection(section, true);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [initial]);
}

/** Renders nothing; runs the section routing from a server page. */
export function SectionRouting({ section }: { section?: Section }) {
  useSectionRouting(section);
  return null;
}

/** Scrolls to the top of the current page and moves focus there, without changing the URL. */
export function BackToTop() {
  return (
    <button
      type="button"
      className="link-button"
      onClick={() => {
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
        document.getElementById("main")?.focus({ preventScroll: true });
      }}
    >
      Back to top
    </button>
  );
}
