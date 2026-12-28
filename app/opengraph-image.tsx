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
        padding: "72px 84px",
        background:
          "linear-gradient(135deg, #090b10 0%, #10141c 60%, #151a24 100%)",
        color: "#f5f7fa",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 64,
            height: 64,
            border: "2px solid #2c3545",
            borderRadius: 14,
            fontSize: 26,
            fontWeight: 700,
          }}
        >
          NS
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#a7b0c0" }}>
          nathaniel-stoddard.com
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            display: "flex",
            fontSize: 92,
            fontWeight: 700,
            letterSpacing: "-0.04em",
          }}
        >
          {site.name}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 40,
            color: "#82adff",
            marginTop: 12,
          }}
        >
          {site.role}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 30,
            color: "#a7b0c0",
            marginTop: 28,
            maxWidth: 980,
          }}
        >
          Enterprise data platforms, Palantir Foundry, AI-powered applications
          and automation, with working demos and measured results.
        </div>
      </div>
      <div style={{ display: "flex", gap: 14, fontSize: 24, color: "#a7b0c0" }}>
        {[
          "Fleet Readiness",
          "Secure RAG",
          "RollCall",
          "Live Citi Bike forecast",
        ].map((t) => (
          <div
            key={t}
            style={{
              display: "flex",
              padding: "8px 16px",
              border: "1px solid #2c3545",
              borderRadius: 999,
            }}
          >
            {t}
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
