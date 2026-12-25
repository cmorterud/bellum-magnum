// Bots in Changing Orders (src/orders.ts). Holding and defending a flag is
// what they do in any mode; a gun needs somebody to lay the charge, and once
// it is laid somebody to pull it, so a few men are sent to do it.
import type { Command } from "./command";
import { flagOccupant } from "./domination";
import type { Vec } from "./engine/vec";
import { dist, groundHeight } from "./map";
import { gunWork, orderOn, ordersRules } from "./orders";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const botOrdersRules = {
  // Men making straight for the gun at once: to lay the charge, and to pull it.
  layers: 4,
  pullers: 5,
  // The one laying it gives up for an enemy this close that he can see.
  fightWithin: 9,
};
export type OrdersPart = { goal: Vec; press: true; over: false };

const fit = (g: Game, p: Soldier) =>
  p.hp > 0 &&
  !p.downed &&
  p.tank === undefined &&
  p.mountedGun === undefined &&
  p.sidecar === undefined &&
  !g.humanPlayerIds.includes(p.id);
const sent = new WeakMap<Game, { tick: number; men: Set<number> }>();
/** Who goes to the gun now: picked again twice a second, whoever is nearest. */
function party(g: Game): Set<number> {
  const known = sent.get(g);
  if (known && g.tick >= known.tick && g.tick - known.tick < 15) return known.men;
  const o = g.orders!,
    flag = g.sectors[o.flag],
    team = o.charge ? (o.attacker === "blue" ? "red" : "blue") : o.attacker;
  const men = new Set(
    g.players
      .filter((p) => p.team === team && fit(g, p))
      // Whoever is on his way already stays on it, a few metres' difference or not.
      .map((p) => ({ id: p.id, d: dist(p, flag) - (known?.men.has(p.id) ? 6 : 0) }))
      .sort((a, b) => a.d - b.d || a.id - b.id)
      .slice(0, o.charge ? botOrdersRules.pullers : botOrdersRules.layers)
      .map((p) => p.id),
  );
  sent.set(g, { tick: g.tick, men });
  return men;
}

/** Where this mode sends a bot, or undefined to leave him to his own judgement. */
export function ordersPart(g: Game, p: Soldier): OrdersPart | undefined {
  const o = g.orders;
  if (o?.kind !== "raid" || !orderOn(g) || !fit(g, p) || !party(g).has(p.id)) return undefined;
  const flag = g.sectors[o.flag];
  // His own place inside the ring, so they don't stand on each other.
  const a = p.id * 2.4,
    x = flag.x + Math.cos(a) * 2,
    z = flag.z + Math.sin(a) * 2;
  return { goal: { x, z, y: groundHeight(x, z, g.map) } as Vec, press: true, over: false };
}

/** The last word on his tick: at the gun he gets to work. */
export function ordersBotCommand(g: Game, p: Soldier, c: Command): Command {
  const o = g.orders;
  if (o?.kind !== "raid" || !gunWork(g, p) || !party(g).has(p.id) || !flagOccupant(g, p, g.sectors[o.flag])) return c;
  // Somebody else is at it: this one keeps watch.
  if (o.work && o.work.by !== p.id && g.tick - o.work.at <= ordersRules.graceTicks) return c;
  const foe = p.target >= 0 ? g.players[p.target] : undefined;
  // With the fuse burning there is no time to fight first.
  if (!o.charge && foe && foe.hp > 0 && p.awareness.visible && dist(p, foe) < botOrdersRules.fightWithin) return c;
  p.mode = o.charge ? "Pulling the charge" : "Laying the charge";
  return { ...c, x: 0, z: 0, sprint: false, fire: false, aim: false, grenade: false, crouch: true, interact: true };
}
