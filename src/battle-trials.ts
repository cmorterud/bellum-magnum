// What a solo battle tries that players do not have yet, laid out the same way
// on the page and in the worker that runs the battle.
export interface BattleTrials {
  /** A longer Ypres (src/wide-flags.ts): another field from the start, so the caller picks it. */
  wideFlags: boolean;
  /** A job for every flag of Spring Offensive, not the south lane's alone (src/maps/spring-offensive/flag-jobs.ts). */
  allJobs: boolean;
}
export const sameTrials = (a: BattleTrials | undefined, b: BattleTrials | undefined) =>
  !!a?.wideFlags === !!b?.wideFlags && !!a?.allJobs === !!b?.allJobs;
