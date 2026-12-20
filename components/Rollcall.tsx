"use client";
import Image from "next/image";
import { useState } from "react";
import dashboard from "@/public/work/rollcall/overview.png";

const paths = [
  [
    "NYC Open Data",
    "FastAPI reads the city’s public school directory and caches the response for five minutes.",
  ],
  [
    "Supabase",
    "The browser queries a read-only snapshot through the Supabase SDK. Row-level security controls access.",
  ],
  [
    "Neon",
    "FastAPI runs a PostgreSQL query through SQLAlchemy using a read-only database role.",
  ],
];
const url = "https://rollcall-nts.vercel.app/";
export function Rollcall() {
  const [current, set] = useState(0);
  return (
    <section id="work" aria-label="Featured project">
      <div className="sectionhead">
        <h2>Featured work</h2>
        <span>01 / 06</span>
      </div>
      <article className="feature">
        <div className="preview">
          <a href={url}>
            <Image
              src={dashboard}
              alt="Open RollCall’s live enrollment dashboard"
              sizes="(min-width: 900px) 630px, 90vw"
            />
          </a>
        </div>
        <div className="details">
          <small>React · TypeScript · FastAPI</small>
          <h3>RollCall</h3>
          <p>
            I built a workspace where school registrars can spot missing
            deposits and mismatched registrations before classes start. The demo
            uses synthetic student records.
          </p>
          <div className="actions">
            <a className="primary" href={url}>
              Launch demo ↗
            </a>
            <a href="https://github.com/nathaniel-t-stoddard/rollcall">
              Source code ↗
            </a>
          </div>
        </div>
        <div className="routes">
          <div>
            <h4>One search, three backends</h4>
            <p>Explore how the school directory loads data.</p>
          </div>
          <div>
            <div className="switch">
              {paths.map(([label], i) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={i === current}
                  onClick={() => set(i)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p aria-live="polite">{paths[current][1]}</p>
            <a href={`${url}#sources`}>
              Try switching sources with the same search ↗
            </a>
          </div>
        </div>
      </article>
    </section>
  );
}
