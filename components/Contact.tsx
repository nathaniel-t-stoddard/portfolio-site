import { builtAt } from "@/lib/now";
import { resumeRequest, site } from "@/lib/site";
import { BackToTop } from "./SectionLink";

/** The site footer: name, copyright, channels and the way back up. */
export async function Footer() {
  const year = new Date(await builtAt()).getFullYear();
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <p className="footer-mark">
          <span className="monogram" aria-hidden="true">
            NS
          </span>
          <span>
            {site.name} · {site.role}
          </span>
        </p>
        <ul className="footer-links">
          <li>
            <a href={`mailto:${site.email}`}>Email</a>
          </li>
          <li>
            <a href={site.linkedin}>LinkedIn</a>
          </li>
          <li>
            <a href={site.github}>GitHub</a>
          </li>
          <li>
            <a
              href={site.resume || resumeRequest}
              download={
                site.resume ? "Nathaniel-Stoddard-Resume.pdf" : undefined
              }
            >
              {site.resume ? "Résumé" : "Request résumé"}
            </a>
          </li>
          <li>
            <BackToTop className="footer-top" />
          </li>
        </ul>
        <p className="footer-copy">
          © {year} {site.name}. Personal projects use synthetic or public data;
          nothing here is employer work.
        </p>
      </div>
    </footer>
  );
}
