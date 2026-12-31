import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { fortLife } from "./fort-life";
import { fortVauxMap } from "./fort-vaux-map";
import { furniture, garrisonModel, lantern } from "./garrison-models";
import { readGlb } from "./glb-read";
import type { CampMesh } from "./painted-builder";
import { emptyPainted, stand } from "./painted-parts";
import { propParts } from "./prop-parts";

const file = readFileSync(`public/models/${garrisonModel}.glb`),
  parts = propParts(await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
const triangles = (m: CampMesh) => m.indices.length / 3,
  most = (m: CampMesh, axis: number) => m.positions.reduce((n, v, i) => (i % 3 === axis ? Math.max(n, Math.abs(v)) : n), 0);

test("every bunk, cot, table and barricade of the fort has a model that fills its box and keeps within it", () => {
  const boxes = fortVauxMap.boxes.filter((b) => b.kind === "wood" && b.architecture);
  expect(boxes.length).toBeGreaterThan(15);
  for (const b of boxes) {
    const { solid, fine } = furniture(parts, b)!;
    expect(triangles(solid) + triangles(fine), b.id).toBeLessThan(2_000);
    expect(most(solid, 0), b.id).toBeGreaterThan(b.w / 2 - 0.08);
    expect(most(solid, 0), b.id).toBeLessThan(b.w / 2 + 0.05);
    expect(most(solid, 2), b.id).toBeGreaterThan(b.d / 2 - 0.08);
    expect(most(solid, 2), b.id).toBeLessThan(b.d / 2 + 0.05);
    // A bottle or a rolled coat may stand on it.
    expect(most(solid, 1), b.id).toBeGreaterThan(b.h - 0.12);
    expect(most(solid, 1), b.id).toBeLessThan(b.h + 0.31);
  }
});

test("what hangs and lies about is all in the model, hugs its wall, and costs what the fort has room for", () => {
  const all = emptyPainted(),
    seen = new Set<string>();
  const boxes = fortLife(fortVauxMap, (piece, place) => {
    const before = triangles(all.solid) + triangles(all.fine);
    stand(all, parts, piece, place);
    expect(triangles(all.solid) + triangles(all.fine), piece).toBeGreaterThan(before);
    seen.add(piece);
  });
  expect([...seen].sort()).toEqual(
    [
      "bidon",
      "boots",
      "cap",
      "cartridges",
      "coat_a",
      "coat_b",
      "haversack",
      "helmet",
      "pipe",
      "rack",
      "rail",
      "rifle",
      "sack_a",
      "sack_b",
      "shore",
    ].sort(),
  );
  // Straw, paper and the seams of a floor stay boxes.
  expect(boxes.length).toBeLessThan(fortLife(fortVauxMap).length / 2);
  expect(triangles(all.solid)).toBeLessThan(90_000);
  expect(triangles(all.fine)).toBeLessThan(95_000);
  for (const m of [all.solid, all.fine]) {
    expect(m.positions.every(Number.isFinite)).toBe(true);
    expect(m.normals.every(Number.isFinite)).toBe(true);
    expect(m.colors.length / 4).toBe(m.positions.length / 3);
  }
});

test("a lantern hangs from as high as it is told to", () => {
  const { solid } = lantern(parts, 1.4);
  expect(most(solid, 1)).toBeCloseTo(1.4, 2);
});
