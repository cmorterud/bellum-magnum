import { expect, test } from "vitest";
import { headRules, headState, lookAbout, turnHead } from "./head-turn";

const level = { x: 0, y: 0, z: 0, w: 1 };
const settle = (yaw: number, pitch: number, limit = 1) => {
  const s = headState();
  for (let i = 0; i < 240; i++) turnHead(s, level, 0, { yaw, pitch, roll: 0 }, limit, headRules.aimRate, 1 / 60);
  const [x, y, z, w] = [...s.turn];
  expect(Math.hypot(x, y, z, w)).toBeCloseTo(1, 5);
  return (2 * Math.acos(Math.min(1, Math.abs(w))) * 180) / Math.PI;
};

test("a head turns to what he looks at, no further than a neck goes", () => {
  expect(settle(0, 0)).toBeCloseTo(0, 3);
  expect(settle(30, 0)).toBeCloseTo(30, 0);
  expect(settle(170, 0)).toBeLessThanOrEqual(headRules.yaw + 0.5);
  // An iron plate or a mask holds it.
  expect(settle(60, 0, 0)).toBeCloseTo(0, 3);
});

test("men glance about each in their own time, within reach of the neck", () => {
  const out = { yaw: 0, pitch: 0, roll: 0 },
    seen = new Set<string>();
  for (let id = 0; id < 12; id++) {
    lookAbout(id, 10, out);
    expect(Math.abs(out.yaw)).toBeLessThanOrEqual(headRules.lookYaw + 1);
    seen.add(out.yaw.toFixed(1));
  }
  expect(seen.size).toBeGreaterThan(6);
});
