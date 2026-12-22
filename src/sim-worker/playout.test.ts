import { describe, expect, it } from "vitest";
import type { StepTicks } from "../engine/tick";
import { SimPlayout } from "./playout";

// The frame loop (src/app/frame.ts) with a worker: inputs go out as the accumulator
// fills, steps come back `latency` later (at most four ticks in flight), and
// each frame draws the tick the clock is at. Returns the screen's speed in
// ticks a second for each frame once it has settled, and how far behind the
// player's hands it was, in milliseconds.
function frames(hz: number, stepTicks: StepTicks, latency: [number, number]) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const playout = new SimPlayout(stepTicks);
  const coming: { at: number; tick: number }[] = [];
  let now = 0,
    accumulator = 0,
    sent = 0,
    last: number | undefined;
  const speeds: number[] = [],
    lags: number[] = [];
  for (let f = 0; f < hz * 12; f++) {
    const dt = 1 / hz + (random() - 0.5) * 0.002;
    now += dt;
    while (coming.length && coming[0].at <= now) playout.arrive(coming.shift()!.tick);
    playout.advance(dt);
    accumulator += dt;
    while (accumulator >= stepTicks / 30 && coming.length < 4 / stepTicks) {
      accumulator -= stepTicks / 30;
      sent += stepTicks;
      coming.push({ at: Math.max(now + latency[0] + random() * (latency[1] - latency[0]), coming.at(-1)?.at ?? 0), tick: sent });
    }
    accumulator = Math.min(accumulator, 4 / 30);
    if (last !== undefined && f > hz * 3) {
      speeds.push((playout.shown - last) / dt);
      lags.push(((sent + accumulator * 30 - playout.shown) / 30) * 1000);
    }
    last = playout.shown;
  }
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length,
    speed = mean(speeds);
  return {
    speed,
    spread: Math.sqrt(mean(speeds.map((s) => (s - speed) ** 2))),
    backward: speeds.filter((s) => s < 0).length,
    lag: mean(lags),
  };
}

describe("worker tick playout", () => {
  for (const hz of [60, 120, 144])
    it(`moves the screen steadily forward at ${hz} Hz while steps come back late`, () => {
      for (const latency of [
        [0.003, 0.008],
        [0.003, 0.02],
      ] as [number, number][]) {
        const whole = frames(hz, 1, latency),
          half = frames(hz, 0.5, latency);
        for (const run of [whole, half]) {
          expect(run.backward).toBe(0);
          expect(run.speed).toBeCloseTo(30, 0);
          expect(run.spread).toBeLessThan(8);
        }
        // Half a tick's step reaches the screen at least 10 ms sooner.
        expect(half.lag).toBeLessThan(whole.lag - 10);
      }
    });
  it("holds on the newest tick while none come back, and jumps after a long stall", () => {
    const playout = new SimPlayout();
    playout.arrive(5);
    for (let i = 0; i < 30; i++) playout.advance(1 / 60);
    expect(playout.shown).toBe(5);
    playout.arrive(40);
    playout.advance(1 / 60);
    expect(playout.shown).toBeGreaterThan(30);
    expect(playout.shown).toBeLessThanOrEqual(40);
  });
});
