// Build the predictive-maintenance web app as a static demo at /predictive-maintenance, without
// modifying its checkout. Run pnpm install in that checkout's frontend, then:
//   node scripts/mlops.mjs ../mlops-predictive-maintenance
// The app's network function (api in lib/api.ts) is swapped for demos/mlops/overlay/lib/demo.ts,
// which runs the API, both models, the telemetry feed and the drift monitor in the browser
// (overlay/lib/emulator) over the data recorded by demos/mlops/record.py. The port is checked
// against the recorded traffic before anything is built.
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

const repo = resolve(process.argv[2] ?? "../mlops-predictive-maintenance");
const src = join(repo, "frontend");
const demo = resolve("demos/mlops");
const out = resolve("public/predictive-maintenance");
const base = "/predictive-maintenance";
const work = mkdtempSync(join(tmpdir(), "pdm-"));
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

// The demo's data, split by when the app needs it (the host compresses each file):
//   snapshot.json  the tables but the readings, predictions in columns
//   cycles.json    the sensor readings in columns, fetched for an engine's page, drift checks and the feed
//   meta.json      the registry and both bundles' metadata (preprocessing, the drift reference)
//   lgbm.txt       the champion's trees, fetched for "why this estimate" and for scoring new cycles
//   cnn.bin        the challenger's weights as float32, fetched for scoring new cycles
//   stream.json    the telemetry the feed streams, fetched when it starts
//   static.json    the evaluation reports
const data = join(work, "public/demo");
mkdirSync(data, { recursive: true });
const gz = (f) =>
  JSON.parse(
    gunzipSync(readFileSync(join(demo, "fixtures/data", f))).toString("utf8"),
  );
const columns = (rows, keys) =>
  Object.fromEntries(keys.map((k) => [k, rows.map((r) => r[k])]));
const snapshot = gz("snapshot.json.gz");
const models = gz("models.json.gz");
writeFileSync(
  join(data, "cycles.json"),
  JSON.stringify(columns(snapshot.cycles, Object.keys(snapshot.cycles[0]))),
);
delete snapshot.cycles;
// Predictions are numbered in order and no response shows their kind, latency or creation time.
if (!snapshot.predictions.every((r, i) => r.id === i + 1))
  throw new Error("prediction ids are not 1..n");
snapshot.predictions = columns(snapshot.predictions, [
  "engine_id",
  "cycle",
  "alias",
  "model_version",
  "rul",
]);
writeFileSync(join(data, "snapshot.json"), JSON.stringify(snapshot));
// Prediction and TreeSHAP read the tree structure, leaf values and counts; drop the rest of the model text
// (gains, internal values and weights, training parameters).
const KEEP =
  /^(Tree=|num_leaves=|split_feature=|threshold=|decision_type=|left_child=|right_child=|leaf_value=|leaf_count=|internal_count=|end of trees)/;
writeFileSync(
  join(data, "lgbm.txt"),
  models.champion.model
    .split("\n")
    .filter((l) => KEEP.test(l))
    .join("\n"),
);
const tensors = [];
const parts = [];
let offset = 0;
for (const [name, w] of Object.entries(models.challenger.weights)) {
  tensors.push({ name, shape: w.shape, offset, length: w.values.length });
  parts.push(Buffer.from(Float32Array.from(w.values).buffer));
  offset += w.values.length;
}
writeFileSync(join(data, "cnn.bin"), Buffer.concat(parts));
const { reference: _unused, ...challengerMeta } = models.challenger.meta;
writeFileSync(
  join(data, "meta.json"),
  JSON.stringify({
    registry: models.registry,
    champion: { meta: models.champion.meta },
    challenger: { meta: challengerMeta, tensors },
  }),
);
writeFileSync(join(data, "stream.json"), JSON.stringify(gz("stream.json.gz")));
cpSync(join(demo, "fixtures/data/static.json"), join(data, "static.json"));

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
// api() ends lib/api.ts; the stand-in keeps its signature and errors.
edit("lib/api.ts", (s) => {
  const i = s.indexOf("export async function api<T>(");
  if (i < 0) throw new Error("Missing: api() in lib/api.ts");
  return `${s.slice(0, i)}import { demoRequest, HttpError } from "./demo";

void headersFor;
void API_URL;

export async function api<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const token = init.token === undefined ? currentToken : init.token;
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  try {
    return (await demoRequest(token, method, path, init.body ?? null)) as T;
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    throw new ApiError(e.status, errorMessage(e.body, "Request failed"), e.body);
  }
}
`;
});
edit(
  "components/shell/AppShell.tsx",
  replace(
    '<div className="flex min-w-0 flex-1 flex-col">\n        <main',
    '<div className="flex min-w-0 flex-1 flex-col">\n        <DemoBar />\n        <main',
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
    '<main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-8 py-7">',
    '<main id="main" className="mx-auto min-h-screen w-full max-w-[1400px] flex-1 px-8 py-7">',
  ),
);
// One page for every engine, built for the id "_" and served by the portfolio for every id.
{
  const dir = join(work, "app/engines/[id]");
  const page = readFileSync(join(dir, "page.tsx"), "utf8");
  writeFileSync(
    join(dir, "EnginePage.tsx"),
    replace(
      'import { useParams } from "next/navigation";',
      'import { useDemoId } from "@/components/shell/DemoRoute";',
    )(page).replace(
      "const { id } = useParams<{ id: string }>();",
      "const id = useDemoId();",
    ),
  );
  writeFileSync(
    join(dir, "page.tsx"),
    `import { CAPTURE, DemoRoute } from "@/components/shell/DemoRoute";
import EnginePage from "./EnginePage";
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
        <EnginePage />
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
  if (f.endsWith(".txt") && !f.startsWith("demo/")) rmSync(join(out, f));
console.log(`Built ${base}`);
stampDemo("predictive-maintenance");
