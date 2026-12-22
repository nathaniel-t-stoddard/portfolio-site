import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

type Props<T extends ElementType> = {
  as?: T;
  /** default: --panel fill. inset: --panel-2 fill for code and nested blocks. split: two columns with a divider. */
  variant?: "default" | "inset" | "split";
  /** Hover raises the border to --line-strong. Only for panels that are links or buttons. */
  interactive?: boolean;
  large?: boolean;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "children">;

/** The base of every section: 1px border, 10px radius, 24px padding (32px when large). */
export function Panel<T extends ElementType = "div">({
  as,
  variant = "default",
  interactive,
  large,
  className,
  children,
  ...rest
}: Props<T>) {
  const Tag = as ?? "div";
  const classes = [
    "ui-panel",
    variant !== "default" && `ui-panel-${variant}`,
    interactive && "ui-panel-interactive",
    large && "ui-panel-large",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Tag className={classes} {...rest}>
      {children}
    </Tag>
  );
}
