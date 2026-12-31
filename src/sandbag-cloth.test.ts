import { expect, it } from "vitest";
import { clothShift } from "./bag-walls";
import { plainSurface } from "./plain-surfaces";
import { sandbagPixels, sandbagSize } from "./sandbag-cloth";
import { bakeSurface } from "./surface-bake";

const { width, height } = sandbagSize(false);
const set = sandbagPixels(width);
const mean = (pixels: Uint8Array, channel: number, inside = (_x: number, _y: number) => true) => {
  let sum = 0,
    n = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (inside((x + 0.5) / width, 1 - (y + 0.5) / height)) {
        sum += pixels[(y * width + x) * 4 + channel];
        n++;
      }
  return sum / n;
};

it("draws the same sacking every time, at half the size where the graphics are low", () => {
  expect(sandbagSize(true)).toEqual({ width: width * 2, height: height * 2 });
  expect(set.diffuse).toHaveLength(width * height * 4);
  expect(Buffer.from(bakeSurface(`sandbag-${width}`).diffuse).equals(Buffer.from(set.diffuse))).toBe(true);
});

it("looks from afar like the plain colour that stands in for it", () => {
  const plain = plainSurface(`sandbag-${width}`)!;
  for (const channel of [0, 1, 2]) expect(Math.abs(mean(set.diffuse, channel) - plain.diffuse[channel])).toBeLessThan(6);
});

it("lays every bag of a wall on a whole bag of the picture", () => {
  // The middle of the picture's marks on each model (art/sandbags.py).
  for (const [group, x, y] of [
    ["front_0", 0.25, 0.25],
    ["head_0", 0.25, 0.25],
    ["top_1", 0.25, 0.74],
    ["burst_0", 0.25, 0.74],
  ] as const)
    for (const cloth of [0, 0.47, 0.55, 0.9]) {
      const [du, dv] = clothShift(group, cloth),
        u = (x + du) % 1,
        v = (y + dv) % 1,
        upper = v > 0.5,
        // Bags meet at the quarters above and at the halves below.
        fromJoint = Math.abs((((u + (upper ? 0.25 : 0)) * 2) % 1) - 0.5);
      expect(fromJoint).toBeLessThan(0.01);
      expect(Math.abs((v % 0.5) - 0.25)).toBeLessThan(0.02);
    }
});

it("has creases dark enough to see", () => {
  const belly = (x: number, y: number) => Math.abs(x - 0.25) < 0.15 && Math.abs(y - 0.25) < 0.12,
    middle = mean(set.diffuse, 0, belly);
  let dark = 0;
  for (let i = 0; i < set.diffuse.length; i += 4) if (set.diffuse[i] < middle * 0.6) dark++;
  expect(dark / (width * height)).toBeGreaterThan(0.03);
});
