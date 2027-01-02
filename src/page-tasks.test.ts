import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PageTasks } from "./page-tasks";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] }));
afterEach(() => void vi.useRealTimers());

it("says whether the page's timers stood still in a freeze", () => {
  const tasks = new PageTasks();
  // Only the pictures stop: the timers run on.
  vi.advanceTimersByTime(5000);
  expect(tasks.timersStill(2000, 3000)).toBe(0);
  // The whole page does: the clock goes on and no timer comes.
  const from = performance.now();
  const clock = vi.spyOn(performance, "now").mockReturnValue(from + 1000);
  expect(tasks.timersStill(from, from + 1000)).toBeCloseTo(900);
  clock.mockRestore();
});
