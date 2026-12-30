// The gunner's ammunition box (the gunner class, src/soldier-classes.ts).
// Machine-gun teams carried far more rounds than they could fire alone, and
// riflemen near the gun drew on them: every few seconds each comrade within
// reach of a living gunner gets a magazine of reserve back for the weapon in
// his hands, and now and then a grenade (or rifle grenade). A man fed by two
// gunners at once is fed once.
import { grenadesCarried, reserveCarried, rifleGrenadesCarried, suppliesCarried, supplyReach } from "./class-mastery";
import { dist } from "./map";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { classOf } from "./soldier-classes";
import { weaponProfile } from "./weapons";

export const ammoBoxRules = {
  reach: 8,
  // A magazine's worth every 3 s.
  everyTicks: 3 * 30,
  // A grenade every 30 s.
  grenadeTicks: 30 * 30,
  // Something for an engineer to build with every 15 s.
  supplyTicks: 15 * 30,
};

export const isGunner = (p: Pick<Soldier, "loadout">) => classOf(p) === "gunner";

const fit = (p: Soldier) => p.hp > 0 && !p.downed && p.tank === undefined && p.sidecar === undefined;

/** How far this gunner's box reaches. */
const boxReach = (p: Pick<Soldier, "mastery">) => (p.mastery === "supplyMan" ? supplyReach : ammoBoxRules.reach);

/** The gunner whose box reaches this man, if any. */
export function boxInReach(g: Pick<Game, "players">, q: Soldier): Soldier | undefined {
  if (!fit(q)) return undefined;
  let best: Soldier | undefined,
    bestDistance = Infinity;
  for (const p of g.players) {
    if (p === q || p.team !== q.team || !isGunner(p) || !fit(p)) continue;
    const d = dist(p, q);
    if (d < bestDistance && d <= boxReach(p) && Math.abs(p.y - q.y) < 2.5) {
      best = p;
      bestDistance = d;
    }
  }
  return best;
}

/** A magazine of reserve back for the weapon in his hands, and a grenade when one is due. */
export function topUp(g: Pick<Game, "tick">, q: Soldier) {
  const profile = weaponProfile(q);
  const rounds = Math.max(0, Math.min(profile.magazine, reserveCarried(q, profile.reserve) - q.reserve));
  q.reserve += rounds;
  let grenade = false;
  if (g.tick >= (q.grenadeResupplyAt ?? 0)) {
    if (q.grenades < grenadesCarried(q)) {
      q.grenades++;
      grenade = true;
    } else if ((q.rifleGrenades ?? 0) < rifleGrenadesCarried(q)) {
      q.rifleGrenades = (q.rifleGrenades ?? 0) + 1;
      grenade = true;
    }
    if (grenade) q.grenadeResupplyAt = g.tick + ammoBoxRules.grenadeTicks;
  }
  let supplies: true | undefined;
  if (g.tick >= (q.nextSupply ?? 0) && (q.supplies ?? 0) < suppliesCarried(q)) {
    q.supplies = (q.supplies ?? 0) + 1;
    q.nextSupply = g.tick + ammoBoxRules.supplyTicks;
    supplies = true;
  }
  return { rounds, grenade, supplies };
}

export function updateAmmoBoxes(g: Game) {
  if (g.tick % ammoBoxRules.everyTicks !== 0) return;
  for (const q of g.players) {
    if (!fit(q) || q.weapon === "flamethrower") continue;
    const gunner = boxInReach(g, q);
    if (!gunner) continue;
    const { rounds, grenade, supplies } = topUp(g, q);
    if (rounds || grenade || supplies)
      g.emit({ type: "resupplied", actor: q.id, by: gunner.id, rounds, grenade, ...(supplies ? { supplies } : {}) });
  }
}
