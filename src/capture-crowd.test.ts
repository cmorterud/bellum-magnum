import { describe, it, expect } from "vitest";
import { capture, captureSpeed } from "./combat-rules";
import type { Sector } from "./sim-types";

const flag = (): Sector => ({ id: "A", x: 0, z: 0, control: 0, owner: null, contested: false });
const ticksToTake = (blue: number, red = 0) => {
  const s = flag();
  let n = 0;
  while (!capture(s, blue, red, 450) && n < 2000) n++;
  return n + 1;
};

describe("capture speed scales with soldiers on the flag", () => {
  it("adds a quarter of the base rate per extra soldier, capped at twice", () => {
    expect([0, 1, 2, 3, 5, 9].map(captureSpeed)).toEqual([0, 1, 1.25, 1.5, 2, 2]);
    expect(ticksToTake(1)).toBe(450);
    expect(ticksToTake(2)).toBe(360);
    expect(ticksToTake(5)).toBe(225);
    expect(ticksToTake(12)).toBe(225);
  });
  it("freezes while contested, whatever the numbers, and reports who is moving it", () => {
    const s = flag();
    capture(s, 4, 0, 450);
    expect(s.capturers).toBe(4);
    expect(s.control).toBeCloseTo(1.75 / 450);
    const before = s.control;
    capture(s, 4, 1, 450);
    expect(s).toMatchObject({ contested: true, capturers: 0, control: before });
    capture(s, 0, 3, 450);
    expect(s.control).toBeCloseTo(before - 1.5 / 450);
    capture(s, 0, 0, 450);
    expect(s.capturers).toBe(0);
    // Old boolean callers still mean one soldier.
    const t = flag();
    capture(t, true, false, 450);
    expect(t.control).toBeCloseTo(1 / 450);
  });
});
