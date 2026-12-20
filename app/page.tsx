import Link from "next/link";
import { Ledger } from "@/components/Ledger";
import { Rollcall } from "@/components/Rollcall";
import { Sculpture } from "@/components/Sculpture";
import { projects } from "@/lib/projects";
export const metadata = { alternates: { canonical: "/" } };
export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="intro">
          <small>Full-stack developer &amp; AI engineer</small>
          <h1>
            Nathaniel
            <br />
            Stoddard<span>.</span>
          </h1>
          <p>
            I design interfaces for complex work and build the APIs, data
            pipelines, and AI systems behind them.
          </p>
          <div className="actions">
            <a className="primary" href="#work">
              Explore work ↓
            </a>
            <Link href="/about">About me →</Link>
          </div>
        </div>
        <div className="art">
          <Sculpture />
        </div>
      </section>
      <Rollcall />
      <Ledger projects={projects} />
    </>
  );
}
