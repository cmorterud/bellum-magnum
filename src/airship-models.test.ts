import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { airshipModel, fitOut, modelled, single } from "./airship-models";
import { readGlb } from "./glb-read";
import type { CampMesh } from "./painted-builder";
import type { Painted } from "./painted-parts";
import { propParts } from "./prop-parts";
import { zeppelinMap } from "./zeppelin-map";

const file = readFileSync(`public/models/${airshipModel}.glb`),
  parts = propParts(await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)),
  fitted = fitOut(parts, zeppelinMap),
  // What stands in a box of the map's is where the rules have it, some of it close by a walk.
  bare = fitOut(parts, { ...zeppelinMap, boxes: zeppelinMap.boxes.filter((b) => !modelled(b.id ?? "")) }),
  meshes = [fitted.inside, fitted.outside].flatMap((p) => [p.solid, p.fine]);
const triangles = (m: CampMesh) => m.indices.length / 3,
  all = (p: Painted) => triangles(p.solid) + triangles(p.fine);

test("her fittings are sound meshes, and no more than her budget has room for", () => {
  for (const m of meshes) {
    const corners = m.positions.length / 3;
    expect(m.normals.length).toBe(corners * 3);
    expect(m.colors.length).toBe(corners * 4);
    expect(m.positions.every(Number.isFinite)).toBe(true);
    expect(m.normals.every(Number.isFinite)).toBe(true);
    expect(m.indices.every((i) => i >= 0 && i < corners)).toBe(true);
  }
  expect(all(fitted.inside)).toBeLessThan(100_000);
  expect(all(fitted.outside)).toBeLessThan(80_000);
  // Whatever casts is drawn again for each shadow map.
  expect(triangles(fitted.outside.solid)).toBeLessThan(20_000);
});

test("nothing stands in a soldier's way on her walks", () => {
  // By the half metre along her, so that each point is held against its neighbours only.
  const near = new Map<number, number[][]>();
  for (const { positions: p } of [bare.inside, bare.outside].flatMap((m) => [m.solid, m.fine]))
    for (let i = 0; i < p.length; i += 3) {
      const slice = Math.floor(p[i] * 2);
      if (!near.has(slice)) near.set(slice, []);
      near.get(slice)!.push([p[i], p[i + 1], p[i + 2]]);
    }
  for (const n of zeppelinMap.navigationPoints!) {
    const y = n.y ?? 0;
    for (const [x, py, z] of [-1, 0, 1].flatMap((k) => near.get(Math.floor(n.x * 2) + k) ?? []))
      if (Math.abs(x - n.x) < 0.3 && Math.abs(z - n.z) < 0.3 && py > y + 0.1 && py < y + 1.9)
        throw Error(`a fitting at (${x.toFixed(2)}, ${py.toFixed(2)}, ${z.toFixed(2)}) is in the way at (${n.x}, ${y}, ${n.z})`);
  }
});

test.each([
  ["tank", "zep-tank-2"],
  ["valve", "zep-valve-0"],
  ["vent", "zep-vent-0"],
  ["wireless", "zep-under-car-wireless"],
])("the %s fills the box that stops a round, and little more", (group, id) => {
  const b = zeppelinMap.boxes.find((q) => q.id === id)!,
    { solid, fine } = single(parts, group),
    p = [...solid.positions, ...fine.positions],
    reach = (axis: number) => {
      const all = p.filter((_, i) => i % 3 === axis);
      return [Math.min(...all), Math.max(...all)];
    };
  for (const [axis, size] of [
    [0, b.w],
    [2, b.d],
  ]) {
    const [lo, hi] = reach(axis);
    expect(Math.max(-lo, hi)).toBeLessThan(size / 2 + 0.12);
    expect(hi - lo).toBeGreaterThan(size * 0.9);
  }
  const [foot, top] = reach(1);
  expect(foot).toBeGreaterThan(-0.01);
  expect(top).toBeGreaterThan(b.h * 0.95);
  expect(top).toBeLessThan(b.h + 0.3);
});
