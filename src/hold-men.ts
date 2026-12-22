// Bots in Hold the Line (src/hold-line.ts). The attack comes on by its own
// lights at first, stalking and trading shots as any attack does; a man still
// short of the flag after a while stops that and makes straight for it, so a
// wave comes to a head instead of thinning out at the edge of the field.
import { crossOpenGround } from "./assault";
import { setsUpKit, type Emplacement } from "./emplacements";
import { holdLeft, holdRules } from "./hold-line";
import { pressAfter } from "./hold-waves";
import { isWorkGun, workStands } from "./hold-works";
import { bodyBlocked, dist, groundHeight, mantleLanding } from "./map";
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

// Which bot each built gun has called to it, by the gun's owner key, and the
// wall each of the others fights behind, by his id.
const crews = new WeakMap<Game, Map<number, number>>();
const walls = new WeakMap<Game, Map<number, Vec>>();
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
      p.team === o.defender &&
      fit(p) &&
      p.mountedGun === undefined &&
      !g.humanPlayerIds.includes(p.id) &&
      !sectionOf(g, p.id) &&
      !setsUpKit(p),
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
  manWalls(
    g,
    free.filter((p) => !called.has(p.id)),
  );
}
// The men left over fight behind what has been built: one to each wall of
// sandbags on this line, the nearest first, on the side away from the enemy.
function manWalls(g: Game, free: Soldier[]) {
  const o = g.offensive!,
    back = Math.sign(g.map.spawn[o.defender].x - g.map.spawn[o.attacker].x) || 1;
  const held = new Map<number, Vec>(),
    left = [...free];
  for (const w of g.hold!.works) {
    if (!left.length) break;
    if (w.kind !== "sandbags" || w.line !== o.phase || !workStands(g, w)) continue;
    const at = { x: w.x + back * 0.95, z: w.z };
    if (bodyBlocked(at.x, at.z, w.y, 0.3, g.map)) continue;
    // Whoever has it keeps it.
    const before = walls.get(g);
    const man = left.sort(
      (a, b) =>
        Number(sameSpot(before?.get(b.id), at)) - Number(sameSpot(before?.get(a.id), at)) || dist(a, at) - dist(b, at) || a.id - b.id,
    )[0];
    left.splice(left.indexOf(man), 1);
    held.set(man.id, { ...at, y: groundHeight(at.x, at.z, g.map) } as Vec);
  }
  walls.set(g, held);
}
const sameSpot = (a: Vec | undefined, b: Vec) => !!a && a.x === b.x && a.z === b.z;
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
    if (gun) return { goal: { ...gun.seat }, press: true, over: false, gun };
    const wall = walls.get(g)?.get(p.id);
    return wall && { goal: wall, press: true, over: false };
  }
  if (g.tick - (p.upAt ?? 0) < pressAfter(g, holdMenRules.pressTicks) && holdLeft(g) > holdRules.stragglers) return undefined;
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
  // Down in a hole or a ditch with no way up but a climb: the nearest lip that leads there.
  const lip = nearestLip(g, p, places[2]);
  if (lip) return { goal: lip, press: true, over: true };
  return { ...crossingTo(g.map, p, places[2]), press: true };
}

const lips = new WeakMap<Soldier, { at?: Vec; until: number; to: Vec }>();
/** The nearest ground up out of where he stands that a route to `to` runs from; looked for once a second. */
function nearestLip(g: Game, p: Soldier, to: Vec): Vec | undefined {
  const known = lips.get(p);
  if (known && g.tick < known.until && known.to.x === to.x && known.to.z === to.z) return known.at;
  const from = groundHeight(p.x, p.z, g.map);
  let at: Vec | undefined;
  for (let r = 1.5; r <= 6.5 && !at; r += 1)
    for (let k = 0; k < 12 && !at; k++) {
      const a = (k / 12) * Math.PI * 2,
        x = p.x + Math.cos(a) * r,
        z = p.z + Math.sin(a) * r,
        y = groundHeight(x, z, g.map);
      if (y - from < 0.3 || y - from > 2.5 || bodyBlocked(x, z, y, 0.4, g.map)) continue;
      if (
        routesJoin({ x, y, z }, [to], g.map) &&
        mantleLanding({ x: x - Math.cos(a), z: z - Math.sin(a) }, { x: Math.cos(a), z: Math.sin(a) }, g.map)
      )
        at = { x: x + Math.cos(a) * 0.6, z: z + Math.sin(a) * 0.6, y } as Vec;
    }
  lips.set(p, { at, until: g.tick + 30, to: { x: to.x, z: to.z } });
  return at;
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
