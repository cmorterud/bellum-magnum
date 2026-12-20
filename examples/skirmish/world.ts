// The ground of a small modern compound: a 120 x 80 m yard with shipping
// containers and concrete barriers, flat, no destruction. It is the whole
// "map format" this example needs: boxes on flat ground, as an engine
// Collider (move and ray) and a route-graph NavWorld.
import type { Collider } from "../../src/engine/collision";
import { type NavWorld, type NodeCandidate, nodeCandidate } from "../../src/engine/nav/route-graph";
import type { V3, Vec } from "../../src/engine/vec";

export type Box = { x: number; z: number; w: number; d: number; h: number };

export const yard = { width: 120, depth: 80 };
// Two rows of containers (2.6 m tall) and low barriers (1.1 m) in between.
export const boxes: Box[] = [
  ...[-40, -16, 8, 32].flatMap((x) => [
    { x, z: -22, w: 12, d: 2.5, h: 2.6 },
    { x: x + 6, z: 22, w: 12, d: 2.5, h: 2.6 },
  ]),
  ...[-30, -6, 18, 42].map((x) => ({ x, z: 0, w: 2.5, d: 8, h: 2.6 })),
  ...[-48, -20, 4, 28, 50].map((x) => ({ x, z: 11, w: 4, d: 0.6, h: 1.1 })),
  ...[-50, -24, 0, 24, 46].map((x) => ({ x, z: -11, w: 4, d: 0.6, h: 1.1 })),
];

const overlaps = (b: Box, x: number, z: number, r: number) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r;
export function blocked(x: number, z: number, r: number) {
  if (Math.abs(x) > yard.width / 2 - r || Math.abs(z) > yard.depth / 2 - r) return true;
  return boxes.some((b) => overlaps(b, x, z, r));
}

let samples = 0;
/** A body of radius 0.4 m can walk straight from a to b. */
export function walk(a: Vec, b: Vec) {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
  for (let i = 0; i <= steps; i++) {
    samples++;
    if (blocked(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps, 0.4)) return false;
  }
  return true;
}

export const collider: Collider = {
  // Slides: the whole move, else along x, else along z.
  move(from, delta) {
    const tries = [delta, { x: delta.x, z: 0 }, { x: 0, z: delta.z }];
    for (const d of tries) if (!blocked(from.x + d.x, from.z + d.z, 0.4)) return { x: from.x + d.x, z: from.z + d.z };
    return { x: from.x, z: from.z };
  },
  // Slab test against every box, 0 m to its height.
  ray(from: V3, to: V3) {
    let nearest = 1;
    const dx = to.x - from.x,
      dy = to.y - from.y,
      dz = to.z - from.z;
    for (const b of boxes) {
      let t0 = 0,
        t1 = nearest;
      for (const [o, d, lo, hi] of [
        [from.x, dx, b.x - b.w / 2, b.x + b.w / 2],
        [from.y, dy, 0, b.h],
        [from.z, dz, b.z - b.d / 2, b.z + b.d / 2],
      ]) {
        if (Math.abs(d) < 1e-9) {
          if (o < lo || o > hi) t0 = Infinity;
          continue;
        }
        const a = (lo - o) / d,
          c = (hi - o) / d;
        t0 = Math.max(t0, Math.min(a, c));
        t1 = Math.min(t1, Math.max(a, c));
      }
      if (t0 <= t1 && t0 < nearest) nearest = t0;
    }
    return nearest;
  },
};

const lattice: NodeCandidate[] = [];
for (let x = -57; x <= 57; x += 3) for (let z = -37; z <= 37; z += 3) lattice.push(nodeCandidate(x, z));

export const navWorld: NavWorld = {
  revision: 0,
  spacing: 3,
  budget: { samplesPerUnit: 5, searchNodes: Infinity, searchFloor: 0, searchCrumb: 0 },
  walk,
  step: walk,
  walkSamples: () => samples,
  nodeCandidates: () => ({ fixed: lattice, extra: [] }),
  testNode: (x, z) => ({ y: undefined, open: !blocked(x, z, 0.6) }),
};
