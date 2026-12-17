// Summarises co-op match profiles recorded on the live site:
//   npm run profile:net -- host.json.gz guest.json.gz
// Each player records their own side of a real match over the internet:
// open the invite link with &netprofile added (it records from the first
// snapshot and downloads at the final whistle), or press F9 in any co-op
// match to start and F9 again to save. The download is
// sector-control-coop-<host|guest>-<map>-<time>.json.gz (src/coop/net-profile.ts).
// This writes profiles/coop-<time>/summary.md and summary.json: frame rate,
// snapshot timing and size, jitter, round trip, snapshot handling cost, and
// the room's own tick rate and input backlog from the Worker, side by side.
//
// Options:
//   --compare <dir|summary.json>   before/after against an earlier summary
//   --out <dir>                    where to write (default profiles/coop-<time>)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { resolve, join, dirname } from "node:path";
import { summarizeProfile, markdown } from "./net-profile-summary.mjs";

const argv = process.argv.slice(2);
if (!argv.length || argv.includes("--help") || argv.includes("-h")) {
  console.log(
    (await readFile(new URL(import.meta.url), "utf8"))
      .split("\n")
      .filter((l) => l.startsWith("//"))
      .map((l) => l.slice(3))
      .join("\n"),
  );
  process.exit(argv.length ? 0 : 1);
}
const option = (name) => {
  const i = argv.indexOf(name);
  if (i < 0) return;
  const v = argv[i + 1];
  argv.splice(i, 2);
  if (!v) throw Error(`${name} needs a value`);
  return v;
};
const compare = option("--compare");
const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
const out = resolve(option("--out") ?? join(root, "profiles", `coop-${stamp}`));

async function load(path) {
  const raw = await readFile(path);
  const text = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw).toString("utf8") : raw.toString("utf8");
  return JSON.parse(text);
}
const files = await Promise.all(argv.map((p) => load(resolve(p))));
// Host first, then guest; the same role twice keeps the order given.
const results = files.map(summarizeProfile).sort((a, b) => a.seat - b.seat);
let before;
if (compare) {
  const p = resolve(compare);
  before = JSON.parse(await readFile(p.endsWith(".json") ? p : join(p, "summary.json"), "utf8"));
}
await mkdir(out, { recursive: true });
const report = markdown(results, before);
await writeFile(join(out, "summary.json"), JSON.stringify({ results }, null, 1));
await writeFile(join(out, "summary.md"), report);
console.log(report.split("\n## ")[0]);
for (const r of results) console.log(`${r.role}:\n${r.findings.map((f) => `  - ${f}`).join("\n")}`);
console.log(`\n[profile:net] report: ${join(out, "summary.md")}`);
