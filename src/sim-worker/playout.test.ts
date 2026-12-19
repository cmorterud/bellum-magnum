import { describe, expect, it } from "vitest";
import { SimPlayout } from "./playout";

// The frame loop of main.ts with a worker: inputs go out as the accumulator
// fills, ticks come back `latency` later (at most four in flight), and each
// frame draws the soldier at tick - 1 + alpha. Returns the soldier's on-screen
// speed in ticks per second for each frame after the first second.
function frames(hz: number, latency: [number, number], alphaOf: (tick: number, dt: number, accumulator: number) => number) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const arrivals: number[] = [];
  let now = 0,
    accumulator = 0,
    tick = 0,
    last: number | undefined;
  const speeds: number[] = [];
  for (let f = 0; f < hz * 10; f++) {
    const dt = 1 / hz + (random() - 0.5) * 0.002;
    now += dt;
    while (arrivals.length && arrivals[0] <= now) arrivals.shift(), tick++;
    accumulator += dt;
    while (accumulator >= 1 / 30 && arrivals.length < 4) {
      accumulator -= 1 / 30;
      arrivals.push(Math.max(now + latency[0] + random() * (latency[1] - latency[0]), arrivals.at(-1) ?? 0));
    }
    accumulator = Math.min(accumulator, 4 / 30);
    const shown = tick - 1 + alphaOf(tick, dt, accumulator);
    if (last !== undefined && f > hz) speeds.push((shown - last) / dt);
    last = shown;
  }
  return speeds;
}
// A tenth of the frames measured (nine seconds of them).
const speedsShare = (hz: number) => (hz * 9) / 10;
const spread = (speeds: number[]) => {
  const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
  return {
    mean,
    sd: Math.sqrt(speeds.reduce((a, b) => a + (b - mean) ** 2, 0) / speeds.length),
    backward: speeds.filter((s) => s < 0).length,
  };
};

describe("worker tick playout", () => {
  for (const hz of [60, 120]) {
    it(`moves the screen steadily forward at ${hz} Hz while ticks come back late`, () => {
      const playout = new SimPlayout();
      const ours = spread(frames(hz, [0.003, 0.02], (tick, dt) => playout.alpha(tick, dt)));
      expect(ours.backward).toBe(0);
      expect(ours.mean).toBeCloseTo(30, 0);
      expect(ours.sd).toBeLessThan(12);
      // The accumulator's alpha, as drawn before: the screen stepped back on many frames.
      const accumulator = spread(frames(hz, [0.003, 0.02], (_tick, _dt, a) => Math.min(1, a * 30)));
      expect(accumulator.backward).toBeGreaterThan(speedsShare(hz));
      expect(accumulator.sd).toBeGreaterThan(ours.sd * 3);
    });
  }
  it("holds on the newest tick while none come back, and jumps after a long stall", () => {
    const playout = new SimPlayout();
    for (let i = 0; i < 10; i++) playout.alpha(5, 1 / 60);
    expect(playout.alpha(5, 1 / 60)).toBe(1);
    expect(playout.alpha(40, 1 / 60)).toBeCloseTo(0.5, 2);
  });
});
