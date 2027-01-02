"use client";
import { type CSSProperties, useState } from "react";

// A guided walk from raw source records to an approved action. Everything here is made up for this
// page and the same every time; nothing is fetched and no model runs.

/** Where a square stands, in squares from the left and from the top, and how it is drawn. */
type Place = [
  x: number,
  y: number,
  look?: "open" | "hot" | "hot-open" | "gone",
];
type Label = {
  x: number;
  y: number;
  big: string;
  small: string;
  kind?: "over" | "under";
};
type Stage = {
  name: string;
  line: string;
  /** One place for each of the eight squares. */
  squares: Place[];
  labels: Label[];
  rows: [string, string][];
  linked?: boolean;
};

const B = 3.5; // the row every stack stands on
const gone: Place = [8, B, "gone"];
const inRow: Place[] = [0, 1, 2, 3, 4, 5, 6].map((x) => [x, B]);
const proposal = {
  squares: [
    [6, B],
    gone,
    [5, B],
    [7, B],
    [0, B, "hot-open"],
    gone,
    [5, B, "gone"],
    gone,
  ] as Place[],
  labels: [
    { x: 0, y: B, big: "0", small: "on hand at depot A, 1 proposed" },
    { x: 5, y: B, big: "3", small: "on hand at depot B" },
  ],
};

const before: Stage[] = [
  {
    name: "Sources",
    line: "Three systems describe the same aircraft and disagree on how to name it.",
    squares: [[0, B], [1, B], [2, B], [4, B], [5, B], [6, B], [8, B], gone],
    labels: [
      { x: 0, y: B, big: "3", small: "maintenance" },
      { x: 4, y: B, big: "3", small: "inventory" },
      { x: 8, y: B, big: "1", small: "sensors" },
    ],
    rows: [
      ["AF-4417", "in maintenance"],
      ["af4417", "also in maintenance"],
      ["4417", "in telematics"],
    ],
  },
  {
    name: "Ingest",
    line: "Raw rows land as they arrive, mistakes included.",
    squares: [...inRow, gone],
    labels: [{ x: 0, y: B, big: "7", small: "records from 3 sources" }],
    rows: [
      ["WO-2291", "AF-4417, awaiting part HYD-PUMP-07, depot A"],
      ["WO-2291", "AF-4417, awaiting part HYD-PUMP-07, depot A (again)"],
      ["WO-2304", "af4417, inspection complete, Depot-A"],
      ["INV-881", "HYD-PUMP-07, 3 on hand, DB"],
      ["INV-882", "HYD-PUMP-07, 0 on hand, Depot-A"],
      ["INV-890", "HYD-PUMP-07, minus 2 on hand, ??"],
      ["TLM-5170", "4417, hydraulic pressure low, 3 faults in 24 h"],
    ],
  },
  {
    name: "Validate",
    line: "Contracts on each source reject what can’t be trusted, with a reason.",
    squares: [
      [0, B],
      [1, B, "open"],
      [2, B],
      [3, B],
      [4, B],
      [5, B, "open"],
      [6, B],
      gone,
    ],
    labels: [{ x: 0, y: B, big: "2 of 7", small: "records rejected" }],
    rows: [
      ["WO-2291", "Duplicate work order id"],
      ["INV-890", "Negative quantity, unknown depot"],
    ],
  },
  {
    name: "Transform",
    line: "Identifiers, depot codes and statuses become one vocabulary.",
    squares: [
      [0, B],
      [7, B, "open"],
      [1, B],
      [2, B],
      [3, B],
      [8, B, "open"],
      [4, B],
      gone,
    ],
    labels: [
      { x: 0, y: B, big: "5", small: "records kept" },
      { x: 7, y: B, big: "2", small: "set aside" },
    ],
    rows: [
      ["af4417", "becomes AF-4417"],
      ["4417", "becomes AF-4417"],
      ["Depot-A", "becomes DEPOT-A"],
      ["DB", "becomes DEPOT-B"],
      ["inspection complete", "becomes INSPECTED"],
    ],
  },
  {
    name: "Resolve",
    line: "Three source records are the same aircraft. They become one asset.",
    squares: [[0, B], gone, [0, B], [5, B], [6, B], gone, [0, B], gone],
    labels: [
      { x: 0, y: B, big: "1", small: "aircraft, from 3 records" },
      { x: 5, y: B, big: "2", small: "stock records" },
    ],
    rows: [
      ["AF-4417", "maintenance, af4417 and 4417 merged into it"],
      ["Matched on", "serial and tail number"],
    ],
  },
  {
    name: "Objects",
    line: "Now a planner can see what is linked to what.",
    squares: [
      [0, 0.95],
      gone,
      [4, 0.95],
      [8, 2.55],
      [0, 2.55],
      gone,
      [4, 2.55],
      gone,
    ],
    linked: true,
    labels: [
      { x: 0, y: 0.95, big: "Asset", small: "AF-4417", kind: "over" },
      { x: 4, y: 0.95, big: "Work order", small: "WO-2291", kind: "over" },
      { x: 0, y: 2.55, big: "Depot A", small: "0 on hand", kind: "under" },
      { x: 4, y: 2.55, big: "Part", small: "HYD-PUMP-07", kind: "under" },
      { x: 8, y: 2.55, big: "Depot B", small: "3 on hand", kind: "under" },
    ],
    rows: [
      ["AF-4417", "not mission capable, awaiting a part"],
      ["WO-2291", "opened 3 days ago, high priority"],
      ["HYD-PUMP-07", "3 in the fleet, 9 days from the supplier"],
      ["Depot A", "0 on hand, 1 asset waiting"],
      ["Depot B", "3 on hand, reorder point 1"],
    ],
  },
  {
    name: "Propose",
    line: "The copilot proposes an Action. It cannot apply one.",
    ...proposal,
    rows: [
      ["Transfer", "1 HYD-PUMP-07 from depot B to depot A"],
      ["Effect", "restores AF-4417 to mission capable once installed"],
      ["Depot B", "keeps 2, above its reorder point of 1"],
      ["Timing", "about 18 hours, against 9 days from the supplier"],
    ],
  },
  {
    name: "Decide",
    line: "A planner decides. Your choice is recorded either way.",
    ...proposal,
    rows: [["Transfer", "1 HYD-PUMP-07 from depot B to depot A"]],
  },
];

const log: [string, string][] = [
  ["Pipeline", "read 7 records from 3 sources"],
  ["Pipeline", "rejected 2 records: duplicate id, invalid quantity"],
  ["Pipeline", "normalized ids, depot codes and statuses on 5 records"],
  ["Resolver", "merged AF-4417, af4417 and 4417 into asset AF-4417"],
  ["Ontology", "linked asset, work order, part and two depots"],
  ["Copilot", "proposed a transfer of 1 HYD-PUMP-07, depot B to A"],
];

type Choice = "approved" | "rejected";

/** The last two stages depend on what the visitor decided. */
function ending(choice: Choice): Stage[] {
  const yes = choice === "approved";
  return [
    {
      name: "Act",
      line: yes
        ? "The approved Action runs against the objects, not the raw systems."
        : "Nothing moves. The proposal closes with the planner’s reason.",
      squares: proposal.squares.map((p, i) => {
        if (i === 3 && yes) return [0, B, "hot"];
        return i === 4 ? [0, B, "gone"] : p;
      }),
      labels: yes
        ? [
            { x: 0, y: B, big: "1", small: "on its way to depot A" },
            { x: 5, y: B, big: "2", small: "on hand at depot B" },
          ]
        : [
            { x: 0, y: B, big: "0", small: "on hand at depot A" },
            { x: 5, y: B, big: "3", small: "on hand at depot B" },
          ],
      rows: yes
        ? [
            ["TR-0412", "transfer created"],
            ["WO-2291", "from awaiting part to parts in transit"],
            ["Depot B", "from 3 on hand to 2"],
          ]
        : [
            ["Reason", "hold depot B stock for scheduled work"],
            ["AF-4417", "stays not mission capable"],
          ],
    },
    {
      name: "Audit",
      line: "Every step is on record, with who took it and when.",
      squares: [...inRow, [7, B]],
      labels: [{ x: 0, y: B, big: "8", small: "steps recorded" }],
      rows: [
        ...log,
        [
          "You",
          yes
            ? "approved the proposed transfer"
            : "rejected it: hold depot B stock for scheduled work",
        ] as [string, string],
        [
          "Actions",
          yes
            ? "created transfer TR-0412; WO-2291 now has parts in transit"
            : "closed the proposal; no stock moved",
        ] as [string, string],
      ].map(([who, what], i) => [`09:${14 + i} ${who}`, what]),
    },
  ];
}

const names = [...before.map((s) => s.name), "Act", "Audit"];

export function PipelineDemo() {
  const [at, setAt] = useState(0);
  const [choice, setChoice] = useState<Choice | null>(null);
  const stages = [...before, ...(choice ? ending(choice) : [])];
  const stage = stages[at];
  const deciding = at === 7;
  const last = at === 9;
  const decide = (c: Choice) => {
    setChoice(c);
    setAt(8);
  };
  const forward = () => {
    if (deciding) return decide("approved");
    if (last) setChoice(null);
    setAt(last ? 0 : at + 1);
  };

  return (
    <section id="pipeline" className="band ops" aria-labelledby="ops-title">
      <div className="strip-head">
        <div>
          <h2 id="ops-title">From raw records to an approved action</h2>
          <p>A simulation with made-up records, the same every time.</p>
        </div>
        <div className="turn">
          <div className="turn-squares">
            {names.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-label={`${i + 1}: ${name}`}
                aria-current={i === at ? "step" : undefined}
                disabled={i >= stages.length}
                onClick={() => setAt(i)}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="ops-stage">
        <div className="ops-field" aria-hidden="true">
          <svg
            className={stage.linked ? "ops-links is-on" : "ops-links"}
            viewBox="0 0 9 4.5"
            aria-hidden="true"
          >
            <path d="M.5 1.45H4.5V3.05H8.5M.5 1.45V3.05" />
          </svg>
          {stage.squares.map(([x, y, look], i) => (
            <i
              // biome-ignore lint/suspicious/noArrayIndexKey: each square keeps its place in the list, which is what lets it move
              key={i}
              className={look}
              style={{ "--x": x, "--y": y } as CSSProperties}
            />
          ))}
          {stage.labels.map((l) => (
            <p
              key={`${at}${l.x}${l.y}`}
              className={[l.kind && `is-${l.kind}`, l.x === 8 && "is-end"]
                .filter(Boolean)
                .join(" ")}
              style={{ "--x": l.x, "--y": l.y } as CSSProperties}
            >
              <b>{l.big}</b>
              <span>{l.small}</span>
            </p>
          ))}
        </div>
        <div className="ops-text">
          <div aria-live="polite">
            <h3>{stage.name}</h3>
            <p>{stage.line}</p>
          </div>
          <div className="ops-buttons">
            <button
              type="button"
              className="btn btn-line"
              aria-disabled={at === 0}
              onClick={() => setAt(Math.max(0, at - 1))}
            >
              Back
            </button>
            <button type="button" className="btn" onClick={forward}>
              {deciding ? "Approve" : last ? "Start again" : "Next"}
            </button>
            {deciding && (
              <button
                type="button"
                className="btn btn-line"
                onClick={() => decide("rejected")}
              >
                Reject
              </button>
            )}
          </div>
          <dl className="ops-rows">
            {stage.rows.map(([k, v]) => (
              <div key={k + v}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
