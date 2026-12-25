// Replays the recorded procure-to-pay API traffic (fixtures/parity.json.gz) through the browser port
// of the API and fails on any difference. Run by scripts/p2p.mjs before the demo is built:
//   node demos/p2p/parity.mjs <dir holding api.ts, core.ts and domain.ts>
// Times, audit hashes and tool timings of rows written during the replay differ by nature and are
// compared by shape only; everything else must match exactly. The seeded audit log's hash chain is
// also recomputed, which checks the SHA-256 and timestamp handling.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const here = new URL(".", import.meta.url).pathname;
const dir = process.argv[2];
const fixture = (f) => readFileSync(join(here, "fixtures", f));
const gz = (f) => JSON.parse(gunzipSync(fixture(f)).toString("utf8"));
const { P2pApi, HttpError } = await import(
  pathToFileURL(join(dir, "api.ts")).href
);
const { jsonbText } = await import(pathToFileURL(join(dir, "core.ts")).href);

const snapshot = gz("data/snapshot.json.gz");
const statics = JSON.parse(fixture("data/static.json").toString("utf8"));
const cases = gz("parity.json.gz");
const seeded = {
  audit: Math.max(...snapshot.audit_log.map((r) => r.id)),
  jobs: Math.max(...snapshot.jobs.map((r) => r.id)),
};

// Postgres's jsonb text for every seeded audit row without floats (JSON.parse loses "1.0")
let texts = 0;
for (const r of snapshot.audit_log) {
  if (/\d\.\d/.test(r.details.replace(/"(?:[^"\\]|\\.)*"/g, ""))) continue;
  const again = jsonbText(JSON.parse(r.details));
  if (again !== r.details) {
    console.error(
      `jsonb text differs for audit row ${r.id}:\n  ${r.details}\n  ${again}`,
    );
    process.exit(1);
  }
  texts++;
}

let clock = 0;
const api = new P2pApi(snapshot, statics, { now: () => clock });
clock = api.latest() + 1000;
const start = api.verify();
if (!start.intact || start.rows !== snapshot.audit_log.length) {
  console.error("the seeded hash chain does not verify:", start);
  process.exit(1);
}
const seededLatest = new Date(api.latest()).toISOString().slice(0, 19);

const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|\+00:00)$/;
function normalize(v, path = []) {
  if (Array.isArray(v)) return v.map((x, i) => normalize(x, [...path, i]));
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === "ms" || k === "accessToken") continue;
      out[k] = normalize(x, [...path, k]);
    }
    if (typeof out.hash === "string" && out.id > seeded.audit)
      out.hash = "<hash>";
    if ("locked_by" in out && out.id > seeded.jobs) out.locked_by = "<worker>";
    if (Array.isArray(out.cycleSeconds)) {
      out.cycleSeconds = out.cycleSeconds
        .map((c) => ({ ...c, p50: "<s>", p90: "<s>" }))
        .sort((a, b) => Number(a.straightThrough) - Number(b.straightThrough));
    }
    if (Array.isArray(out.exceptions) && out.exceptions[0]?.count !== undefined)
      out.exceptions = [...out.exceptions].sort(
        (a, b) => b.count - a.count || (a.code < b.code ? -1 : 1),
      );
    return out;
  }
  if (typeof v === "string" && TS.test(v) && v.slice(0, 19) > seededLatest)
    return "<now>";
  return v;
}

function diff(a, b, path, out) {
  if (out.length > 8) return;
  if (a === b) return;
  if (
    typeof a !== typeof b ||
    a === null ||
    b === null ||
    typeof a !== "object"
  ) {
    if (typeof a === "number" && typeof b === "number" && a === b) return;
    out.push(
      `${path.join(".")}: got ${JSON.stringify(a)?.slice(0, 200)} want ${JSON.stringify(b)?.slice(0, 200)}`,
    );
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    out.push(`${path.join(".")}: array vs object`);
    return;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (!(k in a)) out.push(`${[...path, k].join(".")}: missing`);
    else if (!(k in b))
      out.push(
        `${[...path, k].join(".")}: unexpected ${JSON.stringify(a[k])?.slice(0, 120)}`,
      );
    else diff(a[k], b[k], [...path, k], out);
  }
}

let failed = 0;
for (const [n, c] of cases.entries()) {
  clock += 1000;
  let status = 200;
  let response;
  try {
    response = api.request(
      c.persona ? `demo:${c.persona}` : null,
      c.method,
      c.path,
      c.body ?? null,
      c.key,
    );
  } catch (e) {
    if (!(e instanceof HttpError)) {
      console.error(`#${n} ${c.method} ${c.path} crashed:`, e);
      process.exit(1);
    }
    status = e.status;
    response = e.body;
  }
  const out = [];
  if (status !== c.status) out.push(`status ${status}, want ${c.status}`);
  diff(normalize(response), normalize(c.response), [], out);
  if (out.length) {
    failed++;
    if (failed <= 6)
      console.error(
        `#${n} ${c.persona} ${c.method} ${c.path}\n  ${out.join("\n  ")}`,
      );
  }
}
const end = api.verify();
console.log(
  `jsonb text matches on ${texts} seeded audit rows; hash chain intact (${end.rows} rows after the replay: ${end.intact})`,
);
if (failed || !end.intact) {
  console.error(`${failed} of ${cases.length} recorded responses differ`);
  process.exit(1);
}
console.log(`All ${cases.length} recorded responses match`);
