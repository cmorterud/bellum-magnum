/**
 * What an address asks to try (src/battle-trials.ts). Every link from the website into a battle, and from
 * one battle to the next, carries these on: a trial that Play drops is never seen.
 */
export const trialKeys = ["wideflags", "guncars", "flagjobs"] as const;
export type TrialKey = (typeof trialKeys)[number];
