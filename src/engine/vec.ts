export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
export function raySphere(a: V3, b: V3, c: V3, r: number): number {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    ox = a.x - c.x,
    oy = a.y - c.y,
    oz = a.z - c.z;
  const A = dx * dx + dy * dy + dz * dz,
    B = ox * dx + oy * dy + oz * dz,
    C = ox * ox + oy * oy + oz * oz - r * r,
    D = B * B - A * C;
  if (C <= 0) return 0;
  if (A === 0 || D < 0) return 1;
  const t = (-B - Math.sqrt(D)) / A;
  return t >= 0 && t <= 1 ? t : 1;
}
// Cubic Hermite through (ts, vs) at t, with the given end slopes (value per
// unit t). Monotone (Fritsch-Carlson): no segment overshoots its keys. Not
// monotone: Catmull-Rom slopes, so motion carries through a key where one side
// is flat, with a bounded overshoot.
export function monotoneCubic(ts: number[], vs: number[], startSlope: number, endSlope: number, t: number, monotone = true): number {
  const n = ts.length;
  if (t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];
  const delta = (i: number) => (vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]);
  const limit = (slope: number, d: number) =>
    d === 0 || Math.sign(slope) !== Math.sign(d) ? 0 : Math.sign(d) * Math.min(Math.abs(slope), 3 * Math.abs(d));
  const slopes = ts.map((_, i) => {
    if (i === 0) return limit(startSlope, delta(0));
    if (i === n - 1) return limit(endSlope, delta(n - 2));
    const a = delta(i - 1),
      b = delta(i);
    if (!monotone) {
      const slope = (vs[i + 1] - vs[i - 1]) / (ts[i + 1] - ts[i - 1]),
        bound = 3 * Math.max(Math.abs(a), Math.abs(b));
      return Math.max(-bound, Math.min(bound, slope));
    }
    if (a === 0 || b === 0 || Math.sign(a) !== Math.sign(b)) return 0;
    // Weighted harmonic mean keeps each segment monotone.
    const wa = 2 * (ts[i + 1] - ts[i]) + (ts[i] - ts[i - 1]);
    const wb = ts[i + 1] - ts[i] + 2 * (ts[i] - ts[i - 1]);
    return (wa + wb) / (wa / a + wb / b);
  });
  let i = 0;
  while (t > ts[i + 1]) i++;
  const h = ts[i + 1] - ts[i],
    u = (t - ts[i]) / h,
    u2 = u * u,
    u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * slopes[i] + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * slopes[i + 1];
}
export type Vec = { x: number; z: number; y?: number };
export type V3 = Vec & { y: number };
// Distance across the ground, ignoring height.
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
