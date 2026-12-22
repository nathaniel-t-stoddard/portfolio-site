import { About } from "@/components/About";
import { Backdrop } from "@/components/Backdrop";
import { Header } from "@/components/Header";
import { Intro } from "@/components/Intro";
import { type Section, SectionRouting } from "@/components/SectionLink";
import { WorkGrid } from "@/components/WorkGrid";
import { items } from "@/lib/apps";

// Search needs only the words to match, not the screenshots and actions.
const entries = items.map((p) => ({
  name: p.name,
  summary: p.summary,
  href: p.href,
  text: [p.name, p.summary, ...p.tags, p.detail].join(" ").toLowerCase(),
}));

/**
 * The one-page home, rendered at / and at each section's own URL. A server component:
 * the static sections ship as HTML, and only the islands (search, theme, console, work grid) hydrate.
 */
export function Home({ section }: { section?: Section }) {
  return (
    <div id="home" className="portfolio">
      <SectionRouting section={section} />
      <Backdrop />
      <Header entries={entries} />
      <Intro count={items.length} />
      <WorkGrid items={items} />
      <About />
    </div>
  );
}
