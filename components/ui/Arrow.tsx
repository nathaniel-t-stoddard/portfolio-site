import { external } from "@/lib/href";

/**
 * → for a link on this site, ↗ for another site. The glyph is hidden from screen readers;
 * external links get "(separate site)" instead. Moves 3px when its link is hovered.
 */
export function Arrow({ href }: { href: string }) {
  const out = external(href);
  return (
    <span className={out ? "ui-arrow ui-arrow-out" : "ui-arrow"}>
      <span aria-hidden="true">{out ? "↗" : "→"}</span>
      {out && <span className="sr-only"> (separate site)</span>}
    </span>
  );
}
