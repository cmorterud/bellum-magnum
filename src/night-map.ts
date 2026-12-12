// Ypres at night: Ypres's ground after dark. The trenches, wire and flags
// are the same, so a soldier who knows the day map can find the way by memory.
// What changes is how far anyone can see (src/night.ts); the fight is the
// same size as by day, 50 a side across the full 160 m sector.
import type { MapDefinition } from "./map";
import { trenchMap } from "./trench-map";
import { lazyMap, mapWork } from "./lazy-map";

export const nightRaidMap: MapDefinition = lazyMap({ id: "night-raid", name: "Ypres at night" }, function* () {
  yield* mapWork(trenchMap);
  return {
  ...trenchMap,
  id: "night-raid",
  name: "Ypres at night",
  night: { sight: 15 },
  // Capture the flag by night plays the new brain too, now that a decision
  // shares one search floor (stall ticks fell from 8 in ten minutes to 0 or 1).
  modeBrain: { ctf: "hive" },
};
});
