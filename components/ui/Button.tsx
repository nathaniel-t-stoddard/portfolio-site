import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { external } from "@/lib/href";
import { Icon } from "../Icon";

type Variant = "primary" | "secondary" | "ghost" | "filled";
type Common = {
  /** primary: accent outline. secondary: neutral outline. ghost: text only. filled: the GitHub button alone. */
  variant?: Variant;
  /** An icon path from components/Icon.tsx, drawn at 16px after the label. */
  icon?: string;
  children: ReactNode;
};
type AsLink = Common & { href: string } & Omit<
    ComponentPropsWithoutRef<"a">,
    "children"
  >;
type AsButton = Common & { href?: undefined } & Omit<
    ComponentPropsWithoutRef<"button">,
    "children"
  >;

/**
 * A link when given href, otherwise a button. 40px tall (44px on touch screens), 6px radius.
 * Each variant sets its own text color in every state, so a hovered parent never changes it.
 */
export function Button(props: AsLink | AsButton) {
  const { variant = "secondary", icon, children, className, ...rest } = props;
  const classes = ["ui-button", `ui-button-${variant}`, className]
    .filter(Boolean)
    .join(" ");
  const inner = (
    <>
      <span>{children}</span>
      {icon && <Icon d={icon} size={16} />}
    </>
  );
  if ("href" in rest && rest.href !== undefined) {
    const out = external(rest.href);
    return (
      <a className={classes} {...(rest as ComponentPropsWithoutRef<"a">)}>
        {inner}
        {out && <span className="sr-only"> (separate site)</span>}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={classes}
      {...(rest as ComponentPropsWithoutRef<"button">)}
    >
      {inner}
    </button>
  );
}
