// The gun in the player's hands as he climbs: it goes down out of his view as
// he reaches for the edge and comes up again as he gets to his feet, where it
// used to vanish and pop back. Presentation only.
import type { Mantle } from "./sim-types";
import { smooth } from "./engine/vec";

export type Climb = Pick<Mantle, "startTick" | "endTick" | "vault">;

export const climbView = {
  /** Shares of the climb: the gun is out of view by, and starts up again from. */
  away: 0.2,
  back: { climb: 0.74, vault: 0.84 },
  /** It is up again this many ticks after the climb. */
  settle: 2,
};

const through = (m: Climb, tick: number) => (tick - m.startTick) / Math.max(1, m.endTick - m.startTick);
const backFrom = (m: Climb) => climbView.back[m.vault ? "vault" : "climb"];

/** Whether his empty hands are on the edge, and no gun is in view. */
export function handsOnEdge(m: Climb, tick: number) {
  const t = through(m, tick);
  return t >= climbView.away && t < backFrom(m);
}

/** How far down the gun is, 0 held as ever to 1 out of view. */
export function climbLower(m: Climb | undefined, tick: number) {
  if (!m) return 0;
  const t = through(m, tick);
  if (t < climbView.away) return smooth(t / climbView.away);
  const from = m.startTick + (m.endTick - m.startTick) * backFrom(m);
  return 1 - smooth((tick - from) / (m.endTick + climbView.settle - from));
}
