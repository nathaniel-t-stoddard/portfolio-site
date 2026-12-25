// Replays the recorded AML API traffic (fixtures/parity.json.gz) through the browser port of the
// API and fails on any difference. Run by scripts/aml.mjs before the demo is built:
//   node demos/aml/parity.mjs <dir holding emulator.ts and sar.ts>
// The port starts with no objects loaded and loads types and transaction shards as requests reach
// them, as the browser does, so the check covers which shards each request needs.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const here = new URL(".", import.meta.url).pathname;
const dir = process.argv[2];
const fixture = (f) => readFileSync(join(here, "fixtures", f));
const json = (f) => JSON.parse(fixture(f).toString("utf8"));
const gz = (f) => JSON.parse(gunzipSync(fixture(f)).toString("utf8"));
const { AmlApi, HttpError, MissingType, splitShards } = await import(
  pathToFileURL(join(dir, "emulator.ts")).href
);

const cases = gz("parity.json.gz");
const objects = gz("data/objects.json.gz");
const { index, shards } = splitShards(objects.Transaction, "entityId", "txnId");

// New ids end in uuid4 hex: hand the port the recorded ones, in order. Case ids carry the day.
const hexes = [];
for (const c of cases) {
  if (c.status !== 200 || !c.path.endsWith("/apply") || !c.response.edits)
    continue;
  for (const e of c.response.edits) {
    if (e.type === "addObject" && e.objectType === "Case")
      hexes.push(e.primaryKey.slice(-5).toLowerCase());
    const ref = e.type === "modifyObject" && e.after?.sarReference;
    if (ref)
      hexes.push(
        (Number(ref.split("-").at(-1)) - 100000).toString(16).padStart(8, "0"),
      );
  }
}
const newCase = cases.find((c) => c.response?.result?.createdCase)?.response
  .result.caseId;
const day = newCase?.match(/CASE-(\d{2})(\d{2})(\d{2})-/);
const today = day ? `20${day[1]}-${day[2]}-${day[3]}` : "2099-01-01";
// after the seed's own Actions, as in the browser (the case timeline orders by time)
const seedLog = json("data/static.json").seedLog;
let clock = Math.max(
  Date.parse(`${today}T00:00:00Z`),
  ...seedLog.map((r) => Date.parse(r.createdAt)),
);

const api = new AmlApi(json("data/spec.json"), {}, json("data/static.json"), {
  now: () => {
    clock += 1000;
    return new Date(clock);
  },
  hex: (n) => (hexes.shift() ?? "f".repeat(n)).padStart(n, "0").slice(-n),
});
const loads = { types: 0, shards: 0, index: 0 };
async function request(c) {
  for (;;) {
    try {
      return await api.request(
        c.persona,
        c.method,
        c.path,
        c.body ?? undefined,
      );
    } catch (e) {
      if (!(e instanceof MissingType)) throw e;
      if (e.shards === "index") {
        api.store.setShardIndex(e.type, index);
        loads.index++;
      } else if (e.shards) {
        for (const s of e.shards) api.store.addShard(e.type, s, shards[s]);
        loads.shards += e.shards.length;
      } else {
        api.store.addType(e.type, objects[e.type]);
        loads.types++;
      }
    }
  }
}

// Times the API stamped while recording ("now") differ by run: compare them as a token.
const stamped = (s) => /^\d{4}-\d{2}-\d{2}T/.test(s) && s.slice(0, 10) >= today;
function normalize(v) {
  if (Array.isArray(v)) {
    const out = v.map(normalize);
    // aggregate rows with equal counts come back in no particular order
    if (out.every((r) => r && typeof r === "object" && "group" in r))
      out.sort(
        (a, b) =>
          b.$count - a.$count ||
          JSON.stringify(a.group).localeCompare(JSON.stringify(b.group)),
      );
    return out;
  }
  if (v && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) {
      if (k === "id" && "actionType" in v) continue;
      out[k] = normalize(v[k]);
    }
    return out;
  }
  if (typeof v === "string" && stamped(v)) return "<now>";
  if (typeof v === "number") return Math.round(v * 1e9) / 1e9;
  return v;
}

function diff(a, b, path = "$") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const d = diff(a[k], b[k], `${path}.${k}`);
      if (d) return d;
    }
  }
  return `${path}: recorded ${JSON.stringify(a)?.slice(0, 200)} | port ${JSON.stringify(b)?.slice(0, 200)}`;
}

let failed = 0;
for (const [i, c] of cases.entries()) {
  let status = 200;
  let body;
  try {
    body = await request(c);
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    status = e.status;
    body = e.body;
  }
  const label = `#${i} ${c.persona} ${c.method} ${c.path} ${JSON.stringify(c.body ?? "").slice(0, 120)}`;
  let d = null;
  if (status !== c.status)
    d = `status recorded ${c.status} | port ${status}: ${JSON.stringify(body).slice(0, 200)}`;
  else d = diff(normalize(c.response), normalize(body));
  if (d) {
    failed++;
    if (failed <= 25) console.log(`✗ ${label}\n    ${d}`);
  }
}

console.log(
  `loaded ${loads.types} types, ${loads.shards} of ${shards.length} transaction shards, index ${loads.index}x`,
);
console.log(
  failed
    ? `${failed} of ${cases.length} cases differ`
    : `All ${cases.length} recorded responses match`,
);
process.exit(failed ? 1 : 0);
