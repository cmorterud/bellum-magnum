// Runs tools/kit-balance.ts over maps x modes x seeds in parallel and prints
// kills per life by kit. `npm run kit-balance -- --maps verdun,trenches --seeds 1-3`
import { execFileSync, spawn } from "node:child_process";
import { cpus } from "node:os";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const maps = arg("maps", "spring-offensive,trenches,verdun,gallipoli").split(",");
const modes = arg("modes", "default,domination").split(",");
const [s0, s1 = s0] = arg("seeds", "1-2").split("-").map(Number);
const minutes = arg("minutes", "6");
const size = arg("size", ""),
  pick = arg("pick", "");
const jobs = Number(arg("jobs", String(Math.max(1, cpus().length))));
const bundle = "/tmp/kit-balance.mjs";
execFileSync(
  "npx",
  ["esbuild", "tools/kit-balance.ts", "--bundle", "--platform=node", "--format=esm", `--outfile=${bundle}`, "--log-level=warning"],
  { stdio: "inherit" },
);

const queue = [];
for (const map of maps) for (const mode of modes) for (let s = s0; s <= s1; s++) queue.push([map, mode, String(s), minutes, size, pick]);
const results = [];
const run = () =>
  new Promise((done) => {
    const next = queue.shift();
    if (!next) return done();
    const child = spawn("node", [bundle, ...next], { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.on("close", () => {
      const line = out.trim().split("\n").pop();
      try {
        results.push(JSON.parse(line));
        process.stderr.write(`done ${next.join(" ")}\n`);
      } catch {
        process.stderr.write(`failed ${next.join(" ")}\n`);
      }
      run().then(done);
    });
  });
await Promise.all(Array.from({ length: jobs }, run));

const total = {};
for (const r of results)
  for (const [kit, t] of Object.entries(r.kits)) {
    const a = (total[kit] ??= { soldiers: 0, deaths: 0, kills: 0, killsPast40m: 0, ranges: [] });
    a.soldiers += t.soldiers;
    a.deaths += t.deaths;
    a.kills += t.kills;
    a.killsPast40m += t.killsPast40m;
    if (t.medianKillRange !== null) a.ranges.push(t.medianKillRange);
  }
console.log(`${results.length} matches`);
console.log("kit          soldiers  lives  kills  kills/life  kills>40m");
for (const [kit, a] of Object.entries(total).sort((x, y) => y[1].soldiers - x[1].soldiers)) {
  const lives = a.deaths + a.soldiers;
  console.log(
    `${kit.padEnd(12)} ${String(a.soldiers).padStart(8)} ${String(lives).padStart(6)} ${String(a.kills).padStart(6)} ${(a.kills / lives).toFixed(2).padStart(11)} ${String(a.killsPast40m).padStart(10)}`,
  );
}
if (arg("json")) console.log(JSON.stringify({ results, total }));
