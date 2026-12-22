// Keeps source files small enough to read, and several people out of the same
// one: a new file may hold `limit` lines, and the files that were longer when
// this check came in (2026-12-22, with the split of src/main.ts) may not grow
// past their own number here. When a change needs more room, move a part of
// the file into a module of its own; raise a number only with a reason in the
// pull request. When a file shrinks well below its number, lower it.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const limit = 1000;
export const longer = {
  "src/battle-fx.ts": 3050,
  "src/rendering.ts": 2250,
  "src/app/review-hooks.ts": 1950,
  "src/tanks.ts": 1850,
  "src/battle-audio.ts": 1850,
  "worker/coop.ts": 1800,
  "src/map.ts": 1700,
  "src/render/battlefield.ts": 1700,
  "src/render/soldier-build.ts": 1500,
  "src/destruction.ts": 1450,
  "src/simulation.ts": 1450,
  "src/render/destruction.ts": 1300,
  "src/sidecar.ts": 1200,
  "src/render/soldier-pose.ts": 1150,
  "src/gun-synth.ts": 1150,
  "src/architecture-geometry.ts": 1100,
  "src/coop/protocol.ts": 1100,
  "src/artillery.ts": 1050,
  "src/house-kit.ts": 1050,
  "src/main.ts": 450,
};
// How far below its number a file may fall before the number has to follow.
const slack = 200;

/** What is wrong with these files' lengths, in words; empty when all is well. */
export function sizeProblems(sizes, own = longer, most = limit) {
  const problems = [];
  for (const [file, lines] of Object.entries(sizes)) {
    const allowed = own[file] ?? most;
    if (lines > allowed)
      problems.push(
        `${file} has ${lines} lines (allowed ${allowed}). Move a part of it into a module of its own, or raise its number in tools/check-file-size.mjs and say why in the pull request.`,
      );
    else if (file in own && lines < allowed - slack)
      problems.push(
        `${file} is down to ${lines} lines: lower its number in tools/check-file-size.mjs from ${allowed}, or remove it under ${most}.`,
      );
  }
  for (const file of Object.keys(own)) if (!(file in sizes)) problems.push(`${file} is gone: remove it from tools/check-file-size.mjs.`);
  return problems;
}

/** Lines of every hand-written source file; tests and battlefield data may be as long as they need. */
export function sourceSizes(root) {
  const sizes = {};
  for (const dir of ["src", "worker"])
    for (const entry of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.ts$/.test(entry.name) || /\.test\.ts$|\.d\.ts$|-map\.ts$/.test(entry.name)) continue;
      const file = join(entry.parentPath, entry.name)
        .slice(root.length + 1)
        .replaceAll("\\", "/");
      sizes[file] = readFileSync(join(entry.parentPath, entry.name), "utf8").split("\n").length - 1;
    }
  return sizes;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = sizeProblems(sourceSizes(fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "")));
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exit(1);
  console.log("No source file has outgrown its limit.");
}
