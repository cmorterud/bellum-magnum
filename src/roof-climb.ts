// The way up to a gun or weapon placed on a roof (MapNest.onTop,
// src/map-armoury.ts), found from the map's own boxes, so it works for any
// building a designer puts one on, not one map.
//
// Bots plan routes on the ground (the walking graph), which can't say how to
// get onto a roof. This searches the boxes a soldier can stand on near the
// spot: two connect where their footprints touch and their tops differ by no
// more than a step, and the ground connects to a box whose top is a step
// above the turf beside it. The answer is a short list of waypoints: the foot
// of the climb on the ground (where the walking graph takes a bot), the middle
// of each edge it crosses (so it goes through a parapet's gap, not over it),
// and the spot. No climb (a sheer wall, a roof with no stairs) gives null:
// bots leave that spot to players.
import { groundHeight, standable, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

export const roofClimbRules = {
  // The most one step may rise or drop (Sawmill's risers are 0.22 m or less).
  step: 0.3,
  // Footprints this close count as touching.
  touch: 0.12,
  // Boxes this far from the spot are not searched.
  reach: 30,
  // The climb's foot stands this far out from its first box.
  foot: 0.7,
};

export interface RoofClimb {
  // From the foot on the ground to the spot itself.
  points: (Vec & { y: number })[];
}

const top = (b: Box) => (b.baseY ?? 0) + b.h;
const inside = (b: Box, x: number, z: number) => Math.abs(x - b.x) <= b.w / 2 + 0.01 && Math.abs(z - b.z) <= b.d / 2 + 0.01;
// Where two touching boxes meet: the middle of their shared edge, or undefined when they don't touch.
function meeting(a: Box, b: Box): Vec | undefined {
  const t = roofClimbRules.touch;
  const x0 = Math.max(a.x - a.w / 2, b.x - b.w / 2),
    x1 = Math.min(a.x + a.w / 2, b.x + b.w / 2);
  const z0 = Math.max(a.z - a.d / 2, b.z - b.d / 2),
    z1 = Math.min(a.z + a.d / 2, b.z + b.d / 2);
  if (x1 < x0 - t || z1 < z0 - t) return undefined;
  // A corner touch is too narrow to walk through.
  if (x1 - x0 < 0.5 && z1 - z0 < 0.5) return undefined;
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
}

const climbs = new WeakMap<MapDefinition, Map<string, RoofClimb | null>>();

/** The way up onto the box standing at (x, height, z), or null when soldiers can't walk up to it. Ground spots need none. */
export function roofClimb(map: MapDefinition, spot: Vec & { y: number }): RoofClimb | null {
  const key = `${spot.x.toFixed(2)},${spot.y.toFixed(2)},${spot.z.toFixed(2)},${map.destruction?.revision ?? 0}`;
  let cache = climbs.get(map);
  if (!cache) climbs.set(map, (cache = new Map()));
  if (cache.has(key)) return cache.get(key)!;
  const found = search(map, spot);
  cache.set(key, found);
  return found;
}

function search(map: MapDefinition, spot: Vec & { y: number }): RoofClimb | null {
  const { step, reach, foot } = roofClimbRules;
  const boxes = map.boxes.filter((b) => standable(b) && Math.hypot(b.x - spot.x, b.z - spot.z) < reach + Math.max(b.w, b.d) / 2);
  const goal = boxes.filter((b) => inside(b, spot.x, spot.z) && Math.abs(top(b) - spot.y) < 0.05);
  if (!goal.length) return null;
  // Breadth first from the goal outward, so the first box reached from the
  // ground gives the shortest climb.
  const from = new Map<Box, Box | null>(goal.map((b) => [b, null]));
  const queue = [...goal];
  while (queue.length) {
    const b = queue.shift()!;
    // Can a soldier step onto b from the turf beside it?
    const start = startFrom(map, b, from.get(b) ?? null, step, foot);
    if (start && top(b) - spot.y < -step) {
      const points: (Vec & { y: number })[] = [start];
      for (let at: Box | null = b; at; at = from.get(at) ?? null) {
        const next = from.get(at);
        if (!next) break;
        const m = meeting(at, next)!;
        points.push({ ...m, y: top(next) });
      }
      points.push({ x: spot.x, z: spot.z, y: spot.y });
      return { points };
    }
    for (const n of boxes) {
      if (from.has(n) || Math.abs(top(n) - top(b)) > step || !meeting(n, b)) continue;
      // Only downward or level: the search runs from the roof down.
      if (top(n) > top(b) + step) continue;
      from.set(n, b);
      queue.push(n);
    }
  }
  return null;
}

// A point on the turf just outside b, a step below its top, on the side away
// from the box it leads to (or any side), with nothing standing taller there.
function startFrom(map: MapDefinition, b: Box, toward: Box | null, step: number, foot: number): (Vec & { y: number }) | null {
  const sides: Vec[] = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
  ];
  if (toward) sides.sort((a, c) => a.x * (toward.x - b.x) + a.z * (toward.z - b.z) - (c.x * (toward.x - b.x) + c.z * (toward.z - b.z)));
  for (const s of sides) {
    const x = b.x + s.x * (b.w / 2 + foot),
      z = b.z + s.z * (b.d / 2 + foot);
    const ground = groundHeight(x, z, map);
    if (top(b) - ground > step || top(b) - ground < -step) continue;
    // Something taller than a step stands on that turf: not a way on.
    if (map.boxes.some((o) => o !== b && inside(o, x, z) && top(o) > ground + step && (o.baseY ?? 0) < ground + 1.8)) continue;
    return { x, z, y: ground };
  }
  return null;
}
