import { expect, it } from "vitest";
import { gripRules, gripShift } from "./grip-shift";

const sample = (id: number, aiming: boolean, seconds = 60) => Array.from({ length: seconds * 30 }, (_, i) => gripShift(id, i / 30, aiming));

it("waits for the weapon to be held still, then shifts the grip every few seconds", () => {
  for (const aiming of [false, true]) {
    const run = sample(3, aiming);
    expect(run.slice(0, Math.floor(gripRules.after * 30)).every((s) => s === null)).toBe(true);
    // Count separate shifts: one starts wherever a null is followed by a shift.
    const starts = run.filter((s, i) => s && !run[i - 1]).length;
    expect(starts).toBeGreaterThan((60 / (aiming ? gripRules.aimSlot : gripRules.slot)) * 0.5);
    expect(starts).toBeLessThanOrEqual(Math.ceil(60 / (aiming ? gripRules.aimSlot : gripRules.slot)) + 1);
  }
});

it("eases in and out, so a hand never snaps", () => {
  const run = sample(7, false);
  for (let i = 1; i < run.length; i++) {
    const a = run[i - 1],
      b = run[i];
    expect(Math.abs((a?.slide ?? 0) - (b?.slide ?? 0))).toBeLessThan(0.01);
    expect(Math.abs((a?.roll ?? 0) - (b?.roll ?? 0))).toBeLessThan(1.5);
    expect(Math.abs((a?.lift ?? 0) - (b?.lift ?? 0))).toBeLessThan(0.004);
  }
});

it("keeps the weapon itself still when aiming and moves the hands less", () => {
  for (let id = 0; id < 40; id++)
    for (const s of sample(id, true, 20)) {
      if (!s) continue;
      expect(s.roll).toBe(0);
      expect(s.heft).toBe(0);
      expect(Math.abs(s.slide)).toBeLessThan(0.016);
    }
});

it("staggers soldiers so a line never shifts in step", () => {
  const timeline = (id: number) =>
    sample(id, false, 30)
      .map((s) => !!s)
      .join("");
  expect(new Set(Array.from({ length: 8 }, (_, id) => timeline(id))).size).toBe(8);
  expect(timeline(5)).toBe(timeline(5));
});
