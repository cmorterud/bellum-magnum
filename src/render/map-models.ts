// Models that only some battlefields use, fetched before one that has them is
// built (src/main.ts), so nobody else downloads them.
import type { MapDefinition } from "../map";
import { loadYardKit } from "./yard-kits";

type RideKit = typeof import("./ride-kit");
let rides: RideKit | undefined;

export async function loadMapModels(map: MapDefinition) {
  const wanted = !!map.motorcycles || !!map.slides;
  await Promise.all([loadYardKit(map), wanted && import("./ride-kit").then((kit) => (rides = kit))]);
}

/** The patrol car's, motorcycle's and timber slides' models. */
export function rideKit(): RideKit {
  if (!rides) throw Error("loadMapModels comes before the battlefield");
  return rides;
}
