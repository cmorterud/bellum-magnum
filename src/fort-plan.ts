// The measures and the few shapes Fort Vaux is built from: its levels, its
// steps, and the walls and slabs round a floor plan of rectangles.
import type { Box } from "./map";
import type { Vec } from "./engine/vec";

export interface FortRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
/** A straight flight of steps, from its foot along x or z. */
export interface FortStair extends FortRect {
  id: string;
  axis: "x" | "z";
  dir: 1 | -1;
  foot: number;
  base: number;
  steps: number;
  /** Rubble fallen through a shell hole, not masonry. */
  rubble?: true;
}

export const fortStep = { rise: 0.2125, run: 0.3125 };
const downSteps = 22,
  upSteps = 28;
export const fortLevels = { cistern: 0, gallery: downSteps * fortStep.rise, roof: (downSteps + upSteps) * fortStep.rise };

export type FortLevel = keyof typeof fortLevels;
/** The top of the fort, edge to edge. */
export const roofArea: FortRect = { x0: -61, x1: 61, z0: -32, z1: 32 };

/** Which level a height is on. */
export const fortLevel = (y: number): FortLevel =>
  y > fortLevels.roof - 2.2 ? "roof" : y > fortLevels.gallery - 1 ? "gallery" : "cistern";

export const inFortRect = ({ x, z }: Vec, r: FortRect) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
const center = (r: FortRect) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
export const box = (id: string, r: FortRect, baseY: number, h: number): Box => ({
  id,
  ...center(r),
  w: r.x1 - r.x0,
  d: r.z1 - r.z0,
  baseY,
  h,
  kind: "bunker",
});

export function wallsFor(spaces: FortRect[], prefix: string, baseY: number, h: number): Box[] {
  const coordinate = (axis: "x" | "z") => [...new Set(spaces.flatMap((r) => [r[`${axis}0`], r[`${axis}1`]]))].sort((a, b) => a - b);
  const walls: Box[] = [];
  for (const axis of ["x", "z"] as const) {
    const along = coordinate(axis === "x" ? "z" : "x");
    for (const edge of coordinate(axis)) {
      const inside = (across: number, run: number) =>
        spaces.some((r) => inFortRect(axis === "x" ? { x: across, z: run } : { x: run, z: across }, r));
      const half = 0.2;
      let start: number | undefined;
      for (let i = 0; i < along.length; i++) {
        const a = along[i],
          mid = (a + along[i + 1]) / 2;
        if (inside(edge - 0.001, mid) !== inside(edge + 0.001, mid)) {
          start ??= a;
        } else if (start !== undefined) {
          const strip =
            axis === "x" ? { x0: edge - half, x1: edge + half, z0: start, z1: a } : { x0: start, x1: a, z0: edge - half, z1: edge + half };
          walls.push(box(`${prefix}-${walls.length}`, strip, baseY, h));
          start = undefined;
        }
      }
    }
  }
  return walls;
}

// The floor plan `spaces` cover outside `excluded`, as few slabs as strips along x allow.
export function slabsOver(spaces: FortRect[], excluded: FortRect[]): FortRect[] {
  const coords = (axis: "x" | "z") =>
    [...new Set([...spaces, ...excluded].flatMap((r) => [r[`${axis}0`], r[`${axis}1`]]))].sort((a, b) => a - b);
  const xs = coords("x"),
    zs = coords("z"),
    slabs: FortRect[] = [];
  for (let j = 1; j < zs.length; j++) {
    const z0 = zs[j - 1],
      z1 = zs[j];
    let start: number | undefined;
    for (let i = 0; i < xs.length; i++) {
      const p = { x: (xs[i] + xs[i + 1]) / 2, z: (z0 + z1) / 2 };
      if (spaces.some((r) => inFortRect(p, r)) && !excluded.some((r) => inFortRect(p, r))) {
        start ??= xs[i];
      } else if (start !== undefined) {
        slabs.push({ x0: start, x1: xs[i], z0, z1 });
        start = undefined;
      }
    }
  }
  return slabs;
}
