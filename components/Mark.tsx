const cells = [0, 1, 2, 3, 4].flatMap((c) =>
  [0, 1, 2, 3, 4]
    .filter((r) => c === 0 || c === 4 || c === r)
    .map((r) => [c, r]),
);

/** The N as one path, 48.7 units each way. */
export const markPath = cells
  .map(([c, r]) => `M${c * 10} ${r * 10}h8.7v8.7h-8.7z`)
  .join("");

/** The logo: an N made of the site's squares, on a grid of five by five. */
export function Mark({ size = 46 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48.7 48.7" aria-hidden="true">
      <path fill="currentColor" d={markPath} />
    </svg>
  );
}
