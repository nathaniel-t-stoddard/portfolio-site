import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${site.name}, ${site.role}`,
    short_name: "N. Stoddard",
    description:
      "Portfolio of Nathaniel Stoddard: working demos, case studies and measured results.",
    start_url: "/",
    display: "standalone",
    background_color: "#e9ecee",
    theme_color: "#e9ecee",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
