import { ImageResponse } from "next/og";
import { markPath } from "@/components/Mark";

// The home-screen icon for iOS and iPadOS: the N in squares, on orange.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#ff4f00",
      }}
    >
      <svg width="112" height="112" viewBox="0 0 48.7 48.7" aria-hidden="true">
        <path fill="#14110f" d={markPath} />
      </svg>
    </div>,
    size,
  );
}
