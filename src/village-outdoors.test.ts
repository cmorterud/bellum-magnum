import { expect, it } from "vitest";
import { villageMap } from "./village-map";
import { villageGardenProps, villageYardSurface } from "./village-outdoors";
import { groundHeight, testYard } from "./map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { idle } from "./command";
import { artilleryExplosionProfile } from "./destruction";
import { footSurface } from "./foot-surface";
import { groundField, groundSurfacePixels, villageRoad } from "./ground-surface";

const scene = () => new Game(new WorldCollision(villageMap), false, 6000, 1, undefined, { map: villageMap, ambientArtillery: false });

it("paves the town from wall to wall and cuts gravel yards and gardens out of it", () => {
  expect(villageYardSurface(testYard, 0, 0)).toEqual({ paving: 0, gravel: 0, garden: 0, path: 0 });
  const yards = villageMap.yards!;
  const street = { x: -10, z: 0 },
    gravel = yards.find((y) => y.surface === "gravel")!,
    garden = yards.find((y) => y.surface === "garden")!;
  expect(villageYardSurface(villageMap, street.x, street.z).paving).toBe(1);
  expect(villageRoad(villageMap, street.x, street.z)).toBe(1);
  expect(footSurface(street, villageMap)).toBe("concrete");
  expect(villageYardSurface(villageMap, gravel.x, gravel.z)).toMatchObject({ gravel: 1, paving: 0 });
  expect(groundField(villageMap, gravel.x, gravel.z).grass).toBe(0);
  expect(groundField(villageMap, garden.x, garden.z).garden).toBe(1);
  // No grass grows against a house front.
  for (const b of villageMap.buildings!.filter((b) => b.x < 80))
    for (const e of b.kit!.entrances) {
      const s = villageYardSurface(villageMap, e.x, e.z);
      expect(s.paving + s.gravel + s.garden, `${b.id} ${e.x},${e.z}`).toBeGreaterThan(0.8);
    }
  const g = scene(),
    before = groundSurfacePixels(g.map, 64),
    at = { ...street, y: groundHeight(street.x, street.z, g.map) + 0.02 };
  g.explode(at, -1, null, { ...artilleryExplosionProfile, damage: 0 });
  expect(footSurface(at, g.map)).toBe("mud");
  expect(groundSurfacePixels(g.map, 64)).toEqual(before); // fresh-earth shader mask owns the live cut
}, 20_000);

it("keeps small garden planting bounded and removes planting from fresh craters", () => {
  const g = scene(),
    plants = villageGardenProps(g.map);
  expect(plants.length).toBeGreaterThan(40);
  expect(plants.length).toBeLessThanOrEqual(150);
  expect(plants).toEqual(villageGardenProps(g.map));
  expect(villageGardenProps(testYard)).toEqual([]);
  for (const yard of villageMap.yards!.filter((y) => y.surface === "garden"))
    expect(plants.some((p) => Math.abs(p.x - yard.x) < yard.w / 2 && Math.abs(p.z - yard.z) < yard.d / 2)).toBe(true);
  const p = plants[0];
  g.explode({ ...p, y: p.y + 0.02 }, -1, null, { ...artilleryExplosionProfile, damage: 0, structuralDamage: 0 });
  expect(villageGardenProps(g.map).some((q) => q.x === p.x && q.z === p.z)).toBe(false);
});

it("walks actual soldiers from both deployments to all seven flags", () => {
  for (const team of ["blue", "red"] as const)
    for (const flag of villageMap.sectors) {
      const g = scene(),
        p = g.players[0],
        start = villageMap.spawn[team];
      Object.assign(p, { ...start, y: groundHeight(start.x, start.z, g.map), protectedUntil: Infinity });
      const path = pathfind(p, flag, g.map);
      expect(path.length).toBeGreaterThan(0);
      let i = 0;
      for (let tick = 0; tick < 3000 && i < path.length; tick++) {
        const next = path[i],
          dx = next.x - p.x,
          dz = next.z - p.z,
          d = Math.hypot(dx, dz);
        if (d < 0.45 && Math.abs(p.y - (next.y ?? groundHeight(next.x, next.z, g.map))) < 0.24) {
          i++;
          continue;
        }
        g.step({ ...idle(), x: dx / Math.max(1, d), z: dz / Math.max(1, d), sprint: true });
      }
      expect(i, `${team} to ${flag.id}`).toBe(path.length);
      expect(Math.hypot(p.x - flag.x, p.z - flag.z)).toBeLessThan(0.6);
      // A brisk walk: no long detours (the far flags lie 210 m from a spawn).
      expect(g.tick / 30).toBeLessThan(Math.hypot(flag.x - start.x, flag.z - start.z) / 4 + 12);
    }
}, 120000);
