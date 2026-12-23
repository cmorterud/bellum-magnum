import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { isShared } from "./buffer-pages";
import { cellOrder, meshCells } from "./mesh-cells";
import { multiDrawDevice } from "./still-casters.fixture";

// Small triangles strewn over 400 m, every third one beside the first.
const strewn = (n: number, corners: 2 | 3) => {
  const positions: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = i % 3 ? ((i * 137) % 400) - 200 : 5,
      z = i % 3 ? ((i * 71) % 400) - 200 : 5;
    for (let k = 0; k < corners; k++) {
      indices.push(positions.length / 3);
      positions.push(x + k, i / n, z + (k === 1 ? 1 : 0));
    }
  }
  return { positions, indices };
};
const pieces = (list: ArrayLike<number>, corners: number) =>
  Array.from({ length: list.length / corners }, (_, i) => Array.from({ length: corners }, (_, k) => list[i * corners + k]).join()).sort();

test.each([2, 3] as const)(
  "squares hold every piece of %i corners once, each within its box and little more than a square across",
  (corners) => {
    const { positions, indices } = strewn(200, corners),
      { indices: ordered, cells } = cellOrder(positions, indices, corners, 50);
    expect(pieces(ordered, corners)).toEqual(pieces(indices, corners));
    expect(cells.length).toBeGreaterThan(20);
    expect(cells.reduce((at, c) => (expect(c.from).toBe(at), at + c.count), 0)).toBe(indices.length);
    for (const { from, count, min, max } of cells) {
      for (const corner of ordered.subarray(from, from + count))
        for (let axis = 0; axis < 3; axis++) {
          expect(positions[corner * 3 + axis]).toBeGreaterThanOrEqual(min[axis]);
          expect(positions[corner * 3 + axis]).toBeLessThanOrEqual(max[axis]);
        }
      expect(Math.max(max[0] - min[0], max[2] - min[2])).toBeLessThanOrEqual(50 + corners);
    }
  },
);

test("each square is a mesh of its own, a stretch of the same buffers, that can be destroyed with the others", () => {
  const { positions, indices } = strewn(60, 3),
    device = multiDrawDevice(),
    whole = new pc.Mesh(device);
  whole.setPositions(positions);
  whole.update(pc.PRIMITIVE_TRIANGLES);
  const meshes = meshCells(whole, positions, indices);
  expect(meshes.length).toBeGreaterThan(5);
  expect(new Set(meshes.map((m) => m.vertexBuffer))).toEqual(new Set([whole.vertexBuffer]));
  expect(new Set(meshes.map((m) => m.indexBuffer[0])).size).toBe(1);
  expect(meshes[0].indexBuffer[0].getFormat()).toBe(pc.INDEXFORMAT_UINT32);
  expect(isShared(whole.vertexBuffer)).toBe(true);
  expect(meshes.reduce((n, m) => n + m.primitive[0].count, 0)).toBe(indices.length);
  const instance = new pc.MeshInstance(meshes[0], new pc.StandardMaterial(), new pc.GraphNode());
  expect(instance.aabb.halfExtents.x).toBeLessThan(40);
  for (const mesh of meshes) mesh.destroy();
});
