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
const brinkRules = { ahead: 1, drop: 0.6, slipped: 0.25, tries: 60 };
const within = (b: Vec & { w: number; d: number }, p: Vec, margin: number) =>
  Math.abs(p.x - b.x) < b.w / 2 + margin && Math.abs(p.z - b.z) < b.d / 2 + margin;
/**
 * A bot who has slipped on to what is left of a broken kerb can neither walk up
 * nor down from it, and stood there for minutes. He climbs or jumps back to the
 * bank, and where that fails, into the water and round by the steps.
 */
function climbBack(g: Game, p: Soldier, c: Command) {
  const { map } = g,
    { crossings, bed } = map.canal!;
  const depth = (x: number, z: number) => canalDepthInto(x, z, map);
  if (p.target >= 0 || p.downed || p.mantle || p.tending || p.dressing || swimming(map, p) || depth(p.x, p.z) < -1.5) return;
  // The steps, and a bridge lying in the water, are walked up.
  if (map.terrain!.ramps?.some((r) => r.low <= bed + 0.01 && within(r, p, 0.5)) || crossings.some((q) => within(q, p, 0.2))) return;
  const x = depth(p.x - 1, p.z) - depth(p.x + 1, p.z),
    z = depth(p.x, p.z - 1) - depth(p.x, p.z + 1),
    l = Math.hypot(x, z);
  if (!l) return;
  const way = Math.floor((g.tick + p.id * 31) / brinkRules.tries) % 3 === 2 ? -1 : 1;
  c.x = (x / l) * way;
  c.z = (z / l) * way;
  c.yaw = Math.atan2(c.x, -c.z);
  c.mantle = true;
  c.sprint = c.crouch = c.prone = c.aim = c.fire = false;
}
/** A bot on the bank goes along the edge of the canal, not over it; he goes in by the steps. */
export function mindTheBrink(g: Game, p: Soldier, c: Command) {
  const map = g.map,
    speed = Math.hypot(c.x, c.z);
  if (!map.canal || !map.terrain || p.hop || p.fall || canalDepthInto(p.x, p.z, map) < -3) return;
  if (p.y < map.terrain.bankHeight - brinkRules.slipped) return void climbBack(g, p, c);
  if (speed < 0.01) return;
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
