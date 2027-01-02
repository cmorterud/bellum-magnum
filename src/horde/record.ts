// The longest run of Last Trench in this browser, in ticks.
import { saveKeys, saveStore } from "../save-store";

export function longestRun(): number {
  const n = Number(saveStore.getItem(saveKeys.lastTrench));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Enters a run: the longest before it, and whether this beat it. */
export function enterRun(ticks: number): { before: number; record: boolean } {
  const before = longestRun(),
    record = ticks > before;
  if (record) saveStore.setItem(saveKeys.lastTrench, String(Math.round(ticks)));
  return { before, record };
}
