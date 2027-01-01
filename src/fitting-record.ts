// How many kills this browser's player has with each type of gun, and what he
// has fitted to it (src/gun-fittings.ts). Kept under a key of its own, so that
// going back to an earlier release loses nothing.
import { fittingsFor, fittingRules, gunTypes, pickOf, readGunPicks, type FittingId, type GunPick, type GunType } from "./gun-fittings";
import { readMastery } from "./mastery-record";
import type { PlayerPick } from "./class-mastery";
import { saveKeys, saveStore } from "./save-store";

type Store = Pick<Storage, "getItem" | "setItem">;
export interface FittingRecord {
  /** Kills, up to what the last fitting of the type needs. */
  kills: Partial<Record<GunType, number>>;
  picked: GunPick[];
}

const most = (type: GunType) => Math.max(...fittingsFor(type).map(({ need }) => need));
export const killsWith = (record: FittingRecord, type: GunType) => record.kills[type] ?? 0;
export const isFitted = (record: FittingRecord, type: GunType, id: FittingId) => record.picked.includes(pickOf(type, id));
export const hasEarned = (record: FittingRecord, type: GunType, id: FittingId) =>
  killsWith(record, type) >= (fittingRules[type][id]?.need ?? Infinity);
/** The next one he works towards with this type of gun. */
export const nextFitting = (record: FittingRecord, type: GunType) => fittingsFor(type).find(({ need }) => killsWith(record, type) < need);

export function readFittings(store: Store = saveStore): FittingRecord {
  let raw: { kills?: Record<string, unknown>; picked?: unknown } | null = null;
  try {
    raw = JSON.parse(store.getItem(saveKeys.fittings) ?? "");
  } catch {
    /* none yet, or unreadable */
  }
  const record: FittingRecord = { kills: {}, picked: [] };
  for (const type of gunTypes) {
    const n = raw?.kills?.[type];
    if (Number.isInteger(n) && (n as number) > 0) record.kills[type] = Math.min(n as number, most(type));
  }
  record.picked = readGunPicks(Array.isArray(raw?.picked) ? raw.picked : []).filter((pick) => {
    const [type, id] = pick.split(":") as [GunType, FittingId];
    return hasEarned(record, type, id);
  });
  return record;
}
export const writeFittings = (record: FittingRecord, store: Store = saveStore) => store.setItem(saveKeys.fittings, JSON.stringify(record));

/** Writes a kill in as it happens, so a battle left early keeps it. Returns the fitting it earned, if it earned one. */
export function addKill(type: GunType, store: Store = saveStore): FittingId | undefined {
  const record = readFittings(store),
    next = nextFitting(record, type);
  if (!next) return undefined;
  record.kills[type] = killsWith(record, type) + 1;
  writeFittings(record, store);
  return hasEarned(record, type, next.id) ? next.id : undefined;
}

/** Fits one to a type of gun, or with none leaves it plain. One not yet earned changes nothing. */
export function pickFitting(type: GunType, id: FittingId | undefined, store: Store = saveStore) {
  const record = readFittings(store);
  if (id && !hasEarned(record, type, id)) return;
  record.picked = record.picked.filter((pick) => !pick.startsWith(`${type}:`));
  if (id) record.picked.push(pickOf(type, id));
  writeFittings(record, store);
}

/** All he has picked, for his classes and for his guns, as a battle is told of it. */
export const allPicks = (store: Store = saveStore): PlayerPick[] => [...readMastery(store).picked, ...readFittings(store).picked];
