import type { Metadata } from "next";
import { WorkLd } from "@/components/JsonLd";
import { QueryDemo } from "@/components/study/QueryDemo";
import {
  Check,
  Hero,
  Measured,
  Next,
  Opening,
  Pair,
  Pictures,
  Points,
  Steps,
} from "@/components/study/Study";
import { clip } from "@/lib/clip";
import { results } from "@/lib/results";
import { after, bySlug } from "@/lib/work";

// Every fact on this page comes from the RollCall README and ARCHITECTURE.md in its repository.
const w = bySlug("rollcall");
const repo = "https://github.com/nathaniel-t-stoddard/rollcall";

export const metadata: Metadata = {
  title: "RollCall case study",
  description: w ? clip(w.summary) : undefined,
  alternates: { canonical: "/work/rollcall" },
};

const size = { width: 1366, height: 860 };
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

const how = [
  "Three FastAPI vendor simulators stand in for admissions (paged contracts behind an API key), the registrar (bearer token) and finance (Basic auth). The gateway pulls all three concurrently with HTTPX.",
  "Student IDs are trimmed, uppercased and normalized (S-104 becomes S104); names are never used to join. Grades must be 1 to 12 and money is parsed to integer cents.",
  "Exact duplicates merge. Malformed values and conflicting duplicates are quarantined rather than resolved by “last one wins”. An unknown amount stays unknown and is never treated as zero.",
  "Each signed student is counted once and can carry more than one issue. A typed provider hands the snapshot to the React workspace, where a person marks each case reviewed against its source rows.",
];

const failure: [string, string][] = [
  [
    "First import.",
    "The snapshot validates and commits checkpoint 1: 32 records, 13 open cases, 19 clear, $27,000 known deposits. Finance answers the first call with 429, and the gateway retries after the bounded Retry-After.",
  ],
  [
    "Finance goes down.",
    "With the outage switch on, finance returns 503 three times. The gateway reports a failed sync with two retries and no replacement data; registrar data that did arrive is not committed as a partial batch.",
  ],
  [
    "Nothing moves.",
    "The checkpoint stays at 1, the previous snapshot stays on screen, and the failed attempt is logged separately. Invalid data, a timeout or a failed browser write would have the same effect.",
  ],
  [
    "Retry from the same cursor.",
    "The next sync receives Maya Chen’s registration and commits checkpoint 2; the one after receives Leo Patel’s deposit. Rows update by ID.",
  ],
  [
    "Reviews respond to evidence.",
    "A changed value reopens only the affected review; every other decision survives. After both batches a fresh run shows 11 open cases and $28,000 known deposits, and a further sync is an empty replay.",
  ],
];

export default function Page() {
  if (!w) return null;
  return (
    <article>
      <WorkLd w={w} />
      <Opening
        title="RollCall"
        lead={w.summary}
        actions={[
          { label: "Open the app", href: "/rollcall" },
          { label: "Take the guided tour", href: "/rollcall#tour" },
          { label: "Code", href: repo },
        ]}
        facts={[
          {
            value: "18 households",
            label: "behind the 32 signed students in the first import",
          },
          {
            value: "$27,000",
            label: "known deposits; unknown amounts are never counted as zero",
          },
          { value: w.status, label: w.demoType },
        ]}
        drawing={results.rollcall.drawing}
      />
      <Hero
        src="/work/rollcall/01-overview.png"
        alt={w.image.alt}
        caption="Overview after the first import: signed contracts, cases to review and known deposits."
        {...size}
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
      <Steps
        id="how"
        title="How it works"
        steps={how.map((s) => ({ key: s, text: s }))}
      />
      <QueryDemo />
      <Steps
        id="failure"
        title="What happens when a system goes down"
        intro={
          <p>
            The Pipeline view runs this against the live gateway. Each step is a
            real request, and the checkpoint only moves when a whole batch
            validates.
          </p>
        }
        steps={failure.map(([title, text]) => ({
          key: title,
          text: (
            <>
              <strong>{title}</strong> {text}
            </>
          ),
        }))}
      />
      <Measured
        slug="rollcall"
        rows={[
          {
            measure: "First import",
            result:
              "32 signed students in 18 households: 13 open cases, 19 clear, $27,000 known deposits",
          },
          {
            measure: "After two updates",
            result: "11 open cases, $28,000 known deposits",
          },
          {
            measure: "While finance is down",
            result:
              "Two retries, then a failed sync; the checkpoint and the last good snapshot stay as they were",
          },
        ]}
      >
        <p>
          The <a href={`${repo}#readme`}>README</a> walks through the same
          import, and the{" "}
          <a href={`${repo}/actions/workflows/ci.yml`}>automated checks</a> run
          on every change.
        </p>
      </Measured>
      <Pair
        parts={[
          {
            id: "foundry",
            title: "How it would map to Foundry",
            body: (
              <p>
                The repository’s{" "}
                <a href={`${repo}/blob/main/ARCHITECTURE.md`}>
                  architecture notes
                </a>{" "}
                map this workflow to Foundry: managed connections into raw
                datasets, typed Python transforms with rejected-row outputs,
                Ontology objects for households, students, contracts and
                registrations, and a governed review Action that writes an
                immutable review event. It is a proposal: the provider bridge
                has mock tests, but there is no live tenant or deployed Action.
              </p>
            ),
          },
          {
            id: "limits",
            title: "What it doesn’t do",
            body: (
              <Points
                hollow
                items={[
                  "Enrollment records and vendor credentials are synthetic; no real school is connected.",
                  "Reviews and checkpoints live in the visitor’s browser. That history is editable and single-user, so it is not an audit log, and concurrent tabs have no locking.",
                  "The gateway’s limit of 120 requests per rolling minute is per process: a load backstop, not identity-based rate limiting.",
                  "The directory is a bounded snapshot of 440 historical records, so search runs in the browser.",
                ]}
              />
            ),
          },
        ]}
      />
      <Pictures
        name="RollCall"
        pictures={shots.map(([file, caption]) => ({
          src: `/work/rollcall/${file}`,
          alt: caption,
          caption,
          ...size,
        }))}
      />
      <Check
        links={[
          { label: "Code", href: repo },
          {
            label: "Architecture",
            href: `${repo}/blob/main/ARCHITECTURE.md`,
          },
          {
            label: "Automated checks",
            href: `${repo}/actions/workflows/ci.yml`,
          },
        ]}
        stack={[...w.tech, "Zod", "HTTPX"]}
      />
      <Next slug={after("rollcall")} />
    </article>
  );
}
