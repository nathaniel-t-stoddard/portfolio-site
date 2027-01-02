import type { ComponentPropsWithoutRef } from "react";

/** A square button holding one icon. The label is required because the icon has no words. */
export function IconButton({
  label,
  icon,
  className,
  ...rest
}: { label: string; icon: string } & Omit<
  ComponentPropsWithoutRef<"button">,
  "children" | "aria-label"
>) {
  return (
    <button
      type="button"
      aria-label={label}
      className={["icon-button", className].filter(Boolean).join(" ")}
      {...rest}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
        strokeLinejoin="miter"
        aria-hidden="true"
      >
        <path d={icon} />
      </svg>
    </button>
  );
}
