"use client";
import { useEffect } from "react";

/** Marks the "On this page" link of the section being read with aria-current, which highlights it. */
export function TocSpy() {
  useEffect(() => {
    const links = [
      ...document.querySelectorAll<HTMLAnchorElement>(".rail-toc a"),
    ];
    const heads = links
      .map((a) => document.getElementById(a.hash.slice(1)))
      .filter((el): el is HTMLElement => el !== null);
    if (!heads.length) return;
    const mark = () => {
      // The current section is the last heading that has passed a line just below the header.
      const line = 120;
      let current = heads[0];
      for (const h of heads)
        if (h.getBoundingClientRect().top <= line) current = h;
      const atEnd =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      if (atEnd) current = heads[heads.length - 1];
      for (const a of links) {
        if (a.hash === `#${current.id}`) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      }
    };
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(mark);
    };
    mark();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
