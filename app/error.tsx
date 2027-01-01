"use client";
import Link from "next/link";
import { useEffect } from "react";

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
    <div className="study-404" role="alert">
      <p className="kicker">Something went wrong</p>
      <h1>This part of the page didn't load</h1>
      <p className="section-lead">
        Try again, or head back to the work. Nothing you did caused this.
      </p>
      <div className="hero-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => retry()}
        >
          Try again
        </button>
        <Link className="btn btn-secondary" href="/work">
          Go to the work
        </Link>
      </div>
    </div>
  );
}
