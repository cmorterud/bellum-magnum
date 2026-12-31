import { expect, it } from "vitest";
import { capePixels } from "./cloak-cape";

it.each(["wool", "canvas"] as const)("draws a whole %s cloak: folds down it, and light in the open places", (cloth) => {
  const size = 128,
    pixels = capePixels(cloth, size),
    channel = (c: number) => Array.from({ length: size * size }, (_, i) => pixels[i * 4 + c]),
    mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length,
    spread = (v: number[]) => Math.sqrt(mean(v.map((x) => (x - 128) ** 2)));
  // On the whole flat, and as light as plain cloth.
  expect(Math.abs(mean(channel(3)) - 128)).toBeLessThan(4);
  expect(Math.abs(mean(channel(1)) - 128)).toBeLessThan(4);
  expect(Math.abs(mean(channel(0)) - 128)).toBeLessThan(12);
  // Its folds hang: steeper across than down.
  expect(spread(channel(3))).toBeGreaterThan(spread(channel(1)) * 1.3);
});
