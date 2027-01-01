import { ogSize, workCard } from "@/lib/og";
import { projects } from "@/lib/projects";
import { bySlug } from "@/lib/work";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "Case study preview";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const w = bySlug((await params).slug);
  if (!w) throw new Error("Unknown case study");
  return workCard(w);
}
