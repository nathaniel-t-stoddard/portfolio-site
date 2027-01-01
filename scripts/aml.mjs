// Build the AML Investigations web app as a static demo at /aml-investigations, without modifying
// its checkout. Run pnpm install in that checkout's frontend, then:
//   node scripts/aml.mjs ../foundry-aml-investigations
// The app's one network function (api in lib/api.ts) is swapped for demos/aml/overlay/lib/demo.ts,
// which runs the platform's API in the browser (overlay/lib/emulator) over the data recorded by
// demos/aml/record.py. The port is checked against the recorded traffic before anything is built.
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
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const repo = resolve(process.argv[2] ?? "../foundry-aml-investigations");
const src = join(repo, "frontend");
const demo = resolve("demos/aml");
const out = resolve("public/aml-investigations");
const base = "/aml-investigations";
const work = mkdtempSync(join(tmpdir(), "aml-"));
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
// The narrative rules are the project's own TypeScript (shared with its Functions).
cpSync(
  join(repo, "foundry/functions-typescript/src/sar.ts"),
  join(work, "lib/emulator/sar.ts"),
);

execFileSync(
  process.execPath,
  [join(demo, "parity.mjs"), join(work, "lib/emulator")],
  { stdio: "inherit" },
);

// One file per object type, and transactions in shards by customer with an id index: the demo
// loads them when a request first reaches them.
const data = join(work, "public/demo");
mkdirSync(join(data, "objects/Transaction"), { recursive: true });
for (const f of ["spec.json", "static.json"])
  cpSync(join(demo, "fixtures/data", f), join(data, f));
const snapshot = JSON.parse(
  gunzipSync(
    readFileSync(join(demo, "fixtures/data/objects.json.gz")),
  ).toString("utf8"),
);
const { splitShards } = await import(
  pathToFileURL(join(work, "lib/emulator/emulator.ts")).href
);
const { index, shards } = splitShards(
  snapshot.Transaction,
  "entityId",
  "txnId",
);
writeFileSync(
  join(data, "objects/Transaction/index.json"),
  JSON.stringify(index),
);
shards.forEach((s, i) => {
  writeFileSync(join(data, `objects/Transaction/${i}.json`), JSON.stringify(s));
});
for (const [type, rows] of Object.entries(snapshot))
  if (type !== "Transaction")
    writeFileSync(join(data, `objects/${type}.json`), JSON.stringify(rows));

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
edit(
  "components/shell/AppShell.tsx",
  replace("        <TopBar />", "        <DemoBar />\n        <TopBar />"),
);
edit(
  "components/shell/AppShell.tsx",
  replace(
    'import { PersonaSwitcher } from "./PersonaSwitcher";',
    'import { DemoBar } from "./DemoBar";\nimport { PersonaSwitcher } from "./PersonaSwitcher";',
  ),
);
// Navigation without the client router (see DemoLink.tsx): the queue's selection lives in the URL,
// and the network graph opens a customer as a page load.
edit(
  "app/AlertQueue.tsx",
  replace(
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the app's source text, matched literally
    "router.replace(`${pathname}?${next.toString()}`, { scroll: false });",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the app's source text, matched literally
    'void router;\n    void pathname;\n    window.history.replaceState(null, "", `?${next.toString()}`);',
  ),
);
edit(
  "components/charts/NetworkGraph.tsx",
  replace(
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the app's source text, matched literally
    "router.push(`/entities/${n.id}`)",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the app's source text, matched literally
    '(void router, window.location.assign(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/entities/${encodeURIComponent(n.id)}`))',
  ),
);
// One page per dynamic route, built for the id "_" and served by the portfolio for every id.
for (const [dir, component] of [
  ["app/cases/[id]", "CaseWorkspace"],
  ["app/entities/[id]", "Entity360"],
]) {
  edit(`${dir}/${component}.tsx`, (s) =>
    replace(
      'import { useParams } from "next/navigation";',
      'import { useDemoId } from "@/components/shell/DemoRoute";',
    )(s).replace(
      "const { id } = useParams<{ id: string }>();",
      "const id = useDemoId();",
    ),
  );
  writeFileSync(
    join(work, dir, "page.tsx"),
    `import { CAPTURE, DemoRoute } from "@/components/shell/DemoRoute";
import { ${component} } from "./${component}";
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
        <${component} />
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
stampDemo("aml-investigations");
