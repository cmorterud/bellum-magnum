import { expect, it } from "vitest";
import { reliefNormals } from "./relief-normals";

it("leans each texel away from the slope, and round the tile's edges", () => {
  // A ridge down the first column of a 4 x 4 tile.
  const heights = Float32Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 1 : 0)),
    normal = reliefNormals(heights, 4, 1),
    red = (x: number) => normal[x * 4];
  expect(red(0)).toBe(127);
  expect(red(1)).toBeGreaterThan(200);
  expect(red(2)).toBe(127);
  // The last column meets the ridge across the edge.
  expect(red(3)).toBeLessThan(50);
  expect(normal[1]).toBe(127);
  expect(normal[3]).toBe(255);
  expect(reliefNormals(heights, 4, 1, new Uint8Array(16).fill(9))[7]).toBe(9);
});
