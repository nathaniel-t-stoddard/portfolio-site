import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Home } from "@/components/Home";
import { type Focus, focuses, isFocus } from "@/lib/work";

// The personalized views. next.config.ts rewrites /?focus=<name> here, so the address stays
// shareable and the page stays static. Same facts as the home page; only the order changes.
export function generateStaticParams() {
  return (Object.keys(focuses) as Focus[]).map((focus) => ({ focus }));
}
export const instant = false;

export async function generateMetadata({
  params,
}: PageProps<"/focus/[focus]">): Promise<Metadata> {
  const { focus } = await params;
  if (!isFocus(focus)) return {};
  return {
    title: `${focuses[focus].label} portfolio`,
    description: focuses[focus].lead,
    alternates: { canonical: "/" },
  };
}

export default async function Page({ params }: PageProps<"/focus/[focus]">) {
  const { focus } = await params;
  if (!isFocus(focus)) notFound();
  return <Home focus={focus} />;
}
