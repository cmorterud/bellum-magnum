// How an artillery shell in flight is drawn, the same from the muzzle to the
// burst whichever side owns it (the battery's flight or the simulation's last
// drop): a streak about a frame of its travel long, drawn wider with distance
// so a shell high over the field stays a visible speck instead of vanishing.
import type { Streak } from "./round-wakes";
import type { V3 } from "./engine/vec";

export const shellStreakRules = {
  // Metres of streak per m/s of speed (a frame at 30 fps), within these bounds.
  perSpeed: 1 / 30,
  minLength: 1.6,
  maxLength: 6,
  // Full size out to this distance from the eye, then wider in proportion,
  // up to this many times.
  fullSizeWithin: 70,
  maxWidth: 3.5,
};

/** `id` ties a shell's streaks together from frame to frame, so it drags a wake. */
export function shellStreak(at: V3, velocity: V3, eye?: V3, id?: number): Streak {
  const r = shellStreakRules,
    speed = Math.hypot(velocity.x, velocity.y, velocity.z) || 1;
  const distance = eye ? Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) : 0;
  const width = Math.min(r.maxWidth, Math.max(1, distance / r.fullSizeWithin));
  return {
    x: at.x,
    y: at.y,
    z: at.z,
    dx: velocity.x / speed,
    dy: velocity.y / speed,
    dz: velocity.z / speed,
    length: Math.min(r.maxLength, Math.max(r.minLength, speed * r.perSpeed)) * Math.sqrt(width),
    kind: "shell",
    width,
    id,
    speed,
  };
}
