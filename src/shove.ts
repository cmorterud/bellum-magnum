// A man thrown back by a kick or a slide (src/kick.ts): the flight itself,
// which the room and a co-op page's prediction both walk (src/movement.ts).
import { inWire } from "./map";
import type { Game } from "./simulation";
import type { Shove, Soldier } from "./sim-types";

// This fast at first, easing to `end` over `ticks`: about two metres.
export const shoveRules = { speed: 8, end: 1.5, ticks: 14 };

/** How fast a thrown man flies this tick, or null when he is on his own feet. */
export function shoveVelocity(g: Pick<Game, "tick" | "map">, p: Soldier): { x: number; z: number } | null {
  const s: Shove | undefined = p.shove;
  if (!s) return null;
  const t = Math.min(1, Math.max(0, (g.tick - s.startTick) / shoveRules.ticks));
  if (t >= 1) return null;
  const speed = inWire(p.x, p.z, g.map, p.team) ? shoveRules.end : shoveRules.speed + (shoveRules.end - shoveRules.speed) * t;
  return { x: s.x * speed, z: s.z * speed };
}
