import type { ReactNode } from "react";

export type Pair = { key: string; value: ReactNode };

/**
 * "> KEY" labels with their values, as a description list. Stacked puts the value under its
 * key; inline puts them on one row with the key in a fixed column.
 */
export function KeyValue({
  pairs,
  variant = "inline",
}: {
  pairs: Pair[];
  variant?: "inline" | "stacked";
}) {
  return (
    <dl className={`ui-kv ui-kv-${variant}`}>
      {pairs.map((p) => (
        <div key={p.key}>
          <dt>
            <span aria-hidden="true">&gt; </span>
            {p.key}
          </dt>
          <dd>{p.value}</dd>
        </div>
      ))}
    </dl>
  );
}
