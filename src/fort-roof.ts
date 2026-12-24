// The top of Fort Vaux: grass and earth over the concrete, torn up by months of
// shelling. Soldiers stand on boxes here, since the galleries run underneath:
// a shell hole is a bowl of low steps, drawn as smooth earth (src/render/fort-top.ts).
import type { Box } from "./map";
import type { Vec } from "./engine/vec";
import { box, fortLevels, roofArea, fortStep, inFortRect, slabsOver, wallsFor, type FortRect, type FortStair } from "./fort-plan";

const top = fortLevels.roof,
  // Down to the concrete over the galleries.
  under = top - 1.7;
const cell = 0.625,
  deepest = 4,
  bank = (0.95 * fortStep.rise) / cell;

/** Shell holes, the same on both halves. */
export const roofHoles: (Vec & { radius: number })[] = [
  [10, -7.5, 3.6],
  [15.5, 5, 3.1],
  [30.5, -4.5, 3.4],
  [31.5, 11.5, 3.8],
  [20.5, 15, 3.2],
  [13, -19, 3.5],
  [24.5, -24.5, 3.4],
  [41, 1, 3.3],
  [40.5, -19, 3.7],
  [44, 18.5, 3.4],
].flatMap(([x, z, radius]) => [
  { x, z, radius },
  { x: -x, z, radius },
]);
/** How deep the bowl is there, smoothly, as it is drawn. */
export function holeDepth(x: number, z: number) {
  let depth = 0;
  for (const h of roofHoles) {
    // Never two steps from one cell to the next, so a man can walk out any way.
    const inside = h.radius - Math.hypot(x - h.x, z - h.z);
    if (inside > 0) depth = Math.max(depth, Math.min(deepest * fortStep.rise, inside * bank));
  }
  return depth;
}
const cellSteps = (cx: number, cz: number) => Math.round(holeDepth((cx + 0.5) * cell, (cz + 0.5) * cell) / fortStep.rise);
/** The step of the bowl a man stands on there, or the level roof. */
export const roofHeight = (x: number, z: number) => top - fortStep.rise * cellSteps(Math.floor(x / cell), Math.floor(z / cell));

/** The slab with its shell holes and shafts cut out of it, and a low wall round each way down. */
export function roofBoxes(stairs: FortStair[], yard: FortRect): Box[] {
  const bowls = roofHoles.map((h) => ({
    x0: Math.floor((h.x - h.radius) / cell),
    x1: Math.ceil((h.x + h.radius) / cell),
    z0: Math.floor((h.z - h.radius) / cell),
    z1: Math.ceil((h.z + h.radius) / cell),
  }));
  const open = [...stairs, yard];
  const parts = slabsOver(
    [roofArea],
    [...open, ...bowls.map((b) => ({ x0: b.x0 * cell, x1: b.x1 * cell, z0: b.z0 * cell, z1: b.z1 * cell }))],
  ).map((r) => ({ r, height: top }));
  for (const b of bowls)
    for (let cz = b.z0; cz < b.z1; cz++) {
      let from = b.x0;
      for (let cx = b.x0 + 1; cx <= b.x1; cx++) {
        const steps = cellSteps(from, cz);
        if (cx < b.x1 && cellSteps(cx, cz) === steps) continue;
        parts.push({ r: { x0: from * cell, x1: cx * cell, z0: cz * cell, z1: (cz + 1) * cell }, height: top - steps * fortStep.rise });
        from = cx;
      }
    }
  const slab = parts.map(({ r, height }, i) => ({ ...box(`fort-top-${i}`, r, under, height - under), walkable: true }));
  const exits = stairs.map((s) => ({ axis: s.axis, at: s.foot + s.dir * s.steps * fortStep.run, s }));
  const parapets = wallsFor(open, "fort-parapet", top, 0.85).filter(
    (w) =>
      !exits.some(({ axis, at, s }) =>
        axis === "x"
          ? Math.abs(w.x - at) < 0.01 && w.d < 3 && inFortRect({ x: at, z: w.z }, s)
          : Math.abs(w.z - at) < 0.01 && w.w < 3 && inFortRect({ x: w.x, z: at }, s),
      ),
  );
  return [...slab, ...parapets];
}

const pair = (b: Box): Box[] => [b, { ...b, id: `${b.id}-west`, x: -b.x }];
const at = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"], extra: Partial<Box> = {}): Box => ({
  id: `fort-${id}`,
  x,
  z,
  w,
  d,
  h,
  baseY: top,
  kind,
  ...extra,
});
/** The steel turret by B and the observation dome by A, and what else stands on the roof. */
export const roofFurniture: Box[] = [
  ...pair(at("dome", 24.2, -2.6, 3.4, 3.4, 1.1, "bunker")),
  ...pair(at("dome-cap", 24.2, -2.6, 2.2, 2.2, 1.5, "bunker")),
  // Sandbagged posts looking both ways, and lumps of the fort's broken masonry.
  ...pair(at("post", 17.5, -1.6, 0.7, 2.6, 1, "sandbag")),
  ...pair(at("post-south", 24, 6.2, 2.6, 0.7, 1, "sandbag")),
  ...pair(at("post-forward", 7.5, 3.6, 0.7, 3, 1, "sandbag")),
  ...pair(at("block", 38.5, -9, 1.6, 2.4, 1.35, "bunker")),
  ...pair(at("block-south", 37.5, 6.5, 2.2, 1.4, 1.2, "bunker")),
  ...pair(at("block-north", 6, -14.5, 2.4, 1.5, 1.25, "bunker")),
  ...pair(at("block-far", 30, 23, 1.7, 2.3, 1.3, "bunker")),
  ...pair(at("post-far", 17, 23.5, 0.7, 3, 1, "sandbag")),
  ...pair(at("post-north", 32, -20.5, 0.7, 3, 1, "sandbag")),
  at("block-middle", 0, -3, 2.6, 3.4, 1.7, "bunker"),
  at("post-middle", 0, 7.5, 3, 0.7, 1, "sandbag"),
];

/** Somewhere to walk every 2.4 m, clear of the ways down. */
export function roofPoints(stairs: FortStair[], yard: FortRect): Vec[] {
  const points: Vec[] = [],
    shut = [...stairs, yard];
  for (let x = -57.6; x <= 57.6; x += 2.4)
    for (let z = -28.8; z <= 28.8; z += 2.4)
      if (!shut.some((r) => x > r.x0 - 0.9 && x < r.x1 + 0.9 && z > r.z0 - 0.9 && z < r.z1 + 0.9))
        points.push({ x, z, y: roofHeight(x, z) });
  return points;
}
