import { expect, it } from "vitest";
import { sightLine, sightLiftReach } from "./movement";
import type { V3 } from "./engine/vec";

// A parapet: earth from x 0.5 to 0.9, up to 1.5 m, and nothing else.
function parapet(near = 0.5, top = 1.5) {
  const min = { x: near, y: -5, z: -50 },
    max = { x: near + 0.4, y: top, z: 50 };
  return {
    ray(a: V3, b: V3) {
      let t0 = 0,
        t1 = 1;
      for (const k of ["x", "y", "z"] as const) {
        const d = b[k] - a[k];
        if (Math.abs(d) < 1e-9) {
          if (a[k] < min[k] || a[k] > max[k]) return 1;
          continue;
        }
        let lo = (min[k] - a[k]) / d,
          hi = (max[k] - a[k]) / d;
        if (lo > hi) [lo, hi] = [hi, lo];
        t0 = Math.max(t0, lo);
        t1 = Math.min(t1, hi);
        if (t0 > t1) return 1;
      }
      return t0;
    },
  };
}
const eye = { x: 0, y: 1.6, z: 0 },
  muzzle = { x: 0.3, y: 1.42, z: 0.1 };
const target = { x: 30, y: 1.55, z: 0 };

it("lifts a round aimed just over a parapet onto the eye's line", () => {
  const world = parapet();
  // The barrel's line meets the lip a hand's width out; the eye's clears it.
  expect(world.ray(muzzle, target)).toBeLessThan(1);
  expect(world.ray(eye, target)).toBe(1);
  const start = sightLine(world, eye, muzzle, target)!;
  expect(start).toBeDefined();
  expect(world.ray(start, target)).toBe(1);
  // As far out as the muzzle, on the line through the sights.
  expect(Math.hypot(start.x - eye.x, start.y - eye.y, start.z - eye.z)).toBeCloseTo(
    Math.hypot(muzzle.x - eye.x, muzzle.y - eye.y, muzzle.z - eye.z),
    5,
  );
  expect(start.y).toBeGreaterThan(1.5);
});

it("leaves the round alone when the barrel is clear, the eye is blocked, or the cover is further off", () => {
  expect(sightLine(parapet(0.5, 1), eye, muzzle, target)).toBeUndefined();
  expect(sightLine(parapet(0.5, 1.7), eye, muzzle, target)).toBeUndefined();
  // Cover out past arm's reach stops the round as it always has.
  const far = parapet(sightLiftReach + 1, 1.5);
  const low = { x: 30, y: 1.2, z: 0 };
  expect(far.ray(muzzle, low)).toBeLessThan(1);
  expect(sightLine(far, eye, muzzle, low)).toBeUndefined();
  // Aimed into the lip itself, the sights see the lip: no lift over it.
  expect(sightLine(parapet(), eye, muzzle, { x: 0.5, y: 1.45, z: 0 })).toBeUndefined();
});
