import { type Section, SectionRouting } from "@/components/SectionLink";
import type { Focus } from "@/lib/work";
import {
  AboutSection,
  ContactSection,
  ExperienceSection,
  Expertise,
  Hero,
  Impact,
  WorkSection,
} from "./home/Sections";
import { PersonLd } from "./JsonLd";
import { LiveForecast } from "./LiveForecast";

/**
 * The one-page home, rendered at /, at each section's own URL and at each focus view.
 * A server component: only the pipeline demo, the live model and the header tools hydrate.
 */
export function Home({ section, focus }: { section?: Section; focus?: Focus }) {
  return (
    <div id="home">
      <PersonLd />
      <SectionRouting section={section} />
      <Hero />
      <Impact />
      <WorkSection focus={focus} />
      <LiveForecast />
      <Expertise />
      <ExperienceSection />
      <AboutSection />
      <ContactSection />
    </div>
  );
}
