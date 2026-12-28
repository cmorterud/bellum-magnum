import type { Loadout } from "../src/loadouts";
import type { Seat } from "../src/coop/protocol";

// A lobby seat whose player dropped is kept for them a minute (Cody,
// 2026-12-27), long enough for a reload, a flat battery or a tab closed by
// mistake. The others see it as "reconnecting" only for the first seconds:
// after that it would look like a ghost of someone who came and left (Cody,
// 2026-12-13), so the place reads as open. And it is: a newcomer who finds no
// other place takes it.
export type HeldSeat = {
  token: string;
  seat: Seat;
  kit: Loadout;
  until: number;
  /** Until when the lobby shows it as reconnecting. */
  shown: number;
};
export const heldSeatMs = 60_000;
export const ghostSeatMs = 5_000;

/** moved: the leader took the squad to another battlefield, so this page is only loading and stays in the list. */
export const holdSeat = (token: string, seat: Seat, kit: Loadout, moved: boolean, now: number): HeldSeat => ({
  token,
  seat,
  kit,
  until: now + heldSeatMs,
  shown: now + (moved ? heldSeatMs : ghostSeatMs),
});
export const stillHeld = (held: readonly HeldSeat[], now: number) => held.filter((h) => h.until > now);
export const shownSeats = (held: readonly HeldSeat[], now: number) => held.filter((h) => h.shown > now && h.until > now);
/** When the lobby next has to look at its held seats again. */
export const nextHeldChange = (held: readonly HeldSeat[], now: number) =>
  Math.min(...held.flatMap((h) => [h.shown, h.until]).filter((at) => at > now));

/** The seat a newcomer takes: one nobody has or is coming back to, else one that is only being kept. */
export function seatBesideHeld(
  held: readonly HeldSeat[],
  taken: (seat: Seat) => boolean,
  free: (taken: (seat: Seat) => boolean) => Seat | undefined,
) {
  return free((seat) => taken(seat) || held.some((h) => h.seat === seat)) ?? free(taken);
}

/**
 * A smaller battlefield has fewer seats: whoever sat past the last of them gets
 * another on his side (src/coop/battle-seats.ts), and his page hears which as
 * it comes back.
 */
export function reseat<S extends { claim: { seat: Seat }; socket?: Pick<WebSocket, "serializeAttachment"> }>(
  sessions: (S | undefined)[],
  kits: (Loadout | null)[],
  moves: Iterable<readonly [Seat, Seat]>,
) {
  for (const [from, to] of moves) {
    const session = sessions[from]!;
    sessions[from] = undefined;
    sessions[to] = session;
    session.claim.seat = to;
    kits[to] = kits[from];
    kits[from] = null;
    session.socket?.serializeAttachment(session.claim);
  }
}
