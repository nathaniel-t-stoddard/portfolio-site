import type { ComponentPropsWithoutRef } from "react";
import { Icon } from "../Icon";

/**
 * A 36px square button holding one 18px icon: theme, search, menu, dialog close.
 * The label is required because the icon has no words. Pass aria-pressed to make it a toggle.
 */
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
      className={["ui-icon-button", className].filter(Boolean).join(" ")}
      {...rest}
    >
      <Icon d={icon} size={18} />
    </button>
  );
}
