import { expect, it } from "vitest";
import { clothGeometry, clothScraps } from "./atmosphere";
import { trenchMap } from "./trench-map";

const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
const dot = (a: number[], b: number[]) => a.reduce((n, v, i) => n + v * b[i], 0);
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

it("hangs every cloth scrap from its strand as a two-sided quad whose faces match their normals", () => {
  const scraps = clothScraps(trenchMap),
    cloth = clothGeometry(scraps);
  expect(cloth.indices).toHaveLength(scraps.length * 12);
  const p = (i: number) => [0, 1, 2].map((j) => cloth.positions[i * 3 + j]),
    n = (i: number) => [0, 1, 2].map((j) => cloth.normals[i * 3 + j]);
  for (const t of [0, 0.7, 3.1]) {
    cloth.update(t);
    for (let i = 0; i < cloth.indices.length; i += 3) {
      const [a, b, c] = [cloth.indices[i], cloth.indices[i + 1], cloth.indices[i + 2]];
      expect(dot(cross(sub(p(b), p(a)), sub(p(c), p(a))), n(a))).toBeGreaterThan(0);
    }
    scraps.forEach((scrap, s) => {
      // The top edge stays on the strand; the bottom swings but keeps its length.
      const top = p(s * 8),
        bottom = p(s * 8 + 3);
      expect(top[1]).toBeCloseTo(scrap.y + 0.25, 4);
      expect(Math.hypot(...sub(bottom, top))).toBeCloseTo(0.5, 4);
      expect(bottom[1]).toBeLessThan(top[1] - 0.4);
    });
  }
});
