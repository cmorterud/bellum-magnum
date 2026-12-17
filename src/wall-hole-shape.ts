// The ragged circle a blast breaks through a wall (src/wall-holes.ts), shared
// by the rules that decide which brick stays and the drawing of the hole
// (src/architecture-geometry.ts), so both see the same edge. Only + - * / and
// integer hashing, no trigonometry: the co-op server and every browser must
// agree to the last bit on which brick a hole took.

export interface WallHole {
  u: number;
  v: number;
  r: number;
  s: number;
}
// How far the ragged edge wanders from the circle (share of the radius).
export const holeWobble = 0.2;
// Points round the edge with their own radius; the edge runs straight between them.
const knots = 13;
const knotShare = (s: number, k: number) => {
  let h = Math.imul((s ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// A stand-in for the angle of (du, dv), 0 to 4 once round, without atan2.
function turn(du: number, dv: number) {
  const s = Math.abs(du) + Math.abs(dv);
  if (s === 0) return 0;
  if (dv >= 0) return du >= 0 ? dv / s : 1 - du / s;
  return du < 0 ? 2 - dv / s : 3 + du / s;
}
/** The hole's edge in the direction (du, dv): its radius, wandering with the seed. */
export function holeReach(h: WallHole, du: number, dv: number) {
  const t = (turn(du, dv) / 4) * knots,
    k = Math.floor(t) % knots,
    f = t - Math.floor(t);
  const a = knotShare(h.s, k),
    b = knotShare(h.s, (k + 1) % knots);
  return h.r * (1 + holeWobble * ((a + (b - a) * f) * 2 - 1));
}
export function insideHole(h: WallHole, u: number, v: number) {
  const du = u - h.u,
    dv = v - h.v,
    r = holeReach(h, du, dv);
  return du * du + dv * dv < r * r;
}
// Where a horizontal line at height v crosses a hole, as [from, to] along u.
export function holeChord(h: WallHole, v: number): [number, number] | null {
  const dv = v - h.v;
  if (Math.abs(dv) >= h.r * (1 + holeWobble)) return null;
  const side = (dir: number) => {
    let hw = Math.sqrt(Math.max(0, h.r * h.r - dv * dv));
    for (let i = 0; i < 4; i++) {
      const r = holeReach(h, dir * Math.max(hw, 1e-3), dv);
      hw = Math.sqrt(Math.max(0, r * r - dv * dv));
    }
    return hw;
  };
  const left = side(-1),
    right = side(1);
  return left + right > 0.02 ? [h.u - left, h.u + right] : null;
}
