import type { Metadata } from "next";
import Link from "next/link";
import { Squares } from "@/components/Squares";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

const places = [
  { name: "Home", what: "every result, counted out", href: "/" },
  { name: "Projects", what: "demos, code and pictures", href: "/work" },
  {
    name: "Fleet Readiness",
    what: "the longest case study",
    href: "/work/foundry-fleet-readiness",
  },
  {
    name: "Citi Bike forecast",
    what: "live, every five minutes",
    href: "/forecast",
  },
  { name: "Contact", what: "GitHub, LinkedIn or email", href: "/contact" },
];

export default function NotFound() {
  return (
    <section className="first study-first lost" aria-labelledby="title">
      <div className="who">
        <h1 id="title">This page is missing</h1>
        <p className="lead">
          The address may have a typo, or the page may have moved. Most people
          are looking for one of these.
        </p>
      </div>
      <div className="panel">
        <Squares
          bars={[
            { n: 404, out: 1, big: "404", small: "one of them is missing" },
          ]}
          alt="404 squares. One of them is hollow."
        />
      </div>
      <ul className="rows">
        {places.map((p) => (
          <li key={p.href}>
            <Link className="row" href={p.href}>
              <b>{p.name}</b>
              <span>{p.what}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
