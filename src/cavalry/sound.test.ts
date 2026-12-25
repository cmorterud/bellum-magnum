import { expect, test } from "vitest";
import { hoofRules, hoofSounds } from "./sound";

test("a hoof is a short knock, and the mass of them a loop without a seam", () => {
  const rate = 22050,
    { single, loop } = hoofSounds(rate);
  expect(single).toHaveLength(hoofRules.kinds);
  for (const s of single) {
    const peak = Math.max(...Array.from(s, Math.abs));
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThan(1.6);
    expect(Math.abs(s.at(-1)!)).toBeLessThan(0.05);
  }
  expect(loop).toHaveLength(Math.ceil(rate * hoofRules.rumble));
  let peak = 0,
    sum = 0;
  for (const v of loop) {
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
  }
  expect(peak).toBeLessThan(1.8);
  expect(Math.sqrt(sum / loop.length)).toBeGreaterThan(0.04);
  // From its last sample to its first is no bigger a step than anywhere else in it.
  const step = Math.max(...Array.from({ length: loop.length - 1 }, (_, i) => Math.abs(loop[i + 1] - loop[i])));
  expect(Math.abs(loop[0] - loop.at(-1)!)).toBeLessThanOrEqual(step);
});
