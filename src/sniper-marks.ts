// A round from a sniper's rifle (scoped or periscope) that hits a man and
// leaves him alive marks him for the sniper's side (src/soldier-classes.ts
// markRules): his comrades see a diamond over him and their bots know where
// he is, so the sniper works as the side's eyes as well as its long arm.
import type { DamageDetails } from "./combat-history";
import type { Soldier } from "./sim-types";
import { weaponStats } from "./weapon-stats";

const sniperWeapons = new Set(weaponStats.filter((w) => w.role === "scoped" || w.role === "periscope").map((w) => w.name));
export const sniperWeapon = (weaponId: string | undefined) => !!weaponId && sniperWeapons.has(weaponId);

export function markSniperHit(g: { players: readonly Soldier[]; tick: number }, victim: Soldier, source: number, details?: DamageDetails) {
  if (details?.kind !== "bullet" || !sniperWeapon(details.weapon) || victim.hp <= 0) return;
  const shooter = g.players[source];
  if (!shooter || shooter.team === victim.team) return;
  victim.marked = { tick: g.tick, team: shooter.team };
}
