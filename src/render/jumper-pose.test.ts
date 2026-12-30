import { describe, expect, it } from "vitest";
import { inTheAir, jumperShape } from "./jumper-pose";

describe("a man coming down by parachute", () => {
  it("leaps with one leg out, trails both, and then hangs", () => {
    const [, , front, , back] = jumperShape(0.2);
    expect(front - back).toBeGreaterThan(80);
    const falling = jumperShape(1.2);
    expect(Math.abs(falling[2] - falling[4])).toBeLessThan(35);
    expect(falling[0]).toBeLessThan(-15);
    const hanging = jumperShape(6, 4);
    expect(Math.abs(hanging[0])).toBeLessThan(6);
  });
  it("never swings his legs like a runner under the canopy", () => {
    for (let t = 3; t < 12; t += 0.1) {
      const [, , a, , b] = jumperShape(t, t - 1);
      expect(Math.abs(a - b)).toBeLessThan(14);
    }
  });
  it("moves without a jerk from one shape to the next", () => {
    let last = jumperShape(0);
    for (let t = 1 / 60; t < 5; t += 1 / 60) {
      const now = jumperShape(t, t < 1.2 ? undefined : t - 1.2);
      now.forEach((v, i) => expect(Math.abs(v - last[i])).toBeLessThan(9));
      last = now;
    }
  });
  it("is only for the living", () => {
    expect(inTheAir({ chute: 0, hp: 50 })).toBe(true);
    expect(inTheAir({ chute: 0, hp: 0 })).toBe(false);
    expect(inTheAir({ chute: undefined, hp: 50 })).toBe(false);
  });
});
