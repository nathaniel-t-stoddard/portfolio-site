// Build a clean checkout of nathaniel-t-stoddard/rollcall without modifying it.
// Run npm ci in that checkout, then node scripts/rollcall.mjs ../rollcall
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.argv[2] ?? "../rollcall");
const requireRollcall = createRequire(resolve(root, "package.json"));
const { build } = await import(
  pathToFileURL(requireRollcall.resolve("vite")).href
);
await build({
  root,
  configFile: false,
  base: "/rollcall/",
  envFile: false,
  build: { outDir: resolve("public/rollcall"), emptyOutDir: true },
  plugins: [
    {
      name: "portfolio-paths",
      enforce: "pre",
      transform(code, id) {
        if (!/\/(main|Workspace|Views|SchoolExplorer|provider)\.tsx?$/.test(id))
          return;
        return code
          .replace(
            /"\/(api\?|brand\.svg|campus\.webp|architecture\.md)/g,
            '"/rollcall/$1',
          )
          .replace(
            '<a href="#" className="brand">',
            '<a href="/#work" className="brand" aria-label="Back to portfolio">←',
          )
          .replace(
            '<a className="brand" href="#">',
            '<a className="brand" href="/#work" aria-label="Back to portfolio">←',
          );
      },
    },
  ],
});
