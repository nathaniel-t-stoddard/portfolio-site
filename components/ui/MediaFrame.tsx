import type { ReactNode } from "react";

/** Four 12px corner brackets around the hero's media (the console now, a portrait later). */
export function MediaFrame({ children }: { children: ReactNode }) {
  return (
    <div className="ui-frame">
      <span className="ui-frame-corner tl" aria-hidden="true" />
      <span className="ui-frame-corner tr" aria-hidden="true" />
      <span className="ui-frame-corner bl" aria-hidden="true" />
      <span className="ui-frame-corner br" aria-hidden="true" />
      {children}
    </div>
  );
}
