// How an aeroplane of 1918 flies here: the pilot looks where he wants to go and
// the machine banks and pulls round after him. One step of it, with no idea of
// who is flying, so the enemy's scouts fly by the same rules.
import { angleDelta } from "../awareness";
import type { V3 } from "../engine/vec";

export interface Flying extends V3 {
  yaw: number;
  /** Nose up, and banked to the right, in radians. */
  pitch: number;
  roll: number;
  /** Metres a second through the air, and how far the engine is open, 0 to 1. */
  speed: number;
  throttle: number;
  /** On its wheels. */
  ground?: boolean;
}
export interface Handling {
  /** Flat out and level, and where the wings stop holding her up, m/s. */
  top: number;
  stall: number;
  /** What the engine pulls, m/s². */
  pull: number;
  /** The steepest bank, how fast she rolls into it and how hard she turns there. */
  bank: number;
  rolls: number;
  turns: number;
  /** How fast the nose comes up or down, radians a second. */
  nods: number;
}
export const handling = {
  brisfit: { top: 54, stall: 19, pull: 6.2, bank: 1.22, rolls: 2.7, turns: 1.55, nods: 0.95 },
  albatros: { top: 51, stall: 19, pull: 5.6, bank: 1.08, rolls: 2.2, turns: 1.3, nods: 0.8 },
  // The men who lead them: the red triplane, a black Albatros with a bigger engine, and the two blue triplanes.
  triplane: { top: 50, stall: 17, pull: 6.6, bank: 1.25, rolls: 3, turns: 1.7, nods: 1 },
  black: { top: 56, stall: 20, pull: 6.6, bank: 1.1, rolls: 2.3, turns: 1.25, nods: 0.95 },
  brother: { top: 50, stall: 17, pull: 6.4, bank: 1.25, rolls: 3, turns: 1.6, nods: 1 },
} satisfies Record<string, Handling>;
export type AeroplaneKind = keyof typeof handling;

export const flightRules = {
  gravity: 9.81,
  /** From the middle of the machine down to the ground under its wheels. */
  gear: 1.75,
  /** She will touch down in one piece when she sinks slower than this (m/s) and is banked and nosed over less than this. */
  sink: 7.5,
  tilt: 0.6,
  nose: -0.3,
};

export interface Aim {
  yaw: number;
  pitch: number;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Where the nose points. */
export const heading = (p: { yaw: number; pitch: number }): V3 => ({
  x: Math.sin(p.yaw) * Math.cos(p.pitch),
  y: Math.sin(p.pitch),
  z: -Math.cos(p.yaw) * Math.cos(p.pitch),
});
/** The way to look from one place at another. */
export const toward = (from: V3, to: V3): Aim => ({
  yaw: Math.atan2(to.x - from.x, from.z - to.z),
  pitch: Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z)),
});

/** Flies her on `dt` seconds. `floor` is the height of the ground under her. Returns "crash" when she meets it badly. */
export function fly(p: Flying, aim: Aim, h: Handling, floor: number, dt: number): "crash" | undefined {
  const F = flightRules,
    drag = h.pull / (h.top * h.top);
  p.speed += (h.pull * p.throttle - drag * p.speed * p.speed - F.gravity * 0.8 * Math.sin(p.pitch) * (p.ground ? 0 : 1)) * dt;
  const rest = floor + F.gear;
  if (p.ground) {
    // Rolling: she answers the rudder a little, brakes on her tail skid with the engine shut, and leaves when she is ready.
    p.speed = Math.max(0, p.speed - (p.throttle < 0.1 ? 3.6 : 0.5) * dt);
    p.yaw += clamp(angleDelta(p.yaw, aim.yaw), -0.6, 0.6) * Math.min(1, p.speed / 9) * dt;
    p.roll *= 1 - Math.min(1, 5 * dt);
    // Tail down till she has some way on.
    const sit = p.speed > 13 ? 0 : 0.16 * (1 - p.speed / 13);
    p.pitch += (sit - p.pitch) * Math.min(1, 3 * dt);
    p.x += Math.sin(p.yaw) * p.speed * dt;
    p.z -= Math.cos(p.yaw) * p.speed * dt;
    p.y = rest;
    if (p.speed > h.stall + 2 && aim.pitch > 0.03) {
      p.ground = false;
      p.pitch = Math.max(p.pitch, 0.05);
      p.y += 0.05;
    }
    return undefined;
  }
  // Below her stalling speed the wings let go: she falls off, nose down, till she has way on again.
  const held = clamp((p.speed - h.stall * 0.8) / (h.stall * 0.35), 0, 1);
  const off = angleDelta(p.yaw, aim.yaw),
    want = clamp(off * 2.6, -h.bank, h.bank) * (0.35 + 0.65 * held);
  p.roll += clamp((want - p.roll) * 5, -h.rolls, h.rolls) * dt;
  p.yaw += ((F.gravity * Math.tan(clamp(p.roll, -1.3, 1.3)) * h.turns) / Math.max(24, p.speed)) * held * dt;
  // The last of the turn is the rudder's: she comes straight onto the mark.
  p.yaw += clamp(off, -0.2, 0.2) * 1.4 * held * dt;
  const up = held < 1 ? Math.min(aim.pitch, -0.5 + held * 0.6) : aim.pitch;
  p.pitch += clamp((up - p.pitch) * 3, -h.nods, h.nods) * dt;
  p.pitch = clamp(p.pitch, -1.15, 1.1);
  const n = heading(p),
    fall = (1 - held) * 7;
  p.x += n.x * p.speed * dt;
  p.y += (n.y * p.speed - fall) * dt;
  p.z += n.z * p.speed * dt;
  if (p.y > rest) return undefined;
  if (n.y * p.speed - fall < -F.sink || Math.abs(p.roll) > F.tilt || p.pitch < F.nose) return "crash";
  p.ground = true;
  p.y = rest;
  return undefined;
}
