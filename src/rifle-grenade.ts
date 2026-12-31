// The rifleman's rifle grenade: with the sights up, the grenade key fires a
// bomb from a cup discharger on the muzzle (the British No. 36 from its cup,
// the French Vivien-Bessières, the German Karabinergranate) instead of
// throwing one by hand. It flies twice as far as a throw along the line the
// sights rest on, lifted a little, and bursts where it lands. Three a life,
// apart from the hand grenades.
import type { Command } from "./command";
import type { Game } from "./simulation";
import type { Grenade, Soldier } from "./sim-types";
import { classOf, standardSupply } from "./soldier-classes";
import { grenadeGravity, grenadeSpeed } from "./combat-rules";
import { eyeHeightOf } from "./crouch";
import { weaponAim } from "./recoil";

export const rifleGrenadeRules = {
  perLife: standardSupply.rifleGrenades,
  // Launch speed: about 90 m at the best angle, against 40 m for a throw.
  speed: grenadeSpeed * 1.5,
  // The cup throws a little above the line of the sights.
  lift: 0.12,
  // The steepest a bomb leaves the cup: the steepest the sights go (1.1) and the lift.
  maxElevation: 1.22,
  // It can't burst on the parapet in front of the muzzle, and gives up in flight after this long.
  armTicks: 5,
  fuseTicks: 6 * 30,
  // Ticks before the rifle can fire or launch again.
  recoverTicks: 40,
  // Bots fire one at a hidden enemy between these ranges (hand throws go to 25 m).
  botMinRange: 22,
  botMaxRange: 85,
  // A bot waits this long between his own rifle grenades.
  botGapTicks: 30 * 30,
};

export const firesRifleGrenades = (p: Pick<Soldier, "loadout">) => classOf(p) === "rifleman";

/** Whether the grenade key launches a rifle grenade now rather than throwing one. */
export const rifleGrenadeReady = (p: Soldier, c: Pick<Command, "aim" | "smoke">) =>
  !c.smoke && c.aim && firesRifleGrenades(p) && p.weapon === "serviceRifle" && p.equippedSlot !== "sidearm" && (p.rifleGrenades ?? 0) > 0;

export function launchRifleGrenade(g: Game, p: Soldier) {
  const { yaw, pitch } = weaponAim(p);
  const elevation = Math.max(-0.6, Math.min(rifleGrenadeRules.maxElevation, pitch + rifleGrenadeRules.lift));
  const eye = p.y + eyeHeightOf(p);
  const from = { x: p.x + Math.sin(yaw) * 0.9, y: eye - 0.05 + Math.sin(pitch) * 0.9, z: p.z - Math.cos(yaw) * 0.9 };
  // From behind a wall the bomb leaves where the muzzle can reach.
  const clear = g.grenadeSweep({ x: p.x, y: eye - 0.05, z: p.z }, from);
  const start = {
    x: p.x + (from.x - p.x) * Math.max(0, clear - 0.05),
    y: eye - 0.05 + (from.y - (eye - 0.05)) * Math.max(0, clear - 0.05),
    z: p.z + (from.z - p.z) * Math.max(0, clear - 0.05),
  };
  const speed = rifleGrenadeRules.speed;
  const grenade: Grenade = {
    id: ++g.grenadeSequence,
    actor: p.id,
    team: p.team,
    ...start,
    vx: Math.sin(yaw) * Math.cos(elevation) * speed,
    vy: Math.sin(elevation) * speed,
    vz: -Math.cos(yaw) * Math.cos(elevation) * speed,
    bornAt: g.tick,
    explodeAt: g.tick + rifleGrenadeRules.fuseTicks,
    kind: "rifle",
  };
  p.rifleGrenades = (p.rifleGrenades ?? 0) - 1;
  p.protectedUntil = 0;
  p.nextShot = Math.max(p.nextShot, g.tick + rifleGrenadeRules.recoverTicks);
  p.nextGrenade = g.tick + rifleGrenadeRules.recoverTicks;
  p.lastShotAt = g.tick;
  g.grenades.push(grenade);
  g.emit({
    type: "grenadeThrow",
    actor: p.id,
    grenade: grenade.id,
    from: { x: grenade.x, y: grenade.y, z: grenade.z },
    velocity: { x: grenade.vx, y: grenade.vy, z: grenade.vz },
    explodeAt: grenade.explodeAt,
    launched: true,
  });
}

/**
 * The launch angle (above level) that lands a rifle grenade `range` metres
 * off and `rise` metres up, on the high arc that drops over cover, or null
 * when it can't reach.
 */
export function rifleGrenadeElevation(range: number, rise: number): number | null {
  const v = rifleGrenadeRules.speed,
    v2 = v * v,
    g = grenadeGravity;
  const root = v2 * v2 - g * (g * range * range + 2 * rise * v2);
  if (root < 0 || range <= 0) return null;
  const high = Math.atan((v2 + Math.sqrt(root)) / (g * range));
  return high > rifleGrenadeRules.maxElevation ? Math.atan((v2 - Math.sqrt(root)) / (g * range)) : high;
}
