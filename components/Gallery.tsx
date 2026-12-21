"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { site } from "@/lib/site";
import { About } from "./About";
import { Github } from "./Github";
import { QueryDemo } from "./QueryDemo";
import { type Section, SectionLink, useSectionRouting } from "./SectionLink";

type Item = {
  name: string;
  category: string;
  summary: string;
  href: string;
  shots: string[];
  tags: string[];
  detail: string;
};
const apps: Item[] = [
  {
    name: "RollCall",
    category: "Web apps",
    summary: "Reconcile enrollment, contracts and deposits.",
    href: "/rollcall",
    shots: ["overview.png", "dark.png", "students.png"].map(
      (x) => `/work/rollcall/${x}`,
    ),
    tags: ["React", "FastAPI", "PostgreSQL"],
    detail:
      "I built a workspace for school registrars to investigate mismatched records. Try a sync failure with synthetic data, or run the same directory search against NYC Open Data, Supabase and Neon.",
  },
  {
    name: "ChainReact",
    category: "Web apps",
    summary: "Turn plain English into automated workflows.",
    href: "https://chainreact.app",
    shots: ["/work/chainreact/product.jpg", "/work/chainreact/home.jpg"],
    tags: ["Next.js", "TypeScript", "Supabase"],
    detail:
      "Describe a task like following up on overdue invoices. ChainReact connects the apps involved and runs the workflow for you.",
  },
  {
    name: "OKrunit",
    category: "Web apps",
    summary: "Review sensitive actions before AI agents run them.",
    href: "https://okrunit.com",
    shots: ["/work/okrunit/home.jpg", "/work/okrunit/hero-overview.webp"],
    tags: ["API", "Webhooks", "Approvals"],
    detail:
      "Route actions from n8n, Zapier or a custom API through a shared approval queue. A person can approve or reject a request before it executes.",
  },
];
const categories = ["All", "Web apps", "AI & data"];
export function Gallery({
  studies,
  section,
}: {
  studies: Item[];
  section?: Section;
}) {
  useSectionRouting(section);
  const all = [...apps, ...studies];
  const [filter, setFilter] = useState("All");
  const [list, setList] = useState(false);
  const [light, setLight] = useState(false);
  const [selected, select] = useState<Item | null>(null);
  const [slide, go] = useState(0);
  const [query, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const show = useCallback((item: Item | null) => {
    select(item);
    go(0);
    search("");
    dialog.current?.showModal();
    if (!item) requestAnimationFrame(() => input.current?.focus());
  }, []);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show(null);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [show]);
  const visible = all.filter((p) => filter === "All" || p.category === filter);
  const matches = all.filter((p) =>
    [p.name, p.summary, ...p.tags, p.detail]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div id="home" className={light ? "portfolio day" : "portfolio"}>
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
            aria-label={light ? "Dark theme" : "Light theme"}
            onClick={() => setLight(!light)}
          >
            {light ? "☾" : "☼"}
          </button>
          <button type="button" onClick={() => show(null)}>
            Search <kbd>⌘ K</kbd>
          </button>
          <Github />
        </div>
      </header>
      <div className="intro">
        <div>
          <div className="role">Full-stack developer &amp; AI engineer</div>
          <h1>
            Nathaniel Stoddard<span>.</span>
          </h1>
          <p>
            I build web apps from the interface down to the database, including
            the APIs, automations and AI models behind them.
          </p>
        </div>
        <QueryDemo />
      </div>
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
        <div className={list ? "collection rows" : "collection"}>
          {visible.map((p) => (
            <article key={p.href} className={`tile tint${all.indexOf(p)}`}>
              <button
                type="button"
                className="screen"
                aria-label={`Preview ${p.name}`}
                onClick={() => show(p)}
              >
                <Image
                  src={p.shots[0]}
                  alt=""
                  width={840}
                  height={540}
                  sizes="(max-width:650px) 92vw, 400px"
                  loading={all.indexOf(p) < 2 ? "eager" : "lazy"}
                />
                <span>Preview ⤢</span>
              </button>
              <div className="caption">
                <h3>
                  <a href={p.href}>
                    {p.name}
                    <span>{p.href.startsWith("https") ? "↗" : "→"}</span>
                  </a>
                </h3>
                <p>{p.summary}</p>
                <div className="meta">
                  {p.tags.slice(0, 2).map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
      <About />
      <dialog
        ref={dialog}
        aria-label={selected?.name ?? "Search projects"}
        className={selected ? "detail" : "finder"}
      >
        <div className="bar">
          <strong>{selected?.name ?? "Find a project"}</strong>
          <button
            aria-label="Close"
            type="button"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        {selected ? (
          <>
            <div className="shot">
              <Image
                src={selected.shots[slide]}
                alt={`${selected.name} screenshot ${slide + 1}`}
                width={1200}
                height={800}
                sizes="800px"
              />
            </div>
            <div className="pager">
              {selected.shots.map((url, i) => (
                <button
                  type="button"
                  aria-label={`Screenshot ${i + 1}`}
                  key={url}
                  onClick={() => go(i)}
                  aria-pressed={slide === i}
                />
              ))}
            </div>
            <p>{selected.detail}</p>
            <div className="links">
              <a href={selected.href}>
                {selected.category === "Web apps" ? "Open app" : "Case study"}{" "}
                {selected.href.startsWith("https") ? "↗" : "→"}
              </a>
              {selected.href === "/rollcall" && (
                <>
                  <a href="/rollcall#sources">Compare backends</a>
                  <a href="/rollcall#pipeline">Test sync</a>
                  <a href={`${site.github}/rollcall`}>Source ↗</a>
                </>
              )}
            </div>
          </>
        ) : (
          <>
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
                {p.name} →
              </a>
            ))}
            {!matches.length && <p>No matches. Try “React” or “AI”.</p>}
          </>
        )}
      </dialog>
    </div>
  );
}
