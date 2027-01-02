"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Squares } from "@/components/Squares";

/** Shown if a page throws while rendering in the browser, instead of a blank screen. */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="first study-first lost" role="alert">
      <div className="who">
        <h1>This page didn’t load</h1>
        <p className="lead">
          Nothing you did caused it. Try again, or go back to the projects.
        </p>
        <p className="actions">
          <button type="button" className="btn" onClick={() => retry()}>
            Try again
          </button>
          <Link className="btn btn-line" href="/work">
            Go to the projects
          </Link>
        </p>
      </div>
      <div className="panel">
        <Squares
          bars={[{ n: 1, out: 1, big: "0 of 1", small: "pages loaded" }]}
          alt="One large hollow square."
        />
      </div>
    </div>
  );
}
