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
  // Content above can grow while a long smooth scroll is under way (the live forecast loads when it
  // comes into view), which leaves the target short of the top. Re-align once the scroll settles.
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
    // On other pages (a case study, 404) the sections aren't here: navigate normally.
    if (!document.getElementById("home")) return;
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

/** Marks the header link of the section in view with aria-current, which draws its underline. */
function useCurrentSection() {
  useEffect(() => {
    const ids = ["work", "experience", "about", "contact"];
    const targets = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    const mark = (id: string | null) => {
      for (const link of document.querySelectorAll<HTMLAnchorElement>(
        ".sections a",
      )) {
        if (id && link.pathname === `/${id}`)
          link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      }
    };
    // A section counts as current while it crosses a band near the top of the screen.
    const seen = new Set<string>();
    const watch = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) seen.add(e.target.id);
          else seen.delete(e.target.id);
        }
        mark(ids.findLast((id) => seen.has(id)) ?? null);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    for (const t of targets) watch.observe(t);
    return () => watch.disconnect();
  }, []);
}

/** Renders nothing; runs the section routing and current-section marking from a server page. */
export function SectionRouting({ section }: { section?: Section }) {
  useSectionRouting(section);
  useCurrentSection();
  return null;
}

/** Scrolls to the top of the current page and moves focus there, without changing the URL. */
export function BackToTop({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
        document.getElementById("main")?.focus({ preventScroll: true });
      }}
    >
      Back to top <span aria-hidden="true">↑</span>
    </button>
  );
}
