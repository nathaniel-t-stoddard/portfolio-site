import type { MetadataRoute } from "next";
import { site } from "@/lib/site";
import { work } from "@/lib/work";

// Every canonical page: the home page, each case study in the site's order, and the live apps.
export default function sitemap(): MetadataRoute.Sitemap {
  const studies = work
    .filter((w) => w.caseStudy.startsWith("/work/"))
    .map((w) => w.caseStudy);
  return [
    { url: site.url, priority: 1 },
    ...studies.map((path) => ({ url: `${site.url}${path}`, priority: 0.8 })),
    { url: `${site.url}/forecast`, priority: 0.8 },
    { url: `${site.url}/rollcall`, priority: 0.7 },
  ];
}
