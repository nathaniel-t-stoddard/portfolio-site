"use client";
import { useState } from "react";

// A guided walk from raw source records to an approved operational action. Everything here is
// deterministic synthetic data written for this page; nothing is fetched and no model runs.

type Row = { src: string; id: string; text: string; bad?: string };

const rows: Row[] = [
  {
    src: "Maintenance",
    id: "WO-2291",
    text: "AF-4417 · awaiting part HYD-PUMP-07 · depot A",
  },
  {
    src: "Maintenance",
    id: "WO-2291",
    text: "AF-4417 · awaiting part HYD-PUMP-07 · depot A",
    bad: "Duplicate work order id",
  },
  {
    src: "Maintenance",
    id: "WO-2304",
    text: "af4417 · inspection complete · Depot-A",
  },
  { src: "Inventory", id: "INV-881", text: "HYD-PUMP-07 · 3 on hand · DB" },
  {
    src: "Inventory",
    id: "INV-882",
    text: "HYD-PUMP-07 · 0 on hand · Depot-A",
  },
  {
    src: "Inventory",
    id: "INV-890",
    text: "HYD-PUMP-07 · −2 on hand · ??",
    bad: "Negative quantity, unknown depot",
  },
  {
    src: "Telematics",
    id: "TLM-5170",
    text: "4417 · hydraulic pressure low · 3 faults in 24 h",
  },
];

const stages = [
  "Sources",
  "Ingest",
  "Validate",
  "Transform",
  "Resolve",
  "Objects",
  "Propose",
  "Approve",
  "Act",
  "Audit",
] as const;

type Decision = "approved" | "rejected" | null;

const clock = (i: number) => `09:${String(14 + i).padStart(2, "0")}`;

function auditFor(stage: number, decision: Decision) {
  const entries: [string, string][] = [
    ["pipeline", "Read 7 records from 3 sources"],
    ["pipeline", "Rejected 2 records: duplicate id, invalid quantity"],
    ["pipeline", "Normalized ids, depot codes and statuses on 5 records"],
    ["resolver", "Merged AF-4417, af4417 and 4417 into asset AF-4417"],
    ["ontology", "Linked asset, work order, part and two depots"],
    ["copilot", "Proposed transfer of 1 × HYD-PUMP-07, depot B → A"],
  ];
  if (decision === "approved") {
    entries.push(["you (planner)", "Approved the proposed transfer"]);
    entries.push([
      "actions",
      "Created transfer TR-0412; WO-2291 now parts in transit",
    ]);
  }
  if (decision === "rejected") {
    entries.push([
      "you (planner)",
      "Rejected: hold depot B stock for scheduled work",
    ]);
    entries.push(["actions", "Closed the proposal; no stock moved"]);
  }
  // One entry per completed step; the decision and its Action appear once a choice is made.
  return stage >= 9 ? entries : entries.slice(0, Math.min(stage - 1, 6));
}

function Graph({
  focus,
  onFocus,
}: {
  focus: string;
  onFocus: (n: string) => void;
}) {
  const nodes = [
    { id: "asset", x: 70, y: 40, label: "Asset", sub: "AF-4417" },
    { id: "wo", x: 250, y: 40, label: "Work order", sub: "WO-2291" },
    { id: "part", x: 250, y: 130, label: "Part", sub: "HYD-PUMP-07" },
    { id: "depotA", x: 70, y: 130, label: "Depot A", sub: "0 on hand" },
    { id: "depotB", x: 430, y: 130, label: "Depot B", sub: "3 on hand" },
  ];
  const edges: [string, string, string][] = [
    ["asset", "wo", "has open"],
    ["wo", "part", "waiting on"],
    ["asset", "depotA", "located at"],
    ["part", "depotB", "stocked at"],
  ];
  const at = (id: string) =>
    nodes.find((n) => n.id === id) as (typeof nodes)[number];
  return (
    // biome-ignore lint/a11y/useSemanticElements: an SVG cannot hold a fieldset; the group names its focusable nodes.
    <svg
      viewBox="0 0 500 170"
      className="ops-graph"
      role="group"
      aria-label="Ontology objects and links"
    >
      {edges.map(([a, b, l]) => {
        const p = at(a);
        const q = at(b);
        return (
          <g key={a + b} className="ops-edge">
            <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} />
            <text
              x={(p.x + q.x) / 2}
              y={(p.y + q.y) / 2 - 6}
              textAnchor="middle"
            >
              {l}
            </text>
          </g>
        );
      })}
      {nodes.map((n) => (
        // biome-ignore lint/a11y/useSemanticElements: an SVG node can't be a <button>; it has the role and key handling.
        <g
          key={n.id}
          role="button"
          tabIndex={0}
          aria-pressed={focus === n.id}
          aria-label={`${n.label} ${n.sub}`}
          className={`ops-node${focus === n.id ? " is-focus" : ""}`}
          onClick={() => onFocus(n.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onFocus(n.id);
            }
          }}
        >
          <rect x={n.x - 62} y={n.y - 20} width="124" height="40" rx="8" />
          <text
            x={n.x}
            y={n.y - 3}
            textAnchor="middle"
            className="ops-node-label"
          >
            {n.label}
          </text>
          <text
            x={n.x}
            y={n.y + 12}
            textAnchor="middle"
            className="ops-node-sub"
          >
            {n.sub}
          </text>
        </g>
      ))}
    </svg>
  );
}

const props: Record<string, [string, string][]> = {
  asset: [
    ["Status", "Not mission capable"],
    ["Reason", "Awaiting part"],
    ["Source ids", "AF-4417 · af4417 · 4417"],
  ],
  wo: [
    ["Opened", "3 days ago"],
    ["Priority", "High"],
    ["Blocked by", "HYD-PUMP-07"],
  ],
  part: [
    ["Fleet stock", "3"],
    ["Lead time", "9 days from supplier"],
  ],
  depotA: [
    ["On hand", "0"],
    ["Assets waiting", "1"],
  ],
  depotB: [
    ["On hand", "3"],
    ["Reorder point", "1"],
  ],
};

export function OpsDemo() {
  const [stage, setStage] = useState(1);
  const [decision, setDecision] = useState<Decision>(null);
  const [node, setNode] = useState("asset");
  const go = (s: number) => setStage(Math.max(1, Math.min(stages.length, s)));
  const decide = (d: Exclude<Decision, null>) => {
    setDecision(d);
    setStage(9);
  };
  const restart = () => {
    setDecision(null);
    setNode("asset");
    setStage(1);
  };
  const log = auditFor(stage, decision);
  const blocked = stage === 8 && !decision;

  return (
    <section className="ops" aria-labelledby="ops-title">
      <header className="ops-head">
        <p className="ops-kicker">
          <span className="ops-sim">Simulation</span> Deterministic synthetic
          data
        </p>
        <h2 id="ops-title" className="ops-title">
          From raw records to an approved action
        </h2>
      </header>

      <ol className="ops-rail" aria-label="Pipeline stages">
        {stages.map((name, i) => {
          const n = i + 1;
          const locked = n > 8 && !decision;
          return (
            <li key={name}>
              <button
                type="button"
                className={`ops-step${n === stage ? " is-current" : ""}${n < stage ? " is-done" : ""}`}
                aria-current={n === stage ? "step" : undefined}
                disabled={locked}
                onClick={() => go(n)}
              >
                <span className="ops-step-n" aria-hidden="true">
                  {n}
                </span>
                <span className="ops-step-name">{name}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="ops-body" aria-live="polite">
        <p className="ops-stage">
          <span className="sr-only">Stage {stage} of 10: </span>
          {stages[stage - 1]}
        </p>
        {stage === 1 && (
          <>
            <p className="ops-lead">
              Three systems describe the same aircraft and disagree on how to
              name it.
            </p>
            <ul className="ops-sources">
              {["Maintenance", "Inventory", "Telematics"].map((s) => (
                <li key={s}>
                  <strong>{s}</strong>
                  <span>
                    {rows.filter((r) => r.src === s).length} record
                    {rows.filter((r) => r.src === s).length === 1 ? "" : "s"}
                  </span>
                  <code>
                    {rows.find((r) => r.src === s)?.text.split(" · ")[0]}
                  </code>
                </li>
              ))}
            </ul>
            <p className="ops-hint">
              The same aircraft appears as <code>AF-4417</code>,{" "}
              <code>af4417</code> and <code>4417</code>. Step through ingestion,
              validation and entity resolution to a governed action a person
              approves, and watch the audit history build as you go.
            </p>
          </>
        )}
        {(stage === 2 || stage === 3) && (
          <>
            <p className="ops-lead">
              {stage === 2
                ? "Raw rows land as they arrive, mistakes included."
                : "Contracts on each source reject what can't be trusted, with a reason."}
            </p>
            <ul className="ops-rows">
              {rows.map((r, i) => (
                <li
                  key={`${r.id}-${i}`}
                  className={stage === 3 && r.bad ? "is-bad" : undefined}
                >
                  <code>{r.id}</code>
                  <span>{r.text}</span>
                  {stage === 3 && <em>{r.bad ?? "Passed"}</em>}
                </li>
              ))}
            </ul>
          </>
        )}
        {stage === 4 && (
          <>
            <p className="ops-lead">
              Identifiers, depot codes and statuses become one vocabulary.
            </p>
            <table className="ops-table">
              <thead>
                <tr>
                  <th scope="col">Raw</th>
                  <th scope="col">Normalized</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["af4417", "AF-4417"],
                  ["4417", "AF-4417"],
                  ["Depot-A", "DEPOT-A"],
                  ["DB", "DEPOT-B"],
                  ["inspection complete", "INSPECTED"],
                ].map(([a, b]) => (
                  <tr key={a}>
                    <td>
                      <code>{a}</code>
                    </td>
                    <td>
                      <code>{b}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {stage === 5 && (
          <>
            <p className="ops-lead">
              Three source records are the same aircraft. They become one asset.
            </p>
            <div className="ops-merge">
              <ul>
                <li>
                  <code>AF-4417</code> maintenance
                </li>
                <li>
                  <code>af4417</code> maintenance
                </li>
                <li>
                  <code>4417</code> telematics
                </li>
              </ul>
              <span aria-hidden="true" className="ops-arrow">
                →
              </span>
              <p>
                <strong>Asset AF-4417</strong>
                <span>matched on serial and tail number</span>
              </p>
            </div>
          </>
        )}
        {stage === 6 && (
          <>
            <p className="ops-lead">
              Objects and links a planner can reason about. Select one to
              inspect it.
            </p>
            <Graph focus={node} onFocus={setNode} />
            <dl className="ops-props">
              {props[node].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {stage === 7 && (
          <>
            <p className="ops-lead">
              The copilot proposes an Action. It cannot apply one.
            </p>
            <div className="ops-card">
              <p className="ops-card-title">
                Transfer 1 × HYD-PUMP-07 from depot B to depot A
              </p>
              <ul>
                <li>Restores AF-4417 to mission capable once installed</li>
                <li>Depot B keeps 2, above its reorder point of 1</li>
                <li>
                  Supplier lead time is 9 days; the transfer arrives in about 18
                  hours
                </li>
              </ul>
            </div>
          </>
        )}
        {stage === 8 && (
          <>
            <p className="ops-lead">
              A planner decides. Your choice is recorded either way.
            </p>
            <div className="ops-card">
              <p className="ops-card-title">
                Transfer 1 × HYD-PUMP-07, depot B → depot A
              </p>
              <div className="ops-decide">
                <button
                  type="button"
                  className="ops-btn ops-btn-primary"
                  onClick={() => decide("approved")}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="ops-btn"
                  onClick={() => decide("rejected")}
                >
                  Reject
                </button>
              </div>
            </div>
          </>
        )}
        {stage === 9 && (
          <>
            <p className="ops-lead">
              {decision === "approved"
                ? "The approved Action runs against the objects, not the raw systems."
                : "Nothing moves. The proposal closes with the planner's reason."}
            </p>
            <div
              className={`ops-card ${decision === "approved" ? "is-good" : "is-neutral"}`}
            >
              {decision === "approved" ? (
                <>
                  <p className="ops-card-title">Transfer TR-0412 created</p>
                  <ul>
                    <li>WO-2291: awaiting part → parts in transit</li>
                    <li>Depot B on hand: 3 → 2</li>
                  </ul>
                </>
              ) : (
                <>
                  <p className="ops-card-title">Proposal closed</p>
                  <ul>
                    <li>Reason: hold depot B stock for scheduled work</li>
                    <li>AF-4417 stays not mission capable</li>
                  </ul>
                </>
              )}
            </div>
          </>
        )}
        {stage === 10 && (
          <p className="ops-lead">Every step, who took it and when.</p>
        )}

        {stage >= 2 && (
          <ol
            className={`ops-audit${stage === 10 ? " is-full" : ""}`}
            aria-label="Audit history"
          >
            {(stage === 10 ? log : log.slice(-2)).map(([actor, what], i) => (
              <li key={what}>
                <time>
                  {clock(
                    stage === 10 ? i : log.length - Math.min(2, log.length) + i,
                  )}
                </time>
                <span className="ops-actor">{actor}</span>
                <span>{what}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <footer className="ops-foot">
        <button
          type="button"
          className="ops-btn"
          onClick={() => go(stage - 1)}
          disabled={stage === 1}
        >
          Back
        </button>
        {stage === 10 ? (
          <button
            type="button"
            className="ops-btn ops-btn-primary"
            onClick={restart}
          >
            Run again
          </button>
        ) : (
          <button
            type="button"
            className="ops-btn ops-btn-primary"
            onClick={() => go(stage + 1)}
            disabled={blocked}
            title={blocked ? "Approve or reject to continue" : undefined}
          >
            {blocked ? "Decide to continue" : "Next"}
          </button>
        )}
      </footer>
    </section>
  );
}
