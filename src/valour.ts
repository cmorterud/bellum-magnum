// Valour: what a player earns by fighting well in this battle, spent in this
// battle. Kills, ground taken, defending it and men brought back fill one
// meter; it survives death and starts empty in every match. Only players earn
// it, and it has nothing to do with rank (src/career.ts).
//
// One key spends it, or he saves for the next reward:
// - a trench gun with a full belt, for the rest of that life
// - a fighter that rakes the line he marks (src/strafing-run.ts)
// - steel plate and a machine gun for the hip (src/iron-trooper.ts)
import { foundWeapon } from "./close-quarters";
import { dist } from "./map";
import type { Command } from "./command";
import type { Game } from "./simulation";
import type { Event, Soldier } from "./sim-types";
import { callStrafe, strafeOffered, strafeReason } from "./strafing-run";
import { ironOut, putOnPlate } from "./iron-trooper";
import { armWith } from "./weapon-drops";

export const valourRules = {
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
  // How near a held flag counts as defending it.
  defenceRange: 14,
  // A trench gun bought with valour comes with this many shells to spare.
  shells: 30,
};
export type ValourKind = "trenchGun" | "strafe" | "iron";
export type ValourDeed = "kill" | "defence" | "assist" | "capture" | "rescue" | "iron" | "job";
export type ValourTier = { kind: ValourKind; cost: number; name: string };
const tiers: readonly ValourTier[] = [
  { kind: "trenchGun", cost: 300, name: "Shotgun" },
  { kind: "strafe", cost: 650, name: "Fighter plane" },
  { kind: "iron", cost: 1000, name: "Armoured soldier" },
];
export type ValourOrder = { kind: ValourKind; x?: number; z?: number; yaw?: number };
export type ValourEvent =
  | { type: "valour"; phase: "earn"; actor: number; deed: ValourDeed; points: number; total: number }
  | { type: "valour"; phase: "spend"; actor: number; kind: ValourKind; total: number };

/** What valour buys on this battlefield, cheapest first. */
export const valourTiers = (g: Pick<Game, "map">) => tiers.filter((t) => t.kind !== "strafe" || strafeOffered(g.map));
export const valourCap = (g: Pick<Game, "map">) => valourTiers(g).at(-1)!.cost;
export const valourOf = (p: Pick<Soldier, "valour">) => p.valour ?? 0;
/** The dearest reward he can pay for now. */
export const valourReady = (g: Pick<Game, "map">, p: Pick<Soldier, "valour">) =>
  valourTiers(g)
    .filter((t) => t.cost <= valourOf(p))
    .at(-1);

export function earnValour(g: Game, id: number, deed: ValourDeed) {
  const p = g.players[id];
  if (!p || g.mission || !g.humanPlayerIds.includes(id)) return;
  const before = valourOf(p),
    total = Math.min(valourCap(g), before + valourRules[deed]);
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

/** Why this reward can't be had now, or null. */
export function valourReason(g: Game, p: Soldier, order: ValourOrder): string | null {
  const tier = valourTiers(g).find((t) => t.kind === order.kind);
  if (!tier || g.phase !== "playing" || !g.humanPlayerIds.includes(p.id)) return "Not on this map";
  if (p.hp <= 0 || p.downed) return "Not while you are down";
  if (valourOf(p) < tier.cost) return `${tier.cost - valourOf(p)} more reward points`;
  if (order.kind === "strafe") return strafeReason(g, p, order);
  if (p.unarmed || g.ctf?.flags.some((f) => f.state === "carried" && f.carrier === p.id)) return "Both hands are full";
  if (p.tank !== undefined || p.sidecar || p.mountedGun !== undefined || p.weapon === "flamethrower") return "Both hands are full";
  if (order.kind === "iron") {
    if (p.mantle || p.fall || p.hop || p.melee) return "Not on the move";
    return ironOut(g, p.team) ? "Your side has one out" : null;
  }
  if (p.weapon === "shotgun" || p.inventory?.primary.kind === "shotgun") return "You already carry one";
  return null;
}

export function spendValour(g: Game, p: Soldier, order: NonNullable<Command["valour"]>): boolean {
  if (valourReason(g, p, order)) return false;
  const tier = valourTiers(g).find((t) => t.kind === order.kind)!;
  if (order.kind === "strafe") callStrafe(g, p, order);
  else if (order.kind === "iron") putOnPlate(g, p);
  else armWith(g, p, { ...foundWeapon("shotgun"), reserve: valourRules.shells });
  p.valour = valourOf(p) - tier.cost;
  g.emit({ type: "valour", phase: "spend", actor: p.id, kind: order.kind, total: p.valour });
  return true;
}
