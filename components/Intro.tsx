"use client";
import { useEffect, useState } from "react";
import { QueryDemo } from "./QueryDemo";
import { SectionLink } from "./SectionLink";

const words = ["web apps", "data pipelines", "AI agents", "Foundry apps"];

export function Intro({ count }: { count: number }) {
  const [word, setWord] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(
      () => setWord((w) => (w + 1) % words.length),
      2600,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="intro">
      <div className="hello">
        <p className="status">
          <i aria-hidden="true" /> Open to fully remote senior roles
        </p>
        <div className="role">Full-stack developer &amp; AI engineer</div>
        <h1>
          Nathaniel Stoddard<span>.</span>
        </h1>
        <p className="lede">
          <span className="build">
            I build{" "}
            <span className="rotator" aria-hidden="true">
              {words.map((w, i) => (
                <span key={w} className={i === word ? "on" : undefined}>
                  {w}
                </span>
              ))}
            </span>
            <span className="sr-only">
              web apps, data pipelines, AI agents and Foundry apps
            </span>
          </span>
          End to end, from the interface down to the database, including the
          APIs, automations and AI models behind them.
        </p>
        <ul className="creds">
          <li>Senior Data Scientist at GDIT</li>
          <li>U.S. Air Force veteran</li>
          <li>{count} projects to explore</li>
        </ul>
        <div className="cta">
          <SectionLink to="work" className="cta-primary">
            View projects <span aria-hidden="true">→</span>
          </SectionLink>
          <SectionLink to="about" className="cta-ghost">
            About me
          </SectionLink>
        </div>
      </div>
      <QueryDemo />
    </div>
  );
}
