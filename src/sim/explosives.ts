// Grenades and explosions: the throw, the grenade in flight, the burst and
// what a blast does to soldiers and cover.
//
// Functions here take the Game (src/simulation.ts) as `g`; the Game keeps a
// method of the same name that calls each.
import { raiderRules } from "../missions/raider";
import { blowOutLamps } from "../fort-lamps";
import { damageEmplacements } from "../emplacements";
import { recordHit } from "../hit-reaction";
import { battlePerformance } from "../engine/battle-performance";
import { reactToThreat } from "../combat-reaction";
import { concuss, concussionStrength, shellShockRules } from "../shell-shock";
import { explosionOnTanks, rayTanks } from "../tanks";
import { explosionOnSidecars } from "../sidecar";
import { grenadeLook } from "../grenade-look";
import { stanceDrop, hitCentres } from "../crouch";
import { smokeRules, type SmokeCloud } from "../smoke";
import { blowGun } from "../spy";
import { burstRadius } from "../night";
import { groundHeight } from "../map";
import { deformExplosion, grenadeExplosionProfile, proneShare, type ExplosionProfile } from "../destruction";
import { flagOccupant } from "../domination";
import { clamp, type V3 } from "../engine/vec";
import type { Command } from "../command";
import type { Grenade, Soldier, Team } from "../sim-types";
import {
  grenadeBlastRadius,
  grenadeFuseTicks,
  grenadeGravity,
  grenadeRadius,
  grenadeSpeed,
  minThrowSpeed,
  smokeSpeed,
} from "../combat-rules";
import { blastHorde } from "../horde/hits";
import type { Game } from "../simulation";
import { rifleGrenadeRules } from "../rifle-grenade";
import { blastRoad, strikePillbox } from "../flag-jobs";
import { bigChargeExplosionProfile, chargeExplosionProfile, isSapper } from "../sapper";

// Sweep the center and six points on the grenade shell, including during release.
export function grenadeSweep(g: Game, from: V3, to: V3) {
  let fraction = 1;
  for (const offset of [
    { x: 0, y: 0, z: 0 },
    ...(["x", "y", "z"] as const).flatMap((axis) =>
      [-grenadeRadius, grenadeRadius].map((sign) => ({
        x: 0,
        y: 0,
        z: 0,
        [axis]: sign,
      })),
    ),
  ])
    fraction = Math.min(
      fraction,
      g.collision.ray(
        { x: from.x + offset.x, y: from.y + offset.y, z: from.z + offset.z },
        { x: to.x + offset.x, y: to.y + offset.y, z: to.z + offset.z },
      ),
      // Keep tiny sweeps outside the authoritative height field even when
      // the engine's short ray begins within a collider's contact tolerance.
      g.grenadeCollision.ray(
        { x: from.x + offset.x, y: from.y + offset.y, z: from.z + offset.z },
        { x: to.x + offset.x, y: to.y + offset.y, z: to.z + offset.z },
      ),
    );
  // Grenades bounce off tanks and can come to rest on the roof.
  if (g.tanks.list.length) fraction = Math.min(fraction, rayTanks(g, from, to).t);
  return fraction;
}

/** He draws his arm back. A bot does as a player does, so that he is seen to before his grenade flies. */
export function windUp(g: Game, p: Soldier, c: Command) {
  const speed = g.humanPlayerIds.includes(p.id) ? undefined : c.throwSpeed;
  p.throwAction = { startTick: g.tick, releaseTick: g.tick + 6, smoke: !!c.smoke, released: false, ...(speed !== undefined && { speed }) };
  p.throwUntil = g.tick + 21;
  p.nextGrenade = g.tick + 30;
  p.protectedUntil = 0;
}
/** Lets it go when his arm comes through, unless something has stopped him. */
export function releaseThrow(g: Game, p: Soldier) {
  if (p.throwAction && g.tick >= p.throwUntil) p.throwAction = null;
  const action = p.throwAction;
  if (!action || action.released || g.tick < action.releaseTick) return;
  action.released = true;
  if (!p.mantle && !p.melee && !p.reloadAt && g.tick >= p.staggerUntil) g.throwGrenade(p, action.smoke, action.speed);
  else {
    p.throwAction = null;
    p.throwUntil = g.tick;
  }
}
export function throwGrenade(g: Game, p: Soldier, smoke = false, botSpeed?: number) {
  // On a raid the smoke key throws an empty tin (src/missions/raider.ts).
  const tin = smoke && !!g.map.mission?.raid;
  const speed = tin
    ? raiderRules.tinSpeed
    : smoke
      ? smokeSpeed
      : botSpeed && !g.humanPlayerIds.includes(p.id)
        ? clamp(botSpeed, minThrowSpeed, grenadeSpeed)
        : grenadeSpeed;
  const human = g.humanPlayerIds.includes(p.id);
  // A planned bot frag may skim low through a doorway.
  const elevation = human ? clamp(p.pitch + 0.1, -1.1, 1.25) : clamp(p.pitch + 0.65, botSpeed && !smoke ? 0.05 : 0.15, 1.25);
  // Timber can extend slightly beyond the height-field bank. Find clearance
  // within the soldier's footprint before releasing; never start inside it.
  const origin = {
    x: p.x + (human ? Math.cos(p.yaw) * 0.16 : 0),
    y: p.y + (human ? 1.73 : 1.8) - stanceDrop(p),
    z: p.z + (human ? Math.sin(p.yaw) * 0.16 : 0),
  };
  const from = [
    origin,
    {
      ...origin,
      x: origin.x - Math.sin(p.yaw) * 0.35,
      z: origin.z + Math.cos(p.yaw) * 0.35,
    },
    {
      ...origin,
      x: origin.x + Math.sin(p.yaw) * 0.35,
      z: origin.z - Math.cos(p.yaw) * 0.35,
    },
    { ...origin, y: origin.y + 0.4 },
  ].find(
    (candidate) =>
      (!human || g.grenadeSweep({ x: p.x, y: origin.y, z: p.z }, candidate) >= 1) &&
      (["x", "y", "z"] as const).every((axis) =>
        [-1, 1].every((sign) => {
          const edge = {
            ...candidate,
            [axis]: candidate[axis] + sign * (grenadeRadius + 0.02),
          };
          return (
            g.collision.ray(candidate, edge) >= 1 &&
            g.collision.ray(edge, candidate) >= 1 &&
            g.grenadeCollision.ray(candidate, edge) >= 1 &&
            g.grenadeCollision.ray(edge, candidate) >= 1
          );
        }),
      ),
  );
  if (!from) return;
  const desired = {
    x: from.x + Math.sin(p.yaw) * (human ? Math.cos(p.pitch) * 0.32 : 0.55),
    y: from.y + (human ? Math.sin(p.pitch) * 0.32 : 0.15),
    z: from.z - Math.cos(p.yaw) * (human ? Math.cos(p.pitch) * 0.32 : 0.55),
  };
  const f = Math.max(0, g.grenadeSweep(from, desired) - 0.03);
  const grenade: Grenade = {
    id: ++g.grenadeSequence,
    actor: p.id,
    team: p.team,
    x: from.x + (desired.x - from.x) * f,
    y: from.y + (desired.y - from.y) * f,
    z: from.z + (desired.z - from.z) * f,
    vx: Math.sin(p.yaw) * Math.cos(elevation) * speed,
    vy: Math.sin(elevation) * speed,
    vz: -Math.cos(p.yaw) * Math.cos(elevation) * speed,
    bornAt: g.tick,
    explodeAt: g.tick + (tin ? 180 : smoke ? smokeRules.fuse : grenadeFuseTicks),
    ...(tin
      ? { kind: "tin" as const }
      : smoke
        ? { kind: "smoke" as const }
        : isSapper(p)
          ? { kind: "charge" as const, ...(p.mastery === "bigCharge" && { big: true as const }) }
          : {}),
  };
  if (smoke) {
    p.smokes--;
    const mission = g.assaults.missions.find((m) => m.id === p.assaultId);
    if (mission)
      mission.screens[mission.progress[p.id]] = {
        actor: p.id,
        tick: g.tick,
      };
  } else p.grenades--;
  p.protectedUntil = 0;
  p.throwUntil = g.tick + 15;
  p.nextGrenade = g.tick + 24;
  g.grenades.push(grenade);
  g.emit({
    type: smoke ? "smokeThrow" : "grenadeThrow",
    actor: p.id,
    grenade: grenade.id,
    from: { x: grenade.x, y: grenade.y, z: grenade.z },
    velocity: { x: grenade.vx, y: grenade.vy, z: grenade.vz },
    explodeAt: grenade.explodeAt,
  });
}

const grenadeSubsteps = 4;
export function advanceGrenades(g: Game) {
  const active: Grenade[] = [],
    substeps = grenadeSubsteps * g.stepTicks;
  for (const grenade of g.grenades) {
    if (
      g.tick >= grenade.explodeAt &&
      (grenade.kind !== "smoke" || grenade.y - groundHeight(grenade.x, grenade.z, g.map) < 0.5 || g.tick - grenade.bornAt >= 180)
    ) {
      g.explodeGrenade(grenade);
      continue;
    }
    if (grenade.bornAt < g.tick) {
      let bounced = false;
      // Short, axis-separated sweeps give banks/walls a deterministic bounce.
      for (let substep = 0; substep < substeps; substep++) {
        const dt = 1 / 120;
        grenade.vy -= grenadeGravity * dt;
        for (const [axis, velocity] of [
          ["x", "vx"],
          ["z", "vz"],
          ["y", "vy"],
        ] as const) {
          const delta = grenade[velocity] * dt;
          if (Math.abs(delta) < 1e-8) continue;
          const from = { x: grenade.x, y: grenade.y, z: grenade.z };
          const to = { ...from, [axis]: from[axis] + delta };
          const f = g.grenadeSweep(from, to);
          grenade[axis] += delta * (f < 1 ? Math.max(0, f - 0.003 / Math.abs(delta)) : 1);
          if (f < 1) {
            // A rifle grenade bursts where it strikes (src/rifle-grenade.ts).
            if (grenade.kind === "rifle" && g.tick - grenade.bornAt >= rifleGrenadeRules.armTicks) grenade.explodeAt = g.tick;
            if (grenade.kind === "tin") grenade.explodeAt = Math.min(grenade.explodeAt, g.tick + raiderRules.clatter);
            if (Math.abs(grenade[velocity]) > 2.25) bounced = true;
            grenade[velocity] *= -0.38;
            if (axis === "y") {
              grenade.vx *= 0.7;
              grenade.vz *= 0.7;
              if (Math.abs(grenade.vy) < 0.9) grenade.vy = 0;
            }
          }
        }
      }
      if (bounced)
        g.emit({
          type: "grenadeBounce",
          actor: grenade.actor,
          grenade: grenade.id,
          at: { x: grenade.x, y: grenade.y, z: grenade.z },
        });
    }
    active.push(grenade);
  }
  g.grenades = active;
}

export function explodeGrenade(g: Game, grenade: Grenade) {
  if (grenade.gun !== undefined) return blowGun(g, grenade);
  if (grenade.kind === "tin") {
    g.emit({ type: "mission", phase: "tin", actor: grenade.actor, at: { x: grenade.x, y: grenade.y, z: grenade.z } });
    return;
  }
  if (grenade.kind === "smoke") {
    const cloud: SmokeCloud = {
      id: ++g.smokeSequence,
      actor: grenade.actor,
      team: grenade.team,
      x: grenade.x,
      z: grenade.z,
      y: Math.max(grenade.y, groundHeight(grenade.x, grenade.z, g.map)) + 1.4,
      bornAt: g.tick,
      expiresAt: g.tick + smokeRules.lifetime,
    };
    g.smokeClouds.push(cloud);
    g.emit({
      type: "smokeBloom",
      actor: grenade.actor,
      grenade: grenade.id,
      cloud: cloud.id,
      at: { x: cloud.x, y: cloud.y, z: cloud.z },
      expiresAt: cloud.expiresAt,
    });
    return;
  }
  const at = { x: grenade.x, y: grenade.y, z: grenade.z };
  const charge = grenade.kind === "charge" && (grenade.big ? bigChargeExplosionProfile : chargeExplosionProfile);
  const hits = g.explode(
    at,
    grenade.actor,
    grenade.team,
    charge || { ...grenadeExplosionProfile, label: grenade.kind === "rifle" ? "Rifle grenade" : grenadeLook(g.map, grenade.team).name },
  );
  if (charge) blastRoad(g, at, grenade.actor);
  g.emit({
    type: "grenadeExplosion",
    actor: grenade.actor,
    grenade: grenade.id,
    at,
    radius: charge ? charge.radius : grenadeBlastRadius,
    hits,
  });
}

export function explode(g: Game, at: V3, actor: number, team: Team | null, profile: ExplosionProfile) {
  const hits: { target: number; damage: number }[] = [];
  strikePillbox(g, at, actor, profile);
  blowOutLamps(g, at, profile.radius);
  // At night the flash shows the ground around it for a moment (src/night.ts).
  if (g.map.night) {
    g.bursts.push({ x: at.x, z: at.z, tick: g.tick, radius: burstRadius(profile.radius) });
    if (g.bursts.length > 16) g.bursts.shift();
  }
  for (const p of g.players) {
    if (p.hp > 0 && g.tick >= p.protectedUntil) {
      const reach = profile.radius * 1.8;
      const distance = Math.hypot(p.x - at.x, p.y + 1 - at.y, p.z - at.z);
      if (distance < Math.max(reach, profile.radius * shellShockRules.reach)) {
        const sheltered = g.collision.ray(at, { x: p.x, y: p.y + 1, z: p.z }) < 0.98;
        if (distance < reach) reactToThreat(g, p, at, "blast", (1 - distance / reach) * (sheltered ? 0.3 : 1));
        concuss(g, p, concussionStrength(profile, distance, sheltered), sheltered);
      }
    }
    if (p.hp <= 0 || p.tank !== undefined || (p.team === team && p.id !== actor && !profile.friendlyFire) || g.tick < p.protectedUntil)
      continue;
    const distance = Math.hypot(p.x - at.x, p.y + (p.prone ? 0.2 : p.crouched ? 0.6 : 0.9) - at.y, p.z - at.z);
    if (distance >= profile.radius) continue;
    const probes = hitCentres(p);
    const exposed = probes.filter((centre) => g.collision.ray(at, centre) >= 0.999).length;
    const rawDamage = Math.ceil(profile.damage * (1 - distance / profile.radius));
    const artillery = profile.kind.startsWith("artillery");
    if (artillery) {
      g.artilleryAudit.exposedSoldiers++;
      if (exposed < probes.length) g.artilleryAudit.coveredSoldiers++;
    }
    if (!exposed) {
      if (artillery) g.artilleryAudit.damagePrevented += rawDamage;
      continue;
    }
    const damage = Math.ceil(
      profile.damage *
        (1 - distance / profile.radius) *
        (profile.partialCover ? exposed / probes.length : 1) *
        (p.prone ? proneShare(profile, distance) : 1),
    );
    const capturing = g.scoring === "domination" && g.sectors.some((s) => s.owner !== p.team && flagOccupant(g, p, s));
    hits.push({ target: p.id, damage });
    const hpBefore = p.hp;
    g.damage(p, damage, actor, team, {
      kind: artillery ? "artillery" : "grenade",
      weapon:
        profile.label ??
        (artillery
          ? profile.kind === "artillery-ambient"
            ? "Stray shell"
            : profile.kind === "artillery-boundary"
              ? "Left the map"
              : "Artillery strike"
          : profile.kind === "tank-shell"
            ? "Tank gun"
            : "Fragmentation grenade"),
      from: { ...at },
    });
    if (p.hp > 0 && p.hp < hpBefore) recordHit(p, g.tick, "blast", at, { x: p.x, y: p.y + 1, z: p.z }, 1 - distance / profile.radius);
    if (artillery) {
      g.artilleryAudit.damagePrevented += rawDamage - damage;
      if (p.hp <= 0) {
        g.artilleryAudit.deaths++;
        if (capturing) g.artilleryAudit.captureInterruptions++;
      }
    }
  }
  blastHorde(g, at, profile.radius, profile.damage, actor);
  damageEmplacements(g, at, profile.radius, profile.damage);
  explosionOnTanks(g, at, actor, team, profile);
  explosionOnSidecars(g, at, actor, team, profile);
  const deformStart = battlePerformance.begin();
  const change = deformExplosion(
    g.map,
    at,
    profile,
    (a, b) => g.collision.ray(a, b),
    g.stepping ? (settle) => g.settling.push({ actor, settle }) : undefined,
  );
  battlePerformance.end("explosionDeform", deformStart);
  const applyStart = battlePerformance.begin();
  if (change) g.applyDestruction(actor, change);
  battlePerformance.end("explosionApply", applyStart);
  return hits;
}
