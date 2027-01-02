// Valour, called REWARD on the page: what a player earns by fighting well in
// this battle, spent in this battle. Kills, ground taken, defending it and men
// brought back fill one meter; it survives death and starts empty in every
// match. Only players earn it, and it has nothing to do with rank (src/career.ts).
//
// It buys one thing: a turn at the gun of an aeroplane over the field
// (src/gunner-turn.ts). Cody asked for a single score streak (2026-12-29).
import { callGunner, gunnerOffered, gunnerReason } from "./gunner-turn";
import { dist } from "./map";
import type { Game } from "./simulation";
import type { Event, Soldier } from "./sim-types";

export const valourRules = {
  // What a turn at the gun costs.
  cost: 500,
  kill: 50,
  // On top of the kill: either man at a flag the killer's side holds.
  defence: 25,
  assist: 20,
  capture: 150,
  rescue: 100,
  // For shooting the plate off an iron trooper, or killing him in it.
  iron: 150,
  // For coming home from a squad job (src/squad-job.ts).
  job: 200,
  // For a friend going through a gap he cut in the enemy's wire (src/engineer-works.ts).
  gap: 20,
  // For an enemy gun blown up, or their telephone line cut (src/spy.ts).
  spy: 100,
  // For one of the dead of Last Trench (src/horde/): they fall far faster than men, so a turn takes about sixty.
  horde: 8,
  // How near a held flag counts as defending it.
  defenceRange: 14,
};
export type ValourDeed = "kill" | "defence" | "assist" | "capture" | "rescue" | "iron" | "job" | "gap" | "spy" | "horde";
export type ValourEvent =
  | { type: "valour"; phase: "earn"; actor: number; deed: ValourDeed; points: number; total: number }
  | { type: "valour"; phase: "spend"; actor: number };

export const valourOf = (p: Pick<Soldier, "valour">) => p.valour ?? 0;
export const valourReady = (p: Pick<Soldier, "valour">) => valourOf(p) >= valourRules.cost;

export function earnValour(g: Game, id: number, deed: ValourDeed) {
  const p = g.players[id];
  // What he does up there earns nothing: one turn never pays for the next.
  if (!p || p.aloft || !gunnerOffered(g.map) || !g.humanPlayerIds.includes(id)) return;
  const before = valourOf(p),
    total = Math.min(valourRules.cost, before + valourRules[deed]);
  if (total === before) return;
  p.valour = total;
  g.emit({ type: "valour", phase: "earn", actor: id, deed, points: total - before, total });
}

// Hears last tick's events, before this tick's are written.
export function observeValour(g: Game, events: readonly Event[]) {
  for (const e of events) {
    if (e.type === "death" && e.killer !== undefined && e.killer !== e.actor) {
      earnValour(g, e.killer, "kill");
      const killer = g.players[e.killer],
        victim = g.players[e.actor];
      const near = (s: { x: number; z: number }) => [killer, victim].some((p) => p && dist(p, s) <= valourRules.defenceRange);
      if (killer && g.sectors.some((s) => s.owner === killer.team && near(s))) earnValour(g, killer.id, "defence");
    } else if (e.type === "assist") earnValour(g, e.actor, "assist");
    else if (e.type === "iron" && (e.phase === "broken" || e.phase === "down") && e.source !== undefined) {
      if (g.players[e.source]?.team !== e.team) earnValour(g, e.source, "iron");
    } else if (e.type === "revived" && e.rescuer !== e.actor) earnValour(g, e.rescuer, "rescue");
    else if (e.type === "flag" && e.action === "capture" && e.actor !== undefined) earnValour(g, e.actor, "capture");
  }
  // A seat its player has left goes back to a bot, who has none.
  for (const p of g.players) if (p.valour !== undefined && !g.humanPlayerIds.includes(p.id)) p.valour = undefined;
}

/** Why he can't have it now, or null. */
export function valourReason(g: Game, p: Soldier): string | null {
  if (!gunnerOffered(g.map) || !g.humanPlayerIds.includes(p.id)) return "Not on this map";
  return valourReady(p) || p.aloft ? gunnerReason(g, p) : `${valourRules.cost - valourOf(p)} more reward points`;
}

/** Up he goes, if he may: his tick is done. */
export function spendValour(g: Game, p: Soldier): boolean {
  if (valourReason(g, p)) return false;
  p.valour = 0;
  g.emit({ type: "valour", phase: "spend", actor: p.id });
  callGunner(g, p);
  return true;
}
