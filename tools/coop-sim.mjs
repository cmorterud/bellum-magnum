// Runs simulated online co-op matches (tools/coop-sim.ts), one map at a time
// so they never share the CPU, and writes <out>/<map>.json plus summary.md.
//   node tools/coop-sim.mjs [--maps a,b|all] [--seconds N] [--rtt 40,90,140,220] [--out dir]
//     [--30hz]  (the room steps by whole ticks, as COOP_TICK_RATE=30 has it)
//     [--cpu-prof]  (also writes a V8 CPU profile per map, for DevTools)
// Without --seconds each match is a full round, intro included, as players get.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { summaryTable } from "./coop-sim-report.mjs";

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const out = resolve(flag("out", "playtest-artifacts/coop-sim"));
const build = join(out, ".build");
mkdirSync(build, { recursive: true });
const bundle = (entry, file) =>
  execFileSync(
    "npx",
    [
      "esbuild",
      entry,
      "--bundle",
      "--platform=node",
      "--format=esm",
      "--target=node22",
      `--outfile=${join(build, file)}`,
      "--log-level=warning",
    ],
    { stdio: "inherit" },
  );
bundle("tools/coop-sim-side.ts", "side.mjs");
bundle("tools/coop-sim.ts", "driver.mjs");

const every = ["fort-vaux", "zeppelin", "trenches", "night-raid", "village", "verdun", "spring-offensive", "gallipoli", "railhead"];
const wanted = flag("maps", "all");
const maps = wanted === "all" ? every : wanted.split(",");
const pass = ["seconds", "rtt", "players", "fps", "seed", "tanks", "lead"].flatMap((name) => (flag(name) ? [`--${name}`, flag(name)] : []));
const results = [];
let failed = 0;
for (const map of maps) {
  const node = argv.includes("--cpu-prof") ? ["--cpu-prof", `--cpu-prof-dir=${out}`, `--cpu-prof-name=${map}.cpuprofile`] : [];
  try {
    execFileSync(
      "node",
      [
        ...node,
        "--max-old-space-size=6144",
        join(build, "driver.mjs"),
        "--side",
        pathToFileURL(join(build, "side.mjs")).href,
        "--map",
        map,
        "--out",
        out,
        ...pass,
        ...(argv.includes("--30hz") ? ["--30hz"] : []),
      ],
      { stdio: "inherit" },
    );
    results.push(JSON.parse(readFileSync(join(out, `${map}.json`), "utf8")));
  } catch (error) {
    failed++;
    console.error(`${map} failed: ${error.message}`);
  }
}
writeFileSync(join(out, "summary.md"), summaryTable(results));
console.log(`\n${summaryTable(results)}`);
if (failed) process.exit(1);
