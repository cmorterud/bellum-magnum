import type { MeleeAttack } from "./melee";

// The bayonet in the first-person view (bayonet plan PR 2). Presentation
// only: reach, timing and damage stay in src/melee.ts.
//
// - Presented: when an enemy is in lunge range or a thrust starts, the rifle
//   swings in so the blade points just under the crosshair.
// - Thrust: the blade drives well forward with the eye pushing in behind it.
// - A blow that lands holds for a beat (hit-stop), jolts the eye, then the
//   blade twists and draws back out.
// - A blow into air over-extends and wobbles back.

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};

export const bladeRules = {
  // Ticks a landed blow holds still before the recovery plays on.
  holdTicks: 2,
  // Presented pose: metres toward the centre/up, degrees of muzzle lift and turn.
  present: { x: -0.11, y: 0.045, z: 0.02, pitch: 4, yaw: 4 },
  // Extra forward drive of a thrust (metres), on top of the old 0.18; more
  // would pull the rifle out of the support hand, so the eye carries the rest.
  drive: 0.12,
  // The thrust's own drive in src/rendering.ts.
  baseDrive: 0.18,
  eyePush: 0.16,
  // Blend speed (per second) toward presented or at rest.
  presentRate: 12,
};

// The tick the thrust pose is drawn at: a landed blow freezes on contact for
// `holdTicks`, then plays on that far behind.
export function heldTick(a: MeleeAttack, tick: number) {
  if (!a.landed || tick < a.strikeTick) return tick;
  return Math.max(a.strikeTick, tick - bladeRules.holdTicks);
}

export type BladeView = {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
  eyePush: number;
  eyePitch: number;
  eyeRoll: number;
  // Metres both shoulders follow the rifle forward in a thrust.
  shoulders: number;
};
export const bladeStill: BladeView = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, eyePush: 0, eyePitch: 0, eyeRoll: 0, shoulders: 0 };

// `present` is the eased 0..1 blend toward the presented pose; `thrust` the
// thrust curve from meleePose (drawn at heldTick).
export function bladeView(a: MeleeAttack | null, tick: number, present: number, thrust: number): BladeView {
  const p = bladeRules.present;
  const view: BladeView = {
    x: p.x * present,
    y: p.y * present,
    z: p.z * present - bladeRules.drive * thrust,
    pitch: p.pitch * present,
    yaw: p.yaw * present,
    roll: 0,
    eyePush: bladeRules.eyePush * thrust,
    eyePitch: 0,
    eyeRoll: 0,
    shoulders: (bladeRules.baseDrive + bladeRules.drive) * thrust * 0.9,
  };
  if (!a || a.kind === "charge" || tick < a.strikeTick) return view;
  const after = tick - a.strikeTick;
  if (a.landed) {
    // The eye jolts on contact and settles; the blade twists and draws out.
    const jolt = Math.exp(-after / 4);
    const twist = ease((after - bladeRules.holdTicks) / 4) * (1 - ease((after - 8) / 8));
    view.eyePitch = -1.6 * jolt;
    view.eyeRoll = 2.2 * jolt;
    view.roll = 28 * twist;
    view.z += 0.05 * twist;
  } else if (a.whiff) {
    // Over-reached into air: the rifle carries on, then wobbles back.
    const w = Math.exp(-after / 7);
    view.z -= 0.08 * w * (1 - Math.exp(-after / 1.5));
    view.roll = 7 * Math.sin(after * 1.3) * w;
    view.pitch -= 3 * w;
  }
  return view;
}

export const presentToward = (current: number, target: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-bladeRules.presentRate * dt));
