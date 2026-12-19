// Shell shock: what a near burst does to a man it doesn't kill.
//
// Every blast reaching a living soldier concusses him, by how close it burst,
// how big it was and whether earth stood between: the page rings his ears,
// whites out and blurs his sight and drops earth on his helmet
// (src/app/shell-shock-view.ts). A big one close by in the open knocks him
// off his feet for half a second (the melee stagger: no firing, no throws).
// Shelling builds up as `shock`, which makes the aim wander (bots' spread
// here, the player's look in main.ts) and drains once it has been quiet a while.
import type { ExplosionProfile } from "./destruction";
import type { Soldier } from "./sim-types";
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
};

// How hard a blast at `distance` hits a man, 0..1.
export function concussionStrength(profile: Pick<ExplosionProfile, "radius">, distance: number, sheltered: boolean) {
  const reach = profile.radius * shellShockRules.reach;
  if (distance >= reach) return 0;
  const weight = Math.min(1, profile.radius / shellShockRules.fullRadius);
  return (1 - distance / reach) ** 1.4 * weight * (sheltered ? shellShockRules.sheltered : 1);
}

export function concuss(g: Game, p: Soldier, strength: number, sheltered: boolean) {
  if (strength < shellShockRules.floor || p.hp <= 0) return;
  p.shock = Math.min(1, (p.shock ?? 0) + strength * shellShockRules.build);
  // The strongest blast of the moment is the one the page shows.
  if (g.tick !== p.concussedAt || strength > (p.concussion ?? 0)) {
    p.concussion = g.tick === p.concussedAt ? Math.max(strength, p.concussion ?? 0) : strength;
    p.concussedAt = g.tick;
  }
  if (strength >= shellShockRules.knock && !sheltered && !p.prone && p.tank === undefined && p.mountedGun === undefined) {
    p.staggerAt = g.tick;
    p.staggerUntil = Math.max(p.staggerUntil, g.tick + shellShockRules.knockTicks);
  }
}

export function recoverShock(g: Game, p: Soldier) {
  if (!p.shock) return;
  if (p.hp <= 0) {
    p.shock = 0;
    return;
  }
  if (g.tick - (p.concussedAt ?? -Infinity) > shellShockRules.hold) p.shock = Math.max(0, p.shock - 1 / shellShockRules.drainTicks);
}
