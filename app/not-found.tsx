import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <div className="study-404">
      <p className="kicker">404</p>
      <h1>That page isn't here</h1>
      <p className="section-lead">
        The address may have a typo, or the page moved. These are the places
        most people are looking for:
      </p>
      <ul className="not-found-links">
        <li>
          <Link href="/">Home</Link>
        </li>
        <li>
          <Link href="/work">Selected work</Link>
        </li>
        <li>
          <Link href="/work/foundry-fleet-readiness">
            Fleet Readiness case study
          </Link>
        </li>
        <li>
          <Link href="/forecast">Live Citi Bike forecast</Link>
        </li>
        <li>
          <Link href="/contact">Contact</Link>
        </li>
      </ul>
    </div>
  );
}
