// Replays the recorded Fleet API traffic (fixtures/parity.json.gz) through the browser port of the
// API and fails on any difference. Run by scripts/fleet.mjs before the demo is built:
//   node demos/fleet/parity.mjs <dir holding emulator.ts and readiness.ts>
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const here = new URL(".", import.meta.url).pathname;
const dir = process.argv[2];
const read = (f) => JSON.parse(readFileSync(join(here, "fixtures", f), "utf8"));
const { FleetApi, HttpError } = await import(
  pathToFileURL(join(dir, "emulator.ts")).href
);
const highs = await createRequire(import.meta.url)("highs")();

const cases = JSON.parse(
  gunzipSync(readFileSync(join(here, "fixtures/parity.json.gz"))).toString(
    "utf8",
  ),
);
// New ids end in uuid4 hex and start with the day: hand the port the recorded ones, in order.
const created = cases
  .filter(
    (c) => c.status === 200 && c.path.endsWith("/apply") && c.response.edits,
  )
  .flatMap((c) =>
    c.response.edits
      .filter((e) => e.type === "addObject")
      .map((e) => e.primaryKey),
  )
  .filter((id) => /^(PT-|WO-A)\d{6}-[0-9A-F]{6}$/.test(id));
const day = created[0]?.match(/(\d{2})(\d{2})(\d{2})-/);
const today = day ? `20${day[1]}-${day[2]}-${day[3]}` : "2099-01-01";
const hexes = created.map((id) => id.slice(-6).toLowerCase());
let clock = Date.parse(`${today}T12:00:00Z`);

const plans = read("data/plans.json");
const api = new FleetApi(
  read("data/spec.json"),
  read("data/objects.json"),
  read("data/static.json"),
  plans,
  {
    now: () => {
      clock += 1000;
      return new Date(clock);
    },
    hex6: () => hexes.shift() ?? "ffffff",
    solve: async (lp, options) => highs.solve(lp, options),
  },
);

// Times the API stamped while recording ("now", ETAs) differ by run: compare them as a token.
const stamped = (s) => /^\d{4}-\d{2}-\d{2}T/.test(s) && s.slice(0, 10) >= today;
function normalize(v, path = "") {
  if (Array.isArray(v)) {
    const out = v.map((x) => normalize(x, path));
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
      if (k === "solveMs" || (k === "id" && "actionType" in v)) continue;
      out[k] = normalize(v[k], `${path}.${k}`);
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
  return `${path}: recorded ${JSON.stringify(a)?.slice(0, 160)} | port ${JSON.stringify(b)?.slice(0, 160)}`;
}

let failed = 0;
const report = (label, d) => {
  failed++;
  if (failed <= 25) console.log(`✗ ${label}\n    ${d}`);
};
for (const [i, c] of cases.entries()) {
  let status = 200;
  let body;
  try {
    body = await api.request(c.persona, c.method, c.path, c.body ?? undefined);
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    status = e.status;
    body = e.body;
  }
  const label = `#${i} ${c.persona} ${c.method} ${c.path} ${JSON.stringify(c.body ?? "").slice(0, 120)}`;
  if (status !== c.status)
    report(
      label,
      `status recorded ${c.status} | port ${status}: ${JSON.stringify(body).slice(0, 200)}`,
    );
  else {
    const d = diff(normalize(c.response), normalize(body));
    if (d) report(label, d);
  }
}

// The solver itself, on the seeded data (the port otherwise serves these recorded plans).
const fresh = new FleetApi(
  read("data/spec.json"),
  read("data/objects.json"),
  read("data/static.json"),
  plans,
  {
    now: () => new Date(),
    hex6: () => "000000",
    solve: async (lp, options) => highs.solve(lp, options),
  },
);
for (const h of Object.keys(plans)) {
  const d = diff(
    normalize(plans[h]),
    normalize(await fresh.fnRecommend(Number(h), true)),
  );
  if (d) report(`recommendPartTransfers(${h}) solved in the browser`, d);
}

const total = cases.length + Object.keys(plans).length;
console.log(
  failed
    ? `${failed} of ${total} cases differ`
    : `All ${total} recorded responses match`,
);
process.exit(failed ? 1 : 0);
