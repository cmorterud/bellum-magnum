import { expect, it } from "vitest";
import { pixelsPerMetre, wireCoverage, wireOpacityPS, wireRules } from "./wire-lines";

it("covers its whole pixel up close and fades with distance to the floor", () => {
  // Cody's M3 window: 813 pixels high, 70 degree field of view.
  const at = (d: number) => wireCoverage(d, 70, 813);
  expect(at(2)).toBe(1);
  expect(at(10)).toBe(1);
  expect(at(30)).toBeLessThan(1);
  expect(at(30)).toBeGreaterThan(wireRules.floor);
  expect(at(200)).toBe(wireRules.floor);
  for (let d = 1; d < 200; d += 7) expect(at(d + 7)).toBeLessThanOrEqual(at(d));
});

it("thickens with zoom, as through a rifle's aim or a scope", () => {
  expect(wireCoverage(40, 50, 813)).toBeGreaterThan(wireCoverage(40, 70, 813));
  expect(pixelsPerMetre(90, 1000)).toBeCloseTo(500, 6);
});

it("puts the same floor in the shader", () => {
  expect(wireOpacityPS.glsl).toContain(`clamp(pixels, ${wireRules.floor.toFixed(3)}, 1.0)`);
  expect(wireOpacityPS.glsl).toContain("void getOpacity()");
});
