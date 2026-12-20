import Link from "next/link";

export default function NotFound() {
  return (
    <div className="pt-24">
      <h1 className="font-semibold text-3xl">That page isn't here</h1>
      <p className="mt-4 text-slate">
        The address may have a typo, or the page moved.{" "}
        <Link href="/#work">Go to the work</Link>.
      </p>
    </div>
  );
}
