import { site } from "@/lib/site";
import { Icon, icons } from "./Icon";
import { BackToTop } from "./SectionLink";
import { Panel } from "./ui";

// Only channels that are set appear; empty fields in lib/site.ts stay hidden.
export const channels = [
  {
    label: "Email",
    value: site.email,
    href: site.email && `mailto:${site.email}`,
  },
  {
    label: "LinkedIn",
    value: site.linkedin.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""),
    href: site.linkedin,
  },
  {
    label: "GitHub",
    value: site.github.replace(/^https?:\/\//, ""),
    href: site.github,
  },
].filter((c) => c.href);

/** The closing call to action: one sentence, the channels that exist, one button. */
export function Contact() {
  const first = channels[0];
  return (
    <section className="contact reveal" aria-labelledby="contact-title">
      <Panel variant="split">
        <div className="contact-pitch">
          <p className="key-label">
            <span aria-hidden="true">&gt; </span>Next
          </p>
          <h2 id="contact-title">
            Let’s build what <em>matters</em>.
            <span className="cursor" aria-hidden="true" />
          </h2>
        </div>
        <div className="contact-reach">
          <p className="key-label">
            <span aria-hidden="true">&gt; </span>Reach me
          </p>
          <p className="contact-line">
            {site.availability} in data, AI and full-stack engineering.
          </p>
          <ul className="channels">
            {channels.map((c) => (
              <li key={c.label}>
                <span>{c.label}</span>
                <a href={c.href}>
                  {c.value}
                  {c.href.startsWith("http") && (
                    <span className="sr-only"> (separate site)</span>
                  )}
                </a>
              </li>
            ))}
          </ul>
          {first && (
            <a className="ui-button ui-button-primary" href={first.href}>
              <span>Start a conversation</span>
              <Icon d={icons.arrow} size={16} />
              {first.href.startsWith("http") && (
                <span className="sr-only"> (opens {first.label})</span>
              )}
            </a>
          )}
        </div>
      </Panel>
    </section>
  );
}

/** The site footer: monogram, copyright, channels, and the way back up. */
export function Footer() {
  return (
    <footer className="site-footer">
      <p className="footer-mark">
        <span className="footer-ns" aria-hidden="true">
          NS
        </span>
        <span className="footer-thanks">
          <span aria-hidden="true">{"// "}</span>thanks for visiting
        </span>
      </p>
      <p className="footer-copy">© 2026 {site.name}</p>
      <ul className="footer-links">
        {channels.map((c) => (
          <li key={c.label}>
            <a href={c.href}>
              {c.label}
              {c.href.startsWith("http") && (
                <span className="sr-only"> (separate site)</span>
              )}
            </a>
          </li>
        ))}
        {site.resume && (
          <li>
            <a href={site.resume}>Résumé</a>
          </li>
        )}
        <li>
          <BackToTop className="footer-top" />
        </li>
      </ul>
    </footer>
  );
}
