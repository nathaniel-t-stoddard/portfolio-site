import { ogSize, workCard } from "@/lib/og";
import { bySlug } from "@/lib/work";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "OKrunit case study preview";

export default function Image() {
  const w = bySlug("okrunit");
  if (!w) throw new Error("Unknown project");
  return workCard(w);
}
