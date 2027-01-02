"use client";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

/**
 * A row of large pictures that scrolls sideways. It works by touch, trackpad and arrow keys on its
 * own; the squares say how many there are, which one is showing, and jump to any of them.
 */
export function Strip({
  title,
  titleId,
  label,
  names,
  children,
}: {
  title: string;
  titleId: string;
  label: string;
  /** What each picture shows, in order, for the squares. */
  names: string[];
  children: ReactNode;
}) {
  const strip = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);
  const last = names.length - 1;

  const go = useCallback((i: number) => {
    const el = strip.current;
    const item = el?.children[i] as HTMLElement | undefined;
    if (!el || !item) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      left: item.offsetLeft - (el.children[0] as HTMLElement).offsetLeft,
      behavior: reduce ? "instant" : "smooth",
    });
  }, []);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const onScroll = () => {
      const items = [...el.children] as HTMLElement[];
      const end = el.scrollWidth - el.clientWidth;
      // The last pictures can't reach the left edge, so the end of the strip counts as the last one.
      if (end > 8 && el.scrollLeft > end - 8) return setAt(items.length - 1);
      const start = items[0].offsetLeft;
      let near = 0;
      items.forEach((item, i) => {
        const away = (x: HTMLElement) =>
          Math.abs(x.offsetLeft - start - el.scrollLeft);
        if (away(item) < away(items[near])) near = i;
      });
      setAt(near);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <div className="strip-head">
        <h2 id={titleId}>{title}</h2>
        <div className="turn">
          <div className="turn-squares">
            {names.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-label={name}
                aria-current={i === at ? "true" : undefined}
                onClick={() => go(i)}
              />
            ))}
          </div>
          <button
            type="button"
            className="btn btn-line turn-step"
            aria-disabled={at === 0}
            onClick={() => go(Math.max(0, at - 1))}
          >
            Back
          </button>
          <button
            type="button"
            className="btn btn-line turn-step"
            aria-disabled={at === last}
            onClick={() => go(Math.min(last, at + 1))}
          >
            Next
          </button>
        </div>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region needs focus so the arrow keys can move it */}
      <ol className="strip" ref={strip} tabIndex={0} aria-label={label}>
        {children}
      </ol>
    </>
  );
}
