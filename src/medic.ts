// The stretcher bearer (the medic class, src/soldier-classes.ts). He bandages
// a downed man in a third of the time and gets him up stronger, and with
// Interact held beside a hurt comrade still on his feet he dresses that man's
// wounds back to full. His own wounds he dresses as often as he likes. Bots
// sent to casualties prefer him from further off, and a bot stretcher bearer
// with nobody to shoot walks to the nearest hurt man and dresses him.
import { dist, walkSegment } from "./map";
import type { Command } from "./command";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { soldierHealth } from "./weapon-stats";

export const medicRules = {
  // Bandaging a downed man (downedRules.bandageTicks is 4 s).
  bandageTicks: Math.round(1.5 * 30),
  // What a man he gets up is left with (downedRules.reviveHp is 30).
  reviveHp: 70,
  // Dressing a standing man, or himself, back to full.
  dressTicks: Math.round(1.5 * 30),
  reach: 1.7,
  // Bots: how far they go to a hurt man standing, and below what health.
  patientRange: 14,
  patientBelow: 75,
  // Bots: how far a stretcher bearer goes to a downed man (others 35 m), and
  // how much nearer than he really is he counts when helpers are chosen.
  rescueRange: 60,
  rescuePreference: 0.35,
};

export const isMedic = (p: { loadout?: string }) => p.loadout === "medic";

const hurtMate = (p: Soldier, q: Soldier) => q !== p && q.team === p.team && q.hp > 0 && !q.downed && q.hp < soldierHealth;

/** The hurt comrade on his feet that a stretcher bearer would dress now, nearest first. */
export function patientInReach(g: Pick<Game, "players">, p: Soldier, reach = medicRules.reach): Soldier | undefined {
  if (!isMedic(p)) return undefined;
  let best: Soldier | undefined,
    bestDistance = reach;
  for (const q of g.players) {
    if (!hurtMate(p, q) || q.tank !== undefined) continue;
    const d = dist(p, q);
    if (d <= bestDistance && Math.abs(q.y - p.y) < 1.2) {
      best = q;
      bestDistance = d;
    }
  }
  return best;
}

/** A stretcher bearer holding Interact beside a hurt comrade dresses him. True while he does. */
export function updateMedicDressing(g: Game, p: Soldier, c: Command): boolean {
  const current = p.dressingOf !== undefined ? g.players[p.dressingOf] : undefined;
  const busy =
    !c.interact || !isMedic(p) || p.downed || p.hp <= 0 || p.tank !== undefined || p.mountedGun !== undefined || p.mantle || p.melee;
  const patient = busy
    ? undefined
    : current && hurtMate(p, current) && dist(p, current) <= medicRules.reach + 0.6
      ? current
      : patientInReach(g, p);
  if (!patient) {
    if (p.dressingOf !== undefined) {
      p.dressingOf = undefined;
      p.dressing = 0;
    }
    return false;
  }
  if (p.dressingOf !== patient.id) p.dressing = 0;
  p.dressingOf = patient.id;
  p.dressing = (p.dressing ?? 0) + 1;
  c.fire = c.aim = c.sprint = c.grenade = c.smoke = false;
  if (p.dressing >= medicRules.dressTicks) {
    patient.hp = soldierHealth;
    patient.woundMarks = [];
    p.dressing = 0;
    p.dressingOf = undefined;
    g.emit({ type: "dressed", actor: patient.id, by: p.id });
  }
  return true;
}

// A bot stretcher bearer with nobody to shoot goes to the nearest hurt man
// on his side and dresses him.
export function medicBotCommand(g: Game, p: Soldier, base: () => Command): Command | null {
  if (!isMedic(p) || p.target >= 0 || p.downed || p.hp <= 0 || p.tank !== undefined || p.mountedGun !== undefined) return null;
  let patient: Soldier | undefined = p.dressingOf !== undefined ? g.players[p.dressingOf] : undefined;
  if (!patient || !hurtMate(p, patient)) {
    patient = undefined;
    let bestDistance = medicRules.patientRange;
    for (const q of g.players) {
      if (!hurtMate(p, q) || q.hp >= medicRules.patientBelow || q.tank !== undefined || q.mountedGun !== undefined) continue;
      const d = dist(p, q);
      if (d < bestDistance && Math.abs(q.y - p.y) < 1.5 && walkSegment(p, q, g.map)) {
        patient = q;
        bestDistance = d;
      }
    }
  }
  if (!patient) return null;
  const d = dist(p, patient);
  const c = base();
  c.yaw = Math.atan2(patient.x - p.x, -(patient.z - p.z));
  if (d > medicRules.reach - 0.35) {
    const s = Math.max(0.1, d);
    c.x = (patient.x - p.x) / s;
    c.z = (patient.z - p.z) / s;
    c.fire = c.aim = false;
    c.sprint = d > 5;
    c.interact = false;
    p.mode = "Rescue";
    return c;
  }
  p.mode = "Dressing";
  return { ...c, x: 0, z: 0, fire: false, aim: false, sprint: false, interact: true };
}
