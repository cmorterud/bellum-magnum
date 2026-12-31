// Runs the bot scorecard's matches in parallel (tools/bot-scorecard.ts), then
// sums them up (tools/bot-scorecard-report.mjs). Three kinds of seeded match:
// each difficulty against itself, each difficulty against the next one down
// with the sides taken both ways, and each scripted stand-in player among
// bots of each difficulty. Each match writes one JSON file into --out, and a
// file already there is kept, so an interrupted run picks up where it stopped.
//   node tools/difficulty-ladder.mjs [--maps a,b] [--modes default,domination,ctf] [--seeds 1-6]
//     [--standin-seeds 1-2] [--size N] [--seconds 2400] [--standin-seconds 300] [--jobs N]
//     [--out playtest-artifacts/bot-scorecard] [--all-pairs] [--no-ladder] [--no-standins] [--no-report]
// A match needs its whole length: Mons takes up to 24 minutes, and one cut short has no winner.
// Defaults: Spring Offensive, Ypres and Gallipoli in their own mode.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";

const flag = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const has = (name) => process.argv.includes(`--${name}`);
const range = (text) => {
  const [lo, hi = lo] = text.split("-").map(Number);
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
};
const out = flag("out", "playtest-artifacts/bot-scorecard");
const maps = flag("maps", "spring-offensive,trenches,gallipoli").split(",");
const wanted = flag("modes", "default").split(",");
const seeds = range(flag("seeds", "1-6"));
const standInSeeds = range(flag("standin-seeds", "1-2"));
const size = flag("size");
const seconds = flag("seconds", "2400");
const standInSeconds = flag("standin-seconds", "300");
const jobs = Number(flag("jobs", Math.max(1, cpus().length - 1)));
mkdirSync(out, { recursive: true });

const bundle = join(out, ".bot-scorecard.mjs");
execFileSync(
  "npx",
  ["esbuild", "tools/bot-scorecard.ts", "--bundle", "--platform=node", "--format=esm", `--outfile=${bundle}`, "--log-level=warning"],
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

const levels = ["recruit", "regular", "veteran"];
const pairings = levels.map((l) => [l, l]);
for (let i = 0; i < levels.length; i++)
  for (let j = 0; j < i; j++) if (has("all-pairs") || i - j === 1) pairings.push([levels[i], levels[j]], [levels[j], levels[i]]);
const standIns = ["rusher", "camper", "flanker", "marksman"];

const queue = [];
const add = (file, args) => {
  if (!existsSync(join(out, file))) queue.push([...args, ...(size ? ["--size", size] : []), "--out", join(out, file)]);
};
const fields = [];
for (const map of maps) {
  if (!offered[map]) throw Error(`Unknown map ${map}; one of ${Object.keys(offered).join(", ")}`);
  for (const mode of offered[map]) if (wanted.includes(mode)) fields.push([map, mode]);
}
// Seed-major order, so a partial run already covers every map, mode and pairing.
if (!has("no-ladder"))
  for (const seed of seeds)
    for (const [map, mode] of fields)
      for (const [blue, red] of pairings)
        add(`ladder.${map}.${mode}.${blue}-${red}.${seed}.json`, [map, mode, seconds, String(seed), "--blue", blue, "--red", red]);
if (!has("no-standins"))
  for (const seed of standInSeeds)
    for (const [map, mode] of fields)
      for (const kind of standIns)
        for (const level of levels)
          add(`standin.${map}.${mode}.${kind}.${level}.${seed}.json`, [
            map,
            mode,
            standInSeconds,
            String(seed),
            "--blue",
            level,
            "--red",
            level,
            "--standin",
            kind,
          ]);

console.log(`${queue.length} matches, ${jobs} at a time -> ${out}`);
const started = Date.now();
let done = 0,
  failed = 0;
const worker = async () => {
  for (let job; (job = queue.shift()); ) {
    await new Promise((resolve) => {
      const child = spawn("node", [bundle, ...job], { stdio: ["ignore", "pipe", "inherit"] });
      let text = "";
      child.stdout.on("data", (d) => (text += d));
      child.on("close", (code) => {
        done++;
        if (code !== 0) failed++;
        const mins = ((Date.now() - started) / 60000).toFixed(1);
        console.log(`[${done} | ${mins} min] ${code === 0 ? text.trim() : `${job.join(" ")} failed (${code})`}`);
        resolve();
      });
    });
  }
};
await Promise.all(Array.from({ length: jobs }, worker));
if (!has("no-report")) execFileSync("node", ["tools/bot-scorecard-report.mjs", out], { stdio: "inherit" });
if (failed) process.exitCode = 1;
