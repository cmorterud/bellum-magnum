// What a solo battle tries that players do not have yet, laid out the same way
// on the page and in the worker that runs the battle.
import { withFlagJobs } from "./flag-jobs";
import type { MapDefinition } from "./map";

export interface BattleTrials {
  /** A longer Ypres (src/wide-flags.ts): another field from the start, so the caller picks it. */
  wideFlags: boolean;
  /** Jobs that take the flags of a lane (src/flag-jobs.ts). */
  flagJobs: boolean;
}
export const sameTrials = (a: BattleTrials | undefined, b: BattleTrials | undefined) =>
  !!a?.wideFlags === !!b?.wideFlags && !!a?.flagJobs === !!b?.flagJobs;
export const withTrials = (map: MapDefinition, trials: BattleTrials | undefined): MapDefinition =>
  trials?.flagJobs ? withFlagJobs(map) : map;
