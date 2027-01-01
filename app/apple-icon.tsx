import { ImageResponse } from "next/og";

// The home-screen icon for iOS and iPadOS: the NS monogram on the site's background.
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
        background: "#090b10",
        color: "#f5f7fa",
        fontSize: 76,
        fontWeight: 700,
        letterSpacing: "-0.04em",
        fontFamily: "sans-serif",
      }}
    >
      NS
    </div>,
    size,
  );
}
