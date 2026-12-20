import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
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

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-16">
      <h2 id={id} className="font-semibold text-xl">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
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

  return (
    <article className="pt-16">
      <p className="text-sm">
        <Link href="/#work">All work</Link>
      </p>
      <h1 className="mt-6 max-w-4xl font-semibold text-3xl leading-tight tracking-[-0.01em] sm:text-4xl">
        {p.title}
      </h1>
      <p className="prose-col mt-6 text-lg text-slate leading-relaxed">
        {p.summary}
      </p>
      <p className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <a href={repoUrl(p)}>Source on GitHub</a>
        <a href={docUrl(p, "docs/architecture.md")}>Architecture</a>
        <a href={docUrl(p, "docs/benchmarks.md")}>Benchmarks</a>
        <a href={docUrl(p, "AGENTS.md")}>Engineering guide</a>
      </p>

      <dl className="mt-12 grid gap-6 border-ink border-t-2 pt-6 sm:grid-cols-3">
        {p.highlights.map((h, n) => (
          <div
            key={h.label}
            className="flex flex-col-reverse justify-end gap-1.5"
          >
            <dt className="text-slate text-sm leading-snug">{h.label}</dt>
            <dd className="figure font-semibold text-2xl">
              <span
                className="marked marked-draw"
                style={{ "--i": n } as React.CSSProperties}
              >
                {h.value}
              </span>
            </dd>
          </div>
        ))}
      </dl>

      <figure className="mt-14">
        <Image
          src={`/work/${p.slug}/${hero.file}`}
          alt={hero.alt}
          width={2880}
          height={1800}
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1152px) 1072px, 100vw"
          className="h-auto w-full border border-rule bg-sheet"
        />
        <figcaption className="mt-3 text-slate text-sm">
          {hero.caption}
        </figcaption>
      </figure>

      <div className="grid gap-x-16 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <Section id="problem" title="The problem">
            <p className="prose-col">{p.problem}</p>
          </Section>

          <Section id="how" title="How it works">
            <ol className="prose-col list-decimal space-y-3 pl-5 marker:text-slate">
              {p.flow.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </Section>

          <Section id="decisions" title="Decisions worth defending">
            <ul className="prose-col list-disc space-y-3 pl-5 marker:text-rule">
              {p.decisions.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm">
              <a href={`${repoUrl(p)}/tree/main/docs/adr`}>
                The architecture decision records
              </a>{" "}
              give the alternatives and trade-offs.
            </p>
          </Section>
        </div>

        <aside className="mt-16 text-sm lg:pt-1" aria-label="Project facts">
          <h2 className="font-semibold">Data</h2>
          <p className="mt-2 text-slate">{p.data}</p>
          <h2 className="mt-8 font-semibold">Built with</h2>
          <ul className="mt-2 space-y-1 text-slate">
            {p.stack.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </aside>
      </div>

      <Section id="results" title="Measured results">
        <div className="overflow-x-auto">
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
                  <td className="w-[42%] pr-6">{r.measure}</td>
                  <td>{r.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-slate text-sm">
          Produced by{" "}
          <code className="font-mono text-ink text-xs">{p.measuredBy}</code> on
          an M3 Pro laptop. Method, hardware and full tables are in the{" "}
          <a href={docUrl(p, "docs/benchmarks.md")}>benchmark report</a>.
        </p>
      </Section>

      <Section id="limits" title="What the numbers don't show">
        <ul className="prose-col list-disc space-y-3 pl-5 marker:text-rule">
          {p.caveats.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </Section>

      <Section id="screens" title="More of the app">
        <div className="grid gap-x-8 gap-y-10 md:grid-cols-2">
          {more.map((s) => (
            <figure key={s.file}>
              <Image
                src={`/work/${p.slug}/${s.file}`}
                alt={s.alt}
                width={2880}
                height={1800}
                sizes="(min-width: 768px) 520px, 100vw"
                className="h-auto w-full border border-rule bg-sheet"
              />
              <figcaption className="mt-3 text-slate text-sm">
                {s.caption}
              </figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <p className="mt-20 border-rule border-t pt-6">
        <span className="text-slate">Next: </span>
        <Link href={`/work/${next.slug}`}>{next.title}</Link>
      </p>
    </article>
  );
}
