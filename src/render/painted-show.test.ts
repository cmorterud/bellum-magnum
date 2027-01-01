import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { multiDrawDevice } from "../engine/render/still-casters.fixture";
import type { Renderer } from "../rendering";
import { paintedSquares, squareSize } from "./painted-show";

it("stands things up a square at a time, each of which can be out of view by itself", () => {
  const data = { positions: [] as number[], normals: [] as number[], colors: [] as number[], indices: [] as number[] };
  // A handle every 4 m along 80 m.
  for (let i = 0; i < 20; i++) {
    data.indices.push(i * 3, i * 3 + 1, i * 3 + 2);
    data.positions.push(0, 0, i * 4, 0.1, 0, i * 4, 0, 0.1, i * 4);
    for (let k = 0; k < 3; k++) {
      data.normals.push(0, 0, 1);
      data.colors.push(1, 1, 1, 1);
    }
  }
  const self = { app: { graphicsDevice: multiDrawDevice() } } as unknown as Renderer,
    squares = paintedSquares(self, data, new pc.StandardMaterial(), new pc.GraphNode());
  expect(squares.length).toBe(Math.ceil(80 / squareSize));
  for (const { aabb } of squares) expect(aabb.halfExtents.z * 2).toBeLessThanOrEqual(squareSize);
  expect(squares.reduce((n, s) => n + s.mesh!.primitive[0].count, 0)).toBe(data.indices.length);
});
