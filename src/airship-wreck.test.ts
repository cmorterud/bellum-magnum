import { expect, test } from "vitest";
import { onWreck, wreckHalf, wreckRules } from "./airship-wreck";
import { zeppelinHull } from "./zeppelin-map";

test("she starts whole, and both halves only ever fall", () => {
  for (const side of [-1, 1] as const) {
    const { x, y: height, turn } = wreckHalf(side, 0, 1);
    expect([x, height, turn].map(Math.abs)).toEqual([0, zeppelinHull.axis, 0]);
    let last = zeppelinHull.axis;
    for (let t = 0.1; t < 25; t += 0.1) {
      const { y } = wreckHalf(side, t, 1);
      expect(y).toBeLessThan(last);
      // Never a jump from one frame to the next.
      expect(last - y).toBeLessThanOrEqual(wreckRules.fastest * 0.1 + 1e-6);
      last = y;
    }
  }
});

test("her back folds upwards, so the ends stand above the break", () => {
  for (const way of [-1, 1]) {
    const [stern, bow] = ([-1, 1] as const).map((side) => wreckHalf(side, 3, way));
    expect(onWreck(stern, 60, 0).y).toBeGreaterThan(stern.y);
    expect(onWreck(bow, 60, 0).y).toBeGreaterThan(bow.y);
    // They draw apart, and never through each other.
    expect(onWreck(stern, 60, 0).x).toBeLessThan(-30);
    expect(onWreck(bow, 60, 0).x).toBeGreaterThan(30);
  }
});
