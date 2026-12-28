import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { steadyTimer } from "./steady-timer";

beforeEach(() => void vi.useFakeTimers({ now: 0 }));
afterEach(() => void vi.useRealTimers());

it("keeps 60 beats a second whatever each one costs", () => {
  let beats = 0;
  const timer = steadyTimer(1000 / 60, () => {
    beats++;
    vi.setSystemTime(Date.now() + 5);
  });
  // The fake clock's own time stands still while a beat works, so count what the clock says.
  while (Date.now() < 10_000) vi.advanceTimersToNextTimer();
  timer.stop();
  expect(beats).toBeGreaterThan(590);
  expect(beats).toBeLessThan(610);
});

it("doesn't hurry through beats it missed, and stops when told, from inside a beat too", () => {
  let beats = 0;
  const timer = steadyTimer(10, () => {
    if (++beats === 1) vi.setSystemTime(Date.now() + 500);
    if (beats === 4) timer.stop();
  });
  vi.advanceTimersByTime(25);
  expect(beats).toBeLessThanOrEqual(3);
  vi.advanceTimersByTime(1000);
  expect(beats).toBe(4);
});
