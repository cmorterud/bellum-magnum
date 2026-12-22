import { expect, it } from "vitest";
import { foliageCut, type FoliageShape, foliageGeometry, foliagePixels, foliageShapes } from "./foliage";

it("builds every leafy shape as a sound mesh with leaf coordinates and colour", () => {
  for (const shape of foliageShapes as ReadonlySet<FoliageShape>)
    for (let variant = 0; variant < 4; variant++) {
      const g = foliageGeometry(shape, variant, "#5f7a3a"),
        count = g.positions.length / 3;
      expect(g.indices.length % 3).toBe(0);
      expect(Math.max(...g.indices)).toBeLessThan(count);
      expect(g.normals.length).toBe(count * 3);
      expect(g.uvs.length).toBe(count * 2);
      expect([...g.positions, ...g.normals, ...g.uvs].every(Number.isFinite)).toBe(true);
      // A wood holds hundreds of these.
      expect(g.indices.length / 3).toBeLessThan(1200);
      expect(foliageGeometry(shape, variant, "#5f7a3a")).toEqual(g);
    }
});

it("cuts leaf from sky: the atlas has both solid and empty texels", () => {
  const a = foliagePixels(128).filter((_, i) => i % 4 === 3),
    leaf = a.filter((v) => v / 255 > foliageCut).length / a.length;
  expect(leaf).toBeGreaterThan(0.15);
  expect(leaf).toBeLessThan(0.9);
});
