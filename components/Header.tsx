import { navLinks } from "@/lib/nav";
import { site } from "@/lib/site";
import { Mark } from "./Mark";
import { MobileMenu } from "./MobileMenu";
import { ResumeLink } from "./ResumeLink";
import type { Entry } from "./SearchDialog";
import { SearchDialog } from "./SearchDialog";
import { SectionLink } from "./SectionLink";
import { ThemeToggle } from "./ThemeToggle";

/**
 * Lies over the top of every page's first screen and follows its split: logo, search and theme on the
 * drawing's side, section links and the résumé request on the other. On a phone it is one row.
 */
export function Header({ entries }: { entries: Entry[] }) {
  return (
    <header className="top">
      <div className="top-mark">
        <SectionLink
          to="home"
          className="logo"
          aria-label={`${site.name}, home`}
        >
          <Mark />
        </SectionLink>
        <div className="tools">
          <SearchDialog entries={entries} />
          <ThemeToggle />
        </div>
      </div>
      <div className="top-nav">
        <nav aria-label="Main">
          {navLinks.map((l) => (
            <SectionLink key={l.to} to={l.to}>
              {l.label}
            </SectionLink>
          ))}
        </nav>
        <MobileMenu />
        <ResumeLink short />
      </div>
    </header>
  );
}
