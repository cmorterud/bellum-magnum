import { describe, expect, it } from "vitest";
import { flakBursts, flakRules } from "./flak";
import { hullRadius, zeppelinHull } from "./zeppelin-map";

describe("Archie round the airship while the match stands to", () => {
  it("bursts every second or so, clear of the hull, and stops before the count", () => {
    const standTo = 360,
      bursts = flakBursts(0, 10_000, standTo);
    expect(bursts.length).toBeGreaterThanOrEqual(8);
    expect(Math.max(...bursts.map((b) => b.tick))).toBeLessThanOrEqual(standTo - flakRules.stop);
    for (const b of bursts) {
      const off = Math.hypot(b.y - zeppelinHull.axis, b.z);
      expect(off - hullRadius(b.x)).toBeGreaterThanOrEqual(flakRules.clearance - 0.01);
    }
    expect(flakBursts(100, 200, standTo)).toEqual(bursts.filter((b) => b.tick >= 100 && b.tick <= 200));
    expect(flakBursts(0, 10_000, 0)).toEqual([]);
  });
});
