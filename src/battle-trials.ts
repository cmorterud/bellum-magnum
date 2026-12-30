// What a solo battle tries that players do not have yet, laid out the same way
// on the page and in the worker that runs the battle.
import { withFlagJobs } from "./flag-jobs";
import type { MapDefinition } from "./map";

export interface BattleTrials {
  /** Jobs that take the flags of a lane (src/flag-jobs.ts). */
  flagJobs: boolean;
}
export const sameTrials = (a: BattleTrials | undefined, b: BattleTrials | undefined) => !!a?.flagJobs === !!b?.flagJobs;
export const withTrials = (map: MapDefinition, trials: BattleTrials | undefined): MapDefinition =>
  trials?.flagJobs ? withFlagJobs(map) : map;
