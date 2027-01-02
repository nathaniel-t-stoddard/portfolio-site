import Image from "next/image";
import Link from "next/link";
import { SectionLink } from "@/components/SectionLink";
import { Strip } from "@/components/Strip";
import { calendar, experience, span } from "@/lib/experience";
import { builtAt } from "@/lib/now";
import { resultOrder, results } from "@/lib/results";
import { site } from "@/lib/site";
import { skills } from "@/lib/skills";
import { gridPath } from "@/lib/squares";
import { bySlug, type Focus, focuses, ordered, type Work } from "@/lib/work";
import { type ResultRow, Results } from "./Results";

/** The links a project has, in a fixed order; only those that go somewhere are listed. */
function linksFor(w: Work, study = { label: "How I built it", hash: "" }) {
  // The forecast page is both the demo and the case study.
  const live = w.demo?.href === w.caseStudy;
  const links: { label: string; href: string }[] = [];
  if (w.demo)
    links.push({
      label: live ? "See it live" : "Open the demo",
      href: w.demo.href,
    });
  if (w.product) links.push({ label: `Visit ${w.name}`, href: w.product });
  if (!live) links.push({ label: study.label, href: w.caseStudy + study.hash });
  if (w.github) links.push({ label: "Code", href: w.github });
  return links;
}

/** First screen: who I am, and every measured result with the squares behind it. */
export function First({ focus }: { focus?: Focus }) {
  const lead: string[] = focus ? focuses[focus].lead3 : [];
  const order = [
    ...lead.filter((slug) => resultOrder.includes(slug)),
    ...resultOrder.filter((slug) => !lead.includes(slug)),
  ];
  const rows: ResultRow[] = order.map((slug) => {
    const w = bySlug(slug) as Work;
    const r = results[slug];
    return {
      slug,
      name: r.short,
      line: r.line,
      drawing: r.drawing,
      href: w.caseStudy,
      links: linksFor(w, { label: "How I tested it", hash: "#results" }),
    };
  });
  return (
    <section className="first" aria-labelledby="name">
      <div className="who">
        <h1 id="name">{site.name}</h1>
        <p className="lead">
          I build data and AI systems, then publish how well they work,
          including where they lose.
        </p>
        {focus ? (
          <p>
            <strong>{focuses[focus].label} first.</strong> {focuses[focus].lead}{" "}
            <a href="/">Show everything</a>
          </p>
        ) : (
          <p>
            Senior data scientist and applied AI engineer at GDIT, after nearly
            nine years in the Air Force.{" "}
            {site.location && `Based in ${site.location}. `}
            {site.availability && `${site.availability}.`}
          </p>
        )}
      </div>
      <h2 className="sr-only">What I built and how well it works</h2>
      <Results rows={rows} />
    </section>
  );
}

/** The career, with each year a row and each month worked a square. */
export async function Career() {
  const now = new Date(await builtAt());
  return (
    <section
      id="experience"
      className="career"
      aria-labelledby="experience-title"
    >
      <h2 id="experience-title">One square for every month.</h2>
      <ol>
        {experience.map((job) => {
          const { months, years } = calendar(job, now);
          return (
            <li key={job.start}>
              <div
                className="months"
                role="img"
                aria-label={`${months} months, one square each`}
              >
                {years.map(({ year, from, to }) => (
                  <div key={year}>
                    <span>{year}</span>
                    <svg viewBox="0 0 12 1" aria-hidden="true">
                      <path
                        className="sq-fill"
                        d={`M${from} 0H${to}V1H${from}z`}
                      />
                      <path className="sq-gap" d={gridPath(12, 1)} />
                    </svg>
                  </div>
                ))}
              </div>
              <div>
                <h3>
                  {job.title}, {job.company}
                </h3>
                <p>
                  {span(job)}, {job.location}
                </p>
                {job.work.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** All nine projects as large pictures. */
export function Projects({ focus }: { focus?: Focus }) {
  const { flagship, engineering, product } = ordered(focus);
  const all = [...flagship, ...engineering, ...product];
  return (
    <section id="work" className="band" aria-labelledby="work-title">
      <Strip
        title="I built all nine on my own time, end to end."
        titleId="work-title"
        label="Pictures of the nine projects"
        names={all.map((w) => w.name)}
      >
        {all.map((w) => (
          <li key={w.slug}>
            <Link className="shot" href={w.caseStudy} tabIndex={-1}>
              <Image
                src={w.image.src}
                alt={w.image.alt}
                width={1440}
                height={900}
                sizes="(min-width: 1660px) 1060px, (min-width: 1001px) 64vw, 84vw"
              />
            </Link>
            <h3>
              <Link href={w.caseStudy}>{w.name}</Link>
            </h3>
            <p>{w.plain}</p>
            <p className="links">
              {linksFor(w).map((l) => (
                <a key={l.label} href={l.href}>
                  {l.label}
                  <span className="sr-only">: {w.name}</span>
                </a>
              ))}
            </p>
          </li>
        ))}
      </Strip>
    </section>
  );
}

/** Why I do this, and every skill with the places it can be checked. */
export function About() {
  return (
    <section id="about" className="about" aria-labelledby="about-title">
      <div className="about-story">
        <h2 id="about-title">
          From intelligence analysis to building the systems
        </h2>
        <p>
          I started in the Air Force as an intelligence analyst at Langley,
          combining reports and geospatial data so mission planners could make
          decisions. The analysis was only as good as the data behind it, and
          too much of that data lived in systems that didn’t talk to each other.
        </p>
        <p>So I moved into data science, and then into building.</p>
        <p>
          What keeps me building is the moment a team stops reconciling
          spreadsheets and starts acting on the answer. On my own time I build
          the same kind of systems in the open, with the benchmarks, failure
          cases and decisions written down, so anyone can check the work.
        </p>
      </div>
      <div>
        <p className="key">
          <span className="key-work">At work</span>{" "}
          <span className="key-own">On my own time</span>
        </p>
        <ul className="skills">
          {skills.map((s) => (
            <li key={s.name}>
              <h3>{s.name}</h3>
              <p>{s.text}</p>
              <ul>
                {s.evidence.map((e) => (
                  <li key={e.label} className={e.at}>
                    {e.href === "/experience" ? (
                      <SectionLink to="experience">{e.label}</SectionLink>
                    ) : (
                      <a href={e.href}>{e.label}</a>
                    )}
                    <span className="sr-only">
                      {e.at === "work" ? " (at work)" : " (on my own time)"}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
