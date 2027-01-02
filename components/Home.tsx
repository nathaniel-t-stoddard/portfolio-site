import { type Section, SectionRouting } from "@/components/SectionLink";
import type { Focus } from "@/lib/work";
import { About, Career, First, Projects } from "./home/Sections";
import { PersonLd } from "./JsonLd";

/**
 * The one-page home, rendered at /, at each section's own URL and at each focus view. Contact is the
 * site's footer. Only the results list and the picture strip run in the browser.
 */
export function Home({ section, focus }: { section?: Section; focus?: Focus }) {
  return (
    <div id="home">
      <PersonLd />
      <SectionRouting section={section} />
      <First focus={focus} />
      <Career />
      <Projects focus={focus} />
      <About />
    </div>
  );
}
