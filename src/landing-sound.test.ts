import { expect, it } from "vitest";
import { farGun, farRound, fieldEcho, larkNotes, seeded, SoundscapeScheduler } from "./landing-sound";

const dice = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);

it("keeps a front's pace: guns most often, machine guns and larks between, a whistle now and then", () => {
  for (const near of [1, 0]) {
    const s = new SoundscapeScheduler(dice(7));
    const events = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(m => s.take((m + 1) * 60, near));
    const per = (k: string) => events.filter(e => e.kind === k).length / 10;
    expect(per("gun"), `near ${near}`).toBeGreaterThan(8);
    expect(per("gun"), `near ${near}`).toBeLessThan(40);
    expect(per("lark"), `near ${near}`).toBeGreaterThan(2);
    expect(per("mg"), `near ${near}`).toBeGreaterThan(1);
    expect(per("mg"), `near ${near}`).toBeLessThan(per("gun"));
    expect(per("whistle"), `near ${near}`).toBeGreaterThan(0.4);
    expect(per("whistle"), `near ${near}`).toBeLessThan(3);
    expect(events.map(e => e.kind).every(k => ["gun", "mg", "lark", "whistle"].includes(k))).toBe(true);
    const whistles = events.filter(e => e.kind === "whistle").map(e => e.at);
    whistles.slice(1).forEach((t, i) => expect(t - whistles[i]).toBeGreaterThanOrEqual(12));
    for (const e of events) {
      expect(Math.abs(e.pan)).toBeLessThanOrEqual(1);
      expect(e.level).toBeGreaterThan(0);
      expect(e.level).toBeLessThanOrEqual(1);
    }
  }
});

it("starts with a gun inside three seconds and never hands back the same event twice", () => {
  const s = new SoundscapeScheduler(dice(3), 100);
  const first = s.take(103, 1);
  expect(first.some(e => e.kind === "gun")).toBe(true);
  const later = s.take(160, 1);
  expect(later.every(e => e.at >= 101)).toBe(true);
  expect(later.map(e => e.at)).toEqual([...later.map(e => e.at)].sort((a, b) => a - b));
});

it("guns fall back when the battle scrolls away, larks come forward", () => {
  const count = (near: number, kind: string) => {
    const s = new SoundscapeScheduler(dice(11));
    return s.take(1800, near).filter(e => e.kind === kind).length;
  };
  expect(count(1, "gun")).toBeGreaterThan(count(0, "gun"));
  expect(count(0, "lark")).toBeGreaterThan(count(1, "lark"));
});

it("sings a skylark's phrase: quick high notes", () => {
  const notes = larkNotes(1234, 3);
  expect(notes.length).toBeGreaterThan(20);
  for (const n of notes) {
    expect(n.length).toBeLessThan(0.11);
    expect(n.from).toBeGreaterThanOrEqual(2400);
    expect(n.from).toBeLessThanOrEqual(6200);
  }
  expect(larkNotes(1234, 3)).toEqual(notes);
});

// Share of a signal's energy above `hz`, through two one-pole highpass stages.
function highShare(x: Float32Array, rate: number, hz: number) {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / rate);
  let l1 = 0, l2 = 0, all = 0, high = 0;
  for (const v of x) {
    l1 += a * (v - l1);
    const h1 = v - l1;
    l2 += a * (h1 - l2);
    const h2 = h1 - l2;
    all += v * v;
    high += h2 * h2;
  }
  return high / all;
}

it("nothing hisses: far guns, machine-gun rounds and the field's echo live low", () => {
  const rate = 48000, rng = seeded(5);
  for (const size of [0, 0.5, 1]) {
    const gun = farGun(rate, size, rng);
    expect(gun.length / rate).toBeGreaterThan(4);
    expect(highShare(gun, rate, 1000), `gun ${size}`).toBeLessThan(0.01);
    // Echo carries on well after the boom.
    let late = 0;
    for (let i = Math.floor(rate * 1.5); i < rate * 3; i++) late = Math.max(late, Math.abs(gun[i]));
    expect(late, `gun ${size} echo`).toBeGreaterThan(0.05);
  }
  expect(highShare(farRound(rate, rng), rate, 2000)).toBeLessThan(0.05);
  for (const ch of fieldEcho(rate, rng)) expect(highShare(ch, rate, 2000)).toBeLessThan(0.05);
});
