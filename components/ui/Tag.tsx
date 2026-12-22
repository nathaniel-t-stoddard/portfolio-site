import type { ComponentPropsWithoutRef, ReactNode } from "react";

/** A static label in mono 12px. Use at most three on a card. */
export function Tag({ children }: { children: ReactNode }) {
  return <span className="ui-tag">{children}</span>;
}

/** A tag that filters a list. Selected shows the accent tint and is announced as pressed. */
export function FilterTag({
  selected,
  children,
  ...rest
}: { selected: boolean; children: ReactNode } & Omit<
  ComponentPropsWithoutRef<"button">,
  "children" | "aria-pressed"
>) {
  return (
    <button
      type="button"
      className="ui-tag ui-tag-filter"
      aria-pressed={selected}
      {...rest}
    >
      {children}
    </button>
  );
}
