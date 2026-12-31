// What this browser's player has done towards each class choice
// (src/class-mastery.ts), and which he has picked. It has a key of its own
// beside the service record, so going back to an earlier release loses nothing.
import { masteryIds, masteryRules, readMasteries, type MasteryId } from "./class-mastery";
import { saveKeys, saveStore } from "./save-store";
import type { SoldierClass } from "./soldier-classes";

type Store = Pick<Storage, "getItem" | "setItem">;
export interface MasteryRecord {
  /** Deeds done, up to what each needs. */
  done: Partial<Record<MasteryId, number>>;
  picked: MasteryId[];
}

const enough = (done: MasteryRecord["done"], id: MasteryId) => (done[id] ?? 0) >= masteryRules[id].need;

function saved(store: Store) {
  let raw: unknown;
  try {
    raw = JSON.parse(store.getItem(saveKeys.mastery) ?? "");
  } catch {
    /* none yet, or unreadable */
  }
  const { done: kept, picked } = (raw && typeof raw === "object" ? raw : {}) as { done?: unknown; picked?: unknown };
  return { done: (kept && typeof kept === "object" ? kept : {}) as Record<string, unknown>, picked };
}

export function readMastery(store: Store = saveStore): MasteryRecord {
  const { done: counts, picked } = saved(store);
  const done: MasteryRecord["done"] = {};
  for (const id of masteryIds) {
    const n = counts[id];
    if (Number.isInteger(n) && (n as number) > 0) done[id] = Math.min(n as number, masteryRules[id].need);
  }
  return { done, picked: (readMasteries(picked) ?? []).filter((id) => enough(done, id)) };
}
/** Deeds towards a choice since taken out stay written down: an earlier release may still want them. */
function write(record: MasteryRecord, store: Store) {
  const { done } = saved(store);
  store.setItem(saveKeys.mastery, JSON.stringify({ ...record, done: { ...done, ...record.done } }));
}

export const deedsDone = (record: MasteryRecord, id: MasteryId) => record.done[id] ?? 0;
export const isEarned = (record: MasteryRecord, id: MasteryId) => enough(record.done, id);

/** Writes deeds in as they are done, so a battle left early keeps them. True when they earned the choice just now. */
export function addDeeds(id: MasteryId, count = 1, store: Store = saveStore): boolean {
  const record = readMastery(store);
  if (isEarned(record, id)) return false;
  record.done[id] = Math.min(masteryRules[id].need, deedsDone(record, id) + count);
  write(record, store);
  return isEarned(record, id);
}

/** Takes a choice for its class, or with none the class's standard kit. One not yet earned changes nothing. */
export function pickMastery(cls: SoldierClass, id: MasteryId | undefined, store: Store = saveStore): MasteryId[] {
  const record = readMastery(store);
  if (id && (masteryRules[id].soldierClass !== cls || !isEarned(record, id))) return record.picked;
  record.picked = record.picked.filter((other) => masteryRules[other].soldierClass !== cls);
  if (id) record.picked.push(id);
  write(record, store);
  return record.picked;
}
