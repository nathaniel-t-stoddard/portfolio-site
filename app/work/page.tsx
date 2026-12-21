import type { Metadata } from "next";
import { Home } from "@/components/Home";

// The home page opened at its Projects section. Same content as /, so search engines index /.
export const metadata: Metadata = {
  title: "Projects",
  alternates: { canonical: "/" },
};

export default function Page() {
  return <Home section="work" />;
}
