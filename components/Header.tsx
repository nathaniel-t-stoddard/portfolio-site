import { site } from "@/lib/site";
import { Github } from "./Github";
import { MobileMenu } from "./MobileMenu";
import type { Entry } from "./SearchDialog";
import { SearchDialog } from "./SearchDialog";
import { SectionLink } from "./SectionLink";
import { ThemeToggle } from "./ThemeToggle";

/**
 * The home page's sticky header: monogram and name, numbered section links, then search,
 * theme and GitHub. Server-rendered; search, theme and the mobile menu hydrate.
 */
export function Header({ entries }: { entries: Entry[] }) {
  return (
    <header className="topnav">
      <SectionLink
        to="home"
        className="wordmark"
        aria-label="Nathaniel Stoddard, home"
      >
        <svg
          className="monogram"
          viewBox="0 0 28 20"
          width="28"
          height="20"
          aria-hidden="true"
        >
          <text x="0" y="16">
            NS
          </text>
        </svg>
        <span className="wordmark-name">Nathaniel Stoddard</span>
        <span className="wordmark-role">{site.role}</span>
      </SectionLink>
      <nav aria-label="Sections" className="sections">
        <SectionLink to="work">
          <span aria-hidden="true">01</span> Work
        </SectionLink>
        <SectionLink to="about">
          <span aria-hidden="true">02</span> About
        </SectionLink>
        <SectionLink to="experience">
          <span aria-hidden="true">03</span> Experience
        </SectionLink>
      </nav>
      <div className="tools">
        <SearchDialog entries={entries} />
        <ThemeToggle className="desktop-only" />
        <Github />
        <MobileMenu />
      </div>
    </header>
  );
}
