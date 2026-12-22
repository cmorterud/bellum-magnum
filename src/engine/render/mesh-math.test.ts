import { expect, it } from "vitest";
import * as pc from "playcanvas";
import { vertexNormals, vertexTangents } from "./mesh-math";

// A small repeatable source of numbers.
const numbers = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

it("gives PlayCanvas's normals and tangents to the last bit", () => {
  const next = numbers(7),
    positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  for (let v = 0; v < 400; v++) {
    positions.push(next() * 80 - 40, next() * 6 - 3, next() * 80 - 40);
    // Some triangles share a texture coordinate, so have no direction across it.
    uvs.push(v % 9 ? next() * 20 : 0, v % 9 ? next() * 20 : 0);
  }
  for (let i = 0; i < 1500; i++) indices.push(Math.floor(next() * 390));
  // A triangle squashed flat, a repeated corner, and vertices nothing uses.
  indices.push(5, 5, 6, 9, 18, 27);
  const normals = vertexNormals(positions, indices);
  expect(normals).toEqual(pc.calculateNormals(positions, indices));
  expect([...vertexTangents(positions, normals, uvs, indices)]).toEqual(
    pc.calculateTangents(positions, normals, uvs, indices).map((x) => Math.fround(x)),
  );
});
