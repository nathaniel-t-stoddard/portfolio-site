/**
 * A measured result: the value in mono with tabular digits, its label underneath.
 * Values always come from lib/projects.ts, never typed into a page.
 */
export function Figure({
  value,
  label,
  small,
}: {
  value: string;
  label: string;
  small?: boolean;
}) {
  return (
    <div className={small ? "ui-figure ui-figure-small" : "ui-figure"}>
      <span className="ui-figure-value">{value}</span>
      <span className="ui-figure-label">{label}</span>
    </div>
  );
}
