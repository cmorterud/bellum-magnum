// What a solo battle tries that players do not have yet, laid out the same way
// on the page and in the worker that runs the battle.
import { withFlagJobs } from "./flag-jobs";
import { withGunCars } from "./gun-cars";
import type { MapDefinition } from "./map";

export interface BattleTrials {
  /** A machine-gun car a side (src/gun-cars.ts). */
  gunCars: boolean;
  /** Flags farther apart (src/wide-flags.ts): another field from the start, so the caller picks it. */
  wideFlags: boolean;
  /** Jobs that take the flags of a lane (src/flag-jobs.ts). */
  flagJobs: boolean;
}
export const sameTrials = (a: BattleTrials | undefined, b: BattleTrials | undefined) =>
  !!a?.gunCars === !!b?.gunCars && !!a?.wideFlags === !!b?.wideFlags && !!a?.flagJobs === !!b?.flagJobs;
export function withTrials(map: MapDefinition, trials: BattleTrials | undefined): MapDefinition {
  const armed = trials?.gunCars ? withGunCars(map) : map;
  return trials?.flagJobs ? withFlagJobs(armed) : armed;
}
