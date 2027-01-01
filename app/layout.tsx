import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Footer } from "@/components/Contact";
import { Header } from "@/components/Header";
import { searchEntries } from "@/lib/search";
import { site } from "@/lib/site";
import "./globals.css";
import "./site.css";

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
    "Senior Data Scientist and Applied AI Engineer building enterprise data platforms, Palantir Foundry and AI automation, with working demos and measured results.",
  openGraph: { type: "website", siteName: site.name },
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: "N. Stoddard", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#090b10" },
    { media: "(prefers-color-scheme: light)", color: "#f5f7fa" },
  ],
  colorScheme: "dark light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Apply a saved light theme before first paint, so there is no flash of the dark one. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed, two-line script with no input.
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}`,
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <div className="portfolio site">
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
