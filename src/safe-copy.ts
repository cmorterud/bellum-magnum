// A second copy of the player's progress, in a cookie that our own server sets
// (worker/safe-copy.ts). Safari deletes what a page itself stored after a week
// of browsing without a visit; as WebKit describes it, a cookie from the
// server stays. The server keeps nothing: it hands the copy back to the browser.
//
// It holds the service record, the class choices and the gun fittings, no settings. After the
// storage was emptied the copy is asked for first and nothing is sent until the
// answer is in, so a fresh record never takes the place of an old one.
import { loadRecord, mergeRecords, saveRecord, type ServiceRecord } from "./career";
import { masteryIds, readMasteries } from "./class-mastery";
import { readFittings, writeFittings, type FittingRecord } from "./fitting-record";
import { gunTypes, readGunPicks } from "./gun-fittings";
import { readMastery, type MasteryRecord } from "./mastery-record";
import { saveKeys, saveStore, type SaveStore } from "./save-store";
import { maxCopyBytes, safeCopyPath } from "./safe-copy-rules";

/** Told on the page when progress came back, so that what is on screen reads it again. */
export const progressBack = "progress-back";

type Store = Pick<SaveStore, "getItem" | "setItem" | "available">;
const alone = (key: string, value: unknown) => ({
  getItem: (k: string) => (k === key ? JSON.stringify(value ?? null) : null),
  setItem() {},
});

/** What is sent: with fewer of the last battles listed where it would not fit. */
export function copyOf(record: ServiceRecord, mastery: MasteryRecord, fittings: FittingRecord): string {
  for (let log = record.log; ; log = log.slice(0, -1)) {
    const text = JSON.stringify({ career: { ...record, log }, mastery, fittings });
    if (text.length <= maxCopyBytes || !log.length) return text;
  }
}

/** Folds a copy into what this browser holds. False when it is no other soldier's than the one here, or no copy at all. */
export function takeCopy(copy: unknown, store: Store): boolean {
  const { career, mastery, fittings } = (copy && typeof copy === "object" ? copy : {}) as {
    career?: { id?: unknown };
    mastery?: unknown;
    fittings?: unknown;
  };
  const here = loadRecord(store);
  if (!career || typeof career.id !== "string" || career.id === here.id) return false;
  const old = loadRecord(alone(saveKeys.career, career));
  saveRecord(here.battles || here.merit ? mergeRecords(here, old) : old, store);
  const mine = readMastery(store),
    theirs = readMastery(alone(saveKeys.mastery, mastery)),
    done: MasteryRecord["done"] = {};
  for (const id of masteryIds) {
    const n = Math.max(mine.done[id] ?? 0, theirs.done[id] ?? 0);
    if (n) done[id] = n;
  }
  // One for each class: what was picked here since wins.
  store.setItem(saveKeys.mastery, JSON.stringify({ done, picked: readMasteries([...new Set([...theirs.picked, ...mine.picked])]) }));
  const guns = readFittings(store),
    theirGuns = readFittings(alone(saveKeys.fittings, fittings)),
    kills: FittingRecord["kills"] = {};
  for (const type of gunTypes) {
    const n = Math.max(guns.kills[type] ?? 0, theirGuns.kills[type] ?? 0);
    if (n) kills[type] = n;
  }
  writeFittings({ kills, picked: readGunPicks([...theirGuns.picked, ...guns.picked]) }, store);
  return true;
}

const endpoint = () => {
  const server = import.meta.env.VITE_COOP_URL;
  // Only where the game and its server share an address does the cookie belong to the page the player sees.
  return server && new URL(server).origin === location.origin ? new URL(safeCopyPath, location.origin) : undefined;
};

/** At the start of a visit: asks for the copy once after the storage was emptied. True when progress came back. */
export async function bringBack(store: Store = saveStore, url = endpoint(), ask: typeof fetch = (...a) => fetch(...a)): Promise<boolean> {
  if (!url || !store.available || store.getItem(saveKeys.safeCopy)) return false;
  const reply = await ask(url);
  if (!reply.ok) return false;
  const back = reply.status === 200 && takeCopy(await reply.json(), store);
  store.setItem(saveKeys.safeCopy, "1");
  return back;
}

/** Sends the copy anew, which also starts its time over: at the start of a visit and after a battle. */
export async function keepCopy(store: Store = saveStore, url = endpoint(), send: typeof fetch = (...a) => fetch(...a)) {
  if (!url || !store.getItem(saveKeys.safeCopy)) return;
  const record = loadRecord(store),
    mastery = readMastery(store),
    fittings = readFittings(store);
  if (!record.battles && !record.merit && !Object.keys(mastery.done).length && !Object.keys(fittings.kills).length) return;
  await send(url, { method: "POST", body: copyOf(record, mastery, fittings), keepalive: true });
}

/** Once a visit. Whatever fails here, the game goes on with what the browser has. */
export async function startSafeCopy() {
  try {
    if (await bringBack()) dispatchEvent(new Event(progressBack));
    await keepCopy();
  } catch {
    /* offline, or no server: the next visit tries again */
  }
}
