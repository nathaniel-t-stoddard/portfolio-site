import { card, ogSize } from "@/lib/og";
import { results } from "@/lib/results";
import { site } from "@/lib/site";

// The card shown when the site is shared on LinkedIn, Slack, iMessage or X. Built once at build time.
export const alt = `${site.name}, ${site.role}`;
export const size = ogSize;
export const contentType = "image/png";

export default function Image() {
  return card({
    title: site.name,
    line: site.role,
    bars: results["foundry-aml-investigations"].drawing.bars,
  });
}
