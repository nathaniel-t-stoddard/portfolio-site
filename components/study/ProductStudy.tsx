import { WorkLd } from "@/components/JsonLd";
import { after, type Work } from "@/lib/work";
import {
  Next,
  Opening,
  Pair,
  type Picture,
  Pictures,
  Points,
  Steps,
} from "./Study";

/**
 * A product case study. No repository is linked for products, so this page states only what the
 * product's own public site says, and says what it leaves out.
 */
export function ProductStudy({
  w,
  facts,
  hero,
  what,
  flow,
  security,
  shots,
}: {
  w: Work;
  facts: { value: string; label: string }[];
  hero: Omit<Picture, "alt">;
  what: string[];
  flow?: { title: string; steps: string[] };
  security: string[];
  shots: Omit<Picture, "alt">[];
}) {
  const at = (file: string) => `/work/${w.slug}/${file}`;
  return (
    <article>
      <WorkLd w={w} />
      <Opening
        title={w.name}
        lead={w.summary}
        actions={[{ label: `Visit ${w.name}`, href: w.product ?? "" }]}
        facts={[...facts, { value: w.status, label: w.subtitle }]}
        picture={{ ...hero, src: at(hero.src), alt: w.image.alt }}
        note={`${hero.caption} No usage figures are published, so there is nothing to count in squares here.`}
      />
      <Pair
        parts={[
          { id: "problem", title: "The problem", body: <p>{w.problem}</p> },
          {
            id: "approach",
            title: "What I built",
            body: (
              <>
                <p>{w.solution}</p>
                <p>{w.role}</p>
              </>
            ),
          },
        ]}
      />
      {flow && (
        <Steps
          id="flow"
          title={flow.title}
          steps={flow.steps.map((s) => ({ key: s, text: s }))}
        />
      )}
      <Pictures
        name={w.name}
        pictures={shots.map((s) => ({
          ...s,
          src: at(s.src),
          alt: s.caption,
        }))}
      />
      <Pair
        parts={[
          {
            id: "what",
            title: "What it does",
            body: <Points items={what} />,
          },
          {
            id: "security",
            title: "How access is protected",
            body: <Points items={security} />,
          },
          {
            id: "limits",
            title: "What this page doesn’t claim",
            body: (
              <Points
                hollow
                items={[
                  "No public repository is linked, so the facts here come from the product’s own public site.",
                  "No usage, customer or revenue figures are given, because none are published.",
                  "No compliance certification is claimed.",
                ]}
              />
            ),
          },
        ]}
      />
      <Next slug={after(w.slug)} />
    </article>
  );
}
