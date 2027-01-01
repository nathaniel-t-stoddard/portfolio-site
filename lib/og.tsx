import { ImageResponse } from "next/og";
import { site } from "@/lib/site";
import type { Work } from "@/lib/work";

// The social preview for one project: its name, what it is and its headline measured result, all from
// the registry. Rendered at build time for each case study.
export const ogSize = { width: 1200, height: 630 };

const kind: Record<Work["tier"], string> = {
  flagship: "Flagship case study",
  engineering: "Case study",
  product: "Product",
};

export function workCard(w: Work) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 80px",
        background:
          "linear-gradient(135deg, #090b10 0%, #10141c 60%, #151a24 100%)",
        color: "#f5f7fa",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 52,
            height: 52,
            border: "2px solid #2c3545",
            borderRadius: 12,
            fontSize: 22,
            fontWeight: 700,
          }}
        >
          NS
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#a7b0c0" }}>
          {kind[w.tier]} · {w.status}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            display: "flex",
            fontSize: w.name.length > 26 ? 66 : 80,
            fontWeight: 700,
            letterSpacing: "-0.035em",
            lineHeight: 1.05,
          }}
        >
          {w.name}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 32,
            color: "#a7b0c0",
            marginTop: 18,
            maxWidth: 1000,
          }}
        >
          {w.subtitle}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 40,
        }}
      >
        <div
          style={{ display: "flex", flexDirection: "column", maxWidth: 720 }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 56,
              fontWeight: 700,
              color: "#82adff",
            }}
          >
            {w.outcome.value}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 24,
              color: "#a7b0c0",
              marginTop: 6,
            }}
          >
            {w.outcome.label}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            fontSize: 22,
            color: "#a7b0c0",
          }}
        >
          <div style={{ display: "flex", color: "#f5f7fa" }}>{site.name}</div>
          <div style={{ display: "flex" }}>nathaniel-stoddard.com</div>
        </div>
      </div>
    </div>,
    ogSize,
  );
}

/** Search-result descriptions: whole sentences, or whole words, within 160 characters. */
export function clip(text: string, max = 160) {
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [];
  let out = "";
  for (const s of sentences) {
    if ((out + s).trim().length > max) break;
    out += s;
  }
  if (out.trim()) return out.trim();
  return `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}
