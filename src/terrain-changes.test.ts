import { expect, test } from "vitest";
import { artilleryExplosionProfile, deformExplosion, grenadeExplosionProfile, runtimeMap } from "./destruction";
import { patchRelief, tacticalRelief } from "./tactical-terrain";
import { nearTerrainChange, terrainChangesSince } from "./terrain-changes";
import { trenchMap } from "./trench-map";

test("each terrain revision logs the area it cut", () => {
  const map = runtimeMap(trenchMap),
    state = map.destruction!;
  const start = state.terrainRevision ?? state.revision;
  expect(terrainChangesSince(state, start)).toEqual([]);
  deformExplosion(map, { x: 10.3, y: 3, z: 20.7 }, grenadeExplosionProfile, () => 1);
  deformExplosion(map, { x: -30.6, y: 3, z: -5.2 }, artilleryExplosionProfile, () => 1);
  const now = state.terrainRevision ?? state.revision;
  expect(now).toBe(start + 2);
  const areas = terrainChangesSince(state, start)!;
  expect(areas).toHaveLength(2);
  expect(nearTerrainChange(areas, 10.3, 20.7, 0, 0)).toBe(true);
  expect(nearTerrainChange(areas, -30.6, -5.2, 0, 0)).toBe(true);
  expect(nearTerrainChange(areas, 60, 60, 6, 1)).toBe(false);
  expect(terrainChangesSince(state, start + 1)).toHaveLength(1);
  // A revision the log never saw cannot be accounted for.
  expect(terrainChangesSince(state, start - 5)).toBeUndefined();
});

test("patching the relief where the ground changed matches redrawing it all", () => {
  const map = runtimeMap(trenchMap),
    state = map.destruction!,
    raster = tacticalRelief(map, 256),
    since = state.terrainRevision ?? state.revision;
  deformExplosion(map, { x: 4.4, y: 3, z: -12.1 }, artilleryExplosionProfile, () => 1);
  deformExplosion(map, { x: -18.2, y: 3, z: 33.9 }, grenadeExplosionProfile, () => 1);
  const before = raster.pixels.slice();
  patchRelief(map, raster, terrainChangesSince(state, since)!);
  expect(raster.pixels).not.toEqual(before);
  expect(raster.pixels).toEqual(tacticalRelief(map, 256).pixels);
});
