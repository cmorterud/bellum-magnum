// The medic's bandage bag (his mastery choice, src/class-mastery.ts): put down
// once a life, it slowly heals hurt friends who stay by it, until it is empty
// or he comes back in a new life. It does nothing for him, and with it he may
// dress his own wound only once a life, as everybody else does.
import type { Command } from "./command";
import { dist, supportHeight } from "./map";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { soldierHealth } from "./weapon-stats";

export const bandageBagRules = {
  reach: 4,
  /** A point of health every this many ticks (0 to 100 in half a minute), once he has gone `quietTicks` without a hit. */
  healTicks: 9,
  quietTicks: 3 * 30,
  /** Health in one bag. */
  holds: 200,
};
export interface BandageBag {
  x: number;
  y: number;
  z: number;
  left: number;
}

export const hasBandageBag = (p: Pick<Soldier, "mastery">) => p.mastery === "bandageBag";
/** Whether he can put it down now. */
export const canPlaceBag = (p: Soldier) =>
  hasBandageBag(p) &&
  !p.bandageBag &&
  p.hp > 0 &&
  !p.downed &&
  !p.mantle &&
  !p.hop &&
  !p.fall &&
  p.tank === undefined &&
  p.sidecar === undefined &&
  p.mountedGun === undefined;

/** The key that sets up a gun puts down his bag. True when it did. */
export function placeBag(g: Pick<Game, "map">, p: Soldier, c: Command): boolean {
  if (!c.deployGun || !canPlaceBag(p)) return false;
  p.bandageBag = { x: p.x, y: supportHeight(p.x, p.z, g.map, p.y + 0.3), z: p.z, left: bandageBagRules.holds };
  return true;
}

/** Every bag with something left in it, and whose it is. */
export const bagsOut = (players: readonly Soldier[]) =>
  players.flatMap((owner) => (owner.bandageBag && owner.bandageBag.left > 0 ? [{ owner, bag: owner.bandageBag }] : []));

const near = (bag: BandageBag, p: Soldier) => dist(bag, p) <= bandageBagRules.reach && Math.abs(bag.y - p.y) < 2;
/** The friend's bag this man is standing by, if any. */
export function bagBy(bags: ReturnType<typeof bagsOut>, p: Soldier) {
  if (p.hp <= 0 || p.downed || p.tank !== undefined || p.mantle) return undefined;
  return bags.find(({ owner, bag }) => owner !== p && owner.team === p.team && bag.left > 0 && near(bag, p));
}

/** Once a tick. */
export function advanceBandageBags(g: Game) {
  if (g.tick % bandageBagRules.healTicks) return;
  const bags = bagsOut(g.players);
  if (!bags.length) return;
  // Shells dig the ground away under it.
  for (const it of bags) {
    const y = supportHeight(it.bag.x, it.bag.z, g.map, it.bag.y + 0.3);
    if (Math.abs(y - it.bag.y) > 0.02) it.bag = it.owner.bandageBag = { ...it.bag, y };
  }
  for (const p of g.players) {
    if (p.hp >= soldierHealth) continue;
    const by = bagBy(bags, p);
    if (!by || g.tick - (p.recentDamage?.at(-1)?.tick ?? -Infinity) < bandageBagRules.quietTicks) continue;
    p.hp = Math.min(soldierHealth, p.hp + 1);
    // Replaced, not changed in place: a co-op page is sent what differs.
    by.bag = by.owner.bandageBag = { ...by.bag, left: by.bag.left - 1 };
    if (p.hp === soldierHealth) {
      p.woundMarks = [];
      g.emit({ type: "dressed", actor: p.id, by: by.owner.id });
    }
  }
}
