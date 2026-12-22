import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Github } from "@/components/Github";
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
  const contact = [
    { href: site.github, label: "GitHub" },
    { href: site.linkedin, label: "LinkedIn" },
    { href: site.email ? `mailto:${site.email}` : "", label: "Email" },
    { href: site.resume, label: "Résumé" },
  ].filter((c) => c.href);
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-10 focus:bg-sheet focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-6 pt-8 sm:px-10">
          <Link
            aria-label="NS, Nathaniel Stoddard home"
            href="/"
            className="font-semibold text-ink no-underline hover:text-ink"
          >
            <span className="brand">
              NS<span>.</span>
            </span>
          </Link>
          <nav aria-label="Main" className="flex gap-6 text-sm">
            <Link className="no-underline hover:underline" href="/work">
              Work
            </Link>
            <Link className="no-underline hover:underline" href="/about">
              About
            </Link>
            <Github />
          </nav>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-6 sm:px-10">
          {children}
        </main>
        <footer className="mx-auto mt-28 max-w-6xl border-rule border-t px-6 py-10 text-slate text-sm sm:px-10">
          <p className="prose-col">
            Each AI and data benchmark comes from a command in the project's
            repository, run on an M3 Pro laptop against synthetic or public
            data. Foundry projects run on a local emulator, not a Foundry stack.
          </p>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
            {contact.map((c) => (
              <li key={c.label}>
                <a href={c.href}>{c.label}</a>
              </li>
            ))}
          </ul>
        </footer>
      </body>
    </html>
  );
}
