import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (file) => readFile(file, "utf8");
const rules = JSON.parse(await read(".next/routes-manifest.json")).rewrites;
const routes = Object.values(rules).flat();
const api = routes.filter((x) => x.source === "/rollcall/api");
assert.equal(api.length, 1, "Rebuild without ROLLCALL_LOCAL");
assert.equal(api[0].destination, "https://rollcall-nts.vercel.app/api");
assert(
  routes.some(
    (x) => x.source === "/rollcall" && x.destination === "/rollcall/index.html",
  ),
);
const html = await read("public/rollcall/index.html");
const assets = [...html.matchAll(/(?:href|src)="(\/rollcall\/[^"]+)"/g)];
assert(assets.some(([, url]) => url.endsWith(".js")));
for (const [, url] of assets) await read(`public${url}`);
await read("public/rollcall/architecture.md");
console.log(
  "Verified portfolio routes, production gateway and RollCall entry assets.",
);
