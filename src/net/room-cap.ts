// How many co-op rooms may run a round at once, in all and per address.
//
// A running room ticks 30 times a second and never hibernates, so each one
// spends Durable Object time for as long as its round lasts. Room names are
// made by the page, so one script could open room after room and use up the
// day's allowance, taking co-op down for everyone (security review,
// 2026-12-20): the limit per address is what stands in its way. The squad
// lobby keeps the list (worker/squad-lobby.ts); this file holds the rules,
// free of Cloudflare imports so the tests run them.

/**
 * Rooms running a round at once, across the whole game, unless COOP_MAX_ROOMS
 * says otherwise. Cody's decision (2026-12-29): Cloudflare's allowance and its
 * spending limits hold the cost down, not this number. It is only the most the
 * lobby's one list is meant to hold.
 */
export const defaultMaxRooms = 1000;
/** Rooms one address may lead at once: a few friends behind one router still fit. */
export const maxRoomsPerAddress = 2;
/** A running room renews its place this often... */
export const runRenewMs = 30_000;
/** ...and loses it after this long without a word (a room that crashed or was reset). */
export const runExpiryMs = 3 * 60_000;

export type RunRow = { room: string; runner: string; updated: number };
export type RunVerdict = "ok" | "full" | "address";

/** COOP_MAX_ROOMS as a whole number up to the default, else the default. */
export function maxRooms(setting: string | undefined): number {
  const n = Number(setting);
  return Number.isInteger(n) && n >= 1 && n <= defaultMaxRooms ? n : defaultMaxRooms;
}

/**
 * Whether `room`, led by `runner` (a code for the leading player's address),
 * may start a round, given the rooms running now. A room already running
 * always may (a rematch, a renewal).
 */
export function runVerdict(rows: readonly RunRow[], room: string, runner: string, now: number, limit = defaultMaxRooms): RunVerdict {
  const live = rows.filter((r) => now - r.updated < runExpiryMs && r.room !== room);
  if (rows.some((r) => r.room === room && now - r.updated < runExpiryMs)) return "ok";
  if (runner && live.filter((r) => r.runner === runner).length >= maxRoomsPerAddress) return "address";
  if (live.length >= limit) return "full";
  return "ok";
}

/** What the squad hears when its round can't start. */
export function runRefusal(verdict: Exclude<RunVerdict, "ok">): string {
  return verdict === "address"
    ? `Your connection already leads ${maxRoomsPerAddress} battles. Finish one before starting another.`
    : "The front is full: too many battles are running right now. Try again in a few minutes.";
}
