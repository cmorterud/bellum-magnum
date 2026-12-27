import { expect, it } from "vitest";
import { hitGrades } from "./hit-beat";
import { hitSamples, hitSoundRules } from "./hit-sound";

const energy = (s: Float32Array, from: number, to: number) =>
  s.slice(from * hitSoundRules.rate, to * hitSoundRules.rate).reduce((sum, v) => sum + v * v, 0);

it("starts at once, ends in time without a click, and never clips", () => {
  for (const grade of hitGrades) {
    const s = hitSamples(grade),
      peak = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(s.length / hitSoundRules.rate, grade).toBeLessThanOrEqual(0.15);
    expect(peak).toBeCloseTo(0.9);
    expect(s.every(Number.isFinite)).toBe(true);
    expect(Math.abs(s.at(-1)!)).toBeLessThan(0.01);
    expect(energy(s, 0, 0.02), grade).toBeGreaterThan(energy(s, 0.1, 0.14));
  }
});

it("lands a man's fall heavier and longer than a graze", () => {
  const share = (grade: (typeof hitGrades)[number]) => energy(hitSamples(grade), 0.05, 0.14) / energy(hitSamples(grade), 0, 0.14);
  expect(share("down")).toBeGreaterThan(2 * share("hit"));
  expect(share("kill")).toBeGreaterThan(2 * share("hit"));
});
