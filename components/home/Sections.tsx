import { CopyEmail } from "@/components/CopyEmail";
import { experience } from "@/lib/experience";
import { builtAt } from "@/lib/now";
import { resumeRequest, site, yearsOfExperience } from "@/lib/site";
import { type Focus, focuses, ordered } from "@/lib/work";
import { SectionLink } from "../SectionLink";
import { OpsDemo } from "./OpsDemo";
import { Flagship, ProjectCard } from "./ProjectCards";

function Head({
  id,
  kicker,
  title,
  lead,
}: {
  id: string;
  kicker: string;
  title: string;
  lead?: string;
}) {
  return (
    <header className="section-head">
      <p className="kicker">{kicker}</p>
      <h2 id={id}>{title}</h2>
      {lead && <p className="section-lead">{lead}</p>}
    </header>
  );
}

export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-text">
        <p className="hero-availability">
          <span className="dot" aria-hidden="true" />
          {site.availability}
        </p>
        <h1 id="hero-title">{site.name}</h1>
        <p className="hero-role">{site.role}</p>
        <p className="hero-lead">
          I build enterprise data platforms, AI-powered applications and
          automation that turn complex data into decisions people can act on.
        </p>
        <p className="hero-sub">
          Today I build operational data and AI solutions at GDIT in support of
          U.S. Central Command. Before that, I founded and led a data
          integration team in the U.S. Air Force.
        </p>
        <div className="hero-actions">
          <SectionLink to="work" className="btn btn-primary">
            View featured work
          </SectionLink>
          <a
            className="btn btn-secondary"
            href={site.resume || resumeRequest}
            download={site.resume ? "Nathaniel-Stoddard-Resume.pdf" : undefined}
          >
            {site.resume ? "Download résumé" : "Request résumé"}
          </a>
          <SectionLink to="contact" className="btn btn-ghost">
            Get in touch
          </SectionLink>
        </div>
        <p className="hero-location">{site.location} · Remote</p>
      </div>
      <div className="hero-demo">
        <OpsDemo />
      </div>
    </section>
  );
}

export async function Impact() {
  const years = yearsOfExperience(new Date(await builtAt()));
  const items = [
    {
      value: `${years}+ years`,
      label:
        "across intelligence analysis, data science and software, since 2017",
    },
    {
      value: "~95%",
      label:
        "of manual tracking automated (estimated) for vulnerability findings, compliance checks and advisories",
    },
    {
      value: "Founded & led",
      label:
        "an Air Force data integration team of engineers and data scientists",
    },
    {
      value: "9 projects",
      label:
        "designed and built end to end, each with a demo or live product you can open",
    },
  ];
  return (
    <section className="impact" aria-label="Professional impact">
      <ul className="impact-grid">
        {items.map((i) => (
          <li key={i.value}>
            <strong>{i.value}</strong>
            <span>{i.label}</span>
          </li>
        ))}
      </ul>
      <p className="career-strip">
        <span className="key-label">Career</span>
        {experience.map((e) => (
          <span key={e.dates}>
            <strong>{e.title}</strong>,{" "}
            {e.company.replace(
              "General Dynamics Information Technology (GDIT)",
              "GDIT",
            )}
            {e.company === "U.S. Air Force"
              ? ` (${e.location.replace(", VA", "")})`
              : ""}{" "}
            <span className="career-dates">{e.dates.replace(" – ", "–")}</span>
          </span>
        ))}
        <SectionLink to="experience">Full history</SectionLink>
      </p>
    </section>
  );
}

export function WorkSection({ focus }: { focus?: Focus }) {
  const { flagship, engineering, product } = ordered(focus);
  return (
    <section id="work" className="work" aria-labelledby="work-title">
      {focus && (
        <aside className="focus-bar" aria-label="Personalized view">
          <p>
            <strong>{focuses[focus].label} view.</strong> {focuses[focus].lead}
          </p>
          <a href="/">Show the full portfolio</a>
        </aside>
      )}
      <Head
        id="work-title"
        kicker="Selected work"
        title={
          focus
            ? `Leading with ${focuses[focus].label.replace(/^\w/, (c) => c.toLowerCase()).replace(/\bai\b/, "AI")}`
            : "Flagship projects"
        }
        lead="Personal projects built end to end on synthetic or public data, each with a working demo, the source code and measured results. They are not employer work."
      />
      <div className="flagships">
        {flagship.map((w, i) => (
          <Flagship key={w.slug} w={w} index={i} />
        ))}
      </div>

      <h3 className="subsection-title" id="engineering-title">
        Additional engineering projects
      </h3>
      <ul className="pcard-grid" aria-labelledby="engineering-title">
        {engineering.map((w) => (
          <li key={w.slug}>
            <ProjectCard w={w} />
          </li>
        ))}
      </ul>

      {product.length > 0 && (
        <>
          <h3 className="subsection-title" id="products-title">
            Products I have built
          </h3>
          <p className="subsection-lead">
            Products with live sites you can sign up for and try.
          </p>
          <ul className="pcard-grid" aria-labelledby="products-title">
            {product.map((w) => (
              <li key={w.slug}>
                <ProjectCard w={w} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

const expertise = [
  {
    name: "Enterprise data engineering",
    text: "Pipelines, entity resolution and incremental sync across systems that disagree.",
    evidence: [
      {
        label: "APIs into an on-premises data lake and Foundry at GDIT",
        href: "/experience",
      },
      {
        label: "Entity resolution F1 0.934 across four systems",
        href: "/work/foundry-aml-investigations",
      },
      {
        label: "Checkpointed sync and recovery in RollCall",
        href: "/work/rollcall",
      },
    ],
  },
  {
    name: "Applied AI and intelligent automation",
    text: "Retrieval, agents and automation with evaluation and a person in the loop.",
    evidence: [
      {
        label: "~95% of manual tracking automated (estimated) at GDIT",
        href: "/experience",
      },
      {
        label: "Permission-aware retrieval, 0 leaks in documented tests",
        href: "/work/secure-rag-platform",
      },
      {
        label: "Exception agent that proposes, never decides",
        href: "/work/agentic-procure-to-pay",
      },
    ],
  },
  {
    name: "Palantir Foundry",
    text: "Pipelines, Ontology modeling, Workshop apps, Quiver dashboards and AIP agents.",
    evidence: [
      {
        label: "Foundry pipelines and Ontology at U.S. Strategic Command",
        href: "/experience",
      },
      {
        label: "Foundry pipelines, Workshop and AI agents at GDIT",
        href: "/experience",
      },
      {
        label: "Foundry-shaped Ontology, Actions and Functions",
        href: "/work/foundry-fleet-readiness",
      },
    ],
  },
  {
    name: "Machine learning and MLOps",
    text: "Models measured against baselines, promoted through gates, served and monitored.",
    evidence: [
      {
        label: "Champion, shadow challenger and drift monitor",
        href: "/work/mlops-predictive-maintenance",
      },
      { label: "Forecasts scored live against a baseline", href: "/forecast" },
      {
        label: "Predictive models in Python and R in the Air Force",
        href: "/experience",
      },
    ],
  },
  {
    name: "Full-stack software engineering",
    text: "React, TypeScript, FastAPI and Postgres, shipped to production and operated.",
    evidence: [
      {
        label: "ChainReact and OKrunit, live products",
        href: "/work/chainreact",
      },
      {
        label: "RollCall, React workspace over FastAPI",
        href: "/work/rollcall",
      },
      {
        label: "A working web app for every engineering case study",
        href: "/work",
      },
    ],
  },
  {
    name: "Architecture and technical leadership",
    text: "Designing for failure modes, writing decisions down and leading the people who build.",
    evidence: [
      {
        label: "Founded and led an Air Force data integration team",
        href: "/experience",
      },
      {
        label: "Lead analytics delivery and mentor developers at GDIT",
        href: "/experience",
      },
      {
        label: "Architecture decision records in each case-study repository",
        href: `${site.github}/foundry-fleet-readiness/tree/main/docs/adr`,
      },
    ],
  },
];

export function Expertise() {
  return (
    <section className="expertise" aria-labelledby="expertise-title">
      <Head
        id="expertise-title"
        kicker="Expertise"
        title="What I bring, and where to see it"
      />
      <ul className="expertise-grid">
        {expertise.map((e) => (
          <li key={e.name}>
            <h3>{e.name}</h3>
            <p>{e.text}</p>
            <ul className="evidence" aria-label={`Evidence for ${e.name}`}>
              {e.evidence.map((x) => (
                <li key={x.label}>
                  <a href={x.href}>{x.label}</a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ExperienceSection() {
  return (
    <section
      id="experience"
      className="experience"
      aria-labelledby="experience-title"
    >
      <Head
        id="experience-title"
        kicker="Experience"
        title="Professional experience"
      />
      <ol className="timeline">
        {experience.map((job) => (
          <li key={job.title + job.dates} className="job">
            <p className="job-dates">{job.dates}</p>
            <div className="job-body">
              <h3>{job.title}</h3>
              <p className="job-org">
                {job.company} <span>· {job.location}</span>
              </p>
              <ul>
                {job.work.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function AboutSection() {
  return (
    <section id="about" className="about" aria-labelledby="about-title">
      <Head
        id="about-title"
        kicker="About"
        title="From intelligence analysis to building the systems"
      />
      <div className="about-body">
        <p>
          I started in the Air Force as an intelligence analyst at Langley,
          combining reports and geospatial data so mission planners could make
          decisions. The analysis was only as good as the data behind it, and
          too much of that data lived in systems that didn't talk to each other.
        </p>
        <p>
          So I moved into data science, and then into building. At U.S.
          Strategic Command I founded and led a data integration team: we built
          Palantir Foundry pipelines, modeled operational entities in the
          Ontology, and built ArcGIS and Workshop applications for intelligence
          analysts.
        </p>
        <p>
          Today I'm a Senior Data Scientist at GDIT supporting U.S. Central
          Command. I turn operational requirements into applications, connect
          APIs to an on-premises data lake and Foundry, build AI agents that
          retrieve from command data, and mentor the developers I work with.
        </p>
        <p>
          What keeps me building is the moment a team stops reconciling
          spreadsheets and starts acting on the answer. On my own time I build
          the same kind of systems in the open, with the benchmarks, failure
          cases and decisions written down, so anyone can check the work.
        </p>
      </div>
    </section>
  );
}

export function ContactSection() {
  return (
    <section id="contact" className="contact" aria-labelledby="contact-title">
      <div className="contact-inner">
        <div>
          <p className="kicker">Contact</p>
          <h2 id="contact-title">Let's talk about what you're building</h2>
          <p className="section-lead">
            {site.availability} in data science, applied AI and data
            engineering. My résumé is available on request: email me with the
            role and I’ll send it.
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary" href={`mailto:${site.email}`}>
              Email me
            </a>
            <a
              className="btn btn-secondary"
              href={site.resume || resumeRequest}
              download={
                site.resume ? "Nathaniel-Stoddard-Resume.pdf" : undefined
              }
            >
              {site.resume ? "Download résumé" : "Request résumé"}
            </a>
          </div>
        </div>
        <dl className="contact-list">
          <div>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${site.email}`}>
                {site.email.split("@")[0]}
                <wbr />@{site.email.split("@")[1]}
              </a>{" "}
              <CopyEmail email={site.email} />
            </dd>
          </div>
          <div>
            <dt>LinkedIn</dt>
            <dd>
              <a href={site.linkedin}>
                {site.linkedin
                  .replace(/^https?:\/\/(www\.)?/, "")
                  .replace(/\/$/, "")}
              </a>
            </dd>
          </div>
          <div>
            <dt>GitHub</dt>
            <dd>
              <a href={site.github}>
                {site.github.replace(/^https?:\/\//, "")}
              </a>
            </dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{site.location} · open to remote</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
