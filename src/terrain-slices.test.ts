import { expect, test } from "vitest";
import { terrainGeometry, TerrainGeometryCache } from "./terrain-geometry";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { verdunMap } from "./verdun-map";
import { groundHeight } from "./map";
import { artilleryExplosionProfile } from "./destruction";

test("a patch shaped a cell at a time matches one shaped at once, even when a blast lands part way", () => {
  const g = new Game(new WorldCollision(verdunMap), false, 10000, 12345, undefined, { map: verdunMap, ambientArtillery: false });
  const cache = new TerrainGeometryCache(g.map);
  const blast = (x: number, z: number) => {
    g.explode({ x, z, y: groundHeight(x, z, g.map) + 0.02 }, -1, null, { ...artilleryExplosionProfile, damage: 0 });
    let patches: string[] = [];
    for (const event of g.events)
      if (event.type === "destruction") {
        cache.invalidate(event.change);
        patches = event.change.patches;
      }
    g.events = [];
    return patches;
  };
  const [key] = blast(-2, -31);
  let frames = 1;
  while (!cache.prepare(key, () => true)) frames++;
  // One cell a call, and a last call that finds nothing left.
  expect(frames).toBeGreaterThan(4);
  expect(cache.build(key)).toEqual(terrainGeometry(g.map, key));

  expect(blast(-1.5, -31.5)).toContain(key);
  expect(cache.prepare(key, () => true)).toBe(false);
  expect(blast(-2.5, -30.5)).toContain(key);
  while (!cache.prepare(key, () => true));
  expect(cache.build(key)).toEqual(terrainGeometry(g.map, key));
  // Prepared, then hit before it was taken: the old shape is not handed out.
  blast(-2, -31.5);
  while (!cache.prepare(key, () => true));
  expect(blast(-1, -31)).toContain(key);
  expect(cache.build(key)).toEqual(terrainGeometry(g.map, key));
});
