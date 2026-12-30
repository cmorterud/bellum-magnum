import { groundHeight, type Box, type Depression, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

// The ground behind each side's lines on the longer Ypres (src/ypres-layout.ts
// longYpresRear), between the support trench, the strongpoints and the village.
// Open fields would be 80 m of nothing to a man with a rifle in front of him, so
// they are what the rest of the salient was: shell holes, a sunken road that runs
// up toward the village, ditches across the way, and the stumps and walls of what
// stood there. It is laid behind the German line, and again behind the British one
// turned about the centre, so neither side has the better ground.

const hash = (n: number) => {
  const s = Math.sin(n * 57.31 + 4.7) * 24634.6345;
  return s - Math.floor(s);
};

export const rearRules = {
  // Metres from the centre line: from behind the support trench's own ramps to the village's street.
  from: 86,
  to: 136,
  halfDepth: 70,
  holes: 22,
  stumps: 5,
};
// The sunken road from the support line to the foot of the village, and the
// farm ditches across the way: one short of the strongpoints, two behind them.
const lanes: { from: Vec; to: Vec; depth: number; half: number }[] = [
  { from: { x: 90, z: 9 }, to: { x: 134, z: 4 }, depth: 1.1, half: 2.3 },
  { from: { x: 91, z: -30 }, to: { x: 92, z: -6 }, depth: 0.95, half: 1.8 },
  { from: { x: 91, z: 20 }, to: { x: 90, z: 38 }, depth: 0.95, half: 1.8 },
  { from: { x: 121, z: -52 }, to: { x: 120, z: -20 }, depth: 1, half: 1.9 },
  { from: { x: 121, z: 20 }, to: { x: 122, z: 52 }, depth: 1, half: 1.9 },
];
// Garden walls and hedge banks, broken: x, z, width, depth, height.
const walls: [number, number, number, number, number][] = [
  [88, -13, 0.45, 4, 1.1],
  [89, 57, 0.45, 5, 0.9],
  [113, -14, 0.45, 4, 1.2],
  [114, 15, 0.45, 5, 1],
  [116, -62, 4, 0.45, 0.9],
  [129, 34, 0.45, 5, 1.1],
  [130, -48, 0.45, 4, 0.9],
  [131, 60, 4, 0.45, 1.1],
];
const both = <T extends Vec>(p: T): T[] => [p, { ...p, x: -p.x, z: -p.z }];

/** What is cut into it. `plots` are the level places its buildings stand on. */
export function rearGround(plots: (Vec & { w: number; d: number })[]) {
  const R = rearRules,
    craters: (Vec & { radius: number; depth: number; bare: true })[] = [],
    scars: Depression[] = [],
    beds: Vec[] = [];
  lanes.forEach((lane, n) => {
    const dx = lane.to.x - lane.from.x,
      dz = lane.to.z - lane.from.z,
      length = Math.hypot(dx, dz),
      steps = Math.round(length / 3.5);
    for (let i = 0; i <= steps; i++) {
      const at = { x: lane.from.x + (dx * i) / steps, z: lane.from.z + (dz * i) / steps },
        ends = Math.min(1, (i + 1) / 3, (steps - i + 1) / 3);
      beds.push(at);
      for (const p of both(at))
        scars.push({
          ...p,
          radiusX: 4.6,
          radiusZ: lane.half,
          depth: lane.depth * ends,
          rotation: -Math.atan2(dz, dx),
          irregularity: 0.06,
          phase: 200 + n * 20 + i,
        });
    }
  });
  const clear = (p: Vec, r: number) =>
    !plots.some((q) => Math.abs(p.x - q.x) < q.w / 2 + r && Math.abs(p.z - q.z) < q.d / 2 + r) &&
    !beds.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < r + 1.5) &&
    !walls.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < r + 2.5) &&
    !craters.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < (q.radius + r) * 0.8);
  for (let i = 0; craters.length < R.holes * 2 && i < 600; i++) {
    const p = { x: R.from + 3 + hash(i * 3.1) * (R.to - R.from - 6), z: (hash(i * 7.7) * 2 - 1) * R.halfDepth },
      radius = 2.4 + hash(i * 1.9) * 2;
    if (clear(p, radius)) for (const at of both(p)) craters.push({ ...at, radius, depth: 0.8 + hash(i * 5.3) * 0.4, bare: true });
  }
  // How far out holes are cut at all, and from where the trenches are left behind.
  return { craters, scars, from: R.from - 3, reach: R.to + 8 };
}

/** What stands on it: walls, and the stumps of the hedges. */
export function rearStanding(map: MapDefinition): Box[] {
  const R = rearRules,
    boxes: Box[] = [];
  const stand = (b: Pick<Box, "id" | "kind" | "x" | "z" | "w" | "d" | "h">, slope: number) => {
    const ys = [-0.5, 0, 0.5].flatMap((u) => [-0.5, 0, 0.5].map((v) => groundHeight(b.x + u * b.w, b.z + v * b.d, map))),
      low = Math.min(...ys),
      high = Math.max(...ys);
    if (high - low > slope || low < 1.6) return false;
    const near = (q: Vec & { w: number; d: number }, by: number) =>
      Math.abs(q.x - b.x) < (q.w + b.w) / 2 + by && Math.abs(q.z - b.z) < (q.d + b.d) / 2 + by;
    if ([...map.boxes, ...boxes].some((q) => near(q, 0.9))) return false;
    if ([...map.sectors, ...(map.landmarks ?? [])].some((s) => Math.hypot(s.x - b.x, s.z - b.z) < 8)) return false;
    if (map.terrain!.ramps.some((q) => near(q, 1.5))) return false;
    boxes.push({ ...b, h: b.h + high - low, baseY: low - 0.05 });
    return true;
  };
  for (const [i, [x, z, w, d, h]] of walls.entries())
    for (const [s, p] of both({ x, z }).entries()) stand({ id: `rear-wall-${s}-${i}`, kind: "masonry", ...p, w, d, h }, 0.6);
  for (let i = 0, made = 0; made < R.stumps && i < 300; i++) {
    const at = { x: R.from + hash(i * 5.5) * (R.to - R.from), z: (hash(i * 3.9) * 2 - 1) * R.halfDepth },
      tall = hash(i * 4.4) < 0.4,
      w = tall ? 0.5 : 0.7 + hash(i) * 0.3;
    const stood = both(at).map((p, s) =>
      stand(
        tall
          ? { id: `rear-tree-${s}-${i}`, kind: "tree", ...p, w, d: w, h: 2.4 + hash(i * 8.1) * 3 }
          : { id: `rear-stump-${s}-${i}`, kind: "stump", ...p, w, d: w, h: 0.5 + hash(i * 8.1) * 0.4 },
        0.5,
      ),
    );
    if (stood[0]) made++;
  }
  return boxes;
}
