import { expect, test } from "vitest";
import { terrainGeometry, TerrainGeometryCache } from "./terrain-geometry";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { trenchMap } from "./ypres-map";
import { verdunMap } from "./verdun-map";
import { groundHeight, testYard } from "./map";
import { runtimeMap, artilleryExplosionProfile } from "./destruction";
import { Renderer } from "./rendering";
for (const map of [trenchMap, verdunMap])
  test(`${map.id} cached cells match cold geometry after overlapping blasts and revision gaps`, () => {
    const g = new Game(new WorldCollision(map), false, 10000, 12345, undefined, { map, ambientArtillery: false });
    const cache = new TerrainGeometryCache(g.map, 4);
    for (const key of ["-1,-1", "0,0", "-3,-5"]) expect(cache.build(key)).toEqual(terrainGeometry(g.map, key));
    for (let i = 0; i < 5; i++) {
      const x = -2 + i,
        z = map.id === "verdun" ? -31 : -35;
      g.explode({ x, z, y: groundHeight(x, z, g.map) + 0.02 }, -1, null, { ...artilleryExplosionProfile, damage: 0 });
      for (const event of g.events)
        if (event.type === "destruction") {
          // Omit one notification to exercise safe cold fallback.
          if (i !== 2) cache.invalidate(event.change);
          for (const key of event.change.patches) expect(cache.build(key)).toEqual(terrainGeometry(g.map, key));
        }
      g.events = [];
    }
    expect((cache as any).patches.size).toBeLessThanOrEqual(4);
  });

test("same-map fresh starts discard the previous runtime geometry cache", () => {
  const map = runtimeMap(testYard),
    fresh = runtimeMap(testYard);
  const r = Object.assign(Object.create(Renderer.prototype), { map, terrainGeometryCache: new TerrainGeometryCache(map) });
  r.setMap(fresh);
  expect(r.map).toBe(fresh);
  expect(r.terrainGeometryCache).toBeUndefined();
});

test("a battlefield given up half way through being built is built again for the next battle", () => {
  const map = runtimeMap(testYard);
  const r = Object.assign(Object.create(Renderer.prototype), { map, halfBuilt: true });
  // Nothing of it is there to take away: that it tries says enough.
  expect(() => r.setMap(runtimeMap(testYard))).toThrow();
  r.halfBuilt = false;
  expect(() => r.setMap(runtimeMap(testYard))).not.toThrow();
});
