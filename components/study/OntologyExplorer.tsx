"use client";

import { useState } from "react";
import { Stack } from "@/components/Squares";
import { linkTypes, objectTypes, operations } from "@/lib/fleet-ontology";

/**
 * Browse the Fleet Readiness ontology: pick an object type to see its key, properties, links and
 * the Actions and Functions that read or change it. Data comes from the repository's ontology.yaml.
 */
export function OntologyExplorer({ source }: { source: string }) {
  const [name, select] = useState("Asset");
  const o = objectTypes.find((t) => t.name === name) ?? objectTypes[0];
  const links = [
    ...linkTypes
      .filter((l) => l.from === o.name)
      .map((l) => ({ name: l.name, verb: "goes to", to: l.to })),
    ...linkTypes
      .filter((l) => l.to === o.name)
      .map((l) => ({ name: l.back, verb: "comes from", to: l.from })),
  ];
  const ops = operations.filter((op) => op.touches.includes(o.name));
  return (
    <section id="explore" className="onto" aria-labelledby="explore-title">
      <div className="onto-types">
        <h2 id="explore-title">Explore the ontology</h2>
        <p>
          Nine object types, eleven links, six Actions and three Functions, read
          from the repository’s <a href={source}>ontology definition</a>. One
          square is one property.
        </p>
        <fieldset>
          <legend className="sr-only">Object types</legend>
          {objectTypes.map((t) => (
            <button
              key={t.name}
              type="button"
              aria-pressed={t.name === o.name}
              onClick={() => select(t.name)}
            >
              <span>{t.name}</span>
              <span className="sr-only">, {t.properties} properties</span>
              <Stack n={t.properties} k={Math.min(11, t.properties)} />
            </button>
          ))}
        </fieldset>
      </div>
      <div className="onto-detail" aria-live="polite">
        <h3>{o.name}</h3>
        <p>{o.description}</p>
        <dl>
          <div>
            <dt>Key</dt>
            <dd>
              <code>{o.key}</code>
            </dd>
          </div>
          <div>
            <dt>{o.properties} properties</dt>
            <dd>
              {o.sample.map((p, i) => (
                <span key={p}>
                  {i > 0 && ", "}
                  <code>{p}</code>
                </span>
              ))}
              {o.properties > o.sample.length &&
                ` and ${o.properties - o.sample.length} more`}
            </dd>
          </div>
          <div>
            <dt>Links</dt>
            <dd>
              <ul>
                {links.map((l) => (
                  <li key={l.verb + l.name + l.to}>
                    <code>{l.name}</code> {l.verb}{" "}
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => select(l.to)}
                    >
                      {l.to}
                    </button>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
          {(["Action", "Function"] as const).map((kind) => {
            const list = ops.filter((op) => op.kind === kind);
            if (!list.length && kind === "Function") return null;
            return (
              <div key={kind}>
                <dt>{kind}s</dt>
                <dd>
                  {list.length ? (
                    <ul>
                      {list.map((op) => (
                        <li key={op.name}>
                          <code>{op.name}</code> {op.description}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    "Read-only reference data: no Action changes it."
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}
