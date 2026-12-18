import { proneAmount } from "./crouch";
import type { RigPose, Vec3 } from "./downed-pose";
import type { Soldier } from "./sim-types";
import { weaponMount } from "./weapons";

// Presentation only: a soldier flat on his belly (src/crouch.ts proneRules),
// propped on the elbows with the rifle shouldered, legs trailing back. The
// root (p.x, p.z) sits under the chest, so the hips lie behind it. Crawling,
// the body rolls a little and the knees draw up in turn. Going down and
// getting up, `amount` eases between this and the upright pose.
const ease = (v: number) => {
  v = Math.max(0, Math.min(1, v));
  return v * v * (3 - 2 * v);
};
// Where the shouldered rifle sits relative to the upper-body joint, in the
// root's upright frame (y up, -z ahead), before turning it into the chest's
// tilted frame.
const rifleAt = { x: 0.13, y: 0.24, z: -0.42 };
const tilt = (v: Vec3, degrees: number): Vec3 => {
  const a = (degrees * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return { x: v.x, y: v.y * c + v.z * s, z: -v.y * s + v.z * c };
};

export const proneHipBack = 0.5;
export function pronePose(
  p: Pick<Soldier, "prone" | "proneAt" | "pitch" | "vx" | "vz" | "id">,
  tick: number,
  crawl: number,
): RigPose | null {
  const amount = proneAmount(p, tick);
  if (amount <= 0) return null;
  // Down on the knees first, then forward onto the elbows.
  const kneel = Math.sin(Math.min(1, amount * 1.6) * Math.PI) * (amount < 0.62 ? 1 : 0.35);
  const flat = ease((amount - 0.25) / 0.75);
  const moving = Math.min(1, Math.hypot(p.vx, p.vz) / 0.6) * flat;
  const push = Math.sin(crawl),
    pushB = Math.sin(crawl + Math.PI);
  const pitchDeg = (p.pitch * 180) / Math.PI;
  const bodyPitch = -88 * flat - 10 * kneel;
  // Chest up on the elbows; aiming high lifts it further.
  const upperPitch = (20 + Math.max(-8, Math.min(14, pitchDeg * 0.45)) - 6 * moving) * flat;
  const net = bodyPitch + upperPitch;
  const tilted = tilt(rifleAt, net);
  const weaponAt = {
    x: weaponMount.x + (tilted.x - weaponMount.x) * flat,
    y: weaponMount.y + (tilted.y - weaponMount.y) * flat,
    z: weaponMount.z + (tilted.z - weaponMount.z) * flat,
  };
  return {
    // Each elbow-and-knee pull surges the body forward and lifts the chest
    // a touch; the hips roll toward the knee that draws up.
    bodyY: 0.94 - 0.4 * kneel * (1 - flat) - 0.78 * flat + 0.025 * Math.abs(push) * moving,
    bodyZ: proneHipBack * flat - 0.06 * Math.sin(crawl * 2) * moving,
    bodyPitch,
    bodyRoll: 9 * push * moving,
    hipsPitch: 0,
    upperPitch,
    upperTwist: -9 * push * moving,
    legs: [
      {
        hip: 70 * kneel * (1 - flat) - 3 * flat,
        knee: -100 * kneel * (1 - flat) - (14 + 60 * Math.max(0, push) * moving) * flat,
        ankle: 30 * kneel * (1 - flat) + 55 * flat,
      },
      {
        hip: 60 * kneel * (1 - flat) - 5 * flat,
        knee: -90 * kneel * (1 - flat) - (8 + 60 * Math.max(0, pushB) * moving) * flat,
        ankle: 30 * kneel * (1 - flat) + 60 * flat,
      },
    ],
    hands: [null, null],
    weapon: "aim",
    weaponAt,
    // Levelled on the sights; carried muzzle-down a little while crawling.
    weaponPitch: pitchDeg - net - 12 * moving,
    support: true,
  };
}
