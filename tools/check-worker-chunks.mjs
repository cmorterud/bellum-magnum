// Fails when any built chunk imports a worker's own entry script.
//
// A worker's entry is the script it was started from. When Rollup hoists
// shared code into it, chunks the worker loads later import that script
// back; Chrome reuses the running copy, but Safari evaluates it a second time
// and the copy takes over the worker's onmessage. That froze every solo
// battle in Safari on 2026-12-19 (src/sim-worker/sim.worker.ts).
//
//   node tools/check-worker-chunks.mjs [dist]
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const assets = join(process.argv[2] ?? "dist", "assets");
const files = (await readdir(assets)).filter((f) => f.endsWith(".js"));
const workers = files.filter((f) => /\.worker-[\w-]+\.js$/.test(f));
const offenders = [];
for (const file of files) {
  const code = await readFile(join(assets, file), "utf8");
  for (const worker of workers)
    if (file !== worker && (code.includes(`"./${worker}"`) || code.includes(`'./${worker}'`))) offenders.push(`${file} imports ${worker}`);
}
if (offenders.length) {
  console.error(`::error::Chunks import a worker's entry script (Safari runs it twice):\n${offenders.join("\n")}`);
  process.exit(1);
}
console.log(`No chunk imports any of ${workers.length} worker entries (${workers.join(", ")}).`);
