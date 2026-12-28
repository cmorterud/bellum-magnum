import * as pc from "playcanvas";
import { expect, it, vi } from "vitest";
import { isShared } from "./buffer-pages";
import { JoinedMeshes } from "./joined-meshes";
import { multiDrawDevice } from "./still-casters.fixture";

// A triangle standing at x.
const shape = (x: number, corners = 3) => ({
  positions: Array.from({ length: corners }, (_, i) => [x + (i % 2), i, 0]).flat(),
  normals: Array.from({ length: corners }, () => [0, 0, 1]).flat(),
  colors: Array.from({ length: corners }, () => [x / 10, 0, 0, 1]).flat(),
  indices: Array.from({ length: corners - 2 }, (_, i) => [0, i + 1, i + 2]).flat(),
});
// What a mesh draws: the positions its own stretch of triangles joins.
function drawn(mesh: pc.Mesh, semantic: string = pc.SEMANTIC_POSITION) {
  const { base, count } = mesh.primitive[0],
    { offset, stride, numComponents } = mesh.vertexBuffer.format.elements.find(({ name }) => name === semantic)!,
    corners = new Float32Array(mesh.vertexBuffer.lock() as ArrayBuffer, offset),
    list = new Uint32Array(mesh.indexBuffer[0]!.lock() as ArrayBuffer, base * 4, count);
  return [...list].flatMap((i) => [...corners.subarray((i * stride) / 4, (i * stride) / 4 + numComponents)]);
}
const expected = ({ positions, indices }: ReturnType<typeof shape>) => indices.flatMap((i) => positions.slice(i * 3, i * 3 + 3));

it("draws each shape from one pair of buffers, each with a box of its own", () => {
  const shapes = [shape(0), shape(5, 5), shape(9, 4)],
    { meshes } = new JoinedMeshes(multiDrawDevice(), shapes);
  expect(new Set(meshes.map((m) => m.vertexBuffer)).size).toBe(1);
  expect(new Set(meshes.map((m) => m.indexBuffer[0])).size).toBe(1);
  expect(isShared(meshes[0].vertexBuffer)).toBe(true);
  meshes.forEach((mesh, i) => expect(drawn(mesh)).toEqual(expected(shapes[i])));
  expect(meshes.map((m) => [m.aabb.getMin().x, m.aabb.getMax().x])).toEqual([
    [0, 1],
    [5, 6],
    [9, 10],
  ]);
});

it("moves one shape's corners and sends no others", () => {
  const shapes = [shape(0), shape(5, 5), shape(9, 4)],
    joined = new JoinedMeshes(multiDrawDevice(), shapes),
    [first, second, third] = joined.meshes,
    colors = drawn(second, pc.SEMANTIC_COLOR),
    sent = vi.spyOn(second.vertexBuffer, "unlock"),
    moved = { ...shape(20, 5), normals: Array.from({ length: 5 }, () => [0, 1, 0]).flat() };
  joined.move(1, moved);
  expect(drawn(second)).toEqual(expected(moved));
  expect(drawn(second, pc.SEMANTIC_NORMAL).slice(0, 3)).toEqual([0, 1, 0]);
  expect(drawn(second, pc.SEMANTIC_COLOR)).toEqual(colors);
  expect(second.aabb.getMin().x).toBe(20);
  expect(drawn(first)).toEqual(expected(shapes[0]));
  expect(drawn(third)).toEqual(expected(shapes[2]));
  // Five corners' positions and normals.
  expect(sent.mock.calls.map(([, bytes]) => bytes)).toEqual([60, 60]);
});

it("makes nothing of nothing", () => {
  expect(new JoinedMeshes(multiDrawDevice(), []).meshes).toEqual([]);
});
