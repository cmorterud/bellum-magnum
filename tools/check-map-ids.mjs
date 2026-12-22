// Fails when shared code compares a battlefield's id instead of asking its
// traits (src/map-traits.ts). Battlefield files, the traits table and content
// tables (briefings, ground scatter, backdrops) may name battlefields; any
// other file must not. `ratchet` holds files still waiting on a refactor: they
// may not gain checks, and lower their number once they lose some.
// Run: npm run check:map-ids
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const ids = [
  "test-yard",
  "trenches",
  "night-raid",
  "village",
  "verdun",
  "training",
  "fort-vaux",
  "zeppelin",
  "spring-offensive",
  "gallipoli",
  "sawmill",
  "railhead",
  "flanders-sky",
];
const content = new Set([
  "src/map-traits.ts",
  "src/briefings.ts",
  "src/ground-scatter.ts",
  "src/backdrop.ts",
  "src/battlefield-info.ts",
  "src/sky-life.ts",
  "src/fronts-map.ts",
  "src/map-guide-page.ts",
  // The review bridge sets up per-battlefield review scenes (camera spots, staged fights).
  "src/app/review-hooks.ts",
  "src/app/combat-review.ts",
]);
// Files left for later refactor items, with how many checks they hold now.
// loadouts.ts: a URL shorthand that shares its name with a battlefield.
const ratchet = { "src/main.ts": 1, "src/map-editor-page.ts": 1, "src/loadouts.ts": 1 };

const quoted = `"(?:${ids.join("|")})"`;
const check = new RegExp(`(?:[!=]==\\s*${quoted})|(?:${quoted}\\s*[!=]==)|(?:case\\s+${quoted})`, "g");

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) yield path;
  }
}

let failed = false;
for (const path of files(join(root, "src"))) {
  const file = relative(root, path);
  if (content.has(file) || /-map\.ts$/.test(file)) continue;
  const lines = readFileSync(path, "utf8").split("\n");
  const hits = lines.flatMap((line, i) => (line.match(check) ?? []).map((m) => `${file}:${i + 1}: ${m}`));
  const allowed = ratchet[file] ?? 0;
  if (hits.length > allowed) {
    failed = true;
    console.error(`${file} compares battlefield ids ${hits.length} times (allowed ${allowed}). Add a trait to src/map-traits.ts instead:`);
    for (const hit of hits) console.error(`  ${hit}`);
  } else if (hits.length < allowed) {
    failed = true;
    console.error(
      `${file} now compares battlefield ids ${hits.length} times: lower its ratchet in tools/check-map-ids.mjs to ${hits.length}.`,
    );
  }
}
if (failed) process.exit(1);
console.log("No battlefield id checks in shared code.");
