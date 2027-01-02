import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { timeInSight } from "./time-in-sight";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("counts only the time the page can be seen", async () => {
  const page = Object.assign(new EventTarget(), { hidden: false }),
    show = (hidden: boolean) => {
      page.hidden = hidden;
      page.dispatchEvent(new Event("visibilitychange"));
    },
    done = vi.fn();
  void timeInSight(12_000, page as unknown as Document, () => Date.now()).then(done);
  await vi.advanceTimersByTimeAsync(5000);
  show(true);
  await vi.advanceTimersByTimeAsync(600_000);
  expect(done).not.toHaveBeenCalled();
  show(false);
  await vi.advanceTimersByTimeAsync(6900);
  expect(done).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200);
  expect(done).toHaveBeenCalledOnce();
});

it("waits in a tab that was opened at the back", async () => {
  const page = Object.assign(new EventTarget(), { hidden: true }),
    done = vi.fn();
  void timeInSight(1000, page as unknown as Document, () => Date.now()).then(done);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(done).not.toHaveBeenCalled();
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(1000);
  expect(done).toHaveBeenCalledOnce();
});
