import { About, Experience } from "@/components/About";
import { CaseStudies } from "@/components/CaseStudies";
import { Contact } from "@/components/Contact";
import { Intro } from "@/components/Intro";
import { type Section, SectionRouting } from "@/components/SectionLink";
import { SystemPanel } from "@/components/SystemPanel";
import { WorkGrid } from "@/components/WorkGrid";
import { featured, items } from "@/lib/apps";

/**
 * The one-page home, rendered at / and at each section's own URL. A server component:
 * static sections ship as HTML; only the console and the work grid hydrate here.
 * The header and footer come from app/layout.tsx.
 */
export function Home({ section }: { section?: Section }) {
  return (
    <div id="home">
      <SectionRouting section={section} />
      <Intro />
      <SystemPanel />
      <WorkGrid items={items} featured={featured} />
      <CaseStudies />
      <About />
      <Experience />
      <Contact />
    </div>
  );
}
