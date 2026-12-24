import type { AnchorHTMLAttributes, ReactNode } from "react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Stands in for next/link in the recorded build. On the portfolio's host, requests from Next's
 * client router (they carry an RSC header) are answered by the portfolio app, not by this
 * export's files, so every in-app link is a plain page load of a prerendered page instead.
 */
export default function Link({
  href,
  children,
  prefetch: _prefetch,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode; prefetch?: boolean }) {
  const to = href.startsWith("/") ? (href === "/" ? BASE || "/" : `${BASE}${href}`) : href;
  return (
    <a href={to} {...rest}>
      {children}
    </a>
  );
}
