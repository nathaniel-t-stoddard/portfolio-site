import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Figure, MediaFrame, Panel, Tag } from "@/components/ui";
import { bySlug, docUrl, projects, repoUrl } from "@/lib/projects";

// Every case study is prerendered whole: the content depends on the slug, so there is no shared shell to stream
// into, and readers usually arrive from a link rather than a client navigation.
export const instant = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/work/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = bySlug(slug);
  return p
    ? {
        title: p.title,
        description: p.summary,
        alternates: { canonical: `/work/${p.slug}` },
      }
    : {};
}

// The page's sections, in order. The rail lists them; ids stay stable because the home
// page's preview actions link to #results and #how.
const sections = [
  ["problem", "The problem"],
  ["data", "The data"],
  ["how", "How it works"],
  ["decisions", "Decisions worth defending"],
  ["results", "Measured results"],
  ["limits", "What the numbers don’t show"],
  ["screens", "More of the app"],
] as const;
type Id = (typeof sections)[number][0];
const title = (id: Id) => sections.find((x) => x[0] === id)?.[1] ?? "";

function Section({ id, children }: { id: Id; children: React.ReactNode }) {
  const n = sections.findIndex((x) => x[0] === id) + 1;
  return (
    <section aria-labelledby={id} className="study-section">
      <h2 id={id}>
        <span aria-hidden="true">{String(n).padStart(2, "0")}</span>
        {title(id)}
      </h2>
      {children}
    </section>
  );
}

export default async function CaseStudy({ params }: PageProps<"/work/[slug]">) {
  const { slug } = await params;
  const p = bySlug(slug);
  if (!p) notFound();
  const [hero, ...more] = p.shots;
  const i = projects.indexOf(p);
  const next = projects[(i + 1) % projects.length];
  const links = [
    ["Source on GitHub", repoUrl(p)],
    ["Architecture", docUrl(p, "docs/architecture.md")],
    ["Decision records", `${repoUrl(p)}/tree/main/docs/adr`],
    ["Benchmark report", docUrl(p, "docs/benchmarks.md")],
    ["Engineering guide", docUrl(p, "AGENTS.md")],
  ];

  return (
    <article className="study">
      <Panel large className="study-head">
        <p className="study-crumb">
          <Link href="/work">
            <span aria-hidden="true">← </span>All work
          </Link>
          <span aria-hidden="true">/</span>
          <span>
            <span aria-hidden="true">{"// "}</span>Case study{" "}
            {String(i + 1).padStart(2, "0")}
          </span>
        </p>
        <h1>{p.title}</h1>
        <p className="study-lead">{p.summary}</p>
        {p.demo && (
          <p className="study-demo">
            {/* A plain link: the demo is a separate static app, not a route of this one. */}
            <a className="ui-button ui-button-primary" href={p.demo}>
              <span>Open the recorded demo</span>
              <span aria-hidden="true">→</span>
            </a>
            <span>
              The project’s own web app, answering from runs recorded against
              the real platform. Switch personas to see what each can reach.
            </span>
          </p>
        )}
        <ul className="study-stack" aria-label="Built with">
          {p.stack.map((s) => (
            <li key={s}>
              <Tag>{s}</Tag>
            </li>
          ))}
        </ul>
        <div className="study-figures">
          {p.highlights.map((h) => (
            <Figure key={h.label} value={h.value} label={h.label} />
          ))}
        </div>
      </Panel>

      <figure className="study-hero">
        <MediaFrame>
          <Image
            src={`/work/${p.slug}/${hero.file}`}
            alt={hero.alt}
            width={2880}
            height={1800}
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 1376px) 1256px, 92vw"
          />
        </MediaFrame>
        <figcaption>{hero.caption}</figcaption>
      </figure>

      <div className="study-body">
        <div className="study-main">
          <Section id="problem">
            <p>{p.problem}</p>
          </Section>

          <Section id="data">
            <p>{p.data}</p>
          </Section>

          <Section id="how">
            <ol className="study-steps">
              {p.flow.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </Section>

          <Section id="decisions">
            <ul className="study-list">
              {p.decisions.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            <p className="study-aside">
              <a href={`${repoUrl(p)}/tree/main/docs/adr`}>
                The architecture decision records
                <span className="sr-only"> (separate site)</span>
              </a>{" "}
              give the alternatives and trade-offs.
            </p>
          </Section>

          <Section id="results">
            <div className="study-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Measure</th>
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {p.results.map((r) => (
                    <tr key={r.measure}>
                      <td>{r.measure}</td>
                      <td>{r.result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="study-aside">
              Produced by <code>{p.measuredBy}</code> on an M3 Pro laptop.
              Method, hardware and full tables are in the{" "}
              <a href={docUrl(p, "docs/benchmarks.md")}>
                benchmark report
                <span className="sr-only"> (separate site)</span>
              </a>
              .
            </p>
          </Section>

          <Section id="limits">
            <ul className="study-list">
              {p.caveats.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </Section>
        </div>

        <aside className="study-rail" aria-label="On this page">
          <Panel>
            <p className="key-label">
              <span aria-hidden="true">&gt; </span>On this page
            </p>
            <ol className="rail-toc">
              {sections.map(([id, name]) => (
                <li key={id}>
                  <a href={`#${id}`}>{name}</a>
                </li>
              ))}
            </ol>
            <p className="key-label">
              <span aria-hidden="true">&gt; </span>Repository
            </p>
            <ul className="rail-links">
              {links.map(([label, href]) => (
                <li key={label}>
                  <a href={href}>
                    {label}
                    <span className="sr-only"> (separate site)</span>
                    <span aria-hidden="true"> ↗</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="key-label">
              <span aria-hidden="true">&gt; </span>Measured by
            </p>
            <pre className="rail-command">
              <code>
                <span aria-hidden="true">$ </span>
                {p.measuredBy}
              </code>
            </pre>
          </Panel>
        </aside>
      </div>

      <Section id="screens">
        <div className="study-shots">
          {more.map((s) => (
            <figure key={s.file}>
              <Image
                src={`/work/${p.slug}/${s.file}`}
                alt={s.alt}
                width={2880}
                height={1800}
                sizes="(min-width: 768px) 46vw, 92vw"
              />
              <figcaption>{s.caption}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Link className="study-next" href={`/work/${next.slug}`}>
        <span className="key-label">
          <span aria-hidden="true">{"// "}</span>Next case study
        </span>
        <span className="study-next-title">
          {next.title}{" "}
          <span className="ui-arrow" aria-hidden="true">
            →
          </span>
        </span>
      </Link>
    </article>
  );
}
