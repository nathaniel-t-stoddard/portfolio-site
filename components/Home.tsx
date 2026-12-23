import { About, Experience } from "@/components/About";
import { CaseStudies } from "@/components/CaseStudies";
import { Contact } from "@/components/Contact";
import { Intro } from "@/components/Intro";
import { LiveForecast } from "@/components/LiveForecast";
import { type Section, SectionRouting } from "@/components/SectionLink";
import { WorkGrid } from "@/components/WorkGrid";
import { items } from "@/lib/apps";

/**
 * The one-page home, rendered at / and at each section's own URL. A server component:
 * static sections ship as HTML; only the console, the work grid and the live model hydrate here.
 * The header and footer come from app/layout.tsx.
 */
export function Home({ section }: { section?: Section }) {
  return (
    <div id="home">
      <SectionRouting section={section} />
      <Intro />
      <CaseStudies>
        <WorkGrid items={items} />
      </CaseStudies>
      <LiveForecast />
      <About />
      <Experience />
      <Contact />
    </div>
  );
}
