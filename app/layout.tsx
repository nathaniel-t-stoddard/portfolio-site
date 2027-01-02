import type { Metadata, Viewport } from "next";
import { B612, B612_Mono } from "next/font/google";
import { Footer } from "@/components/Contact";
import { Header } from "@/components/Header";
import { searchEntries } from "@/lib/search";
import { site } from "@/lib/site";
import "./globals.css";
import "./site.css";

// B612 was drawn for reading numbers off cockpit screens. Its mono is only for code, so it isn't preloaded.
const b612 = B612({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-b612",
  display: "swap",
});
const b612Mono = B612_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-b612-mono",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name}, ${site.role}`,
    template: `%s, ${site.name}`,
  },
  description:
    "I build data and AI systems, then publish how well they work. Seven measured results with demos and code, two live products, and the career behind them.",
  openGraph: { type: "website", siteName: site.name },
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: "N. Stoddard", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#14110f" },
    { media: "(prefers-color-scheme: light)", color: "#e9ecee" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${b612.variable} ${b612Mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Before first paint: a saved choice wins, otherwise follow the system's light or dark
            setting (and keep following it until the visitor picks one), so there is no flash.
            Without scripts the page is light. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed, two-line script with no input.
          dangerouslySetInnerHTML={{
            __html: `try{var d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)"),f=function(){var t=localStorage.getItem("theme");d.dataset.theme=t==="dark"||t==="light"?t:m.matches?"dark":"light"};f();m.addEventListener("change",f)}catch(e){}`,
          }}
        />
      </head>
      <body>
        <a href="#main" className="skip">
          Skip to content
        </a>
        <Header entries={searchEntries} />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
