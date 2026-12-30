import { test, expect } from "vitest";
import { cachedRelief, prepareRelief, tacticalRelief } from "./tactical-terrain";
import { groundHeight, testYard } from "./map";
import { finish } from "./engine/sliced-work";
import { gallipoliMap } from "./gallipoli-map";
import { trenchMap } from "./ypres-map";
import { artilleryExplosionProfile, runtimeMap, deformExplosion, grenadeExplosionProfile } from "./destruction";
test("terrain overlay samples the battlefield and reflects excavation", () => {
  const map = runtimeMap(trenchMap),
    before = tacticalRelief(map, 80);
  const flat = tacticalRelief(testYard, 80);
  expect(new Set(before.pixels).size).toBeGreaterThan(new Set(flat.pixels).size);
  // Dug in a dry field, on a point of the 4.2 m sample grid (Ypres is 336 m long): a crater can fall between samples.
  deformExplosion(map, { x: 111.3, y: groundHeight(111.3, 23.2, map), z: 23.2 }, grenadeExplosionProfile, () => 1);
  expect(tacticalRelief(map, 80).pixels).not.toEqual(before.pixels);
});

test.each([trenchMap, gallipoliMap])(
  "a battle on $id takes over the ground painted while loading, and keeps its craters to itself",
  (source) => {
    finish(prepareRelief(source));
    const shelled = runtimeMap(source),
      next = runtimeMap(source),
      fresh = tacticalRelief(next, 256).pixels;
    expect(cachedRelief(shelled, 256).pixels).toEqual(fresh);
    deformExplosion(shelled, { x: 4, y: 3, z: 4 }, artilleryExplosionProfile, () => 1);
    expect(cachedRelief(shelled, 256).pixels).toEqual(tacticalRelief(shelled, 256).pixels);
    expect(cachedRelief(next, 256).pixels).toEqual(fresh);
    // One whose first shell fell before its map was looked at.
    const late = runtimeMap(source);
    deformExplosion(late, { x: 4, y: 3, z: 4 }, artilleryExplosionProfile, () => 1);
    expect(cachedRelief(late, 256).pixels).toEqual(tacticalRelief(late, 256).pixels);
  },
);
