"use client";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

/** Switches the page between the dark (default) and light token sets on <html data-theme>. */
export function ThemeToggle() {
  const [light, setLight] = useState(false);
  // The light theme belongs to the home page; leave other pages dark.
  useEffect(
    () => () => {
      delete document.documentElement.dataset.theme;
    },
    [],
  );
  function toggle() {
    const next = !light;
    setLight(next);
    if (next) document.documentElement.dataset.theme = "light";
    else delete document.documentElement.dataset.theme;
  }
  return (
    <button
      type="button"
      className="theme"
      aria-label={light ? "Dark theme" : "Light theme"}
      onClick={toggle}
    >
      <Icon
        size={18}
        d={
          light
            ? "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"
            : "M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"
        }
      />
    </button>
  );
}
