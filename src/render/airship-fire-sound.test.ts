import { expect, test } from "vitest";
import { fireLoop, roarAt } from "./airship-fire-sound";

test("the fire's loops neither clip nor tick where they join", () => {
  for (const loop of Object.values(fireLoop())) {
    let peak = 0,
      step = 0;
    for (let i = 1; i < loop.length; i++) {
      peak = Math.max(peak, Math.abs(loop[i]));
      step = Math.max(step, Math.abs(loop[i] - loop[i - 1]));
    }
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThan(1.4);
    expect(Math.abs(loop[0] - loop[loop.length - 1])).toBeLessThanOrEqual(step);
  }
});

test("the roar swells as the fire comes up", () => {
  expect(roarAt(0)).toBe(1);
  expect(roarAt(14)).toBeCloseTo(0.5);
  expect(roarAt(60)).toBeLessThan(0.06);
});
