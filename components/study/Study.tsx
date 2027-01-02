import Image from "next/image";
import Link from "next/link";
import { type ReactNode, ViewTransition } from "react";
import { Squares, Stack } from "@/components/Squares";
import { Strip } from "@/components/Strip";
import { results } from "@/lib/results";
import type { Drawing } from "@/lib/squares";
import { bySlug } from "@/lib/work";

// The parts a case study is made of. A page puts them in order; each part takes its words and
// figures as props, so an engineering project and a product use the same pieces.

export type Picture = {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
};

/**
 * The first screen: the project's result in squares, where the home page drew it, or a screenshot
 * when no result is published.
 */
export function Opening({
  title,
  lead,
  actions,
  facts,
  drawing,
  picture,
  note,
}: {
  title: string;
  lead: string;
  actions: { label: string; href: string }[];
  facts: { value: string; label: string }[];
  drawing?: Drawing;
  picture?: Picture;
  note?: string;
}) {
  return (
    <section className="first study-first" aria-labelledby="title">
      <div className="who">
        <h1 id="title">{title}</h1>
        <p className="lead">{lead}</p>
        <p className="actions">
          {actions.map((a, i) => (
            <a
              key={a.label}
              className={i ? "btn btn-line" : "btn"}
              href={a.href}
            >
              {a.label}
            </a>
          ))}
        </p>
      </div>
      <ViewTransition name="panel" share="morph" default="none">
        <div className="panel">
          {drawing && <Squares bars={drawing.bars} alt={drawing.alt} />}
          {picture && (
            <Image
              className="panel-shot"
              src={picture.src}
              alt={picture.alt}
              width={picture.width}
              height={picture.height}
              loading="eager"
              fetchPriority="high"
              sizes="(min-width: 1001px) 54vw, 92vw"
            />
          )}
          <p className="panel-note">{note ?? drawing?.note}</p>
        </div>
      </ViewTransition>
      <dl className="facts">
        {facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** A caption that already says what the picture shows is enough: no need to hear it twice. */
const altFor = (p: Picture) => (p.alt === p.caption ? "" : p.alt);

/** One screenshot across the page, big enough to read. */
export function Hero(picture: Picture) {
  const { src, caption, width, height } = picture;
  return (
    <figure className="band hero-shot">
      <Image
        src={src}
        alt={altFor(picture)}
        width={width}
        height={height}
        sizes="(min-width: 1540px) 1440px, 94vw"
      />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

/** A section with its heading on the left and its content on the right. */
export function Part({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="part" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

/** Two sections side by side, for things that answer each other. */
export function Pair({
  parts,
}: {
  parts: { id: string; title: string; body: ReactNode }[];
}) {
  return (
    <div className="pair">
      {parts.map((p) => (
        <section key={p.id} id={p.id} aria-labelledby={`${p.id}-title`}>
          <h2 id={`${p.id}-title`}>{p.title}</h2>
          {p.body}
        </section>
      ))}
    </div>
  );
}

/** Steps in order. The squares fill one by one, so each step shows how far along it is. */
export function Steps({
  id,
  title,
  intro,
  steps,
}: {
  id: string;
  title: string;
  intro?: ReactNode;
  steps: { key: string; text: ReactNode }[];
}) {
  return (
    <section id={id} className="steps" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {intro}
      <ol>
        {steps.map((s, i) => (
          <li key={s.key}>
            <Stack
              n={steps.length}
              k={steps.length}
              out={steps.length - i - 1}
            />
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A list led by squares: solid for what was decided, hollow for what is missing. */
export function Points({
  items,
  hollow,
}: {
  items: string[];
  hollow?: boolean;
}) {
  return (
    <ul className={hollow ? "points points-hollow" : "points"}>
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

/** The project's other results in squares, on orange, then every figure in a table. */
export function Measured({
  slug,
  title = "Measured results",
  id = "results",
  rows,
  children,
}: {
  slug: string;
  title?: string;
  id?: string;
  rows?: { measure: string; result: string }[];
  children: ReactNode;
}) {
  const more = results[slug]?.more ?? [];
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <div className="hot measured">
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <div className="measured-how">{children}</div>
        </div>
        {more.map((d) => (
          <figure key={d.title}>
            <Squares bars={d.bars} alt={d.alt} />
            <figcaption>
              <h3>{d.title}</h3>
              <p>{d.note}</p>
            </figcaption>
          </figure>
        ))}
      </div>
      {rows && (
        <table className="measures">
          <caption className="sr-only">All measured results</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Measure</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.measure}>
                <th scope="row">{r.measure}</th>
                <td>{r.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** The rest of the screenshots, in the same sideways strip as the home page. */
export function Pictures({
  name,
  pictures,
}: {
  name: string;
  pictures: Picture[];
}) {
  return (
    <section id="screens" className="band" aria-labelledby="screens-title">
      <Strip
        title="More of the app"
        titleId="screens-title"
        label={`Pictures of ${name}`}
        names={pictures.map((p) => p.caption)}
      >
        {pictures.map((p) => (
          <li key={p.src}>
            <figure>
              <Image
                src={p.src}
                alt={altFor(p)}
                width={p.width}
                height={p.height}
                style={{ aspectRatio: p.width / p.height }}
                sizes="(min-width: 1660px) 1060px, (min-width: 1001px) 64vw, 84vw"
              />
              <figcaption>{p.caption}</figcaption>
            </figure>
          </li>
        ))}
      </Strip>
    </section>
  );
}

/** Where to read the code and the reports, and the command that makes the numbers again. */
export function Check({
  links,
  command,
  stack,
}: {
  links: { label: string; href: string }[];
  command?: string;
  stack: string[];
}) {
  return (
    <Part id="check" title="Check it yourself">
      <ul className="check-links">
        {links.map((l) => (
          <li key={l.label}>
            <a href={l.href}>{l.label}</a>
          </li>
        ))}
      </ul>
      {command && (
        <p>
          In a copy of the repository, <code>{command}</code> makes the numbers
          again.
        </p>
      )}
      <p>Built with {list(stack)}.</p>
    </Part>
  );
}

/** "a, b and c", keeping items that hold a comma of their own apart with semicolons. */
function list(items: string[]) {
  const mark = items.some((x) => x.includes(",")) ? "; " : ", ";
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(mark)}${mark === "; " ? "; and " : " and "}${items.at(-1)}`;
}

/** The next case study, as a row from the home page's list. */
export function Next({ slug }: { slug: string }) {
  const w = bySlug(slug);
  if (!w) return null;
  return (
    <Link className="next" href={w.caseStudy}>
      <b>Next: {w.name}</b>
      <span>{results[slug]?.line ?? w.status}</span>
    </Link>
  );
}
