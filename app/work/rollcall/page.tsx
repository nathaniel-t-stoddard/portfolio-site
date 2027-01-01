import type { Metadata } from "next";
import Image from "next/image";
import { WorkLd } from "@/components/JsonLd";
import { QueryDemo } from "@/components/QueryDemo";
import { RailLinks, Study } from "@/components/study/Study";
import { clip } from "@/lib/og";
import { bySlug } from "@/lib/work";

// Every fact on this page comes from the RollCall README and ARCHITECTURE.md in its repository.
const w = bySlug("rollcall");
const repo = "https://github.com/nathaniel-t-stoddard/rollcall";

export const metadata: Metadata = {
  title: "RollCall case study",
  description: w ? clip(w.summary) : undefined,
  alternates: { canonical: "/work/rollcall" },
};

const shots = [
  [
    "02-review.png",
    "Review queue: each case beside the source records that disagree",
  ],
  [
    "05-pipeline.png",
    "Pipeline: checkpoint, sync history and the simulated outage",
  ],
  [
    "04-family.png",
    "Relationships: one family payment covering three students’ deposits",
  ],
  [
    "06-sources.png",
    "Directory: the same query against NYC Open Data, Supabase and Neon",
  ],
] as const;

export default function Page() {
  if (!w) return null;
  return (
    <>
      <WorkLd w={w} />
      <Study
        kicker="Flagship case study"
        title="RollCall"
        morph={w.slug}
        lead={w.summary}
        status={{ label: w.status, live: true, note: w.demoType }}
        actions={[
          { label: "Launch app", href: "/rollcall", primary: true },
          { label: "Take the guided tour", href: "/rollcall#tour" },
          { label: "Source on GitHub", href: repo },
        ]}
        chips={[...w.tech, "Zod", "HTTPX"]}
        figures={[
          {
            value: "32",
            label:
              "signed students reconciled across 18 households on first import",
          },
          {
            value: "13 → 11",
            label: "open cases after two scripted incremental syncs",
          },
          {
            value: "$27,000",
            label: "known deposits; unknown amounts are never counted as zero",
          },
        ]}
        media={
          <figure className="study-hero">
            <div className="project-shot">
              <Image
                src="/work/rollcall/01-overview.png"
                alt={w.image.alt}
                width={1366}
                height={860}
                loading="eager"
                fetchPriority="high"
                sizes="(min-width: 1280px) 1200px, 92vw"
              />
            </div>
            <figcaption>
              Overview after the first import: signed contracts, cases to review
              and known deposits.
            </figcaption>
          </figure>
        }
        sections={[
          { id: "problem", title: "The problem", body: <p>{w.problem}</p> },
          {
            id: "approach",
            title: "Approach and my role",
            body: (
              <>
                <p>{w.solution}</p>
                <p className="study-role">
                  <strong>My role.</strong> {w.role}
                </p>
              </>
            ),
          },
          {
            id: "how",
            title: "How it works",
            body: (
              <ol className="study-steps">
                <li>
                  Three FastAPI vendor simulators stand in for admissions (paged
                  contracts behind an API key), the registrar (bearer token) and
                  finance (Basic auth). The gateway pulls all three concurrently
                  with HTTPX.
                </li>
                <li>
                  Student IDs are trimmed, uppercased and normalized (S-104
                  becomes S104); names are never used to join. Grades must be 1
                  to 12 and money is parsed to integer cents.
                </li>
                <li>
                  Exact duplicates merge. Malformed values and conflicting
                  duplicates are quarantined rather than resolved by “last one
                  wins”. An unknown amount stays unknown and is never treated as
                  zero.
                </li>
                <li>
                  Each signed student is counted once and can carry more than
                  one issue. A typed provider hands the snapshot to the React
                  workspace, where a person marks each case reviewed against its
                  source rows.
                </li>
              </ol>
            ),
          },
          {
            id: "failure",
            title: "Failure and recovery, step by step",
            body: (
              <>
                <p>
                  The Pipeline view runs this scenario against the live gateway.
                  Each step is a real request; the checkpoint only moves when a
                  whole batch validates.
                </p>
                <ol className="study-steps is-lifecycle">
                  <li>
                    <strong>First import.</strong> The snapshot validates and
                    commits checkpoint 1: 32 records, 13 open cases, 19 clear,
                    $27,000 known deposits. Finance answers the first call with
                    429, and the gateway retries after the bounded Retry-After.
                  </li>
                  <li>
                    <strong>Finance goes down.</strong> With the outage switch
                    on, finance returns 503 three times. The gateway reports a
                    failed sync with two retries and no replacement data;
                    registrar data that did arrive is not committed as a partial
                    batch.
                  </li>
                  <li>
                    <strong>Nothing moves.</strong> The checkpoint stays at 1,
                    the previous snapshot stays on screen, and the failed
                    attempt is logged separately. Invalid data, a timeout or a
                    failed browser write would have the same effect.
                  </li>
                  <li>
                    <strong>Retry from the same cursor.</strong> The next sync
                    receives Maya Chen’s registration and commits checkpoint 2;
                    the one after receives Leo Patel’s deposit. Rows update by
                    ID.
                  </li>
                  <li>
                    <strong>Reviews respond to evidence.</strong> A changed
                    value reopens only the affected review; every other decision
                    survives. After both batches a fresh run shows 11 open cases
                    and $28,000 known deposits, and a further sync is an empty
                    replay.
                  </li>
                </ol>
              </>
            ),
          },
          {
            id: "live",
            title: "Try the live data path",
            body: (
              <>
                <p>
                  Separate from the synthetic enrollment demo, RollCall reads a
                  public dataset, the 2017 New York City high school directory,
                  through two different paths. Run it here: the request goes to
                  the same deployed gateway.
                </p>
                <QueryDemo />
                <p className="study-aside">
                  NYC Open Data is read live through FastAPI with a five-minute
                  cache; Neon is queried with a dedicated read-only role. The
                  app also offers a Supabase path through its JavaScript SDK
                  with a read-only row policy. A provider failure is shown as a
                  failure; another source is never substituted.
                </p>
              </>
            ),
          },
          {
            id: "foundry",
            title: "The Foundry design",
            body: (
              <p>
                The repository’s architecture notes map this workflow to
                Foundry: managed connections into raw datasets, typed Python
                transforms with rejected-row outputs, Ontology objects for
                households, students, contracts and registrations, and a
                governed review Action that writes an immutable review event. It
                is a proposal: the provider bridge has mock tests, but there is
                no live tenant or deployed Action.{" "}
                <a href={`${repo}/blob/main/ARCHITECTURE.md`}>
                  Read the design
                  <span className="sr-only"> (separate site)</span>
                </a>
                .
              </p>
            ),
          },
          {
            id: "limits",
            title: "Limits, stated plainly",
            body: (
              <ul className="study-list">
                <li>
                  Enrollment records and vendor credentials are synthetic; no
                  real school is connected.
                </li>
                <li>
                  Reviews and checkpoints live in the visitor’s browser. That
                  history is editable and single-user, so it is not an audit
                  log, and concurrent tabs have no locking.
                </li>
                <li>
                  The gateway’s limit of 120 requests per rolling minute is per
                  process: a load backstop, not identity-based rate limiting.
                </li>
                <li>
                  The directory is a bounded snapshot of 440 historical records,
                  so search runs in the browser.
                </li>
              </ul>
            ),
          },
          {
            id: "screens",
            title: "More of the app",
            body: (
              <div className="study-shots">
                {shots.map(([file, caption]) => (
                  <figure key={file}>
                    <Image
                      src={`/work/rollcall/${file}`}
                      alt={caption}
                      width={1366}
                      height={860}
                      sizes="(min-width: 1024px) 420px, 92vw"
                    />
                    <figcaption>{caption}</figcaption>
                  </figure>
                ))}
              </div>
            ),
          },
        ]}
        rail={
          <RailLinks
            links={[
              ["Source", repo],
              ["Architecture", `${repo}/blob/main/ARCHITECTURE.md`],
              ["Automated checks", `${repo}/actions/workflows/ci.yml`],
            ]}
          />
        }
        next={{
          href: "/work/foundry-aml-investigations",
          title: "AML Investigations",
        }}
      />
    </>
  );
}
