import type { Ramp } from "./map";
import type { Vec } from "./engine/vec";

// A covered way cut into level ground (src/covered-ways.ts): a flat floor deep
// enough to hide a walking man between steep banks, with a slope up at each end
// and wherever a flag is to be reached from it. Laid out as the squares and
// ramps a map digs, and as the points its bots walk by.

/** The metres of bank a walking man is hidden by. */
export const cutDepth = 1.7;
/** A slope out of a cut: it climbs away from x, z, which lies on the cut's middle. */
export type CutSlope = Vec & { axis: "x" | "z"; direction: 1 | -1 };
export interface CoveredCut {
  points: Vec[];
  width: number;
  slopes: CutSlope[];
}
const rise = 6;

/** What is dug for it: squares of floor along its line, and the slopes out. */
export function digCut(cut: CoveredCut, bankHeight: number) {
  const floors: (Vec & { w: number; d: number; h: number })[] = [],
    low = bankHeight - cutDepth;
  for (const p of along(cut.points, 1)) floors.push({ x: Math.round(p.x), z: Math.round(p.z), w: cut.width, d: cut.width, h: low });
  const ramps = cut.slopes.map(({ x, z, axis, direction }): Ramp => {
    // Its foot is half a metre inside the floor: a lip of bank between them can't be walked over.
    const middle = direction * (cut.width / 2 - 0.5 + rise / 2);
    return axis === "x"
      ? { x: x + middle, z, w: rise, d: 4, low, high: bankHeight, direction }
      : { x, z: z + middle, w: 4, d: rise, low, high: bankHeight, direction, axis };
  });
  return { floors, ramps };
}
/** Waypoints along it and up its slopes, which a field's coarse lattice only brushes. */
export function cutPoints(cut: CoveredCut): Vec[] {
  return [
    ...along(cut.points, 3),
    ...cut.slopes.flatMap(({ x, z, axis, direction }) =>
      [0, cut.width / 2 + 1, cut.width / 2 + 3, cut.width / 2 + rise].map((by) =>
        axis === "x" ? { x: x + direction * by, z } : { x, z: z + direction * by },
      ),
    ),
  ];
}
function* along(points: readonly Vec[], step: number): Generator<Vec> {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step);
    for (let k = i > 1 ? 1 : 0; k <= n; k++) yield { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
  }
}
/** The same turned half round about the field's centre. */
export const turnedCut = (cut: CoveredCut): CoveredCut => ({
  ...cut,
  points: cut.points.map(({ x, z }) => ({ x: -x, z: -z })),
  slopes: cut.slopes.map((s) => ({ ...s, x: -s.x, z: -s.z, direction: -s.direction as 1 | -1 })),
});
