import { describe, expect, it } from "vitest";
import { distantTriangles } from "./distant-ground";

type Height = (x: number, z: number) => number;
// A patch of 8 m in quads of a quarter of a metre, each with corners of its own.
// `split`: heights of a quad from its own side, so that a wall can stand between two.
function patch(
  height: (x: number, z: number, midX: number, midZ: number) => number,
  walls: [x: number, z0: number, z1: number, low: number, high: number][] = [],
) {
  const positions: number[] = [],
    indices: number[] = [];
  const quad = (corners: number[][]) => {
    const start = positions.length / 3;
    for (const c of corners) positions.push(...c);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  for (let x = 0; x < 8; x += 0.25)
    for (let z = 0; z < 8; z += 0.25)
      quad(
        [
          [x, z],
          [x, z + 0.25],
          [x + 0.25, z + 0.25],
          [x + 0.25, z],
        ].map(([px, pz]) => [px, height(px, pz, x + 0.125, z + 0.125), pz]),
      );
  // Along z at x, from one height to another.
  for (const [x, z0, z1, low, high] of walls)
    for (let z = z0; z < z1; z += 0.25)
      quad([
        [x, high, z],
        [x, high, z + 0.25],
        [x, low, z + 0.25],
        [x, low, z],
      ]);
  return { positions, indices };
}
const rolling: Height = (x, z) => Math.sin(x) * 0.6 + Math.cos(z * 1.3) * 0.5;

// Edges with a triangle on one side only, by where they lie.
function openEdges(positions: number[], triangles: ArrayLike<number>) {
  const name = (v: number) => [0, 1, 2].map((i) => positions[v * 3 + i].toFixed(3)).join(),
    edges = new Map<string, number>();
  for (let i = 0; i < triangles.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = name(triangles[i + k]),
        b = name(triangles[i + ((k + 1) % 3)]),
        back = edges.get(`${b}|${a}`) ?? 0;
      if (back) edges.set(`${b}|${a}`, back - 1);
      else edges.set(`${a}|${b}`, (edges.get(`${a}|${b}`) ?? 0) + 1);
    }
  return [...edges].filter(([, n]) => n > 0).map(([edge]) => edge);
}
const area = (positions: number[], triangles: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => triangles[i + k] * 3);
    // Seen from above, and only when it faces up.
    sum +=
      ((positions[b + 2] - positions[a + 2]) * (positions[c] - positions[a]) -
        (positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2])) /
      2;
  }
  return sum;
};

describe("distant triangles of the ground", () => {
  it("lays level ground in a small part of the triangles", () => {
    const { positions, indices } = patch(() => 1);
    expect(distantTriangles(positions, indices).length).toBeLessThan(indices.length / 10);
  });
  it("covers the same ground, facing up, without a gap", () => {
    const { positions, indices } = patch(rolling),
      far = distantTriangles(positions, indices);
    expect(far.length).toBeLessThan(indices.length / 2);
    expect(area(positions, far)).toBeCloseTo(64, 5);
    // The rim is the patch's own, corner for corner: a patch beside it fits whether it is near or far.
    expect(openEdges(positions, far).sort()).toEqual(openEdges(positions, indices).sort());
  });
  it("keeps walls, and joins the ground to them corner for corner", () => {
    // A step of a metre at x = 3, inside a cell, and one at x = 6, between two.
    const { positions, indices } = patch(
        (_x, _z, midX) => (midX < 3 ? 2 : midX < 6 ? 1 : 0),
        [
          [3, 0, 8, 1, 2],
          [6, 0, 8, 0, 1],
        ],
      ),
      far = distantTriangles(positions, indices);
    expect(far.length).toBeLessThan(indices.length / 2);
    expect(openEdges(positions, far).sort()).toEqual(openEdges(positions, indices).sort());
  });
  it("leaves ground that is not cut fine as it is", () => {
    const positions = [0, 0, 0, 0, 0, 2, 2, 1, 2, 2, 0, 0],
      indices = [0, 1, 2, 0, 2, 3];
    expect([...distantTriangles(positions, indices)]).toEqual(indices);
  });
});
