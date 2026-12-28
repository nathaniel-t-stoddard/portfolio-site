"use client";

import { useState } from "react";
import { linkTypes, objectTypes, operations } from "@/lib/fleet-ontology";

/**
 * Browse the Fleet Readiness ontology: pick an object type to see its key, properties, links and
 * the Actions and Functions that read or change it. Data comes from the repository's ontology.yaml.
 */
export function OntologyExplorer() {
  const [name, select] = useState("Asset");
  const o = objectTypes.find((t) => t.name === name) ?? objectTypes[0];
  const out = linkTypes.filter((l) => l.from === o.name);
  const into = linkTypes.filter((l) => l.to === o.name);
  const ops = operations.filter((op) => op.touches.includes(o.name));
  return (
    <div className="onto">
      <fieldset className="onto-types">
        <legend className="sr-only">Object types</legend>
        {objectTypes.map((t) => (
          <button
            key={t.name}
            type="button"
            aria-pressed={t.name === o.name}
            className="onto-type"
            onClick={() => select(t.name)}
          >
            {t.name}
            <span>{t.properties} props</span>
          </button>
        ))}
      </fieldset>
      <div className="onto-detail" aria-live="polite">
        <h3>{o.name}</h3>
        <p>{o.description}</p>
        <dl className="onto-facts">
          <div>
            <dt>Primary key</dt>
            <dd>
              <code>{o.key}</code>
            </dd>
          </div>
          <div>
            <dt>Properties ({o.properties})</dt>
            <dd>
              {o.sample.map((p) => (
                <code key={p}>{p}</code>
              ))}
              {o.properties > o.sample.length && (
                <span>+{o.properties - o.sample.length} more</span>
              )}
            </dd>
          </div>
        </dl>
        <div className="onto-cols">
          <div>
            <p className="key-label">Links</p>
            <ul className="onto-links">
              {out.map((l) => (
                <li key={`o${l.name}${l.to}`}>
                  <span>{l.name}</span> <span aria-hidden="true">→</span>
                  <span className="sr-only">links to</span>{" "}
                  <button type="button" onClick={() => select(l.to)}>
                    {l.to}
                  </button>
                </li>
              ))}
              {into.map((l) => (
                <li key={`i${l.back}${l.from}`}>
                  <span>{l.back}</span> <span aria-hidden="true">←</span>
                  <span className="sr-only">linked from</span>{" "}
                  <button type="button" onClick={() => select(l.from)}>
                    {l.from}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="key-label">Actions and Functions</p>
            {ops.length ? (
              <ul className="onto-ops">
                {ops.map((op) => (
                  <li key={op.name}>
                    <span
                      className={`onto-kind ${op.kind === "Action" ? "is-action" : ""}`}
                    >
                      {op.kind}
                    </span>
                    <code>{op.name}</code>
                    <span>{op.description}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="onto-none">
                Read-only reference data: no Action changes it.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
