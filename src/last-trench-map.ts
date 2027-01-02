// Last Trench's ground (src/horde/): Ypres by night, its British front trench
// with a firing step all along it, and walls of sandbags across the rear. No
// gallery or sap runs out of it: the dead can't follow a man under a roof.
import { hordeGround } from "./horde/plan";
import { lazyMap } from "./lazy-map";
import type { MapDefinition } from "./map";
import { layYpres } from "./trench-map";
import { type YpresBend, ypresBend } from "./ypres-bend";
import { ypresRear } from "./ypres-layout";

// The firing step is higher than by day, so that a man sees the whole field over the edge.
const bend: YpresBend = {
  ...ypresBend,
  dugWays: () => ({ floors: [], platforms: [], ramps: [], routes: [], roofed: [] }),
  galleryRoofs: () => [],
  fronts: {
    ...ypresBend.fronts,
    blue: ypresBend.fronts.blue.map((s) => (s.length > 30 ? { x: s.x, z: s.z, length: s.length, posts: 24, step: 1.12 } : s)),
  },
  // Only the wire's far ends are open.
  gaps: { ...ypresBend.gaps, blue: ypresBend.gaps.blue.filter((z) => Math.abs(z) > 20) },
};

export const lastTrenchMap: MapDefinition = lazyMap({ id: "last-trench", name: "Last Trench" }, function* () {
  const { trenchMap } = yield* layYpres(bend, ypresRear);
  return { ...hordeGround(trenchMap), id: "last-trench", name: "Last Trench" };
});
