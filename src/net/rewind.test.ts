import { expect, it } from "vitest";
import { maxRewindTicks, RewindHistory, rewindTicks } from "./rewind";

it("judges against where bodies stood, or where a page carried a held copy", () => {
  const history = new RewindHistory<{ x: number; z: number; vx: number; vz: number; alive: boolean }>();
  for (let tick = 0; tick <= 6; tick++) history.keep(tick, [{ x: tick, z: 0, vx: 30, vz: 0, alive: true }]);
  expect(history.at(3)?.[0].x).toBe(3);
  // Seat 1's page still held body 0's copy from tick 3 at tick 6: carried on 0.1 s at 30 m/s.
  history.pageHeld(1, 6, [3]);
  expect(history.seenBy(1, 6)?.[0].x).toBeCloseTo(6);
  expect(history.seenBy(2, 6)?.[0].x).toBe(6);
  expect(rewindTicks(100, 90)).toBe(10);
  expect(rewindTicks(100, 0)).toBe(maxRewindTicks);
  expect(rewindTicks(100, undefined)).toBe(0);
});
