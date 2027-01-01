// Build the procure-to-pay web app as a static demo at /procure-to-pay, without modifying its
// checkout. Run pnpm install in that checkout's frontend, then:
//   node scripts/p2p.mjs ../agentic-procure-to-pay
// The app's network functions (api and blobUrl in lib/api.ts) are swapped for
// demos/p2p/overlay/lib/demo.ts, which runs the API and its worker in the browser
// (overlay/lib/emulator) over the data recorded by demos/p2p/record.py. The port is checked against
// the recorded traffic before anything is built.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const repo = resolve(process.argv[2] ?? "../agentic-procure-to-pay");
const src = join(repo, "frontend");
const demo = resolve("demos/p2p");
const out = resolve("public/procure-to-pay");
const base = "/procure-to-pay";
const work = mkdtempSync(join(tmpdir(), "p2p-"));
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
execFileSync(
  process.execPath,
  [
    "--experimental-transform-types",
    "--no-warnings",
    join(demo, "parity.mjs"),
    join(work, "lib/emulator"),
  ],
  { stdio: "inherit" },
);

// The snapshot as plain JSON (the host compresses it), the evaluation report, and each document's
// PDF under its stored filename.
const data = join(work, "public/demo");
mkdirSync(join(data, "pdf"), { recursive: true });
const snapshot = JSON.parse(
  gunzipSync(
    readFileSync(join(demo, "fixtures/data/snapshot.json.gz")),
  ).toString("utf8"),
);
writeFileSync(join(data, "snapshot.json"), JSON.stringify(snapshot));
cpSync(join(demo, "fixtures/data/static.json"), join(data, "static.json"));
for (const d of snapshot.documents)
  cpSync(
    join(repo, "data/world/pdf", d.filename),
    join(data, "pdf", d.filename),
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
// api() and blobUrl() end lib/api.ts; the stand-ins keep their signatures and errors.
edit("lib/api.ts", (s) => {
  const i = s.indexOf("export async function api<T>(");
  const j = s.indexOf("/** One key per user intent");
  if (i < 0 || j < i)
    throw new Error("Missing: api() and blobUrl() in lib/api.ts");
  return `${s.slice(0, i)}import { demoDocument, demoRequest, HttpError } from "./demo";

void headersFor;
void API_URL;

export async function api<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const token = init.token === undefined ? currentToken : init.token;
  const method = init.method ?? (init.body === undefined && !init.form ? "GET" : "POST");
  try {
    return (await demoRequest(token, method, path, init.form ? null : init.body, init.idempotencyKey)) as T;
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    throw new ApiError(e.status, errorMessage(e.body, "Request failed"), e.body);
  }
}

export async function blobUrl(path: string, _signal?: AbortSignal): Promise<string> {
  try {
    return await demoDocument(path);
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    throw new ApiError(e.status, errorMessage(e.body, "Not found"), e.body);
  }
}

${s.slice(j)}`;
});
edit(
  "components/shell/AppShell.tsx",
  replace(
    "      </a>\n      <header",
    "      </a>\n      <DemoBar />\n      <header",
  ),
);
edit(
  "components/shell/AppShell.tsx",
  replace(
    'import { PersonaSwitcher } from "./PersonaSwitcher";',
    'import { DemoBar } from "./DemoBar";\nimport { PersonaSwitcher } from "./PersonaSwitcher";',
  ),
);
// The footer would sit on the first screen until data arrives, then jump below the fold (a layout
// shift); starting the page a screen tall keeps it below.
edit(
  "components/shell/AppShell.tsx",
  replace(
    '<main id="main" className="mx-auto w-full max-w-[1500px] flex-1 px-5 py-6">',
    '<main id="main" className="mx-auto min-h-screen w-full max-w-[1500px] flex-1 px-5 py-6">',
  ),
);
// The persona menu is empty until the personas load, then widens and rewraps the header on
// narrow screens; a fixed width keeps the header still.
edit(
  "components/shell/PersonaSwitcher.tsx",
  replace(
    'className="rounded-sm border border-rule bg-sheet px-2 py-1 font-semibold"',
    'className="w-64 max-w-full rounded-sm border border-rule bg-sheet px-2 py-1 font-semibold"',
  ),
);
// One page for every invoice, built for the id "_" and served by the portfolio for every id.
{
  const dir = join(work, "app/invoices/[id]");
  const page = readFileSync(join(dir, "page.tsx"), "utf8");
  writeFileSync(
    join(dir, "InvoicePage.tsx"),
    replace(
      'import { useParams } from "next/navigation";',
      'import { useDemoId } from "@/components/shell/DemoRoute";',
    )(page)
      .replace(
        "const { id } = useParams<{ id: string }>();",
        "const id = useDemoId();",
      )
      // The breadcrumb link differs from its text by colour alone (WCAG 1.4.1); underline it.
      .replace(
        'className="text-carbon underline-offset-2 hover:underline"',
        'className="text-carbon underline underline-offset-2"',
      ),
  );
  writeFileSync(
    join(dir, "page.tsx"),
    `import { CAPTURE, DemoRoute } from "@/components/shell/DemoRoute";
import InvoicePage from "./InvoicePage";
import { stampDemo } from "./demo-meta.mjs";

export const dynamicParams = false;
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page() {
  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant, runs before hydration */}
      <script dangerouslySetInnerHTML={{ __html: CAPTURE }} />
      <DemoRoute>
        <InvoicePage />
      </DemoRoute>
    </>
  );
}
`,
  );
}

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
console.log(`Built ${base}`);
stampDemo("procure-to-pay");
