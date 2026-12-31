import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { readGlb } from "./glb-read";
import type { CampMesh } from "./painted-builder";
import { propParts } from "./prop-parts";
import { railheadMap, railheadRules, railheadWagonPlacements } from "./railhead-map";
import { modelledTrains, modelledYard } from "./railway-models";

const file = readFileSync("public/models/railway.glb"),
  parts = propParts(await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)),
  trains = modelledTrains(parts),
  yard = modelledYard(parts, railheadMap);
const triangles = (m: CampMesh) => m.indices.length / 3;
const sound = (m: CampMesh) => {
  const corners = m.positions.length / 3;
  expect(m.normals.length).toBe(corners * 3);
  expect(m.colors.length).toBe(corners * 4);
  expect(m.positions.every(Number.isFinite)).toBe(true);
  expect(m.indices.every((i) => i >= 0 && i < corners)).toBe(true);
};

test("every piece of the yard is in the file", () => {
  for (const { mesh } of trains) {
    sound(mesh.solid);
    sound(mesh.fine);
    expect(triangles(mesh.solid)).toBeGreaterThan(100);
  }
  sound(yard.solid);
  sound(yard.fine);
  for (const piece of ["van", "open", "flat", "engine", "axle", "end", "trolley", "track", "rail", "bridge", "flight"])
    expect([...parts.keys()].some((name) => name.split(" ")[0] === piece)).toBe(true);
});

test("the trains stand where the rules have them, and little beyond", () => {
  const placed = railheadWagonPlacements();
  for (const { id, mesh } of trains.slice(0, 2)) {
    const own = placed.filter((w) => w.turned === (id === "east"));
    for (const { positions: p } of [mesh.solid, mesh.fine])
      for (let i = 0; i < p.length; i += 3) {
        // Buffers and couplings reach half a metre past the headstocks.
        const near = own.some((w) => Math.abs(p[i] - w.x) < 1.75 && Math.abs(p[i + 2] - w.z) < w.length / 2 + 0.6);
        if (!near) expect([id, p[i], p[i + 1], p[i + 2]]).toBeUndefined();
      }
  }
});

test("the smoke comes from the engines' chimneys", () => {
  for (const { mesh, chimney } of trains.slice(0, 2)) {
    let top = -Infinity;
    const p = mesh.solid.positions;
    for (let i = 0; i < p.length; i += 3)
      if (Math.hypot(p[i] - chimney!.x, p[i + 2] - chimney!.z) < 0.5) top = Math.max(top, p[i + 1]);
    expect(Math.abs(top - chimney!.y)).toBeLessThan(0.3);
  }
});

test("the yard stays by its walls, and small parts cast no shadow", () => {
  const edge = railheadRules.yard / 2 + 6;
  for (const { positions: p } of [yard.solid, yard.fine])
    for (let i = 0; i < p.length; i += 3) if (Math.max(Math.abs(p[i]), Math.abs(p[i + 2])) > edge) expect([p[i], p[i + 2]]).toBeUndefined();
  // Whatever casts is drawn again for each shadow map.
  const casts = triangles(yard.solid) + trains.reduce((n, t) => n + triangles(t.mesh.solid), 0),
    fine = triangles(yard.fine) + trains.reduce((n, t) => n + triangles(t.mesh.fine), 0);
  expect(casts).toBeLessThan(26_000);
  expect(fine).toBeLessThan(105_000);
});
