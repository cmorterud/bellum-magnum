import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { expect, it } from "vitest";

// What is fetched only when someone opens it: the Training Grounds
// (src/training-pack.ts), a mission's script (src/missions/scripts.ts) and the
// review hooks. One plain import of any of them from code a battle starts with
// puts it back in every player's download.
const later = [
  "training-pack.ts",
  "training.ts",
  "training-ui.ts",
  "training-debrief.ts",
  "basic-training.ts",
  "basic-beats.ts",
  "app/review-hooks.ts",
  "missions/all.ts",
  "missions/airship.ts",
  "missions/lights-out.ts",
  "missions/eye-in-the-sky.ts",
  "battle-modes.ts",
];

/** Every module under src/ that `start` loads at once, with the one that first asked for it. */
function loadedAtOnce(start: string) {
  const askedBy = new Map([[join("src", start), ""]]);
  for (const file of askedBy.keys()) {
    const code = readFileSync(file, "utf8");
    for (const [, , from] of code.matchAll(/^(?:import|export)(?! type\b)\s*([^;"']*?from\s*)?["'](\.[^"']+)["']/gm)) {
      const path = join(dirname(file), `${from}.ts`);
      if (existsSync(path) && !askedBy.has(path)) askedBy.set(path, file);
    }
  }
  return askedBy;
}

it.each(["main.ts", "sim-worker/worker-main.ts", "coop/room.ts"])("%s starts without what is fetched later", (start) => {
  const loaded = loadedAtOnce(start);
  expect(loaded.size).toBeGreaterThan(50);
  expect(later.filter((file) => !existsSync(join("src", file)))).toEqual([]);
  expect(
    later
      .map((file) => join("src", file))
      .filter((file) => loaded.has(file))
      .map((file) => `${relative("src", file)} from ${loaded.get(file)}`),
  ).toEqual([]);
});
