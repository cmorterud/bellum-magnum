// The map guide's "Where bots die" layer: plays seeded all-bot matches on
// each battlefield and mode (tools/match-analytics.ts) and keeps only where
// soldiers fell, per 4 m cell, with the layout stamp the match was played on
// (src/map-guide-data.ts). The guide hides a heatmap whose stamp no longer
// matches the map.
//   node tools/map-guide-heat.mjs [map...] [--seeds 1-2] [--jobs N] [--out public/map-guide/heat] [--matches dir]
// --matches keeps the match files in dir and reuses any already there
// (npm run analytics writes the same files).
// A match takes from seconds (Railhead) to about ten minutes (the Spring
// Offensive attack) on one core.
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { mapGuideStamps } from "./map-guide-stamps.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const maps = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const [first, last = first] = option("seeds", "1").split("-").map(Number);
const seeds = Array.from({ length: last - first + 1 }, (_, i) => first + i);
const jobs = Number(option("jobs", Math.max(1, cpus().length - 1)));
const out = option("out", "public/map-guide/heat");

// Training has no battle to measure.
const fields = mapGuideStamps(maps).filter((f) => f.id !== "training");
const work = option("matches") ?? mkdtempSync(join(tmpdir(), "map-guide-heat-"));
mkdirSync(work, { recursive: true });
const bundle = join(mkdtempSync(join(tmpdir(), "map-guide-heat-")), "match-analytics.mjs");
execFileSync(
  "npx",
  ["esbuild", "tools/match-analytics.ts", "--bundle", "--platform=node", "--format=esm", `--outfile=${bundle}`, "--log-level=warning"],
  { stdio: "inherit" },
);

const queue = fields
  .flatMap((f) => f.modes.flatMap((m) => seeds.map((seed) => ({ map: f.id, mode: m.id, seed }))))
  .filter(({ map, mode, seed }) => !existsSync(join(work, `${map}.${mode}.${seed}.json`)));
const run = promisify(execFile);
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async () => {
    while (next < queue.length) {
      const { map, mode, seed } = queue[next++];
      const started = Date.now();
      await run("node", [bundle, map, mode, String(seed), "--out", work], { maxBuffer: 1 << 24 });
      console.log(`${map} ${mode} seed ${seed}: ${Math.round((Date.now() - started) / 1000)} s`);
    }
  }),
);

let commit = "";
try {
  commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
} catch {}
mkdirSync(out, { recursive: true });
for (const field of fields) {
  const modes = {};
  for (const mode of field.modes) {
    let grid,
      deaths,
      matches = 0,
      fallen = 0,
      seconds = 0;
    for (const seed of seeds) {
      const r = JSON.parse(readFileSync(join(work, `${field.id}.${mode.id}.${seed}.json`), "utf8"));
      grid = r.grid;
      const sum = r.heat.deaths.blue.map((n, i) => n + r.heat.deaths.red[i]);
      deaths = deaths ? deaths.map((n, i) => n + sum[i]) : sum;
      matches++;
      fallen += r.deaths.length;
      seconds += r.seconds;
    }
    modes[mode.id] = {
      layout: mode.layout,
      cell: grid.cell,
      x0: grid.x0,
      z0: grid.z0,
      cols: grid.cols,
      rows: grid.rows,
      deaths,
      matches,
      perMinute: Math.round((fallen / Math.max(1, seconds / 60)) * 10) / 10,
    };
  }
  writeFileSync(join(out, `${field.id}.json`), JSON.stringify({ map: field.id, commit, modes }) + "\n");
}
console.log(`Wrote ${fields.length} heatmaps to ${out}`);
