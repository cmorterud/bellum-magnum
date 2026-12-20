// Earth coming down after a close shell burst: what the man under it sees and
// hears, apart from the clods that strike his own view (src/app/shell-shock-view.ts).
// The burst throws its column up; a second or two later grit, clods and a
// sifting curtain of dust come down all round him, thickest on the burst's
// side, pattering on the ground and his helmet. Presentation only: nothing
// here touches the simulation.
import type { BlastKind } from "./battle-fx";
import type { V3 } from "./engine/vec";

export const earthRainRules = {
  // How far from the burst the earth still comes down on him, by burst.
  reach: { heavy: 30, field: 24, tankShell: 16, mortar: 14, grenade: 0 } as Record<BlastKind, number>,
  // Below this he only sees the column; the rain is for the close ones.
  least: 0.08,
  // Falling grit streaks, clods and dust curtains at full strength ("high").
  grit: 120,
  clods: 26,
  dust: 8,
  // Around the eye: the ring it lands in, and how high above the ground
  // each piece starts its drop.
  near: 1.5,
  far: 10,
  lowest: 4,
  highest: 9,
  // Seconds after the burst the first earth starts down (the column's rise),
  // and over how long the rest follows.
  delay: 0.45,
  spread: 1.8,
  // Share of the rain drawn from the burst's side of him.
  burstSide: 0.65,
};

// 0..1: how much earth a burst of `kind` at `at` brings down on an eye at
// `eye`, falling off a little faster than the distance.
export function earthRainStrength(at: V3, eye: V3, kind: BlastKind): number {
  const reach = earthRainRules.reach[kind];
  if (!(reach > 0)) return 0;
  const d = Math.hypot(at.x - eye.x, at.z - eye.z);
  if (d >= reach) return 0;
  const k = (1 - d / reach) ** 1.3;
  return k < earthRainRules.least ? 0 : k;
}

// How long a piece dropped from `height` metres at `speed` takes to reach the
// ground, slowed by `drag` (per second, as BattleFxCore's particles are): a few
// steps of the same integration, so its dust puff and patter come on time.
export function earthFallSeconds(height: number, speed = 1.2, drag = 0.6) {
  let y = height,
    v = -speed,
    t = 0;
  const dt = 1 / 60;
  while (y > 0 && t < 5) {
    v = v * Math.exp(-drag * dt) - 9.8 * dt;
    y += v * dt;
    t += dt;
  }
  return t;
}
