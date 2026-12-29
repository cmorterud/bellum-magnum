// What a bolt-action rifle's chest hit does, as a trial. Today it leaves a man
// at full health standing (src/weapon-stats.ts). Cody wants to feel a rifle
// that kills with one before deciding (2026-12-29), so a solo battle can be
// opened under another rule with ?rifles=, and tools/rifle-trial.ts plays bot
// matches under each. No menu offers it, and an online battle never has one.
import type { Game } from "./simulation";
import type { WeaponRole } from "./weapon-stats";

export const rifleRules = {
  // Every rifle, whoever fires it.
  one: "One chest hit kills",
  // Every rifle, but only up close.
  near: "One chest hit kills within 30 m",
  // A person's rifle; bots still need two.
  mine: "One chest hit kills, from players only",
} as const;
export type RifleRule = keyof typeof rifleRules;
export const nearMetres = 30;
// What a scoped rifle's chest hit does: it puts a man down, and he can still be bandaged (src/downed.ts maxHit).
export const killingChestHit = 120;

export const parseRifleRule = (value: string | null): RifleRule | undefined =>
  value && Object.hasOwn(rifleRules, value) ? (value as RifleRule) : undefined;

const trials = new WeakMap<Game, RifleRule>();
export function tryRifles(g: Game, rule: RifleRule | undefined) {
  if (rule) trials.set(g, rule);
  else trials.delete(g);
}
export const rifleTrial = (g: Game) => trials.get(g);

const boltActions: ReadonlySet<WeaponRole> = new Set(["rifle", "carbine"]);
/** The damage of a chest hit under this battle's trial, or `usual` where it has none to say. */
export function chestHit(g: Game, usual: number, shot: { actor: number }, role: WeaponRole, distance: number) {
  const rule = trials.get(g);
  if (!rule || !boltActions.has(role)) return usual;
  if (rule === "near" && distance > nearMetres) return usual;
  if (rule === "mine" && !g.humanPlayerIds.includes(shot.actor)) return usual;
  return Math.max(usual, killingChestHit);
}
