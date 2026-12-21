"use client";
import Image from "next/image";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { site } from "@/lib/site";
import { Github } from "./Github";
import { Intro } from "./Intro";
import { type Section, SectionLink, useSectionRouting } from "./SectionLink";

export type Shot = { src: string; caption: string };
export type Action = {
  label: string;
  detail: string;
  href: string;
  icon: keyof typeof icons;
};
export type Item = {
  name: string;
  category: "Web apps" | "AI & data";
  summary: string;
  href: string;
  shots: Shot[];
  tags: string[];
  detail: string;
  actions: Action[];
};

// 24px stroke icons used on the action cards.
const icons = {
  open: "M7 17 17 7M8 7h9v9",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  database:
    "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  retry: "M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6",
  family:
    "M9 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0M3 21v-1a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v1",
  code: "m8 8-5 4 5 4m8-8 5 4-5 4M14 4l-4 16",
  chart: "M4 20V10m6 10V4m6 16v-7m6 7H2",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  flow: "M6 3v12m0 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm12-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 0c0 6-12 3-12 9",
  shield: "M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Zm-3 9 2 2 4-4",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6m0 3.5v.01",
  doc: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6m-6 4h4",
};
const external = (href: string) => href.startsWith("http");

function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const rollcall = (file: string, caption: string): Shot => ({
  src: `/work/rollcall/${file}.png`,
  caption,
});
const apps: Item[] = [
  {
    name: "RollCall",
    category: "Web apps",
    summary: "Reconcile enrollment, contracts and deposits.",
    href: "/rollcall",
    shots: [
      rollcall(
        "01-overview",
        "The overview: signed contracts, the students who need review and deposits against what’s expected.",
      ),
      rollcall(
        "02-review",
        "A case: Theo Brooks signed for grade 7, but the registrar has him in grade 6.",
      ),
      rollcall(
        "03-records",
        "Every case links to the source record each system sent, here his admissions contract.",
      ),
      rollcall(
        "04-family",
        "The Chen family: three children, three contracts and one shared family payment.",
      ),
      rollcall(
        "05-pipeline",
        "A simulated finance outage fails safely. The checkpoint holds until a retry succeeds.",
      ),
      rollcall(
        "06-sources",
        "One school search against NYC Open Data, Supabase and Neon, timed side by side.",
      ),
      rollcall(
        "07-dark",
        "The same workspace in dark mode, remembered per browser.",
      ),
    ],
    tags: ["React", "FastAPI", "PostgreSQL", "TypeScript"],
    detail:
      "A workspace for school registrars to investigate mismatched records. It reconciles contracts, registrations and deposits from three systems, then lets you follow each case to its source. Try a sync failure with synthetic data, or run the same directory search against NYC Open Data, Supabase and Neon.",
    actions: [
      {
        label: "Compare backends",
        detail: "Run one school query on NYC Open Data, Supabase and Neon",
        href: "/rollcall#sources",
        icon: "database",
      },
      {
        label: "Test a sync failure",
        detail: "Simulate a finance outage, then retry from the checkpoint",
        href: "/rollcall#pipeline",
        icon: "retry",
      },
      {
        label: "Trace a family",
        detail: "Three siblings, their records and one shared payment",
        href: "/rollcall#relationships/H01",
        icon: "family",
      },
      {
        label: "Source code",
        detail: "React, FastAPI and the tests on GitHub",
        href: `${site.github}/rollcall`,
        icon: "code",
      },
    ],
  },
  {
    name: "ChainReact",
    category: "Web apps",
    summary: "Turn plain English into automated workflows.",
    href: "https://chainreact.app",
    shots: [
      {
        src: "/work/chainreact/product.jpg",
        caption:
          "Start with a sentence: say what should happen, in your own words.",
      },
      {
        src: "/work/chainreact/describe.jpg",
        caption:
          "No flowcharts or JSON. ChainReact reads the intent and drafts the workflow.",
      },
      {
        src: "/work/chainreact/plain-english.jpg",
        caption:
          "Built in plain English: tell it what should happen the way you would tell a teammate.",
      },
      {
        src: "/work/chainreact/examples.jpg",
        caption:
          "Real automations: failed payments, inbox triage, reviews and lead handoff.",
      },
      {
        src: "/work/chainreact/apps.jpg",
        caption:
          "It works with the tools small businesses already pay for, like Gmail, Slack and QuickBooks.",
      },
      {
        src: "/work/chainreact/security.jpg",
        caption:
          "OAuth connections, workspace isolation and private credentials keep accounts separate.",
      },
    ],
    tags: ["Next.js", "TypeScript", "Supabase", "Automation", "AI agents"],
    detail:
      "Describe a task like following up on overdue invoices. ChainReact connects the apps involved, builds the workflow and runs it in the background, with each connection authorized through the provider's own OAuth.",
    actions: [
      {
        label: "How it works",
        detail: "From one sentence to a running workflow",
        href: "https://chainreact.app/#how-it-works",
        icon: "flow",
      },
      {
        label: "Example automations",
        detail: "Payments, inbox triage, reviews and lead handoff",
        href: "https://chainreact.app/#examples",
        icon: "layers",
      },
      {
        label: "Security model",
        detail: "OAuth, workspace isolation and credential handling",
        href: "https://chainreact.app/security",
        icon: "shield",
      },
      {
        label: "Help center",
        detail: "Setup guides for each supported app",
        href: "https://chainreact.app/help",
        icon: "help",
      },
    ],
  },
  {
    name: "OKrunit",
    category: "Web apps",
    summary: "Review sensitive actions before AI agents run them.",
    href: "https://okrunit.com",
    shots: [
      {
        src: "/work/okrunit/home.jpg",
        caption:
          "Put a person between an AI agent and the actions that matter.",
      },
      {
        src: "/work/okrunit/hero-overview.webp",
        caption:
          "The dashboard shows what is pending, what was decided and the approval rate.",
      },
      {
        src: "/work/okrunit/n8n-node.webp",
        caption:
          "Inside n8n, the OKrunit node pauses the workflow until a decision comes back.",
      },
      {
        src: "/work/okrunit/requests-list.webp",
        caption:
          "Every request lands in one queue with its source, priority and status.",
      },
      {
        src: "/work/okrunit/routes-list.webp",
        caption:
          "Routes decide who approves each source and how many approvals it needs.",
      },
      {
        src: "/work/okrunit/connections-list.webp",
        caption:
          "Zapier, Make and n8n connect over OAuth, and scripts use scoped API keys.",
      },
      {
        src: "/work/okrunit/audit-log.webp",
        caption:
          "Each decision, token and webhook delivery is written to the audit log.",
      },
      {
        src: "/work/okrunit/analytics-dashboard.webp",
        caption:
          "Analytics track request volume, approval rate and time to decision.",
      },
    ],
    tags: ["API", "Webhooks", "Approvals", "AI agents", "Next.js"],
    detail:
      "Route actions from n8n, Zapier, Make or a custom API through a shared approval queue. A person approves or rejects each request before it executes, and the decision returns to the waiting workflow through a signed callback.",
    actions: [
      {
        label: "API reference",
        detail: "Create approvals, check status and use idempotency keys",
        href: "https://okrunit.com/docs/api",
        icon: "code",
      },
      {
        label: "Integrations",
        detail: "How Zapier, Make and n8n wait for a decision",
        href: "https://okrunit.com/docs/integrations",
        icon: "flow",
      },
      {
        label: "Webhooks and callbacks",
        detail: "Signed callback payloads with HMAC-SHA256",
        href: "https://okrunit.com/docs/webhooks",
        icon: "retry",
      },
      {
        label: "Getting started",
        detail: "The dashboard, routing rules and a first request",
        href: "https://okrunit.com/docs",
        icon: "doc",
      },
    ],
  },
];

const categories = ["All", "Web apps", "AI & data"];
const motionOk = () =>
  typeof window !== "undefined" &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A project card. While hovered or focused it plays through its screenshots. */
function Tile({
  p,
  index,
  open,
  tag,
  onTag,
}: {
  p: Item;
  index: number;
  open: (p: Item) => void;
  tag: string;
  onTag: (t: string) => void;
}) {
  const [shown, setShown] = useState(0);
  const [hot, setHot] = useState(false);
  const [armed, arm] = useState(false);
  useEffect(() => {
    if (!hot || p.shots.length < 2 || !motionOk()) return;
    const timer = setInterval(
      () => setShown((i) => (i + 1) % p.shots.length),
      1500,
    );
    return () => clearInterval(timer);
  }, [hot, p.shots.length]);
  const start = () => {
    arm(true);
    setHot(true);
  };
  const stop = () => {
    setHot(false);
    setShown(0);
  };
  const out = external(p.href);
  return (
    <article
      className={`tile tint${index}`}
      onPointerEnter={start}
      onPointerLeave={stop}
    >
      <button
        type="button"
        className="screen"
        aria-label={`Preview ${p.name}`}
        onClick={() => open(p)}
        onFocus={start}
        onBlur={stop}
      >
        {(armed ? p.shots : p.shots.slice(0, 1)).map((s, i) => (
          <Image
            key={s.src}
            src={s.src}
            alt=""
            width={840}
            height={525}
            className={i === shown ? "on" : ""}
            sizes="(max-width:650px) 92vw, 420px"
            loading={index < 2 && i === 0 ? "eager" : "lazy"}
          />
        ))}
        {armed && p.shots.length > 1 && (
          <span className="ticks" aria-hidden="true">
            {p.shots.map((s, i) => (
              <i
                key={s.src}
                className={i === shown ? "on" : i < shown ? "done" : ""}
              />
            ))}
          </span>
        )}
        <span className="peek">
          {p.shots.length} screens <b>⤢</b>
        </span>
      </button>
      <div className="caption">
        <h3>
          <a href={p.href}>
            {p.name}
            <span
              className="go"
              title={out ? "Opens a separate site" : "Opens on this site"}
            >
              <span aria-hidden="true">{out ? "↗" : "→"}</span>
              <span className="sr-only">
                {out ? "(separate site)" : "(on this site)"}
              </span>
            </span>
          </a>
        </h3>
        <p>{p.summary}</p>
        <ul className="meta" aria-label={`${p.name} tags`}>
          {p.tags.slice(0, 3).map((t) => (
            <li key={t}>
              <button
                type="button"
                aria-pressed={tag === t}
                aria-label={`Filter projects by ${t}`}
                onClick={() => onTag(tag === t ? "" : t)}
              >
                {t}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/** The project preview inside the dialog: a captioned slideshow, the story and where to go next. */
function Preview({ p, close }: { p: Item; close: () => void }) {
  const [{ i, dir }, setSlide] = useState({ i: 0, dir: 1 });
  const n = p.shots.length;
  const go = useCallback(
    (to: number, d = to > i ? 1 : -1) => setSlide({ i: (to + n) % n, dir: d }),
    [i, n],
  );
  const startX = useRef<number | null>(null);
  const primary: Action = {
    label: p.category === "Web apps" ? `Open ${p.name}` : "Read the case study",
    detail:
      p.category === "Web apps"
        ? external(p.href)
          ? `Visit ${p.href.replace("https://", "")}`
          : "The live demo, with synthetic records and no sign-in"
        : "The problem, the design decisions, measured results and limits",
    href: p.href,
    icon: external(p.href) ? "open" : "arrow",
  };
  function keys(e: KeyboardEvent) {
    if (n < 2) return;
    if (e.key === "ArrowRight") go(i + 1, 1);
    if (e.key === "ArrowLeft") go(i - 1, -1);
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: arrow keys page through the screenshots from anywhere in the preview
    <div className="preview" onKeyDown={keys}>
      <div className="bar">
        <div>
          <small>
            {p.category} · {p.tags.slice(0, 3).join(" · ")}
          </small>
          <h2>{p.name}</h2>
        </div>
        <button
          className="close"
          aria-label="Close"
          type="button"
          onClick={close}
        >
          <Icon d="M6 6l12 12M18 6 6 18" size={18} />
        </button>
      </div>
      <figure
        className="slides"
        onPointerDown={(e) => {
          startX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (startX.current === null) return;
          const dx = e.clientX - startX.current;
          startX.current = null;
          if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
        }}
      >
        <div className="stage" data-dir={dir > 0 ? "next" : "prev"}>
          {p.shots.map((s, k) => (
            <Image
              key={s.src}
              src={s.src}
              alt={k === i ? `${p.name}: ${s.caption}` : ""}
              aria-hidden={k !== i}
              className={k === i ? "on" : ""}
              width={1200}
              height={750}
              sizes="(max-width: 960px) 92vw, 880px"
            />
          ))}
        </div>
        {n > 1 && (
          <>
            <button
              type="button"
              className="nav prev"
              aria-label="Previous screenshot"
              onClick={() => go(i - 1, -1)}
            >
              <Icon d="m15 6-6 6 6 6" size={22} />
            </button>
            <button
              type="button"
              className="nav next"
              aria-label="Next screenshot"
              onClick={() => go(i + 1, 1)}
            >
              <Icon d="m9 6 6 6-6 6" size={22} />
            </button>
            <span className="count" aria-hidden="true">
              {i + 1} / {n}
            </span>
          </>
        )}
      </figure>
      <figcaption className="slide-caption" aria-live="polite">
        <b>{String(i + 1).padStart(2, "0")}</b>
        <span key={i}>{p.shots[i].caption}</span>
      </figcaption>
      {n > 1 && (
        <div className="pager">
          {p.shots.map((s, k) => (
            <button
              type="button"
              aria-label={`Screenshot ${k + 1} of ${n}`}
              key={s.src}
              onClick={() => go(k)}
              aria-pressed={i === k}
            />
          ))}
        </div>
      )}
      <section className="built">
        <h3>What I built</h3>
        <p>{p.detail}</p>
        <ul className="stack" aria-label="Tags">
          {p.tags.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
      <section className="explore">
        <h3>{p.category === "Web apps" ? "Try it" : "Go deeper"}</h3>
        <ul className="actions">
          {[primary, ...p.actions].map((a, k) => (
            <li key={a.label} className={k === 0 ? "lead" : undefined}>
              <a href={a.href} title={a.detail}>
                <span className="glyph">
                  <Icon d={icons[a.icon]} />
                </span>
                <span>
                  <b>
                    {a.label}
                    {external(a.href) && (
                      <span className="sr-only"> (separate site)</span>
                    )}
                  </b>
                  <small>{a.detail}</small>
                </span>
                <span className="chev" aria-hidden="true">
                  {external(a.href) ? "↗" : "→"}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** `backdrop` and `about` are rendered on the server and passed in, so their markup is not hydrated. */
export function Gallery({
  studies,
  section,
  backdrop,
  about,
}: {
  studies: Item[];
  section?: Section;
  backdrop: ReactNode;
  about: ReactNode;
}) {
  useSectionRouting(section);
  const all = [...apps, ...studies];
  const tags = [...new Set(all.flatMap((p) => p.tags))].sort((a, b) =>
    a.localeCompare(b),
  );
  const [filter, setFilter] = useState("All");
  const [tag, setTag] = useState("");
  const [list, setList] = useState(false);
  const [light, setLight] = useState(false);
  const [selected, select] = useState<Item | null>(null);
  const [query, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const tagMenu = useRef<HTMLDetailsElement>(null);
  const show = useCallback((item: Item | null) => {
    select(item);
    search("");
    dialog.current?.showModal();
    if (!item) requestAnimationFrame(() => input.current?.focus());
  }, []);
  const close = useCallback(() => dialog.current?.close(), []);
  useEffect(() => {
    function shortcut(e: globalThis.KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show(null);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [show]);
  function pickTag(t: string) {
    setTag(t);
    if (tagMenu.current) tagMenu.current.open = false;
  }
  const visible = all.filter(
    (p) =>
      (filter === "All" || p.category === filter) &&
      (!tag || p.tags.includes(tag)),
  );
  const matches = all.filter((p) =>
    [p.name, p.summary, ...p.tags, p.detail]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div id="home" className={light ? "portfolio day" : "portfolio"}>
      {backdrop}
      <header className="topnav">
        <SectionLink
          to="home"
          className="wordmark"
          aria-label="nstoddard, Nathaniel Stoddard home"
        >
          <b>&gt;_</b>
          <span>nstoddard</span>
        </SectionLink>
        <nav aria-label="Portfolio">
          <SectionLink to="work">Projects</SectionLink>
          <SectionLink to="about">About me</SectionLink>
          <SectionLink to="experience">Experience</SectionLink>
        </nav>
        <div className="tools">
          <button
            type="button"
            className="theme"
            aria-label={light ? "Dark theme" : "Light theme"}
            onClick={() => setLight(!light)}
          >
            <Icon
              size={18}
              d={
                light
                  ? "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"
                  : "M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"
              }
            />
          </button>
          <button type="button" className="search" onClick={() => show(null)}>
            <Icon
              size={16}
              d="m21 21-4.3-4.3M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z"
            />
            Search <kbd>⌘ K</kbd>
          </button>
          <Github />
        </div>
      </header>
      <Intro count={all.length} />
      <section id="work">
        <div className="toolbar">
          <h2>
            Projects <sup>{visible.length}</sup>
          </h2>
          <div className="filters">
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setFilter(c)}
                aria-pressed={filter === c}
              >
                {c}
              </button>
            ))}
            <details className="tagmenu" ref={tagMenu}>
              <summary>
                <Icon size={15} d="M3 5h18M6 12h12m-8 7h4" />
                {tag ? "Tag" : "Tags"}
              </summary>
              <div>
                {tags.map((t) => (
                  <button
                    type="button"
                    key={t}
                    aria-pressed={tag === t}
                    onClick={() => pickTag(tag === t ? "" : t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </details>
            {tag && (
              <button
                type="button"
                className="tagchip"
                aria-label={`Remove the ${tag} filter`}
                onClick={() => setTag("")}
              >
                {tag} <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
          <div className="modes">
            {["Gallery", "List"].map((m, i) => (
              <button
                key={m}
                type="button"
                aria-pressed={list === !!i}
                aria-label={`${m} view`}
                onClick={() => setList(!!i)}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  {i ? (
                    <path d="M1 3H17M1 9H17M1 15H17" />
                  ) : (
                    <path d="M2 2h5v5H2zM11 2h5v5h-5zM2 11h5v5H2zM11 11h5v5h-5z" />
                  )}
                </svg>
              </button>
            ))}
          </div>
        </div>
        <p className="key" aria-live="polite">
          {tag
            ? `Showing ${visible.length} ${visible.length === 1 ? "project" : "projects"} tagged ${tag}. `
            : ""}
          <span aria-hidden="true">→</span> opens on this site ·{" "}
          <span aria-hidden="true">↗</span> opens a separate site
        </p>
        <div className={list ? "collection rows" : "collection"}>
          {visible.map((p) => (
            <Tile
              key={p.href}
              p={p}
              index={all.indexOf(p)}
              open={show}
              tag={tag}
              onTag={setTag}
            />
          ))}
        </div>
        {!visible.length && (
          <div className="empty">
            <p>
              No {filter === "All" ? "" : `${filter.toLowerCase()} `}projects
              are tagged {tag}.
            </p>
            <button
              type="button"
              onClick={() => {
                setTag("");
                setFilter("All");
              }}
            >
              Show all projects
            </button>
          </div>
        )}
      </section>
      {about}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop clicks close it; Escape is the native keyboard equivalent */}
      <dialog
        ref={dialog}
        aria-label={selected?.name ?? "Search projects"}
        className={selected ? "detail" : "finder"}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        {selected ? (
          <Preview key={selected.name} p={selected} close={close} />
        ) : (
          <>
            <div className="bar">
              <h2>Find a project</h2>
              <button
                className="close"
                aria-label="Close"
                type="button"
                onClick={close}
              >
                <Icon d="M6 6l12 12M18 6 6 18" size={18} />
              </button>
            </div>
            <input
              ref={input}
              placeholder="Search by project or technology"
              aria-label="Search projects"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches[0])
                  location.assign(matches[0].href);
              }}
            />
            {matches.map((p) => (
              <a href={p.href} key={p.href}>
                {p.name}
                <small>{p.summary}</small>
                <span aria-hidden="true">{external(p.href) ? "↗" : "→"}</span>
              </a>
            ))}
            {!matches.length && <p>No matches. Try “React” or “AI”.</p>}
          </>
        )}
      </dialog>
    </div>
  );
}
