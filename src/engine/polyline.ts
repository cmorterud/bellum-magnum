// Lines of straight pieces across the ground: a sunken lane, a hollow, a road.
import { dist, type Vec } from "./vec";

export const lineLength = (points: readonly Vec[]) => points.reduce((n, p, i) => (i ? n + dist(points[i - 1], p) : 0), 0);

// Where the nearest point of a line is: metres along it, and metres off it.
export function along(p: Vec, points: readonly Vec[]) {
  let best = { off: Infinity, at: 0 },
    run = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dz = b.z - a.z,
      length = Math.hypot(dx, dz) || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (length * length)));
    const off = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
    if (off < best.off) best = { off, at: run + t * length };
    run += length;
  }
  return { ...best, length: run };
}

// The stretch of a line between two distances along it, with its bends.
export function stretch(points: readonly Vec[], from: number, to: number): Vec[] {
  const out: Vec[] = [];
  let run = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      length = dist(a, b) || 1;
    const at = (d: number): Vec => ({
      x: a.x + ((b.x - a.x) * (d - run)) / length,
      z: a.z + ((b.z - a.z) * (d - run)) / length,
      ...(a.y !== undefined && b.y !== undefined ? { y: a.y + ((b.y - a.y) * (d - run)) / length } : {}),
    });
    if (!out.length && from <= run + length) out.push(at(from));
    if (out.length && to <= run + length) return [...out, at(to)];
    if (out.length) out.push({ ...b });
    run += length;
  }
  return out;
}
