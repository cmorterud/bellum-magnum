import { updateCrouch } from "../crouch";
import { supportHeight } from "../map";
import { keepClearOfTanks } from "../tanks";
import { advanceSoldierStride, fallStep, hopStep, type Command, type Game, type Soldier } from "../simulation";

/** What a walking step needs from the game; the client's copy and the room's both have it. */
export type Movement = Pick<Game, "tick" | "map" | "collision" | "rain" | "rainSince"> & Partial<Pick<Game, "tanks">>;

/**
 * Whether a soldier's next steps follow from its inputs alone. Riding in a
 * tank, down and crawling, tending a comrade, climbing or lunging, the
 * server's pose is drawn as it comes instead. A hop or a fall under way is
 * walked: its arc is the same sum on both sides (hopStep, fallStep), and
 * drawing the server's copy there pulled the soldier back a round trip each
 * time they dropped into a trench or crater.
 */
export const walkingFreely = (p: Soldier) =>
  p.hp > 0 && !p.mantle && !p.melee && p.mountedGun === undefined &&
  p.tank === undefined && !p.downed && !p.tending;

/**
 * One input's walking step, as the server's tick takes it: the stance first
 * (crouch and prone, src/crouch.ts), then the stride, then the ground under
 * it: a hop or fall under way flies on, a step off an edge starts a fall.
 * Returns false, and moves nothing, for an input that starts a climb, a hop
 * or a bayonet lunge, whose start only the server knows.
 */
export function walkStep(movement: Movement, p: Soldier, command: Command) {
  if (command.mantle || command.melee) return false;
  movement.tick++;
  updateCrouch({ tick: movement.tick, map: movement.map, collision: movement.collision, emit() {} } as unknown as Game, p, command);
  advanceSoldierStride(movement, p, command);
  if (movement.tanks) keepClearOfTanks(movement as Game, p);
  if (p.hop) { hopStep(movement, p); return true; }
  const ground = supportHeight(p.x, p.z, movement.map, p.y + 0.23, .45);
  if (!p.fall && p.y - ground > 0.23) p.fall = { startTick: movement.tick, velocity: 0 };
  if (p.fall) fallStep(movement, p);
  else p.y = ground;
  return true;
}
