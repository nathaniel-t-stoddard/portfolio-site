import Link from "next/link";

export default function NotFound() {
  return (
    <div className="study-404">
      <h1 className="font-semibold text-3xl">That page isn't here</h1>
      <p className="mt-4 text-slate">
        The address may have a typo, or the page moved.{" "}
        <Link className="text-link" href="/work">
          Go to the work
        </Link>
        .
      </p>
    </div>
  );
}
