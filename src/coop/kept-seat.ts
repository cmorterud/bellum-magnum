import { saveKeys, saveStore } from "../save-store";
import { reconnectMs } from "./protocol";

// A tab's seat token lives in its sessionStorage, which goes when the tab is
// closed. A tab closed by mistake leaves its seat here for as long as the room
// keeps it (reconnectMs), so opening the invite again takes it back.
type KeptSeat = { room: string; token: string; until: number };
type Store = Pick<typeof saveStore, "json" | "setJson" | "removeItem">;

export function keepSeat(room: string, token: string, now = Date.now(), store: Store = saveStore) {
  store.setJson(saveKeys.keptSeat, { room, token, until: now + reconnectMs } satisfies KeptSeat);
}

/** The seat this browser just left in the room, once: a second tab gets a seat of its own. */
export function takeKeptSeat(room: string, now = Date.now(), store: Store = saveStore): string | undefined {
  const kept = store.json<Partial<KeptSeat>>(saveKeys.keptSeat);
  if (!kept) return;
  store.removeItem(saveKeys.keptSeat);
  return kept.room === room && typeof kept.token === "string" && Number(kept.until) > now ? kept.token : undefined;
}
