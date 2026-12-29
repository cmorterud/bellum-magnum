// Ypres at night: Ypres's old straight front after dark, where the raid Lights Out is
// played (src/missions/lights-out.ts). The rear is the day map's; its front has bent
// since (src/ypres-bend.ts). The German wire has no gaps.
// What changes is how far anyone can see (src/night.ts); the fight is the
// same size as by day, 50 a side across the full 160 m sector.
import type { MapDefinition } from "./map";
import { straightYpres } from "./trench-map";
import { closedWire, digRaid, raidPower } from "./missions/raid-ground";
import { lazyMap, mapWork } from "./lazy-map";

export const nightRaidMap: MapDefinition = lazyMap({ id: "night-raid", name: "Ypres at night" }, function* () {
  yield* mapWork(straightYpres);
  const ground = digRaid(straightYpres);
  yield "map";
  return {
    ...ground,
    power: raidPower(ground),
    id: "night-raid",
    name: "Ypres at night",
    night: { sight: 15 },
    wireBelts: closedWire(straightYpres.wireBelts!),
  };
});
