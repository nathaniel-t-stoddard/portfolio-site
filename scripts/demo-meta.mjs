// Adds sharing and search tags to a demo's static HTML: a title that names the portfolio, the
// case study's social card as the preview image, a canonical link and the site icon. The demo's
// own <title> stays as it is (it is the app's product name). Deep demo pages are kept out of
// search results; the demo's front page is indexable. Safe to run again: it replaces its own block.
//
//   node scripts/demo-meta.mjs            stamps every demo in public/
//   import { stampDemo } from "./demo-meta.mjs"; stampDemo("fleet-readiness")
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const site = "https://nathaniel-stoddard.com";
const owner = "Nathaniel Stoddard";

/** Demo folder under public/ → its case study's slug in lib/work.ts. */
export const demos = {
  "fleet-readiness": "foundry-fleet-readiness",
  "secure-rag": "secure-rag-platform",
  "aml-investigations": "foundry-aml-investigations",
  "procure-to-pay": "agentic-procure-to-pay",
  "predictive-maintenance": "mlops-predictive-maintenance",
};

const root = resolve(fileURLToPath(import.meta.url), "../..");

/** The name and demo note for a slug, read from the registry so the wording never drifts. */
function entry(slug) {
  const src = readFileSync(join(root, "lib/work.ts"), "utf8");
  const at = src.indexOf(`slug: "${slug}"`);
  if (at < 0) throw new Error(`${slug} is not in lib/work.ts`);
  const block = src.slice(at, src.indexOf("caseStudy:", at));
  const field = (name) =>
    block.match(new RegExp(`${name}:\\s*\\n?\\s*"([^"]+)"`))?.[1];
  const name = field("name");
  const demoType = field("demoType");
  if (!name || !demoType) throw new Error(`${slug}: name or demoType missing`);
  return { name, demoType };
}

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const START = "<!-- portfolio-meta -->";
const END = "<!-- /portfolio-meta -->";

export function stampDemo(dir) {
  const slug = demos[dir];
  if (!slug) throw new Error(`unknown demo ${dir}`);
  const { name, demoType } = entry(slug);
  const title = `${name}: live demo, ${owner}`;
  const description = `A working demo of ${name} from ${owner}'s portfolio. ${demoType}. The case study explains how it was built and what it measured.`;
  const image = `${site}/work/${slug}/opengraph-image`;
  const base = join(root, "public", dir);
  let count = 0;
  for (const file of readdirSync(base, { recursive: true })) {
    if (!file.endsWith(".html")) continue;
    const path = join(base, file);
    const route = file
      .replace(/\\/g, "/")
      .replace(/(^|\/)index\.html$/, "")
      .replace(/\.html$/, "");
    const url = `${site}/${dir}${route ? `/${route}` : ""}`;
    const front =
      route === "" || (dir === "predictive-maintenance" && route === "fleet");
    const tags = [
      `<link rel="canonical" href="${url}"/>`,
      `<link rel="icon" href="/icon.svg" type="image/svg+xml"/>`,
      `<link rel="apple-touch-icon" href="/apple-icon"/>`,
      front ? "" : `<meta name="robots" content="noindex, follow"/>`,
      `<meta property="og:type" content="website"/>`,
      `<meta property="og:site_name" content="${owner}"/>`,
      `<meta property="og:title" content="${esc(title)}"/>`,
      `<meta property="og:description" content="${esc(description)}"/>`,
      `<meta property="og:url" content="${url}"/>`,
      `<meta property="og:image" content="${image}"/>`,
      `<meta property="og:image:width" content="1200"/>`,
      `<meta property="og:image:height" content="630"/>`,
      `<meta property="og:image:alt" content="${esc(`${name} case study preview`)}"/>`,
      `<meta name="twitter:card" content="summary_large_image"/>`,
      `<meta name="twitter:title" content="${esc(title)}"/>`,
      `<meta name="twitter:description" content="${esc(description)}"/>`,
      `<meta name="twitter:image" content="${image}"/>`,
    ]
      .filter(Boolean)
      .join("");
    let html = readFileSync(path, "utf8");
    const s = html.indexOf(START);
    if (s >= 0)
      html = html.slice(0, s) + html.slice(html.indexOf(END) + END.length);
    if (!html.includes("</head>")) continue;
    html = html.replace("</head>", `${START}${tags}${END}</head>`);
    writeFileSync(path, html);
    count++;
  }
  return count;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const dir of Object.keys(demos))
    console.log(`${dir}: ${stampDemo(dir)} pages`);
