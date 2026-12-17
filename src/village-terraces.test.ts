import { expect, it } from "vitest";
import { villageMap, villageOffensiveMap, villageTerraces as terraces } from "./village-map";
import { terraceRules } from "./village-terraces";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { artilleryExplosionProfile } from "./destruction";
import { architectureGeometry } from "./architecture-geometry";
const villageTerraces = terraces();

it("lines the cross streets with brick terraces, cheaply, clear of every flag", () => {
  expect(villageTerraces.length).toBeGreaterThanOrEqual(16);
  expect(villageTerraces.length).toBeLessThanOrEqual(terraceRules.houses);
  const boxes = villageMap.boxes.filter((b) => b.id?.startsWith("terrace-"));
  // A shell of a handful of boxes a house, not a kit house's two hundred.
  expect(boxes.length / villageTerraces.length).toBeLessThan(8);
  for (const flag of [...villageMap.sectors, ...villageOffensiveMap.sectors, ...villageMap.ctfLayout!.pickups])
    for (const h of villageTerraces)
      expect(Math.hypot(flag.x - h.x, flag.z - h.z), `${h.id} by ${flag.name}`).toBeGreaterThan(terraceRules.siteClearance);
  // Every house shows the street a front with a door.
  for (const h of villageTerraces) {
    const front = villageMap.boxes.find((b) => b.id === `${h.id}-front`)!;
    expect(front.architecture?.exterior).toBe(h.front);
    expect(front.architecture?.facade?.door).toBeDefined();
    const meshes = architectureGeometry(front, 0);
    expect(meshes.length).toBeLessThanOrEqual(5);
  }
});
it("shells a terrace front down to rubble", () => {
  const g = new Game(new WorldCollision(villageMap), false, 3600, 12345, undefined, {
    map: villageMap,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  const h = villageTerraces[0],
    front = g.map.boxes.find((b) => b.id === `${h.id}-front`)!;
  for (let i = 0; i < 4; i++)
    g.explode({ x: front.x + h.front * 1.5, y: 3, z: front.z }, -1, null, { ...artilleryExplosionProfile, damage: 0 });
  expect(g.map.destruction!.objects[front.id!].stage).toBe(2);
});
