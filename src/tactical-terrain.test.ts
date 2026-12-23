import { test, expect } from "vitest";
import { tacticalRelief } from "./tactical-terrain";
import { testYard } from "./map";
import { trenchMap } from "./trench-map";
import { runtimeMap, deformExplosion, grenadeExplosionProfile } from "./destruction";
test("terrain overlay samples the battlefield and reflects excavation", () => {
  const map = runtimeMap(trenchMap),
    before = tacticalRelief(map, 80);
  const flat = tacticalRelief(testYard, 80);
  expect(new Set(before.pixels).size).toBeGreaterThan(new Set(flat.pixels).size);
  // Dug where the 3.2 m sample grid (Ypres is 256 m deep) catches the hole: a grenade's crater can fall between samples.
  deformExplosion(map, { x: 4, y: 3, z: 4 }, grenadeExplosionProfile, () => 1);
  expect(tacticalRelief(map, 80).pixels).not.toEqual(before.pixels);
});
