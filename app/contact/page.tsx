import type { Metadata } from "next";
import { Home } from "@/components/Home";

// The home page opened at its Contact section. Same content as /, so search engines index /.
export const metadata: Metadata = {
  title: "Contact",
  alternates: { canonical: "/" },
};

export default function Page() {
  return <Home section="contact" />;
}
