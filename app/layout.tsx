import type { Metadata } from "next";
import { JetBrains_Mono, Public_Sans } from "next/font/google";
import Link from "next/link";
import { site } from "@/lib/site";
import "./globals.css";

const publicSans = Public_Sans({
  subsets: ["latin"],
  variable: "--font-public-sans",
  display: "swap",
});
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name}, ${site.role}`,
    template: `%s, ${site.name}`,
  },
  description:
    "Five production-style AI and data systems, each with its code, architecture, tests and measured results: Palantir Foundry ontology apps, secure RAG, an agentic AP workflow and an MLOps lifecycle.",
  openGraph: { type: "website", siteName: site.name },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const contact = [
    { href: site.github, label: "GitHub" },
    { href: site.linkedin, label: "LinkedIn" },
    { href: site.email ? `mailto:${site.email}` : "", label: "Email" },
    { href: site.resume, label: "Résumé" },
  ].filter((c) => c.href);
  return (
    <html lang="en" className={`${publicSans.variable} ${jetbrains.variable}`}>
      <body className="font-sans antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-10 focus:bg-sheet focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <header className="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-x-8 gap-y-2 px-6 pt-8 sm:px-10">
          <Link
            href="/"
            className="font-semibold text-ink no-underline hover:text-ink"
          >
            {site.name}
          </Link>
          <nav aria-label="Main" className="flex gap-6 text-sm">
            <Link href="/#work">Work</Link>
            <Link href="/about">About</Link>
            <a href={site.github}>GitHub</a>
          </nav>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-6 sm:px-10">
          {children}
        </main>
        <footer className="mx-auto mt-28 max-w-6xl border-rule border-t px-6 py-10 text-slate text-sm sm:px-10">
          <p className="prose-col">
            Every figure on this site comes from a command in the project's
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
