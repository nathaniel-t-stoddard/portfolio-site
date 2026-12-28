// What the header's search matches against: each project's words, in the site's order.
import { work } from "@/lib/work";

export const searchEntries = work.map((w) => ({
  name: w.name,
  summary: w.subtitle,
  href: w.caseStudy,
  text: [w.name, w.subtitle, w.summary, ...w.tech, w.status, w.demoType]
    .join(" ")
    .toLowerCase(),
}));
