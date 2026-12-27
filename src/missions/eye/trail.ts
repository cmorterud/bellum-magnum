// A way across the field that a script walks men along at its own pace: the
// guards with their prisoner, the squads of the big attack, the car home.
import { turnToward } from "../../awareness";
import { idle, type Command } from "../../command";
import { dist } from "../../map";
import type { Soldier } from "../../sim-types";

type Flat = { x: number; z: number };
/** Its points, and how far along it each of them is. */
export interface Trail {
  points: Flat[];
  along: number[];
}
export function layTrail(points: Flat[]): Trail {
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + dist(points[i], points[i - 1]));
  return { points, along };
}
export const lengthOf = (t: Trail) => t.along[t.along.length - 1];
export function placeOn(t: Trail, at: number): Flat & { yaw: number } {
  const to = Math.max(0, Math.min(at, lengthOf(t))),
    i = Math.max(
      1,
      t.along.findIndex((d) => d >= to),
    ),
    a = t.points[i - 1],
    b = t.points[i],
    k = (to - t.along[i - 1]) / (t.along[i] - t.along[i - 1] || 1);
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, yaw: Math.atan2(b.x - a.x, a.z - b.z) };
}
/** How far along it the nearest point to him is. */
export function alongOf(t: Trail, p: Flat): number {
  let best = Infinity,
    at = 0;
  for (let i = 1; i < t.points.length; i++) {
    const a = t.points[i - 1],
      b = t.points[i],
      leg = t.along[i] - t.along[i - 1] || 1,
      k = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / leg ** 2)),
      d = Math.hypot(p.x - a.x - (b.x - a.x) * k, p.z - a.z - (b.z - a.z) * k);
    if (d >= best) continue;
    best = d;
    at = t.along[i - 1] + k * leg;
  }
  return at;
}
/** A man's walk to a place close by, at a share of his usual pace. */
export function toward(p: Soldier, to: Flat, pace: number): Command {
  const d = dist(p, to),
    c: Command = { ...idle(), yaw: p.yaw, pitch: 0 };
  if (d < 0.35) return c;
  const k = Math.min(1, d) * pace;
  c.x = ((to.x - p.x) / d) * k;
  c.z = ((to.z - p.z) / d) * k;
  c.yaw = turnToward(p.yaw, Math.atan2(to.x - p.x, p.z - to.z), 0.12);
  return c;
}
