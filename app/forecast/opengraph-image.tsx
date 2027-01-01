import { ogSize, workCard } from "@/lib/og";
import { bySlug } from "@/lib/work";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "Live Citi Bike forecast preview";

export default function Image() {
  const w = bySlug("citibike-forecast");
  if (!w) throw new Error("Unknown project");
  return workCard(w);
}
