// Build the Fleet Readiness web app as a static demo at /fleet-readiness, without modifying its
// checkout. Run pnpm install in that checkout's frontend, then:
//   node scripts/fleet.mjs ../foundry-fleet-readiness
// The app's one network function (api in lib/api.ts) is swapped for demos/fleet/overlay/lib/demo.ts,
// which runs the platform's API in the browser (overlay/lib/emulator) over the data recorded by
// demos/fleet/record.py. The port is checked against the recorded traffic before anything is built.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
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
import { stampDemo } from "./demo-meta.mjs";

const repo = resolve(process.argv[2] ?? "../foundry-fleet-readiness");
const src = join(repo, "frontend");
const demo = resolve("demos/fleet");
const out = resolve("public/fleet-readiness");
const base = "/fleet-readiness";
const work = mkdtempSync(join(tmpdir(), "fleet-"));
function commonRoot(a, b) {
  const x = a.split("/");
  const y = b.split("/");
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return x.slice(0, i).join("/") || "/";
}

cpSync(src, work, {
  recursive: true,
  filter: (p) => !/\/(node_modules|\.next|out|e2e)$/.test(p),
});
symlinkSync(join(src, "node_modules"), join(work, "node_modules"), "dir");
cpSync(join(demo, "overlay"), work, { recursive: true });
// The emulator's status rules are the project's own TypeScript (shared with its Functions).
cpSync(
  join(repo, "foundry/functions-typescript/src/readiness.ts"),
  join(work, "lib/emulator/readiness.ts"),
);
// One file per object type: the demo loads a type when a request first reaches it.
mkdirSync(join(work, "public/demo/objects"), { recursive: true });
for (const f of ["spec.json", "static.json", "plans.json"])
  cpSync(join(demo, "fixtures/data", f), join(work, "public/demo", f));
const snapshot = JSON.parse(
  readFileSync(join(demo, "fixtures/data/objects.json"), "utf8"),
);
for (const [type, data] of Object.entries(snapshot))
  writeFileSync(
    join(work, "public/demo/objects", `${type}.json`),
    JSON.stringify(data),
  );
for (const f of ["highs.js", "highs.wasm"])
  cpSync(resolve("node_modules/highs/build", f), join(work, "public/demo", f));

execFileSync(
  process.execPath,
  [join(demo, "parity.mjs"), join(work, "lib/emulator")],
  { stdio: "inherit" },
);

function edit(file, change) {
  const path = join(work, file);
  const before = readFileSync(path, "utf8");
  const after = change(before);
  if (after === before) throw new Error(`Overlay no longer applies to ${file}`);
  writeFileSync(path, after);
}
const replace = (from, to) => (s) => {
  if (!s.includes(from)) throw new Error(`Missing: ${from}`);
  return s.replace(from, to);
};
// api() is the last thing in lib/api.ts; the stand-in keeps its signature and errors.
edit("lib/api.ts", (s) => {
  const i = s.indexOf("export async function api<T>(");
  if (i < 0) throw new Error("Missing: export async function api<T>(");
  return `${s.slice(0, i)}import { demoRequest, HttpError } from "./demo";

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  try {
    const method = init.method ?? (init.body === undefined ? "GET" : "POST");
    return (await demoRequest(currentToken, method, path, init.body)) as T;
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    const b = (e.body ?? {}) as { errorCode?: string; message?: string; detail?: string };
    throw new ApiError(e.status, b.errorCode ?? "HTTP_ERROR", b.message ?? b.detail ?? "Request failed", e.body);
  }
}
`;
});
edit("components/shell/AppShell.tsx", (s) =>
  replace(
    'import { NavRail } from "./NavRail";',
    'import { DemoBar } from "./DemoBar";\nimport { NavRail } from "./NavRail";',
  )(s).replace("<TopBar />", "<DemoBar />\n          <TopBar />"),
);
// Filters live in the URL; change it without the client router (see DemoLink.tsx).
edit(
  "app/assets/AssetsView.tsx",
  replace(
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the app's source text, matched literally
    "router.replace(`${pathname}?${next.toString()}`, { scroll: false });",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the app's source text, matched literally
    'void router;\n    void pathname;\n    window.history.replaceState(null, "", `?${next.toString()}`);',
  ),
);
// The copilot has no recorded answers yet, so don't promise them.
edit(
  "components/copilot/CopilotDrawer.tsx",
  replace(
    "This demo replays recorded model responses, so it costs nothing to run. Suggested questions have\n              recordings; run the stack locally with LLM_MODE=live to ask anything.",
    "This demo can only replay recorded model answers, and none are recorded yet, so questions get the\n              offline reply. Run the stack with LLM_MODE=live to ask anything.",
  ),
);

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

// Static export needs every asset page up front.
const assets = snapshot.Asset;
const idCol = assets.properties.indexOf("assetId");
writeFileSync(
  join(work, "demo-ids.json"),
  JSON.stringify(assets.rows.map((r) => r[idCol])),
);
const page = "app/assets/[id]";
renameSync(join(work, page, "page.tsx"), join(work, page, "AssetPage.tsx"));
writeFileSync(
  join(work, page, "page.tsx"),
  `import ids from "@/demo-ids.json";

export { default, generateMetadata } from "./AssetPage";
export const dynamicParams = false;
export function generateStaticParams() {
  return ids.map((id) => ({ id }));
}
`,
);

const tsconfig = JSON.parse(readFileSync(join(work, "tsconfig.json"), "utf8"));
tsconfig.compilerOptions.allowImportingTsExtensions = true;
writeFileSync(join(work, "tsconfig.json"), JSON.stringify(tsconfig, null, 2));
writeFileSync(
  join(work, "next.config.ts"),
  `import type { NextConfig } from "next";
const config: NextConfig = {
  output: "export",
  basePath: "${base}",
  poweredByHeader: false,
  reactStrictMode: true,
  // node_modules is a link to the checkout's, so resolution must reach it.
  turbopack: { root: ${JSON.stringify(commonRoot(work, src))} },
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
// RSC payloads are read only by Next's client router, which this build never uses (DemoLink.tsx).
for (const f of readdirSync(out, { recursive: true }))
  if (f.endsWith(".txt")) rmSync(join(out, f));
console.log(`Built ${base}: ${assets.rows.length} asset pages`);
stampDemo("fleet-readiness");
