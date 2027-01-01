import { expect, test } from "vitest";
import { earthRoof, isEarthRoof, roofGrass } from "./earth-roof";
import { verdunLandmarkBoxes } from "./verdun-map";

const banks = verdunLandmarkBoxes().filter(isEarthRoof);

test("the magazine and the shelter at Verdun are under banks of earth", () => {
  expect(banks.map((b) => b.id).sort()).toEqual(["verdun-landmark-magazine-earth", "verdun-landmark-shelter-earth"]);
});

test("a bank is seen wherever it stops a man or a shot, and nowhere else", () => {
  for (const b of banks) {
    const [earth] = earthRoof(b, b.h),
      points = Array.from({ length: earth.positions.length / 3 }, (_, i) => earth.positions.slice(i * 3, i * 3 + 3));
    for (const [x, y, z] of points) {
      expect(Math.abs(x)).toBeLessThanOrEqual(b.w / 2 + 1e-6);
      expect(Math.abs(z)).toBeLessThanOrEqual(b.d / 2 + 1e-6);
      expect(y).toBeLessThanOrEqual(b.h + 1e-6);
    }
    // At the height of a rifle the earth is no more than a hand or two behind the edge of its box.
    for (const [x, y, z] of points)
      if (y > 0.2 && y < b.h * 0.9)
        expect(Math.min(b.w / 2 - Math.abs(x), b.d / 2 - Math.abs(z)), `${b.id} at ${x},${y},${z}`).toBeLessThan(0.42);
    expect(points.every((p) => p.every(Number.isFinite))).toBe(true);
    expect(Math.max(...points.map((p) => p[1]))).toBeCloseTo(b.h, 1);
    expect(roofGrass(b, b.h).length).toBeGreaterThan(3);
  }
});

test("only a bank high enough for a door has one", () => {
  for (const b of banks) expect(earthRoof(b, b.h).some((m) => m.surface === "iron")).toBe(b.h > 1.8);
});
