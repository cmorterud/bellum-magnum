// Runs many seeded bot matches through tools/match-analytics.ts in parallel,
// then builds the report. Each match writes one JSON file into --out, and a
// file already there is kept, so an interrupted batch picks up where it left off.
//   node tools/match-analytics-batch.mjs [--maps a,b] [--modes default,domination,ctf] [--seeds 1-6]
//     [--size N] [--jobs N] [--out playtest-artifacts/match-analytics] [--no-report]
// Defaults: Spring Offensive, Ypres and Gallipoli, every mode each offers,
// seeds 1-4, one job per CPU core less one.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";

const flag = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const out = flag("out", "playtest-artifacts/match-analytics");
const maps = flag("maps", "spring-offensive,trenches,gallipoli").split(",");
const wanted = flag("modes", "default,domination,ctf").split(",");
const [lo, hi = lo] = flag("seeds", "1-4").split("-").map(Number);
const size = flag("size");
const jobs = Number(flag("jobs", Math.max(1, cpus().length - 1)));
mkdirSync(out, { recursive: true });

const bundle = join(out, ".match-analytics.mjs");
execFileSync(
  "npx",
  ["esbuild", "tools/match-analytics.ts", "--bundle", "--platform=node", "--format=esm", `--outfile=${bundle}`, "--log-level=warning"],
  { stdio: "inherit" },
);
// Which modes each map offers comes from the game itself.
const modesBundle = join(out, ".modes.mjs");
execFileSync("npx", ["esbuild", "--bundle", "--platform=node", "--format=esm", `--outfile=${modesBundle}`, "--log-level=warning"], {
  input: `import { battlefields } from "./src/battlefields";
import { battleModes } from "./src/battle-modes";
console.log(JSON.stringify(Object.fromEntries(battlefields.map((m) => [m.id, battleModes(m).map((b) => b.id)]))));`,
  stdio: ["pipe", "inherit", "inherit"],
});
const offered = JSON.parse(execFileSync("node", [modesBundle], { encoding: "utf8" }));

const queue = [];
// Seed-major order, so a partial batch already covers every map and mode.
for (let seed = lo; seed <= hi; seed++)
  for (const map of maps) {
    if (!offered[map]) throw Error(`Unknown map ${map}; one of ${Object.keys(offered).join(", ")}`);
    for (const mode of offered[map])
      if (wanted.includes(mode)) if (!existsSync(join(out, `${map}.${mode}.${seed}.json`))) queue.push([map, mode, String(seed)]);
  }
console.log(`${queue.length} matches, ${jobs} at a time -> ${out}`);
const started = Date.now();
let done = 0;
const worker = async () => {
  for (let job; (job = queue.shift()); ) {
    await new Promise((resolve) => {
      const child = spawn("node", [bundle, ...job, ...(size ? [size] : []), "--out", out], { stdio: ["ignore", "pipe", "inherit"] });
      let text = "";
      child.stdout.on("data", (d) => (text += d));
      child.on("close", (code) => {
        done++;
        const mins = ((Date.now() - started) / 60000).toFixed(1);
        console.log(`[${done} | ${mins} min] ${code === 0 ? text.trim() : `${job.join(" ")} failed (${code})`}`);
        resolve();
      });
    });
  }
};
await Promise.all(Array.from({ length: jobs }, worker));
if (!process.argv.includes("--no-report")) execFileSync("node", ["tools/match-report.mjs", out], { stdio: "inherit" });
