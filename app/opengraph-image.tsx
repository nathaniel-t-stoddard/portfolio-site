import { ImageResponse } from "next/og";
import { site } from "@/lib/site";

// The preview card shown when the site is shared on LinkedIn, Slack, iMessage or X. Built once at build time.
export const alt = `${site.name}, ${site.role}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "80px 90px",
        background: "#0b0f16",
        color: "#f5f7fc",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 34, color: "#6ee7c4" }}>
        {">_ nstoddard"}
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 30, color: "#6ee7c4" }}>
          {"// Full-stack developer & AI engineer"}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 96,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            marginTop: 18,
          }}
        >
          {site.name}
          <span style={{ color: "#6ee7c4" }}>.</span>
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 34,
            color: "#9aa6b8",
            marginTop: 24,
            maxWidth: 900,
          }}
        >
          Web apps from the interface down to the database, plus the APIs,
          automations and AI behind them.
        </div>
      </div>
      <div style={{ display: "flex", fontSize: 26, color: "#9aa6b8" }}>
        nathaniel-stoddard.com
      </div>
    </div>,
    size,
  );
}
