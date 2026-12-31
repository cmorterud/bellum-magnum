import { afterEach, expect, it, vi } from "vitest";
import { inGoodTime } from "./in-good-time";

afterEach(() => vi.useRealTimers());

it("goes on without what never comes, and at once with what has come", async () => {
  vi.useFakeTimers();
  const done = vi.fn();
  void inGoodTime(new Promise(() => {}), 5000).then(done);
  await vi.advanceTimersByTimeAsync(4999);
  expect(done).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(done).toHaveBeenCalledOnce();
  expect(await inGoodTime(Promise.resolve("here"))).toBe("here");
  expect(await inGoodTime(undefined)).toBeUndefined();
});
