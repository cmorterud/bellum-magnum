import { canalDepthInto, dist, groundHeight, swimmingAt, type MapDefinition } from "./map";
import type { Command } from "./command";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

// Swimming the canal at Nimy (src/village-map.ts): chest deep and slow, the
// rifle carried clear of the water and not fired. Soldiers climb out only by
// the landing steps, the crossings, or a swing span once it is shut.
export const swimRules = {
  // Metres a second through the water: a strong breaststroke in uniform.
  speed: 1.5,
  // How much longer a planner reckons a metre swum than a metre walked: the
  // walking pace over the swimming pace, and more for being shot at with no
  // way to answer.
  routeCost: 12,
};

export function swimming(map: MapDefinition, p: Vec & { y?: number }) {
  if (!map.canal) return false;
  return swimmingAt(p.x, p.z, p.y ?? groundHeight(p.x, p.z, map), map);
}

/** Whether a man sent to this place would stand in the canal: no post, and no place in a line. */
export function inTheWater(map: MapDefinition, at: Vec & { y?: number }) {
  return !!map.canal && at.y === undefined && swimmingAt(at.x, at.z, groundHeight(at.x, at.z, map), map);
}

// No bridge or barge between two points in the water.
function openWater(map: MapDefinition, a: Vec, b: Vec) {
  const n = Math.ceil(dist(a, b) * 2);
  for (let i = 1; i < n; i++) if (canalDepthInto(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, map) < -1) return false;
  return true;
}

/**
 * The way out of the water by the landing steps: the foot of a flight, and the
 * bank above it. Only a flight he can swim to counts, since a shut bridge or a
 * barge cuts the canal into lengths; of those, one near him and on his way.
 */
export function wayAshore(map: MapDefinition, p: Vec, goal?: Vec): Vec[] {
  let best: Vec[] = [],
    least = Infinity;
  for (const r of map.terrain?.ramps ?? []) {
    if (!map.canal || r.low > map.canal.bed + 0.01) continue;
    const foot = { x: r.x - r.direction * (r.w / 2 - 0.5), z: r.z },
      top = { x: r.x + r.direction * (r.w / 2 + 1), z: r.z };
    const far = dist(p, foot) + (goal ? dist(top, goal) * 0.5 : 0) + (openWater(map, p, foot) ? 0 : 1000);
    if (far < least) [best, least] = [[foot, top], far];
  }
  return best;
}

// Where shelling has broken the quay's kerb a man could slide off the bank.
const brinkRules = { ahead: 1, drop: 0.6 };
/** A bot on the bank goes along the edge of the canal, not over it; he goes in by the steps. */
export function mindTheBrink(g: Game, p: Soldier, c: Command) {
  const map = g.map,
    speed = Math.hypot(c.x, c.z);
  if (!map.canal || !map.terrain || speed < 0.01 || p.hop || p.fall || canalDepthInto(p.x, p.z, map) < -3) return;
  // Already down the broken edge, he can only go on into the water, and round by the steps.
  if (p.y < map.terrain.bankHeight - brinkRules.drop) return;
  const over = (x: number, z: number) => {
    const ax = p.x + x * brinkRules.ahead,
      az = p.z + z * brinkRules.ahead;
    return canalDepthInto(ax, az, map) > -0.5 && groundHeight(ax, az, map) < p.y - brinkRules.drop;
  };
  if (!over(c.x / speed, c.z / speed)) return;
  if (c.z && !over(0, Math.sign(c.z))) c.x = 0;
  else if (c.x && !over(Math.sign(c.x), 0)) c.z = 0;
  else c.x = c.z = 0;
  c.sprint = false;
}
