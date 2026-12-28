import { expect, it } from "vitest";
import { crowdPlace } from "./draw-budget-review";

// Men past 40 m are drawn as plain stand-ins, so a crowd all near or all far would miss half of what soldiers cost.
it("stands men round the player both near enough to be drawn in full and past it", () => {
  const far = Array.from({ length: 79 }, (_, i) => crowdPlace(i, 79)).map(({ x, z }) => Math.hypot(x, z));
  expect(Math.min(...far)).toBeGreaterThan(4);
  expect(Math.max(...far)).toBeLessThan(60);
  expect(far.filter((d) => d < 40).length).toBeGreaterThan(25);
  expect(far.filter((d) => d > 40).length).toBeGreaterThan(25);
});
