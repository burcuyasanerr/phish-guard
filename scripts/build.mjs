// Builds the loadable extension into dist/.
//
// The service worker is bundled with esbuild so it can import npm packages
// (Chrome cannot load modules from node_modules). Every other file is copied
// as-is, keeping the same paths, so manifest.json works unchanged.
//
// Usage:
//   npm run build   -> build once
//   npm run watch   -> rebuild whenever a file in src/ or manifest.json changes

import * as esbuild from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { watch } from "node:fs";

const OUT = "dist";
const WATCH = process.argv.includes("--watch");

const SERVICE_WORKER = "src/background/service-worker.js";
// Bundled into the service worker, so they are not copied on their own.
const BUNDLED_DIRS = ["src/lib"];

async function copyStatic() {
  await cp("manifest.json", `${OUT}/manifest.json`);
  await cp("src", `${OUT}/src`, {
    recursive: true,
    filter: (path) => {
      const p = path.replaceAll("\\", "/");
      if (p === SERVICE_WORKER) return false;
      return !BUNDLED_DIRS.some((dir) => p === dir || p.startsWith(dir + "/"));
    }
  });
}

const buildOptions = {
  entryPoints: [SERVICE_WORKER],
  outfile: `${OUT}/${SERVICE_WORKER}`,
  bundle: true,
  format: "esm",
  target: "chrome120",
  sourcemap: "inline",
  logLevel: "info"
};

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await copyStatic();

if (WATCH) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  let timer;
  const recopy = () => {
    clearTimeout(timer);
    timer = setTimeout(() => copyStatic().then(() => console.log("[build] static files copied")), 100);
  };
  watch("src", { recursive: true }, recopy);
  watch("manifest.json", recopy);
  console.log("[build] watching for changes, press Ctrl+C to stop");
} else {
  await esbuild.build(buildOptions);
}
