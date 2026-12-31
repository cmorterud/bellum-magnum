// A machine-gun car a side on a big battlefield's attack: Sawmill Valley's
// patrol car (src/sidecar.ts), crewed by bots as src/bot-gun-car.ts says. Spring
// Offensive has them (Cody, 2026-12-30), and only on its attack: elsewhere bots
// know how to drive only in capture the flag.
import type { Vec } from "./engine/vec";
import type { MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import type { Team } from "./sim-types";

export interface GunCarPlan {
  /** Where each side's car stands, by the phase of the attack. */
  posts: Record<Team, (Vec & { yaw: number })[]>;
}

/** Whether this battlefield, as laid out, has gun cars: only on the attack. */
export const takesGunCars = (map: MapDefinition) => !!map.offensive && !map.mission && !map.hold && !!mapTraits(map).gunCars;

/** The same battlefield with its gun cars; one that takes none as it is. */
export function withGunCars(map: MapDefinition): MapDefinition {
  if (!takesGunCars(map)) return map;
  const { posts } = mapTraits(map).gunCars!;
  return { ...map, motorcycles: (["blue", "red"] as const).map((team) => ({ team, ...posts[team][0], posts: posts[team] })) };
}
