// Hip-fire spread. A shot from the shoulder goes where the sights point; a
// shot from the hip wanders inside a cone that narrows as the weapon comes up
// to the eye. Players and bots fire through the same rule, and a gas mask
// keeps the sights away from the eye, so a masked soldier always fires from
// the hip.
import type { Soldier } from "./sim-types";
import { equippedStats } from "./weapons";
import { armoured, ironRules } from "./iron-rules";
import { aimBlend } from "./weapon-handling";
import type { WeaponRole } from "./weapon-stats";
import { lmgAimedCone, lmgRules, type Brace } from "./lmg-rules";

export const hipFireRules = {
  // Half-angle of the hip-fire cone in radians, by weapon role. A bolt-action
  // rifle fired from the hip on the walk lands within about 1.8 m of the aim
  // point at 30 m, and standing still within 0.85 m (Cody, 2026-12-29: a third
  // tighter than it was, since newcomers fire from the hip and thought the
  // gun was broken). The short carbine and the pistols are handier.
  spread: {
    rifle: 0.04,
    carbine: 0.03,
    // Steadier than the bolt-action, looser than a pistol.
    semiAuto: 0.035,
    // The long guns with glass or a frame on them are for aiming.
    scoped: 0.075,
    // The frame is long and the shooter holds it from below.
    periscope: 0.08,
    pistol: 0.03,
    machineGun: 0.05,
    // Made for the hip: the pellets spread by themselves (WeaponStats.spread).
    shotgun: 0.012,
    submachineGun: 0.03,
    // A long, heavy rifle (or a service rifle loaded for tanks) from the hip.
    antiTank: 0.07,
  } satisfies Partial<Record<WeaponRole, number>>,
  // The generic weapons outside the faction armory.
  generic: { rifle: 0.03, serviceRifle: 0.04, pistol: 0.03, machineGun: 0.05, shotgun: 0.012, smg: 0.03, club: 0 },
  // A light machine gun walks off target while its gunner moves, raised or
  // not, and wanders even with the sights up unless it is braced
  // (src/lmg-handling.ts).
  movingMachineGun: lmgRules.moving,
  // Movement scales the hip cone in proportion to ground speed: standing still
  // steadies it below its listed size, a walk (4.5 m/s) opens it half again,
  // and a sprint (7 m/s) nearly doubles it. Crouching steadies it further.
  still: 0.7,
  perSpeed: 0.8 / 4.5,
  maxMoving: 2,
  // A light machine gun counts as moving above this speed (m/s).
  movingSpeed: 1,
  crouched: 0.8,
  prone: 0.65,
  // A machine gun on the ring of an aeroplane: the mount carries it, so it holds closer than from the hip.
  ring: 0.6,
  // How far up the sights must be before a bot will squeeze the trigger.
  botReady: 0.95,
  // A masked bot also aims worse, not just from the hip: misted glass and
  // narrow eyepieces, as the player sees them. Multiplies the scatter a bot
  // puts on each shot as it fires (not the wobble it waits out before
  // firing), so the mask costs accuracy up close, where the hip cone is
  // small, without making masked bots hold their fire.
  maskedBotAim: 3.5,
};

// A gas mask's eyepieces sit where the sights would: no aiming while one is on
// or going on.
export const maskBlocksAim = (p: Pick<Soldier, "gasMask">) => !!p.gasMask?.worn;

type Shooter = Pick<Soldier, "weapon" | "weaponId" | "aimMotion" | "command" | "vx" | "vz" | "crouched"> & {
  prone?: boolean;
  aloft?: true;
  plate?: number;
  hp?: number;
};
function hipCone(p: Shooter) {
  const role = equippedStats(p)?.role;
  if (role && role in hipFireRules.spread) return hipFireRules.spread[role as keyof typeof hipFireRules.spread];
  return p.weapon === "flamethrower" ? 0 : hipFireRules.generic[p.weapon];
}

// How much ground speed (m/s) widens the hip cone.
export const movementSpread = (speed: number) => Math.min(hipFireRules.maxMoving, hipFireRules.still + hipFireRules.perSpeed * speed);

// Half-angle of the cone a shot fired now lands inside. `brace`: whether a
// light machine gun is set down on its bipod (src/lmg-handling.ts lmgBrace).
export function hipSpread(p: Shooter, tick: number, brace?: Brace) {
  const hip = 1 - Math.max(0, Math.min(1, aimBlend(p, tick)));
  const speed = Math.hypot(p.vx, p.vz),
    moving = speed > hipFireRules.movingSpeed;
  const cone = hipCone(p) * hip * movementSpread(speed) * (p.prone ? hipFireRules.prone : p.crouched ? hipFireRules.crouched : 1);
  // In plate the gun hangs from a sling and is fired on the walk (src/iron-rules.ts).
  if (armoured(p)) return Math.min(ironRules.cone, cone || ironRules.cone);
  if (p.weapon !== "machineGun") return cone;
  if (p.aloft) return Math.max(cone * hipFireRules.ring, lmgAimedCone("rested", false) * (1 - hip));
  // The heavy gun never settles fully at the shoulder unless it rests on something.
  const held = Math.max(cone, lmgAimedCone(brace ?? (p.prone ? "prone" : undefined), p.crouched) * (1 - hip));
  return moving && !brace ? Math.max(held, hipFireRules.movingMachineGun) : held;
}

// A uniform point in the cone, from two draws of the match's random stream.
export function hipFireOffset(p: Shooter, tick: number, random: () => number, brace?: Brace) {
  const spread = hipSpread(p, tick, brace);
  if (spread <= 0) return { yaw: 0, pitch: 0 };
  const angle = random() * Math.PI * 2,
    radius = Math.sqrt(random()) * spread;
  return { yaw: Math.cos(angle) * radius, pitch: Math.sin(angle) * radius };
}

export const maskedBotAim = (p: Pick<Soldier, "gasMask">) => (maskBlocksAim(p) ? hipFireRules.maskedBotAim : 1);

// Bots fire only once the sights are up, unless a mask means they never will be.
export const botSightsReady = (p: Pick<Soldier, "gasMask" | "aimMotion" | "command"> & Partial<Soldier>, tick: number) =>
  maskBlocksAim(p) || armoured(p) || aimBlend(p, tick) >= hipFireRules.botReady;
