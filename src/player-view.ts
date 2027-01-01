import { switchPose, aimBlend, scopeAimTicks } from "./weapon-handling";
import { sightHeight, weaponDesign } from "./weapon-design";
import { scoped } from "./loadouts";
import { eyeHeightOf } from "./crouch";
import { weaponAim } from "./recoil";
import type { Soldier } from "./sim-types";
import type { V3 } from "./engine/vec";
import { heldFitting, type WeaponKind } from "./weapons";

const zoomed = (times: number) => (2 * Math.atan(Math.tan((70 * Math.PI) / 360) / times) * 180) / Math.PI;
/** Four times through the telescope, twice through the light one (src/class-mastery.ts). */
export const scopeZoom = (p: Pick<Soldier, "mastery">) => (p.mastery === "lightScope" ? 2 : 4);
export const scopeFov = (p: Pick<Soldier, "mastery">) => zoomed(scopeZoom(p));
/** Down open sights: nearer through a magnifying sight (src/gun-fittings.ts). */
export const sightZoom = (p: Soldier) => (p.fitting && heldFitting(p)?.zoom) || 1;
const openSights = 50;
export const sightFov = (p: Soldier) => (360 / Math.PI) * Math.atan(Math.tan((openSights * Math.PI) / 360) / sightZoom(p));
export { sightHeight };
export const firstPersonView = (p: Soldier, playerControlled = p.id === 0) =>
  playerControlled && p.hp > 0 && !!(p.command.firstPerson || p.command.aim);
export const sighted = (p: Soldier, tick: number, playerControlled = p.id === 0) =>
  firstPersonView(p, playerControlled) &&
  p.command.aim &&
  !switchPose(p, tick).active &&
  !p.reloadAt &&
  !p.mantle &&
  !p.melee &&
  p.throwUntil <= tick &&
  aimBlend(p, tick) >= 0.99999 &&
  (!scoped(p) || tick - (p.aimSince ?? tick) >= scopeAimTicks(p));

export function viewDirection(yaw: number, pitch: number): V3 {
  return {
    x: Math.sin(yaw) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * Math.cos(pitch),
  };
}

export function viewWeaponPosition(ads: boolean, weapon?: WeaponKind, weaponId?: string): V3 {
  return ads
    ? { x: 0, y: -((weapon && weaponDesign({ weapon, weaponId })?.sight) ?? sightHeight), z: weapon === "serviceRifle" ? -0.4 : -0.32 }
    : { x: 0.18, y: -0.25, z: -0.45 };
}

export function raisedWeaponPosition(p: Soldier, tick: number): V3 {
  const hip = viewWeaponPosition(false, p.weapon),
    aim = viewWeaponPosition(true, p.weapon, p.weaponId),
    blend = aimBlend(p, tick);
  return { x: hip.x + (aim.x - hip.x) * blend, y: hip.y + (aim.y - hip.y) * blend, z: hip.z + (aim.z - hip.z) * blend };
}

export const barrelEnd = (weapon: WeaponKind, weaponId?: string) =>
  weaponDesign({ weapon, weaponId })?.muzzle ??
  (weapon === "serviceRifle" ? -0.7 : weapon === "machineGun" ? -0.77 : weapon === "pistol" ? -0.38 : -0.575);

// Camera-local offsets use the same basis as PlayCanvas's lookAt camera.
export function viewToWorld(p: Soldier, local: V3): V3 {
  const { yaw, pitch } = weaponAim(p);
  const forward = viewDirection(yaw, pitch);
  const up = {
    x: -Math.sin(yaw) * Math.sin(pitch),
    y: Math.cos(pitch),
    z: Math.cos(yaw) * Math.sin(pitch),
  };
  return {
    x: p.x + Math.cos(yaw) * local.x + up.x * local.y - forward.x * local.z,
    y: p.y + eyeHeightOf(p) + (p.periscope?.lift ?? 0) + up.y * local.y - forward.y * local.z,
    z: p.z + Math.sin(yaw) * local.x + up.z * local.y - forward.z * local.z,
  };
}

export function viewMuzzle(p: Soldier, tick: number): V3 {
  const position = raisedWeaponPosition(p, tick);
  return viewToWorld(p, {
    x: position.x,
    y: position.y + 0.025,
    z: position.z + barrelEnd(p.weapon, p.weaponId),
  });
}

// Probe the visible barrel, including its thickness. Pullback is cosmetic;
// authoritative rounds still sweep from the unchanged muzzle and hit cover.
// `lift` (0 at the hip, 1 in the sights) moves the probe onto the eye's line:
// a rifleman aiming over a parapet lifts his muzzle over the lip the sights
// already clear (as the round does, see sightLine in simulation.ts), so only
// cover the eye's own line meets short of the muzzle pulls the rifle back.
export function weaponPullback(eye: V3, muzzle: V3, forward: V3, ray: (from: V3, to: V3) => number, lift = 0) {
  const depth = (muzzle.x - eye.x) * forward.x + (muzzle.y - eye.y) * forward.y + (muzzle.z - eye.z) * forward.z;
  const k = Math.max(0, Math.min(1, lift));
  const tip = {
    x: muzzle.x + (eye.x + forward.x * depth - muzzle.x) * k,
    y: muzzle.y + (eye.y + forward.y * depth - muzzle.y) * k,
    z: muzzle.z + (eye.z + forward.z * depth - muzzle.z) * k,
  };
  let fraction = 1;
  for (const offset of [
    { x: 0, y: 0, z: 0 },
    { x: 0.045, y: 0, z: 0 },
    { x: -0.045, y: 0, z: 0 },
    { x: 0, y: 0.045, z: 0 },
    { x: 0, y: -0.045 * (1 - k), z: 0 },
  ]) {
    fraction = Math.min(
      fraction,
      ray(
        { x: eye.x + offset.x, y: eye.y + offset.y, z: eye.z + offset.z },
        { x: tip.x + offset.x, y: tip.y + offset.y, z: tip.z + offset.z },
      ),
    );
  }
  if (fraction >= 1) return 0;
  return Math.max(0, depth * (1 - Math.max(0, fraction)) + 0.06);
}
