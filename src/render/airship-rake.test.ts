import { describe, expect, it } from "vitest";
import { inCar, raking, wheelRules } from "../missions/airship-wheel";
import { undersideLevel } from "../zeppelin-underside";
import { rakeRounds } from "./airship-rake";

describe("the next airship's gunners", () => {
  it("put every round into the car, over a man who is down, and only while standing up there hurts", () => {
    expect(rakeRounds.length).toBeGreaterThan(30);
    for (const r of rakeRounds) {
      expect(raking({ tally: { rake: 0 } }, r.t * 30 + 0.01)).toBe(true);
      expect(inCar({ ...r, y: undersideLevel })).toBe(true);
    }
    expect(rakeRounds.at(-1)!.t).toBeLessThan(wheelRules.rake.warn + wheelRules.rake.lasts);
  });
});
