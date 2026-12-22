import { About, Experience } from "@/components/About";
import { Backdrop } from "@/components/Backdrop";
import { CaseStudies } from "@/components/CaseStudies";
import { Contact, Footer } from "@/components/Contact";
import { Header } from "@/components/Header";
import { Intro } from "@/components/Intro";
import { type Section, SectionRouting } from "@/components/SectionLink";
import { SystemPanel } from "@/components/SystemPanel";
import { WorkGrid } from "@/components/WorkGrid";
import { featured, items } from "@/lib/apps";

// Search needs only the words to match, not the screenshots and actions.
const entries = items.map((p) => ({
  name: p.name,
  summary: p.summary,
  href: p.href,
  text: [p.name, p.summary, ...p.tags, p.detail].join(" ").toLowerCase(),
}));

/**
 * The one-page home, rendered at / and at each section's own URL. A server component:
 * static sections ship as HTML; only search, theme, the menu, the console and the work grid hydrate.
 */
export function Home({ section }: { section?: Section }) {
  return (
    <div id="home" className="portfolio">
      <SectionRouting section={section} />
      <Backdrop />
      <Header entries={entries} />
      <Intro />
      <SystemPanel />
      <WorkGrid items={items} featured={featured} />
      <CaseStudies />
      <About />
      <Experience />
      <Contact />
      <Footer />
    </div>
  );
}
