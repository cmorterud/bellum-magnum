import { rideStep } from "../cavalry/horse";
import { updateCrouch } from "../crouch";
import { updateDash } from "../dash";
import { supportHeight } from "../map";
import { armoured, ironCommand } from "../iron-rules";
import { rideRollingStock } from "../rolling-stock";
import { swimming } from "../swimming";
import { keepClearOfTanks } from "../tanks";
import type { Game } from "../simulation";
import { afoot, burdenedCommand, mantleStep, startClimb, startHop, canJump, fallStep, hopStep, advanceSoldierStride } from "../movement";
import type { Soldier } from "../sim-types";
import type { Command } from "../command";

/** What a walking step needs from the game; the client's copy and the room's both have it. */
export type Movement = Pick<Game, "tick" | "map" | "collision" | "rain" | "rainSince"> &
  Partial<Pick<Game, "tanks">> & {
    /** Ticks a step carries the clock: a whole one unless said. */
    dt?: number;
  };

/**
 * Whether a soldier's next steps follow from its inputs alone. Riding in a
 * tank or on a motorcycle, down and crawling, tending a comrade or lunging, the server's pose is
 * drawn as it comes instead. Jumps, climbs and falls are walked: each is the
 * same sum on both sides (canJump, startClimb, startHop, mantleStep, hopStep,
 * fallStep in src/movement.ts), and drawing the server's copy there held
 * the soldier back a round trip at every jump. A horse is ridden the same
 * way (rideStep in src/cavalry/horse.ts).
 */
export const walkingFreely = (p: Soldier) => (p.hp > 0 && !p.downed && !!p.horse) || afoot(p);

/**
 * One input's step, as the server's tick takes it: the stance first (crouch
 * and prone, src/crouch.ts), then a jump press starts a climb where a route
 * fits or else a hop; a climb goes on along its path; otherwise the stride,
 * then the ground under it: a hop flies on, a step off an edge starts a
 * fall. Returns false, and moves nothing, for an input that starts a bayonet
 * lunge, whose path only the server knows.
 */
export function walkStep(movement: Movement, p: Soldier, command: Command) {
  if (command.melee && !p.horse) return false;
  movement.tick += movement.dt ?? 1;
  if (p.horse) {
    rideStep(movement, p, command);
    return true;
  }
  rideRollingStock(movement.map, p, movement.tick - (movement.dt ?? 1), movement.tick);
  ironCommand(p, command);
  burdenedCommand(p, command);
  updateDash(movement, p, command);
  updateCrouch({ tick: movement.tick, map: movement.map, collision: movement.collision, emit() {} } as unknown as Game, p, command);
  // The server takes no jump in the canal (src/simulation.ts step).
  if (canJump(movement, p, command) && !swimming(movement.map, p) && !startClimb(movement, p, command) && !armoured(p))
    startHop(movement, p);
  if (p.mantle) {
    mantleStep(movement, p, command);
    return true;
  }
  advanceSoldierStride(movement, p, command);
  if (movement.tanks) keepClearOfTanks(movement as Game, p);
  if (p.hop) {
    hopStep(movement, p);
    return true;
  }
  const ground = supportHeight(p.x, p.z, movement.map, p.y + 0.23, 0.45);
  if (!p.fall && p.y - ground > 0.23) p.fall = { startTick: movement.tick, velocity: 0 };
  if (p.fall) fallStep(movement, p);
  else p.y = ground;
  return true;
}
