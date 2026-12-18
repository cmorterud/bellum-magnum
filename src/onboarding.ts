// First-time players learn the game in the Training Grounds, not from a wall
// of text. Everyone lands on the briefing; until this browser finishes the
// guided course, the briefing calls out the Training Grounds link.
import type { ControlHint } from "./control-hints";
import { trialTimes } from "./training-trial";
import { saveKeys } from "./save-store";

type Store = Pick<Storage, "getItem" | "setItem">;
const doneKey = saveKeys.trainingDone;

export function trainingDone(storage?: Store) {
  try {
    return storage?.getItem(doneKey) === "1" || trialTimes(storage).length > 0;
  } catch {
    return false;
  }
}
export function markTrainingDone(storage?: Store) {
  try {
    storage?.setItem(doneKey, "1");
  } catch {
    /* Storage can be blocked. */
  }
}

/** The HUD controls strip. Trained players keep only what their kit or vehicle adds. */
export function shownHints(hints: readonly ControlHint[], trained: boolean, inTraining: boolean) {
  return trained && !inTraining ? hints.filter((h) => h.context) : [...hints];
}
