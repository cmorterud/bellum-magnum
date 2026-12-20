// Shrapnel and smoke: the battery's other two shells (high explosive is the
// default and lives in src/artillery.ts).
//
// Shrapnel bursts in the air above the target, timed fuse, and throws a cone
// of lead balls forward and down along the shell's flight. It digs no crater
// and breaks nothing, but a man standing in the open under it is cut down;
// anything solid between the burst and him (a parapet, a roof, a trench wall
// when the cone comes in steep) stops the balls.
//
// Smoke shells land and burst into the same clouds as a smoke grenade
// (src/smoke.ts), only bigger and longer: eight of them lay a screen.
import type { V3, Vec } from "./engine/vec";
import { groundHeight } from "./map";
import { hitCentres } from "./crouch";
import { concuss } from "./shell-shock";
import type { SmokeCloud } from "./smoke";
import type { Team } from "./sim-types";
import type { MapDefinition } from "./map";
import { navalGun, navalRules } from "./naval-gunfire";
import type { Game } from "./simulation";

export type ShellKind = "shrapnel" | "smoke";
export const shellKinds = ["shrapnel", "smoke"] as const;

export const shrapnelRules = {
  // Fuse height above the ground under the shell, varied per shell.
  height: 9,
  heightSpread: 3,
  // The balls' cone: half-angle about the shell's flight line, and how far
  // they still kill.
  cone: 0.8,
  reach: 26,
  // Damage to a man fully in the cone close under the burst, falling off with
  // distance and towards the cone's edge.
  damage: 105,
  // A man lying flat shows the cone much less of himself.
  prone: 0.45,
  // The crack of the burst shakes those under it, without the earth.
  concussion: 0.32,
  concussionReach: 16,
};

export const smokeShellRules = {
  // Lasts and spreads more than a grenade's cloud (smokeRules).
  lifetime: 45 * 30,
  // How far ahead of the fire for effect the screen is thickest.
  burst: 1.8,
};

// Where a shrapnel shell's fuse fires: the shell's height above the ground
// beneath it, varied a little per shell.
export function shrapnelFuse(shell: { id: number }) {
  const t = ((Math.imul(shell.id, 2654435761) >>> 0) % 1000) / 1000;
  return shrapnelRules.height + (t - 0.5) * shrapnelRules.heightSpread;
}

// The balls' hurt on one man at `to` from a burst at `at` flying along `dir`
// (unit vector), before cover: 0 outside the cone or past its reach.
export function shrapnelWeight(at: V3, dir: V3, to: V3) {
  const dx = to.x - at.x,
    dy = to.y - at.y,
    dz = to.z - at.z;
  const d = Math.hypot(dx, dy, dz);
  if (d >= shrapnelRules.reach || d < 0.01) return 0;
  const cos = (dx * dir.x + dy * dir.y + dz * dir.z) / d;
  const angle = Math.acos(Math.max(-1, Math.min(1, cos)));
  if (angle >= shrapnelRules.cone) return 0;
  return (1 - d / shrapnelRules.reach) ** 0.7 * (1 - (angle / shrapnelRules.cone) ** 2);
}

// The cone's axis: the shell's flight, bent a little further down, as the
// balls carry the shell's speed and the burst's own push.
export function shrapnelAxis(v: { vx: number; vy: number; vz: number }): V3 {
  const x = v.vx,
    y = Math.min(v.vy, -Math.hypot(v.vx, v.vz) * 0.6) * 1.15,
    z = v.vz;
  const n = Math.hypot(x, y, z) || 1;
  return { x: x / n, y: y / n, z: z / n };
}

// A warship's shrapnel (MapDefinition.navalGunfire) comes in flat, at the
// descent the dead-ground check uses (navalRules.descent): the burst sits
// short of the mark and its cone sprays forward along the ground, not down,
// so it sweeps a slope but barely reaches into a trench or a fold. Historically
// the fleet's flat fire made its shrapnel poor at Anzac.
export const navalShrapnelRules = { lead: 14 };
export function shrapnelCone(
  map: MapDefinition,
  team: Team,
  at: V3,
  velocity: { vx: number; vy: number; vz: number },
): { at: V3; dir: V3 } {
  if (map.navalGunfire?.team !== team) return { at, dir: shrapnelAxis(velocity) };
  const gun = navalGun(map, at);
  const dx = at.x - gun.x,
    dz = at.z - gun.z,
    flat = Math.hypot(dx, dz) || 1;
  const down = Math.tan((navalRules.descent * Math.PI) / 180);
  const n = Math.hypot(1, down);
  const dir = { x: dx / flat / n, y: -down / n, z: dz / flat / n };
  const back = Math.min(navalShrapnelRules.lead, flat - 1);
  return { at: { x: at.x - (dx / flat) * back, y: at.y, z: at.z - (dz / flat) * back }, dir };
}
export function burstShrapnel(g: Game, at: V3, dir: V3, actor: number, team: Team) {
  const hits: { target: number; damage: number }[] = [];
  for (const p of g.players) {
    if (p.hp <= 0 || g.tick < p.protectedUntil) continue;
    const ears = Math.hypot(p.x - at.x, p.y + 1 - at.y, p.z - at.z);
    if (ears < shrapnelRules.concussionReach) concuss(g, p, shrapnelRules.concussion * (1 - ears / shrapnelRules.concussionReach), false);
    if (p.tank !== undefined || (p.team === team && p.id !== actor)) continue;
    const probes = hitCentres(p);
    const weight = shrapnelWeight(at, dir, probes[0] ?? { x: p.x, y: p.y + 1, z: p.z });
    if (weight <= 0) continue;
    const exposed = probes.filter((centre) => g.collision.ray(at, centre) >= 0.999).length;
    if (!exposed) continue;
    const damage = Math.ceil(shrapnelRules.damage * weight * (exposed / probes.length) * (p.prone ? shrapnelRules.prone : 1));
    if (damage <= 0) continue;
    hits.push({ target: p.id, damage });
    g.damage(p, damage, actor, team, { kind: "artillery", weapon: "Shrapnel", from: { ...at } });
  }
  return hits;
}

export function burstSmokeShell(g: Game, at: Vec, actor: number, team: Team, shell: number): SmokeCloud {
  const cloud: SmokeCloud = {
    id: ++g.smokeSequence,
    actor,
    team,
    x: at.x,
    z: at.z,
    y: groundHeight(at.x, at.z, g.map) + smokeShellRules.burst,
    bornAt: g.tick,
    expiresAt: g.tick + smokeShellRules.lifetime,
  };
  g.smokeClouds.push(cloud);
  g.emit({
    type: "smokeBloom",
    actor,
    grenade: -shell,
    cloud: cloud.id,
    at: { x: cloud.x, y: cloud.y, z: cloud.z },
    expiresAt: cloud.expiresAt,
  });
  return cloud;
}

export function shellKindLabel(kind: ShellKind | undefined) {
  return kind === "shrapnel" ? "SHRAPNEL" : kind === "smoke" ? "SMOKE" : "HE";
}
