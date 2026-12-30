// Shell shock: what a near burst does to a man it doesn't kill.
//
// Every blast reaching a living soldier concusses him, by how close it burst,
// how big it was and whether earth stood between: the page rings his ears,
// whites out and blurs his sight and drops earth on his helmet
// (src/app/shell-shock-view.ts). A big one close by in the open knocks him
// off his feet for half a second (the melee stagger: no firing, no throws).
// Shelling builds up as `shock`, which makes the aim wander (bots' spread
// here, the player's look in src/app/frame.ts) and drains once it has been quiet a while.
import type { ExplosionProfile } from "./destruction";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";
import { hillHeight } from "./map";
import type { Game } from "./simulation";

export const shellShockRules = {
  // A blast's radius at which it concusses at full weight (a field gun shell).
  fullRadius: 9,
  // How far past its killing radius a blast still concusses.
  reach: 2.2,
  // Earth between the burst and the man takes most of it.
  sheltered: 0.35,
  // Below this a blast is only noise.
  floor: 0.08,
  // A blast this strong in the open knocks a standing or crouching man down.
  knock: 0.55,
  knockTicks: 15,
  // Each blast adds this share of its strength to shaken.
  build: 0.5,
  // Shaken holds this long after the last blast, then drains in drainTicks.
  hold: 8 * 30,
  drainTicks: 6 * 30,
  // How much a fully shaken bot's aim spreads, as a multiple of its usual.
  botSpread: 1.2,
  // A burst this strong beside a man down in a trench brings the wall in on
  // him: half-buried, he can't move, fire or throw until he digs out
  // (each Interact press takes digPress off) or a mate pulls him free.
  bury: 0.62,
  buryTicks: 5 * 30,
  digPress: 30,
  // How close a mate must stand to pull him out with Interact.
  mateReach: 1.8,
  // Deeper than this below the lip counts as down in a trench (metres).
  trenchDepth: 1.1,
};

// How hard a blast at `distance` hits a man, 0..1.
export function concussionStrength(profile: Pick<ExplosionProfile, "radius">, distance: number, sheltered: boolean) {
  const reach = profile.radius * shellShockRules.reach;
  if (distance >= reach) return 0;
  const weight = Math.min(1, profile.radius / shellShockRules.fullRadius);
  return (1 - distance / reach) ** 1.4 * weight * (sheltered ? shellShockRules.sheltered : 1);
}

export function concuss(g: Game, p: Soldier, strength: number, sheltered: boolean) {
  if (strength < shellShockRules.floor || p.hp <= 0 || (p.aloft && !g.mission)) return;
  p.shock = Math.min(1, (p.shock ?? 0) + strength * shellShockRules.build);
  // The strongest blast of the moment is the one the page shows.
  if (g.tick !== p.concussedAt || strength > (p.concussion ?? 0)) {
    p.concussion = g.tick === p.concussedAt ? Math.max(strength, p.concussion ?? 0) : strength;
    p.concussedAt = g.tick;
  }
  if (strength >= shellShockRules.bury && inTrench(g, p) && p.tank === undefined && p.mountedGun === undefined && !p.downed) {
    p.buriedUntil = Math.max(p.buriedUntil ?? 0, g.tick + shellShockRules.buryTicks);
    p.buriedAt = g.tick;
  }
  if (strength >= shellShockRules.knock && !sheltered && !p.prone && p.tank === undefined && p.mountedGun === undefined) {
    p.staggerAt = g.tick;
    p.staggerUntil = Math.max(p.staggerUntil, g.tick + shellShockRules.knockTicks);
  }
}

// Down in a trench: the floor well below the lip of the bank either side.
export function inTrench(g: Game, p: Soldier) {
  const t = g.map.terrain;
  return !!t && hillHeight(p.x, p.z, g.map) + t.bankHeight - p.y > shellShockRules.trenchDepth;
}
export const buried = (g: Pick<Game, "tick">, p: Pick<Soldier, "buriedUntil" | "hp">) => p.hp > 0 && g.tick < (p.buriedUntil ?? 0);

// A buried man's command: stuck, crouched in the earth, no weapon, and each
// Interact press digs him a second nearer free. Returns whether he is buried.
export function restrainBuried(g: Game, p: Soldier, c: Command, interactPressed: boolean): boolean {
  if (!buried(g, p)) return false;
  if (interactPressed) p.buriedUntil = Math.max(g.tick, (p.buriedUntil ?? 0) - shellShockRules.digPress);
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = c.smoke = c.mantle = c.reload = c.melee = c.prone = false;
  c.crouch = true;
  return true;
}
// A mate's Interact beside a buried man pulls him out at once.
export function digOutMate(g: Game, p: Soldier): boolean {
  const mate = g.players.find(
    (q) => q !== p && q.team === p.team && buried(g, q) && Math.hypot(q.x - p.x, q.z - p.z) < shellShockRules.mateReach,
  );
  if (!mate) return false;
  mate.buriedUntil = g.tick;
  g.emit({ type: "dugOut", actor: p.id, target: mate.id });
  return true;
}

export function recoverShock(g: Game, p: Soldier) {
  if (!p.shock) return;
  if (p.hp <= 0) {
    p.shock = 0;
    p.buriedUntil = undefined;
    return;
  }
  if (g.tick - (p.concussedAt ?? -Infinity) > shellShockRules.hold) p.shock = Math.max(0, p.shock - 1 / shellShockRules.drainTicks);
}
