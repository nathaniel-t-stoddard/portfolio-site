// Build the Secure RAG web app as a recorded, static demo at /secure-rag, without modifying
// its checkout. Run pnpm install in that checkout's frontend, then:
//   node scripts/secure-rag.mjs ../secure-rag-platform/frontend
// The app's two network functions (api and streamChat) are swapped for demos/secure-rag/
// overlay/lib/demo.ts, which answers from the responses in demos/secure-rag/fixtures
// (recorded by demos/secure-rag/record.py). Everything else is the app's own code.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const src = resolve(process.argv[2] ?? "../secure-rag-platform/frontend");
const demo = resolve("demos/secure-rag");
const out = resolve("public/secure-rag");
const base = "/secure-rag";
const work = mkdtempSync(join(tmpdir(), "secure-rag-"));
function commonRoot(a, b) {
  const x = a.split("/");
  const y = b.split("/");
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return x.slice(0, i).join("/") || "/";
}

cpSync(src, work, {
  recursive: true,
  filter: (p) => !/\/(node_modules|\.next|out)$/.test(p),
});
symlinkSync(join(src, "node_modules"), join(work, "node_modules"), "dir");
cpSync(join(demo, "overlay"), work, { recursive: true });
cpSync(join(demo, "fixtures"), join(work, "public/demo"), { recursive: true });

function edit(file, change) {
  const path = join(work, file);
  const before = readFileSync(path, "utf8");
  const after = change(before);
  if (after === before) throw new Error(`Overlay no longer applies to ${file}`);
  writeFileSync(path, after);
}
const cutFrom = (marker, tail) => (s) => {
  const i = s.indexOf(marker);
  if (i < 0) throw new Error(`Missing: ${marker}`);
  return `${s.slice(0, i)}${tail}\n`;
};
// Both functions are the last thing in their files.
edit(
  "lib/api.ts",
  cutFrom("export async function api<T>(", 'export { api } from "./demo";'),
);
edit(
  "lib/chat.ts",
  cutFrom(
    "export async function streamChat(",
    'export { streamChat } from "./demo";',
  ),
);
edit("components/shell/AppShell.tsx", (s) =>
  s
    .replace(
      'import { Banner } from "./Banner";',
      'import { Banner } from "./Banner";\nimport { DemoBar } from "./DemoBar";',
    )
    .replace(
      '<Banner persona={user} className="sticky top-0 z-40" />',
      '<Banner persona={user} className="sticky top-0 z-40" />\n      <DemoBar />',
    ),
);

// Plain links instead of next/link: see overlay/components/shell/DemoLink.tsx.
let linked = 0;
for (const dir of ["app", "components"]) {
  for (const f of readdirSync(join(work, dir), { recursive: true }).filter(
    (f) => f.endsWith(".tsx"),
  )) {
    const rel = join(dir, f);
    const text = readFileSync(join(work, rel), "utf8");
    if (!text.includes('from "next/link"')) continue;
    writeFileSync(
      join(work, rel),
      text.replace(
        'import Link from "next/link";',
        'import Link from "@/components/shell/DemoLink";',
      ),
    );
    linked++;
  }
}
if (linked === 0)
  throw new Error("No next/link imports found: the overlay no longer applies");

// Static export needs every id of the two detail pages up front: take them from the recordings.
const fixtures = join(demo, "fixtures");
const blob = (h) =>
  JSON.parse(readFileSync(join(fixtures, "blobs", `${h}.json`), "utf8"));
const ids = { documents: new Set(), traces: new Set() };
for (const f of readdirSync(fixtures).filter(
  (f) => f.endsWith(".json") && f !== "questions.json" && f !== "_.json",
)) {
  const index = JSON.parse(readFileSync(join(fixtures, f), "utf8"));
  for (const d of blob(index.documents[1]) ?? [])
    ids.documents.add(d.documentId);
  for (const t of blob(index.traces_limit_100[1]) ?? [])
    ids.traces.add(t.traceId);
}
writeFileSync(
  join(work, "demo-ids.json"),
  JSON.stringify({ documents: [...ids.documents], traces: [...ids.traces] }),
);
for (const [dir, list] of [
  ["app/documents/[id]", "documents"],
  ["app/activity/[id]", "traces"],
]) {
  renameSync(join(work, dir, "page.tsx"), join(work, dir, "View.tsx"));
  writeFileSync(
    join(work, dir, "page.tsx"),
    `import ids from "@/demo-ids.json";
import View from "./View";
import { stampDemo } from "./demo-meta.mjs";

export const dynamicParams = false;
export function generateStaticParams() {
  return ids.${list}.map((id) => ({ id }));
}
export default function Page() {
  return <View />;
}
`,
  );
}
const root = commonRoot(work, src);
writeFileSync(
  join(work, "next.config.ts"),
  `import type { NextConfig } from "next";
const config: NextConfig = {
  output: "export",
  basePath: "${base}",
  poweredByHeader: false,
  reactStrictMode: true,
  // node_modules is a link to the checkout's, so resolution must reach it.
  turbopack: { root: ${JSON.stringify(root)} },
};
export default config;
`,
);

execFileSync(join(work, "node_modules/.bin/next"), ["build"], {
  cwd: work,
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_BASE_PATH: base,
    NEXT_TELEMETRY_DISABLED: "1",
  },
});
if (existsSync(out)) rmSync(out, { recursive: true });
cpSync(join(work, "out"), out, { recursive: true });
rmSync(work, { recursive: true });
console.log(
  `Built ${base}: ${ids.documents.size} documents, ${ids.traces.size} traces`,
);
stampDemo("secure-rag");
