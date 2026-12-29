import { expect, test } from "vitest";
import { canopyGeometry, canopySince, chuteOpens } from "./parachute";

test("the canopy stays packed until the cord is pulled, however long he falls, and then opens", () => {
  for (const fallen of [0, 20, 95]) expect(canopySince(1000 + fallen, 1000, undefined)).toBeLessThan(chuteOpens.at);
  expect(canopySince(1040, 1000, 1040)).toBeLessThan(chuteOpens.at);
  expect(canopySince(1044, 1000, 1040)).toBe(chuteOpens.at);
});

test("every line meets close behind his neck", () => {
  const { positions } = canopyGeometry();
  let low = 0;
  for (let i = 0; i < positions.length; i += 3)
    if (positions[i + 1] < 2) {
      low++;
      expect(Math.hypot(positions[i], positions[i + 2])).toBeLessThan(0.1);
    }
  expect(low).toBe(48);
});
