import { expect, it } from "vitest";
import { bombModel, type BombShape } from "./bomb-geometry";

const shapes: BombShape[] = ["egg", "pineapple", "stick", "tin", "ball", "canister", "rifle", "charge"];
const size = (shape: BombShape) => {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const part of bombModel(shape, "#444444", "#888888").parts)
    part.mesh().positions.forEach((v, i) => {
      min[i % 3] = Math.min(min[i % 3], v);
      max[i % 3] = Math.max(max[i % 3], v);
    });
  return max.map((v, i) => v - min[i]);
};

it("builds every bomb whole, few in triangles, at a size a hand could hold", () => {
  for (const shape of shapes) {
    let triangles = 0;
    for (const part of bombModel(shape, "#444444", "#888888").parts) {
      const m = part.mesh();
      expect(m.positions.every(Number.isFinite), shape).toBe(true);
      expect(m.normals, shape).toHaveLength(m.positions.length);
      triangles += m.indices.length / 3;
    }
    expect(triangles, shape).toBeLessThanOrEqual(1500);
    const [x, y, z] = size(shape);
    for (const side of [x, y, z]) {
      expect(side, shape).toBeGreaterThan(0.04);
      expect(side, shape).toBeLessThan(0.45);
    }
  }
});

it("gives the stick grenade its long handle", () => {
  const [x, y] = size("stick");
  expect(y).toBeGreaterThan(x * 3);
});
