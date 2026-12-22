// Bots in Hold the Line (src/hold-line.ts). The attack comes on by its own
// lights at first, stalking and trading shots as any attack does; a man still
// short of the flag after a while stops that and makes straight for it, so a
// wave comes to a head instead of thinning out at the edge of the field.
import { crossOpenGround } from "./assault";
import { holdLeft, holdRules } from "./hold-line";
import { groundHeight } from "./map";
import { routesJoin } from "./navigation";
import { crossingTo } from "./over-the-top";
import type { Command } from "./command";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const holdMenRules = {
  // An attacker makes straight for the flag this long after he came up, or
  // at once when he is one of the last few.
  pressTicks: 28 * 30,
  // His own place inside the ring.
  ring: 4.5,
};
export type HoldPart = { goal: Vec; press: true; over: boolean };

/** Where this mode sends a bot, or undefined to leave him to his own judgement. */
export function holdPart(g: Game, p: Soldier): HoldPart | undefined {
  const h = g.hold,
    o = g.offensive;
  if (!h || !o || p.downed || p.tank !== undefined || p.mountedGun !== undefined || p.team !== o.attacker) return undefined;
  if (g.tick - (p.upAt ?? 0) < holdMenRules.pressTicks && holdLeft(g) > holdRules.stragglers) return undefined;
  const flag = g.sectors[o.phases[o.phase]?.[0]];
  if (!flag) return undefined;
  const a = p.teamIndex * 2.4,
    x = flag.x + Math.cos(a) * holdMenRules.ring,
    z = flag.z + Math.sin(a) * holdMenRules.ring;
  const to = { x, z, y: flag.y ?? groundHeight(x, z, g.map) };
  if (routesJoin(p, [to], g.map) !== false) return { goal: to, press: true, over: false };
  return { ...crossingTo(g.map, p, to), press: true };
}

/** The last word on his tick: over the open ground where no route runs. */
export function holdBotCommand(g: Game, p: Soldier, c: Command): Command {
  const part = holdPart(g, p);
  if (part?.over && p.target < 0 && !p.mantle) {
    crossOpenGround(g, p, c, part.goal);
    p.mode = "Over the top";
  }
  return c;
}
