"use client";

import { type ReactNode, useEffect, useState } from "react";

declare global {
  interface Window {
    __demoPath?: string;
  }
}

/**
 * The export has one page per dynamic route (built for the id "_"); the portfolio serves it for every
 * case and customer. The page's own script keeps the address the visitor asked for (it runs before
 * React starts, which may rewrite the address to the built one), and this restores it and renders
 * the screen once that id is known.
 */
export const CAPTURE = "window.__demoPath=window.__demoPath||location.pathname;";

export function useDemoId(): string {
  const path = typeof window === "undefined" ? "" : (window.__demoPath ?? window.location.pathname);
  return decodeURIComponent(path.split("/").filter(Boolean).at(-1) ?? "");
}

export function DemoRoute({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const path = window.__demoPath;
    if (path && window.location.pathname !== path)
      window.history.replaceState(window.history.state, "", `${path}${window.location.search}${window.location.hash}`);
    setReady(true);
  }, []);
  return ready ? children : null;
}
