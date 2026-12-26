// What the score needs to know of the battle (src/battle-music.ts), read off the game.
import type { Game } from "./simulation";

/** Seconds until the opening whistle, or 0 once the battle is on. */
export function whistleIn(g: Pick<Game, "standTo" | "tick" | "offensive">): number {
  const zero = g.offensive?.zeroHour;
  return Math.max(0, (Math.max(g.standTo, zero && !zero.whistled ? zero.at : 0) - g.tick) / 30);
}
