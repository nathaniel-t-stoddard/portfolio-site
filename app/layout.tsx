import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Backdrop } from "@/components/Backdrop";
import { Footer } from "@/components/Contact";
import { Header } from "@/components/Header";
import { searchEntries } from "@/lib/apps";
import { site } from "@/lib/site";
import "./globals.css";

// Geist for prose, Geist Mono for labels, numbers and code. Both are variable fonts: one file each.
const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name}, ${site.role}`,
    template: `%s, ${site.name}`,
  },
  description:
    "Explore RollCall, ChainReact, OKrunit and five case studies covering Palantir Foundry ontology apps, secure RAG, an agentic AP workflow and an MLOps lifecycle.",
  openGraph: { type: "website", siteName: site.name },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <div className="portfolio site">
          <Backdrop />
          <Header entries={searchEntries} />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
