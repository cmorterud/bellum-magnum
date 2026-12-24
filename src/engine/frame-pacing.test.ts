import { describe, expect, it } from "vitest";
import { displayRefresh, FramePacer, type Room } from "./frame-pacing";

// A display and a machine: each frame takes `cost(every)` ms, and the next
// refresh callback comes at the first refresh after it.
function play(pacer: FramePacer, hz: number, cost: () => number, seconds: number, room: Room = { less: false, more: false }, from = 0) {
  const refresh = 1000 / hz,
    gaps: number[] = [];
  let n = Math.ceil(from / refresh),
    last: number | undefined;
  for (; n * refresh < from + seconds * 1000; ) {
    const now = n * refresh;
    if (!pacer.due(now)) {
      n++;
      continue;
    }
    const ms = cost();
    if (last !== undefined) gaps.push(now - last);
    last = now;
    pacer.ran(now, ms, true, room);
    n += Math.max(1, Math.ceil(ms / refresh));
  }
  return { gaps, fps: 1000 / (gaps.slice(-60).reduce((a, b) => a + b, 0) / Math.min(60, gaps.length)), end: n * refresh };
}
const wobble = (from: number, to: number) => {
  let i = 0;
  return () => from + (to - from) * ((i++ * 0.618) % 1);
};

describe("frame pacing", () => {
  it("changes nothing on a 60 Hz display, however slow the machine", () => {
    const pacer = new FramePacer();
    play(pacer, 60, wobble(10, 30), 60);
    expect(pacer.every).toBe(1);
    expect(pacer.intervalMs).toBeUndefined();
  });

  it("holds a 144 Hz display to every second refresh, evenly", () => {
    const pacer = new FramePacer(),
      { gaps, fps } = play(pacer, 144, wobble(7, 13), 20, { less: true, more: true });
    expect(pacer.every).toBe(2);
    expect(fps).toBeCloseTo(72, 0);
    expect(new Set(gaps.slice(-300).map((g) => g.toFixed(2))).size).toBe(1);
  });

  it("gives up resolution before frames, then goes to 48 and stays there", () => {
    const pacer = new FramePacer();
    const first = play(pacer, 144, wobble(11, 20), 15, { less: true, more: true });
    expect(pacer.every).toBe(2);
    const { gaps, fps } = play(pacer, 144, wobble(11, 20), 60, { less: false, more: true }, first.end);
    expect(pacer.every).toBe(3);
    expect(fps).toBeCloseTo(48, 0);
    expect(new Set(gaps.slice(-300).map((g) => g.toFixed(2))).size).toBe(1);
  });

  it("never goes under 45 fps", () => {
    for (const hz of [75, 90, 100, 120, 144, 165, 240]) {
      const pacer = new FramePacer();
      play(pacer, hz, () => 60, 60);
      expect(hz / pacer.every).toBeGreaterThanOrEqual(44);
    }
  });

  it("uses every refresh of a fast display on a machine that can", () => {
    const pacer = new FramePacer();
    play(pacer, 144, () => 3, 20);
    expect(pacer.every).toBe(1);
  });

  it("comes back up when the load goes", () => {
    const pacer = new FramePacer();
    const busy = play(pacer, 144, wobble(12, 20), 20);
    expect(pacer.every).toBe(3);
    play(pacer, 144, () => 9, 40, { less: false, more: true }, busy.end);
    expect(pacer.every).toBe(2);
  });

  it("comes back up with work that only just fits", () => {
    const pacer = new FramePacer();
    const busy = play(pacer, 144, wobble(12, 20), 10);
    expect(pacer.every).toBe(3);
    play(pacer, 144, wobble(8, 13.5), 15, { less: false, more: true }, busy.end);
    expect(pacer.every).toBe(2);
  });

  it("waits longer after each step that fails, and short again once one has held", () => {
    const pacer = new FramePacer(),
      room = { less: false, more: true };
    // Seconds until it is back at 72 with light work, tried every second.
    const back = (from: number) => {
      for (let s = 1; s < 300; s++) if ((from = play(pacer, 144, () => 9, 1, room, from).end) && pacer.every === 2) return { s, end: from };
      throw new Error("never came back");
    };
    const slow = (from: number) => {
      for (let s = 1; s < 60; s++) if ((from = play(pacer, 144, wobble(12, 20), 1, room, from).end) && pacer.every === 3) return from;
      throw new Error("never slowed");
    };
    const first = back(slow(0)),
      second = back(slow(first.end));
    expect(second.s).toBeGreaterThan(first.s + 5);
    const held = play(pacer, 144, () => 9, 40, room, second.end);
    expect(back(slow(held.end)).s).toBeLessThanOrEqual(first.s + 1);
  });

  it("learns that the window moved to a slower display", () => {
    const pacer = new FramePacer();
    const fast = play(pacer, 144, wobble(7, 13), 10);
    play(pacer, 60, wobble(7, 13), 10, undefined, fast.end);
    expect(pacer.refreshMs).toBeCloseTo(1000 / 60);
    expect(pacer.every).toBe(1);
  });

  it("keeps the display it knows through frames that fit none", () => {
    const pacer = new FramePacer();
    const { end } = play(pacer, 144, wobble(7, 13), 10);
    let now = end;
    for (let i = 0; i < 600; i++) pacer.due((now += 13 + ((i * 0.618) % 1) * 12));
    expect(pacer.refreshMs).toBeCloseTo(1000 / 144);
  });

  it("draws at every refresh while free", () => {
    const pacer = new FramePacer();
    pacer.free = true;
    play(pacer, 144, () => 3, 5);
    expect(pacer.due(1e6)).toBe(true);
    expect(pacer.due(1e6 + 1)).toBe(true);
    expect(pacer.intervalMs).toBeUndefined();
  });
});

describe("the display's rate", () => {
  it("shows even when no frame makes a single refresh", () => {
    const r = 1000 / 144;
    expect(displayRefresh(Array.from({ length: 60 }, (_, i) => r * (2 + (i % 3)) + (i % 2 ? 0.1 : -0.1)))).toBeCloseTo(r);
    expect(displayRefresh(Array.from({ length: 60 }, () => 16.7))).toBeCloseTo(1000 / 60);
    expect(displayRefresh(Array.from({ length: 60 }, (_, i) => (i % 2 ? 16.7 : 25)))).toBeCloseTo(1000 / 120);
  });

  it("shows through the wobble of an M3's timestamps", () => {
    const r = 1000 / 144,
      wobbly = (refreshes: number[]) => Array.from({ length: 60 }, (_, i) => refreshes[i % refreshes.length] * r + [0, 0.7, -0.7][i % 3]);
    // Recorded on an M3 (2026-12-22), whose screen was taken for a 75 Hz one.
    const recorded = [14, 27.8, 13.7, 20.9, 20.8, 13.9, 20.2, 21.6, 20.9, 20.7, 20.1, 21.6, 20.8, 20.8, 20.9, 21, 20.1, 20.7, 21.5, 20.9];
    for (const gaps of [recorded, wobbly([2]), wobbly([2, 3]), wobbly([3, 2, 2, 4]), wobbly([1])])
      expect(displayRefresh(gaps)).toBeCloseTo(r);
    expect(displayRefresh(Array.from({ length: 60 }, (_, i) => 1000 / 75 + (i % 2 ? 0.7 : -0.7)))).toBeCloseTo(1000 / 75);
  });

  it("falls back to the fastest frames where timestamps are rounded", () => {
    expect(displayRefresh(Array.from({ length: 60 }, (_, i) => [7, 6, 8, 14, 13][i % 5]))).toBeLessThan(1000 / 140);
  });
});
