import { expect, it } from "vitest";
import { villageMap, villageOffensiveMap } from "./village-map";
import { backdropHeight, backdropScenery } from "./backdrop";
import { artilleryExplosionProfile, deformExplosion, runtimeMap } from "./destruction";
import { groundHeight } from "./map";
import { mapScenes } from "./maps/scenes";
import { skylineFoot, skylineMesh } from "./skylines";

const tall = (b: (typeof villageMap.boxes)[number]) => (b.baseY ?? 0) + b.h;
it("gives every objective a landmark that stands out", () => {
  for (const flag of [...villageOffensiveMap.sectors, ...villageMap.sectors]) {
    const near = villageMap.boxes.filter((b) => b.landmark && Math.hypot(b.x - flag.x, b.z - flag.z) < 30);
    expect(near.length, flag.name).toBeGreaterThan(0);
  }
  const height = (id: string) => tall(villageMap.boxes.find((b) => b.id === id)!);
  expect(height("village-pottery-chimney")).toBeGreaterThan(18);
  expect(height("village-church-tower")).toBeGreaterThan(15);
  expect(height("village-station-tower-spike")).toBeGreaterThan(17);
  expect(height("village-headframe-wheel")).toBeGreaterThan(height("village-winding-house") + 6);
  expect(villageMap.boxes.find((b) => b.id === "village-square-tricolour")?.architecture?.feature).toBe("tricolour");
});
it("stands every stacked piece on what holds it, over rolling ground", () => {
  const byId = new Map(villageMap.boxes.map((b) => [b.id, b]));
  const stacked = villageMap.boxes.filter((b) => b.landmark && b.supports && b.id!.startsWith("village-"));
  expect(stacked.length).toBeGreaterThan(20);
  for (const b of stacked) {
    const tops = b.supports!.map((id) => tall(byId.get(id)!));
    expect(Math.abs(Math.max(...tops) - b.baseY!), b.id).toBeLessThan(
      b.id === "village-headframe-wheel" ? 4 : b.architecture?.feature ? 9 : 0.05,
    );
  }
});
it("keeps every landmark whole when a shell lands far away, and the ironwork on its girders", () => {
  const map = runtimeMap(villageOffensiveMap);
  const shell = (x: number, z: number) => {
    deformExplosion(map, { x, y: groundHeight(x, z, map) + 0.1, z }, artilleryExplosionProfile, () => 1);
  };
  shell(-120, 0);
  for (const b of villageMap.boxes.filter((b) => b.landmark && b.supports && b.id!.startsWith("village-")))
    expect(map.destruction!.objects[b.id!].stage, b.id).toBe(0);
  // A battle's worth of shells on the railway bridge leaves no post hanging.
  for (let i = 0; i < 24; i++) shell(98 + (i % 6) * 3, -52 + Math.floor(i / 6) * 2.6);
  const up = (id: string) => map.destruction!.objects[id].stage < 2;
  for (const b of villageMap.boxes.filter((b) => b.id!.startsWith("village-rail-girder-")))
    if (up(b.id!)) expect(b.supports!.some(up), b.id).toBe(true);
});
it("swings the road bridge open clear of the other crossings", () => {
  const { crossings, width } = villageMap.canal!,
    swing = crossings.find((c) => c.swing)!,
    { pivot } = swing.swing!;
  // Open, it lies north along the bank from its pivot.
  const end = pivot.z - (width + 4);
  for (const c of crossings) if (c !== swing) expect(c.z + c.d / 2 < end - 1 || c.z - c.d / 2 > pivot.z, c.id).toBe(true);
});
it("puts Mons and its belfry on the western skyline, with no trenches in 1914", () => {
  const { boxes, lines } = backdropScenery(villageMap);
  expect(mapScenes.village!.skyline).toBe("mons");
  const heights = skylineMesh(villageMap, "mons").positions.filter((_, i) => i % 3 === 1);
  expect(Math.max(...heights) - skylineFoot(villageMap, "mons")).toBeGreaterThan(65);
  expect(boxes.every((b) => b.x < -villageMap.width / 2 || b.x > villageMap.width / 2 || Math.abs(b.z) > villageMap.depth / 2)).toBe(true);
  // Every house and chimney of the town stands on the ground.
  for (const b of boxes.filter((b) => b.x < 0 && b.h > 3 && !b.shape))
    expect(b.y, `${b.x},${b.z}`).toBeLessThan(backdropHeight(villageMap, b.x, b.z));
  expect(lines).toHaveLength(0);
});
