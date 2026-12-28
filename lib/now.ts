/**
 * The time the page was built. Pages are static, so "9+ years" and the copyright year are
 * fixed when the site is deployed; a cached function is how a prerendered page may read the clock.
 */
import { cacheLife } from "next/cache";

export async function builtAt(): Promise<string> {
  "use cache";
  cacheLife("days");
  return new Date().toISOString();
}
