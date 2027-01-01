import { expect, it } from "vitest";
import { climbLower, climbView, handsOnEdge } from "./climb-view";

it.each([false, true])("the gun goes down and comes up again round a climb (vault: %s), and never jumps", (vault) => {
  const climb = { startTick: 100, endTick: 117, vault };
  expect(climbLower(undefined, 100)).toBe(0);
  expect(climbLower(climb, 100)).toBe(0);
  expect(climbLower(climb, 117 + climbView.settle)).toBe(0);
  let before = 0;
  for (let t = 100; t <= 125; t += 0.5) {
    const now = handsOnEdge(climb, t) ? 1 : climbLower(climb, t);
    expect(Math.abs(now - before)).toBeLessThan(0.45);
    before = now;
  }
  expect(handsOnEdge(climb, 108)).toBe(true);
  expect(handsOnEdge(climb, 117)).toBe(false);
});
