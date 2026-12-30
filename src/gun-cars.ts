// A machine-gun car a side on a big battlefield's attack: Sawmill Valley's
// patrol car (src/sidecar.ts), crewed by bots as src/bot-gun-car.ts says.
//
// On trial, and off for players until Cody has seen it (2026-12-30). A solo
// page with ?guncars=1 plays it; nothing in the game links there. No online
// room has it. To give it to everybody: set `gunCarsOffered`, have co-op's
// rooms lay it out too (src/coop/maps.ts) and raise coopProtocol.
import type { Vec } from "./engine/vec";
import type { MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import type { Team } from "./sim-types";
import { buildTrenchBanks } from "./trench-banks";

export const gunCarsOffered: boolean = false;

export interface GunCarPlan {
  /** Where each side's car stands, by the phase of the attack. */
  posts: Record<Team, (Vec & { yaw: number })[]>;
  /** Slopes dug for it where the ground is too steep. */
  slopes: NonNullable<MapDefinition["terrain"]>["ramps"];
}

/** Whether this battlefield, as laid out, has a place for gun cars: only on the attack. */
export const takesGunCars = (map: MapDefinition) => !!map.offensive && !map.mission && !map.hold && !!planOf(map);
const planOf = (map: MapDefinition) => map.offensive?.gunCars ?? mapTraits(map).gunCars;

/** The same battlefield with its gun cars; one that takes none as it is. */
export function withGunCars(map: MapDefinition): MapDefinition {
  if (!takesGunCars(map)) return map;
  const { posts, slopes } = planOf(map)!,
    out: MapDefinition = {
      ...map,
      motorcycles: (["blue", "red"] as const).map((team) => ({ team, ...posts[team][0], posts: posts[team] })),
    };
  if (map.terrain) {
    out.terrain = { ...map.terrain, ramps: [...map.terrain.ramps, ...slopes] };
    if (map.terrain.banks) out.terrain.banks = buildTrenchBanks(out);
  }
  return out;
}
