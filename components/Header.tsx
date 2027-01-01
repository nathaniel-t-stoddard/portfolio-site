import { navLinks } from "@/lib/nav";
import { resumeRequest, site } from "@/lib/site";
import { BrandLink } from "./Github";
import { MobileMenu } from "./MobileMenu";
import type { Entry } from "./SearchDialog";
import { SearchDialog } from "./SearchDialog";
import { SectionLink } from "./SectionLink";
import { ThemeToggle } from "./ThemeToggle";

/**
 * The sticky header: monogram and name, section links, then search, profiles, theme and the
 * résumé request. Server-rendered; search, theme and the mobile menu hydrate.
 */
export function Header({ entries }: { entries: Entry[] }) {
  return (
    <header className="topnav">
      <div className="topnav-inner">
        <SectionLink
          to="home"
          className="wordmark"
          aria-label={`${site.name}, home`}
        >
          <span className="monogram" aria-hidden="true">
            NS
          </span>
          <span className="wordmark-name">{site.name}</span>
        </SectionLink>
        <nav aria-label="Sections" className="sections">
          {navLinks.map((l) => (
            <SectionLink key={l.to} to={l.to}>
              {l.label}
            </SectionLink>
          ))}
        </nav>
        <div className="tools">
          <SearchDialog entries={entries} />
          <BrandLink kind="github" className="desktop-only" />
          <BrandLink kind="linkedin" className="desktop-only" />
          <ThemeToggle className="desktop-only" />
          <a
            className="btn btn-primary btn-sm desktop-only"
            href={site.resume || resumeRequest}
            download={site.resume ? "Nathaniel-Stoddard-Resume.pdf" : undefined}
          >
            {site.resume ? "Download résumé" : "Request résumé"}
          </a>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
