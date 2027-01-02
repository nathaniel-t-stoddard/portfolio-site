"use client";
import { useSyncExternalStore } from "react";
import { IconButton } from "./IconButton";

const moon = "M16.5 12.5A7 7 0 0 1 7.5 3.5a7 7 0 1 0 9 9Z";
const sun =
  "M10 1.5v1.5M10 17v1.5M1.5 10H3M17 10h1.5M4 4l1 1M15 15l1 1M4 16l1-1M15 5l1-1M13.5 10a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z";

// The theme lives on <html data-theme>, so every toggle on the page shows the same state.
function subscribe(update: () => void) {
  const watch = new MutationObserver(update);
  watch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => watch.disconnect();
}
const isDark = () => document.documentElement.dataset.theme === "dark";

/** Switches between the light (default) and dark versions. */
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  return (
    <IconButton
      label={dark ? "Light theme" : "Dark theme"}
      icon={dark ? sun : moon}
      onClick={() => {
        const next = isDark() ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("theme", next);
        } catch {
          // Private mode: the choice lasts for this page only.
        }
      }}
    />
  );
}
