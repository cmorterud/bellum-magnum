// The game moved from codymorterud.com/sector-control/ to bellummagnum.com.
// localStorage belongs to one origin, so the old address's forwarding page
// (tools/old-address.mjs carryHash) hands its sector-control-* entries over in
// the hash. This takes them once per browser: settings this origin lacks, and
// the service record folded into whatever was earned here since the move.
import { careerStorageKey, loadRecord, mergeRecords, saveRecord } from "./career";

type Store = Pick<Storage, "getItem" | "setItem">;
export const carriedKey = "sector-control-carried";

/** The entries in a `#carry=` hash, or undefined for any other hash. */
export function decodeCarry(hash: string): Record<string, string> | undefined {
  const m = /^#carry=([A-Za-z0-9_-]{1,80000})$/.exec(hash);
  if (!m) return undefined;
  try {
    const binary = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    const raw: unknown = JSON.parse(json);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) if (k.startsWith("sector-control-") && typeof v === "string") out[k] = v;
    return out;
  } catch {
    return undefined;
  }
}

/** Takes a carried hash into storage. Returns true when the hash was a carry (taken or not). */
export function takeCarry(hash: string, storage?: Store, now = new Date()): boolean {
  const carried = decodeCarry(hash);
  if (!carried || !storage) return carried !== undefined;
  try {
    if (storage.getItem(carriedKey)) return true;
    for (const [key, value] of Object.entries(carried)) {
      if (key === carriedKey || key === careerStorageKey) continue;
      if (storage.getItem(key) === null) storage.setItem(key, value);
    }
    if (carried[careerStorageKey]) {
      const old = loadRecord({ getItem: (k) => (k === careerStorageKey ? carried[careerStorageKey] : null), setItem: () => {} });
      const here = storage.getItem(careerStorageKey) === null ? undefined : loadRecord(storage);
      saveRecord(here ? mergeRecords(here, old) : old, storage);
    }
    storage.setItem(carriedKey, now.toISOString());
  } catch {
    /* Storage can be blocked. */
  }
  return true;
}

/** Runs before anything reads storage (first import of src/main.ts). */
export function takeCarryFromLocation() {
  let storage: Store | undefined;
  try {
    storage = localStorage;
  } catch {
    storage = undefined;
  }
  if (takeCarry(location.hash, storage)) history.replaceState(null, "", location.pathname + location.search);
}
