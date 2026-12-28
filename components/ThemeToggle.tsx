"use client";
import { useSyncExternalStore } from "react";
import { IconButton } from "./ui";

const moon = "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z";
const sun =
  "M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z";

// The theme lives on <html data-theme>, so every toggle on the page shows the same state.
function subscribe(update: () => void) {
  const watch = new MutationObserver(update);
  watch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => watch.disconnect();
}
const isLight = () => document.documentElement.dataset.theme === "light";

/** Switches between the dark (default) and light token sets. */
export function ThemeToggle({ className }: { className?: string }) {
  const light = useSyncExternalStore(subscribe, isLight, () => false);
  return (
    <IconButton
      className={["theme", className].filter(Boolean).join(" ")}
      label={light ? "Dark theme" : "Light theme"}
      icon={light ? moon : sun}
      onClick={() => {
        const next = isLight() ? "dark" : "light";
        if (next === "dark") delete document.documentElement.dataset.theme;
        else document.documentElement.dataset.theme = "light";
        try {
          localStorage.setItem("theme", next);
        } catch {
          // Private mode: the choice lasts for this page only.
        }
      }}
    />
  );
}
