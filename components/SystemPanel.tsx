import { items, studies } from "@/lib/apps";
import { LiveLine } from "./LiveLine";
import { Panel } from "./ui";

// Written once at build time: the page is static, so this is when it was last deployed.
const built = new Date().toISOString().slice(0, 10);
const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);

// Each tool with the projects where it is used, as listed in the project pages.
const stack = [
  ["Palantir Foundry", "Fleet readiness, AML investigations"],
  ["Python, FastAPI", "RollCall and all five case studies"],
  ["React, TypeScript", "RollCall, ChainReact, OKrunit"],
  ["PostgreSQL", "Secure RAG row-level security, RollCall"],
  ["Next.js", "Five case-study apps, ChainReact, OKrunit"],
  ["Terraform, Helm", "Five AI and data projects, two on Helm"],
  ["MLflow", "Predictive maintenance registry"],
  ["Splink", "AML entity resolution"],
];

/** Real signals from this site: the build, a live API call and what is published. No invented logs. */
export function SystemPanel() {
  return (
    <section className="system reveal" aria-labelledby="system-title">
      <h2 id="system-title" className="sr-only">
        Live system
      </h2>
      <Panel variant="split">
        <div>
          <p className="key-label">
            <span aria-hidden="true">&gt; </span>System log
          </p>
          <ol className="log">
            <li>
              <time dateTime={built}>{built}</time>
              <span>
                Built and deployed
                {commit ? (
                  <>
                    {" "}
                    from commit <code>{commit}</code>
                  </>
                ) : null}
              </span>
            </li>
            <LiveLine />
            <li>
              <time dateTime={built}>{built}</time>
              <span>
                {studies.length} case studies and {items.length} projects
                published; every figure links to the command that measured it
              </span>
            </li>
          </ol>
        </div>
        <div>
          <p className="key-label">
            <span aria-hidden="true">&gt; </span>Stack, where proven
          </p>
          <dl className="stack-list">
            {stack.map(([tool, where]) => (
              <div key={tool}>
                <dt>{tool}</dt>
                <dd>{where}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Panel>
    </section>
  );
}
