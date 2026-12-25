// Ypres at night: Ypres's ground after dark, where the raid Lights Out is
// played (src/missions/lights-out.ts). The trenches and flags are the same, so a
// soldier who knows the day map can find the way by memory; the German wire has no gaps.
// What changes is how far anyone can see (src/night.ts); the fight is the
// same size as by day, 50 a side across the full 160 m sector.
import type { MapDefinition } from "./map";
import { trenchMap } from "./trench-map";
import { closedWire } from "./missions/raid-ground";
import { lazyMap, mapWork } from "./lazy-map";

export const nightRaidMap: MapDefinition = lazyMap({ id: "night-raid", name: "Ypres at night" }, function* () {
  yield* mapWork(trenchMap);
  return {
    ...trenchMap,
    id: "night-raid",
    name: "Ypres at night",
    night: { sight: 15 },
    wireBelts: closedWire(trenchMap.wireBelts!),
  };
});
