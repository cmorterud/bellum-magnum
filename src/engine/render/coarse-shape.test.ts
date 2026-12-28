import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { coarseShape } from "./coarse-shape";

test("a fine ball keeps its form with far fewer triangles, and no corner goes a cell away", () => {
  const { positions, indices } = new pc.SphereGeometry({ radius: 0.2, latitudeBands: 40, longitudeBands: 40 }),
    cell = 0.05,
    all = Array.from(positions!),
    coarse = coarseShape(all, Array.from(indices!), cell);
  expect(coarse.indices.length).toBeLessThan(indices!.length / 3);
  expect(Math.max(...coarse.indices)).toBe(coarse.corners.length - 1);
  coarse.corners.forEach((corner, i) => {
    const was = all.slice(corner * 3, corner * 3 + 3),
      now = coarse.positions.slice(i * 3, i * 3 + 3);
    for (let k = 0; k < 3; k++) expect(Math.abs(now[k] - was[k])).toBeLessThan(cell);
    expect(Math.hypot(...(now as [number, number, number]))).toBeGreaterThan(0.2 - cell / 2);
  });
});

test("a shape already coarse stays as it is", () => {
  const { positions, indices } = new pc.BoxGeometry(),
    all = Array.from(positions!),
    coarse = coarseShape(all, Array.from(indices!), 0.05);
  expect(coarse.indices).toEqual(Array.from(indices!));
  coarse.positions.forEach((n, i) => {
    expect(n).toBeCloseTo(all[i], 6);
  });
});
