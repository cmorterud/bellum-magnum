// A bot's hold on one enemy: how sure it is, where it last saw him, how fast
// he seemed to move, and when it may look or pull the trigger again. Any
// game's bots can keep one per soldier; the game decides when a soldier can
// notice another (view, masks, gunshots) and feeds what it sees here.
import { ticksPerSecond } from "../engine/tick";
import type { V3 } from "../engine/vec";

export interface Awareness {
  confidence: number;
  visible: boolean;
  observed: V3 | null;
  velocity: { x: number; z: number };
  seenAt: number;
  nextLook: number;
  nextTrigger: number;
  stringShots: number;
}
export const freshAwareness = (): Awareness => ({
  confidence: 0,
  visible: false,
  observed: null,
  velocity: { x: 0, z: 0 },
  seenAt: -1000,
  nextLook: 0,
  nextTrigger: 0,
  stringShots: 0,
});
/** A repeatable number in [0, 1) for one soldier at one tick (salt picks the question). */
export function seededSample(id: number, tick: number, salt: number) {
  let n = Math.imul(id + 1, 374761393) ^ Math.imul(tick + salt, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
export function turnToward(from: number, to: number, rate: number) {
  return from + Math.max(-rate, Math.min(rate, angleDelta(from, to)));
}
/** The enemy seen at (x, aimY, z) this tick: his apparent velocity (eased, at most 7 m/s each way) and where he was. */
export function trackTarget(a: Awareness, tick: number, x: number, aimY: number, z: number) {
  if (a.observed && a.seenAt >= 0) {
    const seconds = Math.max(1 / ticksPerSecond, (tick - a.seenAt) / ticksPerSecond);
    const vx = Math.max(-7, Math.min(7, (x - a.observed.x) / seconds));
    const vz = Math.max(-7, Math.min(7, (z - a.observed.z) / seconds));
    a.velocity.x += (vx - a.velocity.x) * 0.35;
    a.velocity.z += (vz - a.velocity.z) * 0.35;
  }
  a.observed = { x, y: aimY, z };
  a.visible = true;
  a.seenAt = tick;
}
