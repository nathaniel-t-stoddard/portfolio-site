import { builtAt } from "@/lib/now";
import { site } from "@/lib/site";
import { CopyEmail } from "./CopyEmail";
import { ResumeLink } from "./ResumeLink";
import { BackToTop } from "./SectionLink";

const names = ["nathaniel", "stoddard"];
/** The column the surname starts in, so the same letters line up in every row. */
const SURNAME = 12;

/** One square per character: solid where the name matches, outlined for everything else. */
function spell(handle: string) {
  const at = handle.indexOf(names[1]);
  const pad = at < 0 ? 0 : Math.max(0, SURNAME - at);
  const match = handle.split("").map(() => false);
  for (const name of names) {
    const start = handle.indexOf(name);
    if (start >= 0) match.fill(true, start, start + name.length);
  }
  const cells = handle
    .split("")
    .map((letter, i) => ({ letter, kind: match[i] ? "same" : "other" }));
  if (pad)
    cells.splice(
      at,
      0,
      ...Array.from({ length: pad }, () => ({ letter: "", kind: "none" })),
    );
  return cells;
}

const last = (url: string) => url.replace(/\/$/, "").split("/").pop() ?? "";

/** Contact, which ends every page: the three ways to reach me, matched letter by letter. */
export async function Footer() {
  const year = new Date(await builtAt()).getFullYear();
  const systems = [
    { name: "GitHub", handle: last(site.github), href: site.github },
    { name: "LinkedIn", handle: last(site.linkedin), href: site.linkedin },
    { name: "Email", handle: site.email, href: `mailto:${site.email}` },
  ].filter((s) => s.href && s.handle);
  return (
    <footer id="contact" className="contact">
      <h2>Three systems, three spellings, one person.</h2>
      <p>
        Matching records like these is what AML Investigations and RollCall are
        for. All three reach me.
      </p>
      <ul className="spellings">
        {systems.map((s) => (
          <li key={s.name}>
            <a href={s.href}>
              <span className="spelling-name">{s.name}</span>
              <span className="sr-only"> {s.handle}</span>
              <span className="letters" aria-hidden="true">
                {spell(s.handle).map((c, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: letters repeat and never reorder
                  <i key={i} className={c.kind}>
                    {c.letter}
                  </i>
                ))}
              </span>
            </a>
            {s.name === "Email" && <CopyEmail email={site.email} />}
          </li>
        ))}
      </ul>
      <p className="ask">
        <ResumeLink /> <span>Tell me the role and I’ll send it.</span>
      </p>
      <div className="fine">
        <p>
          © {year} {site.name}. ChainReact and OKrunit are live products. The
          other seven run on made-up or public data. Nothing here is employer
          work.
        </p>
        <BackToTop />
      </div>
    </footer>
  );
}
