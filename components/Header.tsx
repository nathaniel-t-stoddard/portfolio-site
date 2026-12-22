import { Github } from "./Github";
import type { Entry } from "./SearchDialog";
import { SearchDialog } from "./SearchDialog";
import { SectionLink } from "./SectionLink";
import { ThemeToggle } from "./ThemeToggle";

/** The home page's sticky header. Server-rendered; only search and the theme switch hydrate. */
export function Header({ entries }: { entries: Entry[] }) {
  return (
    <header className="topnav">
      <SectionLink
        to="home"
        className="wordmark"
        aria-label="nstoddard, Nathaniel Stoddard home"
      >
        <b>&gt;_</b>
        <span>nstoddard</span>
      </SectionLink>
      <nav aria-label="Portfolio">
        <SectionLink to="work">Projects</SectionLink>
        <SectionLink to="about">About me</SectionLink>
        <SectionLink to="experience">Experience</SectionLink>
      </nav>
      <div className="tools">
        <ThemeToggle />
        <SearchDialog entries={entries} />
        <Github />
      </div>
    </header>
  );
}
