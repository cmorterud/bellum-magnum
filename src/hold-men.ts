// Bots in Hold the Line (src/hold-line.ts). The attack comes on by its own
// lights at first, stalking and trading shots as any attack does; a man still
// short of the flag after a while stops that and makes straight for it, so a
// wave comes to a head instead of thinning out at the edge of the field.
import { crossOpenGround } from "./assault";
import { setsUpKit, type Emplacement } from "./emplacements";
import { holdLeft, holdRules } from "./hold-line";
import { isWorkGun } from "./hold-works";
import { dist, groundHeight } from "./map";
import { routesJoin } from "./navigation";
import { crossingTo } from "./over-the-top";
import { sectionOf } from "./section-roster";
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
  // A bot this near a gun nobody mans goes to it.
  crewReach: 45,
};
export type HoldPart = { goal: Vec; press: true; over: boolean; gun?: Emplacement };

// Which bot each built gun has called to it, by the gun's owner key.
const crews = new WeakMap<Game, Map<number, number>>();
const fit = (p: Soldier) => p.hp > 0 && !p.downed && p.tank === undefined;
/** Runs twice a second: a bot for each gun of this line that has rounds and nobody at it. */
export function crewGuns(g: Game) {
  const h = g.hold,
    o = g.offensive;
  if (!h || !o || g.tick % 15) return;
  let crew = crews.get(g);
  if (!crew) crews.set(g, (crew = new Map()));
  const free = g.players.filter(
    (p) =>
      p.team === o.defender && fit(p) && p.mountedGun === undefined && !g.humanPlayerIds.includes(p.id) && !sectionOf(g, p.id) && !setsUpKit(p),
  );
  const called = new Set<number>();
  const guns = [...g.emplacements.values()].filter(isWorkGun);
  for (const owner of crew.keys()) if (!guns.some((gun) => gun.owner === owner)) crew.delete(owner);
  for (const gun of guns) {
    const now = g.players[crew.get(gun.owner) ?? -1];
    if (gun.operator !== undefined || !(gun.ammo || gun.reserve)) crew.delete(gun.owner);
    else if (now && free.includes(now) && !called.has(now.id)) called.add(now.id);
    else {
      const next = free.filter((p) => !called.has(p.id)).sort((a, b) => dist(a, gun.seat) - dist(b, gun.seat) || a.id - b.id)[0];
      if (next && dist(next, gun.seat) < holdMenRules.crewReach) {
        crew.set(gun.owner, next.id);
        called.add(next.id);
        next.nextThink = 0;
      } else crew.delete(gun.owner);
    }
  }
}
const calledTo = (g: Game, p: Soldier) => {
  for (const [owner, id] of crews.get(g) ?? []) if (id === p.id) return g.emplacements.get(owner);
};

/** Where this mode sends a bot, or undefined to leave him to his own judgement. */
export function holdPart(g: Game, p: Soldier): HoldPart | undefined {
  const h = g.hold,
    o = g.offensive;
  if (!h || !o || p.downed || p.tank !== undefined || p.mountedGun !== undefined) return undefined;
  if (p.team !== o.attacker) {
    const gun = calledTo(g, p);
    return gun && { goal: { ...gun.seat }, press: true, over: false, gun };
  }
  if (g.tick - (p.upAt ?? 0) < holdMenRules.pressTicks && holdLeft(g) > holdRules.stragglers) return undefined;
  const flag = g.sectors[o.phases[o.phase]?.[0]];
  if (!flag) return undefined;
  // His own place in the ring, nearer in where that is no place to walk to, or the flag itself.
  const a = p.teamIndex * 2.4;
  const places = [holdMenRules.ring, holdMenRules.ring / 2, 0].map((r) => {
    const x = flag.x + Math.cos(a) * r,
      z = flag.z + Math.sin(a) * r;
    return { x, z, y: r ? groundHeight(x, z, g.map) : (flag.y ?? groundHeight(x, z, g.map)) };
  });
  const to = places.find((at) => routesJoin(p, [at], g.map) !== false);
  if (to) return { goal: to, press: true, over: false };
  return { ...crossingTo(g.map, p, places[2]), press: true };
}

/** The last word on his tick: over the open ground where no route runs. */
export function holdBotCommand(g: Game, p: Soldier, c: Command): Command {
  const part = holdPart(g, p);
  if (part?.gun && dist(p, part.goal) < 1.5 && !p.mantle) {
    p.mode = "To the gun";
    return { ...c, x: 0, z: 0, sprint: false, fire: false, interact: !p.commandInteractHeld };
  }
  if (part?.over && p.target < 0 && !p.mantle) {
    crossOpenGround(g, p, c, part.goal);
    p.mode = "Over the top";
  }
  return c;
}
