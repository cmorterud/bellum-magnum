import type { Vec } from "./engine/vec";

// Ypres with a bent front (Cody, 2026-12-29: "still a bit of two trenches
// facing each other"). The line runs in an S, as the salient's did: the
// Germans hold a nose pushed west at Potsdam, the British one pushed east at
// Stump Wood, and the crater lies at the hinge between them. Each nose can be
// raked and rushed from its flank, and whoever has the crater looks along both.
//
// The layout is the straight Ypres's (src/trench-map.ts) carried through
// `bendPoint`: nothing moves along the front, and what lies between the lines
// keeps its share of the way across. Behind the support trenches nothing moves
// at all. It is the same turned about the centre, so neither side has the
// better ground in the even modes.

// The straight front lines: ypresFront + ypresWiden of src/ypres-layout.ts, which reads this file.
export const line = 45;
// The support trenches begin about here, and stay where they are.
const settled = line + 16;
// How far the British front stands forward of the straight one, south to
// north; the German one is the same turned about the centre.
const forward: [z: number, metres: number][] = [
  [9, 0],
  [19, 9],
  [27, 19],
  [35, 26],
  [43, 26],
  [51, 17],
  [59, 7],
  [67, 0],
];
function britishForward(z: number) {
  if (z <= forward[0][0] || z >= forward.at(-1)![0]) return 0;
  const i = forward.findIndex(([at]) => at > z),
    [z0, a] = forward[i - 1],
    [z1, b] = forward[i];
  return a + ((b - a) * (z - z0)) / (z1 - z0);
}
/** The two front lines at this z. */
export const bentFronts = (z: number) => ({ west: -line + britishForward(z), east: line - britishForward(-z) });

/** Where a point of the straight Ypres lies on the bent one. */
export function bendPoint<T extends Vec>(p: T): T {
  const { west, east } = bentFronts(p.z);
  const away = Math.abs(p.x);
  if (away >= settled) return p;
  if (away <= line) return { ...p, x: west + ((p.x + line) / (2 * line)) * (east - west) };
  const front = p.x < 0 ? west : east,
    t = (away - line) / (settled - line);
  return { ...p, x: front + (Math.sign(p.x) * settled - front) * t };
}
/** The middle of the field: the culvert, and the mine under it. */
export const hinge: Vec = { x: 0, z: 0 };
