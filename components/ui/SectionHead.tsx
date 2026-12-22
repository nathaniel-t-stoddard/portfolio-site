import { Arrow } from "./Arrow";

/**
 * A section's label row: "// LABEL" on the left, an optional "view all" link on the right.
 * The heading is a real h2; the slashes are decoration and hidden from screen readers.
 */
export function SectionHead({
  id,
  label,
  link,
}: {
  id?: string;
  label: string;
  link?: { href: string; label: string };
}) {
  return (
    <div className="ui-section-head">
      <h2 id={id}>
        <span aria-hidden="true">{"// "}</span>
        {label}
      </h2>
      {link && (
        <a href={link.href}>
          {link.label} <Arrow href={link.href} />
        </a>
      )}
    </div>
  );
}
