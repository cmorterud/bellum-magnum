import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { steadyTimer } from "./steady-timer";

beforeEach(() => void vi.useFakeTimers({ now: 0 }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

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

/**
 * Time as a Worker on Cloudflare has it: waits are whole milliseconds, and the
 * clock stops at the earliest timer still waiting or running, however late it is.
 */
function cloudflare() {
  let real = 0,
    ids = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  const now = () => Math.min(real, ...[...timers.values()].map((t) => t.at));
  vi.spyOn(Date, "now").mockImplementation(now);
  vi.stubGlobal("setTimeout", (run: () => void, wait: number) => {
    timers.set(++ids, { at: now() + Math.trunc(wait), run });
    return ids;
  });
  vi.stubGlobal("clearTimeout", (id: number) => timers.delete(id));
  return {
    /** Nothing at all runs for this long. */
    hold: (ms: number) => void (real += ms),
    /** Lets time pass, a millisecond at a time, one overdue timer in each. */
    run(ms: number) {
      for (const until = real + ms; real < until; real++) {
        const [id, timer] = [...timers].sort((a, b) => a[1].at - b[1].at)[0] ?? [];
        if (id === undefined || !timer || timer.at > real) continue;
        timer.run();
        timers.delete(id);
      }
    },
    real: () => real,
  };
}

/** A room as worker/coop.ts steps it: what its clock says is due, eight steps at most. */
function room(clock: ReturnType<typeof cloudflare>) {
  const started = Date.now(),
    sent: { at: number; step: number }[] = [];
  let step = 0;
  const timer = steadyTimer(1000 / 60, () => {
    const due = Math.floor(((Date.now() - started) * 60) / 1000) - step;
    if (due <= 0) return;
    step += Math.min(8, due);
    sent.push({ at: clock.real(), step });
  });
  return { timer, sent };
}

it("sends every step on Cloudflare's clock, which drops the fraction of a wait", () => {
  const clock = cloudflare(),
    { sent } = room(clock);
  clock.run(3000);
  expect(sent.length).toBeGreaterThanOrEqual(179);
  expect(sent.every((s, i) => s.step === i + 1)).toBe(true);
});

it("finds out from a player's input that it is late, where its own timer would never know", () => {
  const clock = cloudflare(),
    { timer, sent } = room(clock);
  clock.run(500);
  clock.hold(100);
  const late = () => (clock.real() * 60) / 1000 - sent.at(-1)!.step;
  expect(late()).toBeGreaterThan(5);
  timer.wake();
  expect(late()).toBeLessThan(1);
  // And goes on at its own rate, once a step.
  const before = sent.length;
  clock.run(1000);
  expect(sent.length - before).toBeGreaterThanOrEqual(59);
  expect(sent.length - before).toBeLessThanOrEqual(61);
});

it("lets a wake on time, or after it stopped, pass", () => {
  const clock = cloudflare(),
    { timer, sent } = room(clock);
  clock.run(101);
  const { length } = sent;
  for (let i = 0; i < 20; i++) timer.wake();
  expect(sent).toHaveLength(length);
  timer.stop();
  clock.hold(500);
  timer.wake();
  expect(sent).toHaveLength(length);
});

it("looks once a beat, however many inputs come, and says how much time was hidden", () => {
  const clock = cloudflare(),
    hidden: number[] = [];
  let beats = 0;
  const timer = steadyTimer(
    10,
    () => void beats++,
    (ms) => hidden.push(ms),
  );
  clock.run(5);
  for (let i = 0; i < 30; i++) timer.wake();
  expect(hidden).toEqual([0]);
  // Taking the timer away in mid wait doesn't move the beat it was waiting for.
  clock.run(6);
  expect(beats).toBe(1);
  clock.hold(200);
  timer.wake();
  expect(hidden.at(-1)).toBeGreaterThan(180);
  expect(beats).toBe(2);
});
