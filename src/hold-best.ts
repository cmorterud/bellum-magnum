// Hold the Line's record to beat: the most waves this browser's player has
// beaten on each battlefield. The end of a run and the home page read it.
import { saveKeys, saveStore } from "./save-store";

type Store = Pick<Storage, "getItem" | "setItem">;

function read(store: Store): Record<string, number> {
  try {
    const value: unknown = JSON.parse(store.getItem(saveKeys.holdBest) ?? "");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((e): e is [string, number] => Number.isInteger(e[1]) && e[1] > 0));
  } catch {
    return {};
  }
}

/** The most waves beaten on this battlefield, or 0. */
export const holdBest = (map: string, store: Store = saveStore) => {
  const all = read(store);
  return Object.hasOwn(all, map) ? all[map] : 0;
};

/** Writes a finished run in, and says what stood before it. */
export function enterHoldRun(map: string, beaten: number, store: Store = saveStore): { before: number; record: boolean } {
  const before = holdBest(map, store),
    record = beaten > before;
  if (record) store.setItem(saveKeys.holdBest, JSON.stringify({ ...read(store), [map]: beaten }));
  return { before, record };
}
