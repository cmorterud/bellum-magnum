import { expect, test } from "vitest";
import { KeptPieces } from "./kept-pieces";
import { multiDrawDevice } from "./still-casters.fixture";

test("pieces that go take only their own triangles with them", () => {
  // Piece n is n triangles, all of their corners at x = n.
  const kept = new KeptPieces(multiDrawDevice(), [1, 2, 3, 4, 5], (n) => ({
    positions: Array.from({ length: n * 9 }, (_, i) => (i % 3 ? i : n)),
    normals: Array.from({ length: n * 9 }, () => 1),
    colors: Array.from({ length: n * 12 }, () => 1),
    indices: Array.from({ length: n * 3 }, (_, i) => i),
  }));
  const buffer = kept.mesh.vertexBuffer;
  const drawn = () => {
    const at: number[] = [],
      list = new Uint16Array(kept.mesh.indexBuffer[0].lock() as ArrayBuffer);
    kept.mesh.getPositions(at);
    return [...list.subarray(0, kept.mesh.primitive[0].count)].map((i) => at[i * 3]);
  };
  const triangles = (...pieces: number[]) => pieces.flatMap((n) => Array.from({ length: n * 3 }, () => n));
  expect(drawn()).toEqual(triangles(1, 2, 3, 4, 5));
  kept.keep((n) => n < 9);
  expect(drawn()).toEqual(triangles(1, 2, 3, 4, 5));
  kept.keep((n) => n !== 2);
  expect(drawn()).toEqual(triangles(1, 3, 4, 5));
  kept.keep((n) => n % 2 === 0);
  expect(drawn()).toEqual(triangles(4));
  expect(kept.size).toBe(1);
  kept.keep(() => false);
  expect(kept.mesh.primitive[0].count).toBe(0);
  // Their corners stay where they were.
  expect(kept.mesh.vertexBuffer).toBe(buffer);
});
