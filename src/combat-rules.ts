import { eyeHeightOf, stanceDrop } from "./crouch";
import { grenadeExplosionProfile } from "./destruction";
import { dominationPost } from "./domination";
import { clamp, type V3, type Vec } from "./engine/vec";
import { dist, groundHeight, hillHeight, type MapDefinition } from "./map";
import { periscopeRules } from "./periscope";
import type { Sector, Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { weaponProfiles } from "./weapons";
import { mapTraits } from "./map-traits";

export const grenadeFuseTicks = 90;
export const grenadeBlastRadius = grenadeExplosionProfile.radius;
export const grenadeRadius = 0.12;
export const collapseDamage = 50;
// Ticks after a soldier is hit by falling masonry before more can hurt them.
export const collapseRepeatTicks = 60;
export const timberPassDamage = 0.5;
// A thin timber partition the round has just struck, and where it exits.
export function timberPassage(map: MapDefinition, at: V3, d: V3): V3 | null {
  const length = Math.hypot(d.x, d.y, d.z);
  if (length < 1e-6) return null;
  const u = { x: d.x / length, y: d.y / length, z: d.z / length };
  const panel = map.boxes.find(
    (b) =>
      b.kind === "wood" &&
      b.architecture?.part === "wall" &&
      !b.architecture.mansard &&
      Math.min(b.w, b.d) <= 0.2 &&
      Math.abs(at.x - b.x) <= b.w / 2 + 0.03 &&
      Math.abs(at.z - b.z) <= b.d / 2 + 0.03 &&
      at.y >= (b.baseY ?? 0) - 0.03 &&
      at.y <= (b.baseY ?? 0) + b.h + 0.03,
  );
  if (!panel) return null;
  let exit = Infinity;
  for (const [p, v, low, high] of [
    [at.x, u.x, panel.x - panel.w / 2, panel.x + panel.w / 2],
    [at.y, u.y, panel.baseY ?? 0, (panel.baseY ?? 0) + panel.h],
    [at.z, u.z, panel.z - panel.d / 2, panel.z + panel.d / 2],
  ] as const)
    if (Math.abs(v) > 1e-9) exit = Math.min(exit, ((v > 0 ? high : low) - p) / v);
  // A grazing round skims along the panel rather than through it.
  if (!(exit >= 0) || exit > 0.6) return null;
  return { x: at.x + u.x * (exit + 0.02), y: at.y + u.y * (exit + 0.02), z: at.z + u.z * (exit + 0.02) };
}
// Throws fly 1.5x faster than they once did along the same arcs: speed is
// scaled by 1.5 and gravity by 1.5^2, so every throw still lands where it
// used to, only sooner.
export const grenadeSpeed = 30;
export const grenadeGravity = 22.5;
export const smokeSpeed = 19.5;
export const minThrowSpeed = 6;
export const projectileSpeed = weaponProfiles.rifle.projectileSpeed;
// How far any carried or mounted round flies before it is spent: past the
// longest shot any battlefield allows (Sawmill Valley's diagonal, dead zone
// and all, is about 444 m; Spring Offensive's about 380 m). Rounds that leave
// the battlefield are dropped sooner.
export const projectileRange = 450;
// A round climbing this high above the battlefield can strike nothing more,
// but on a field where aeroplanes fight (sky.ceiling).
export const projectileCeiling = 120;
// A round past the battlefield's edge, or climbing above anything it could
// strike, flies on unseen; drop it so long reach costs nothing there.
// One fired in from outside, off an aeroplane that goes round the edge of a small map, is still on its way.
export function spentRound(map: MapDefinition, shot: { x: number; y: number; z: number; vx: number; vy: number; vz: number }) {
  return (
    (Math.abs(shot.x) > map.width / 2 + 2 && shot.x * shot.vx >= 0) ||
    (Math.abs(shot.z) > map.depth / 2 + 2 && shot.z * shot.vz >= 0) ||
    (shot.y > (map.sky?.ceiling ?? projectileCeiling) && shot.vy >= 0)
  );
}
export const rifleHeight = (map: MapDefinition, p?: Soldier) => Math.max(0.3, (map.terrain ? 1.65 : 1.45) - stanceDrop(p));
// Where a bot looks for and aims at an enemy. A raised periscope rifle shows
// only its mirror over the parapet, so that is what draws the fire.
export const exposedAimHeight = (map: MapDefinition, p?: Soldier) =>
  p?.periscope && !p.periscope.broken && p.periscope.lift > 0.05
    ? eyeHeightOf(p) + p.periscope.lift + periscopeRules.mirrorAbove
    : Math.max(0.25, (map.terrain ? 1.65 : 1.25) - stanceDrop(p));
// Firing steps this near an open flag are part of its defence.
const stationReach = 15;
// This far in front of his own front trench a man of the attack is out in the field.
const fieldBegins = 8;
export function firingPosition(g: Game, p: Soldier): Vec | undefined {
  const positions = g.map.terrain?.firingPositions?.filter((position) => position.team === p.team);
  // Attacking in attack and defend (only Ypres has firing steps), a side
  // files up to the launch points along its front trench instead, ready to
  // go over in waves at the whistle (src/assault.ts).
  if (g.offensive?.attacker === p.team && positions?.length) {
    // Nobody goes over from there once the first flags are won (src/assault.ts): the last
    // few, too few for a wave of their own, stood on the steps to the end of the battle, a
    // fifth of the side (2026-12-30). They walk after the rest.
    if (g.offensive.phase > 0) return undefined;
    // Men already across fight along the enemy trench to the next flag. A man
    // still on the home side when the side starts deploying across (he
    // spawned a moment before the phase fell) goes to a launch point like any
    // other: no walking route crosses, and without one he stood in the rear
    // trench for the rest of his life.
    if ((p.team === "blue" ? p.x : -p.x) > 0) return undefined;
    const front = g.map.terrain!.trenchLines?.find((l) => l.team === p.team && l.role === "front");
    if (!front?.sections.length) return undefined;
    // Nor does a man out in the field once the attack is on: he makes for the
    // flag, and does not walk back to his trench to wait for the next wave.
    const out = p.team === "blue" ? p.x - Math.max(...front.sections.map((q) => q.x)) : Math.min(...front.sections.map((q) => q.x)) - p.x;
    if (out > fieldBegins && g.offensive.zeroHour?.whistled !== false) return undefined;
    // Eight men to a launch point, the points those facing the flags under
    // attack, so each wave goes over together where it counts.
    const open = (g.offensive.phases[g.offensive.phase] ?? []).map((i) => g.sectors[i]);
    const facing = (q: { z: number; stepZ?: number }) => Math.min(...open.map((f) => Math.abs((q.stepZ ?? q.z) - f.z)), Infinity);
    const points = Math.max(1, Math.min(front.sections.length, Math.ceil(g.teamSize / 8)));
    const chosen = [...front.sections].sort((a, b) => facing(a) - facing(b)).slice(0, points);
    const section = chosen[p.teamIndex % chosen.length],
      side = p.team === "blue" ? -1 : 1;
    return { x: section.x - side * 2, z: section.stepZ ?? section.z };
  }
  // A handful holding one flag keep to the steps about it, not the whole trench (src/hold-line.ts).
  if (g.hold && g.offensive && positions?.length) {
    const flag = g.sectors[g.offensive.phases[g.offensive.phase]?.[0]],
      near = flag ? positions.filter((q) => dist(q, flag) < 26) : [];
    return near[p.teamIndex % Math.max(1, near.length)];
  }
  // The defence mans its front trench only while that trench is what the
  // attack is after. With it lost, men fall back on the next line's flags:
  // Ypres's garrison kept walking back into the trench it had lost, and shot
  // the British as they came up behind it (2026-12-22).
  if (g.offensive && positions?.length) {
    const open = (g.offensive.phases[g.offensive.phase] ?? []).map((i) => g.sectors[i]);
    if (!open.some((f) => positions.some((q) => dist(q, f) < stationReach))) return undefined;
  }
  const original = positions?.[p.teamIndex % positions.length];
  const flagPost = dominationPost(g, p, original);
  if (flagPost) return flagPost;
  if (p.forwardPost) return p.forwardPost;
  if (!original || !g.map.destruction?.revision) return original;
  const intact = (v: Vec) =>
    groundHeight(v.x, v.z, g.map) - hillHeight(v.x, v.z, g.map) + rifleHeight(g.map) >= g.map.terrain!.bankHeight + 0.04;
  if (intact(original)) return original;
  return positions!.filter(intact).sort((a, b) => dist(a, original) - dist(b, original))[0] ?? original;
}
export function resolveTeamSize(map: MapDefinition, requested?: number) {
  if (map.hold) return map.hold.attackers;
  if (map.mission) return map.mission.crew;
  if (map.horde) return map.horde.friends;
  const traits = mapTraits(map),
    fallback = map.offensive?.teamSize ?? map.defaultTeamSize ?? (traits.practice ? 4 : traits.testRange ? 5 : 50);
  return clamp(Number.isFinite(requested) ? Math.round(requested!) : fallback, 1, map.maxTeamSize ?? 50);
}
// More soldiers on an uncontested flag move it faster: each one after the
// first adds a quarter of the base rate, up to twice as fast with five.
export const captureCrowd = { perExtra: 0.25, max: 2 };
export const captureSpeed = (soldiers: number) =>
  soldiers <= 0 ? 0 : Math.min(captureCrowd.max, 1 + captureCrowd.perExtra * (soldiers - 1));
export function capture(s: Sector, blue: boolean | number, red: boolean | number, ticks = 300): Team | null {
  const blues = Number(blue),
    reds = Number(red);
  s.contested = blues > 0 && reds > 0;
  s.capturers = s.contested ? 0 : blues + reds;
  if (!blues === !reds) return null;
  const previous = s.control,
    sign = blues ? 1 : -1;
  s.control = clamp(s.control + (sign * captureSpeed(blues || reds)) / ticks, -1, 1);
  if ((s.owner === "blue" && s.control <= 1e-8) || (s.owner === "red" && s.control >= -1e-8)) {
    s.owner = null;
    s.control = 0;
  }
  if (Math.abs(s.control) > 1 - 1e-8) {
    s.control = sign;
    const team = sign === 1 ? "blue" : "red";
    if (s.owner !== team) {
      s.owner = team;
      return team;
    }
  }
  if (previous === s.control) return null;
  return null;
}
