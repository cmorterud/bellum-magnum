import { readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { emptyBoxMesh } from "./backdrop";
import { type BeyondFile, type BeyondPiece, layBeyond, plainPaint } from "./beyond-models";
import { fieldScenery } from "./field-scenery";
import { type GlbPart, readGlb } from "./glb-read";

const files: BeyondFile[] = ["far_ruins", "far_town", "far_guns", "far_balloons", "far_railway", "far_country", "far_desert"],
  models = new Map<BeyondFile, GlbPart[]>();
beforeAll(async () => {
  for (const file of files) {
    const bytes = readFileSync(new URL(`../public/models/${file}.glb`, import.meta.url));
    models.set(file, await readGlb(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer));
  }
});
const laid = (piece: BeyondPiece) => {
  const mesh = emptyBoxMesh();
  layBeyond(mesh, (file) => models.get(file), piece);
  return mesh;
};
const maps = battlefields.filter((map) => map.backdrop && fieldScenery(map).models.length);

it("is made only of stuff that has a paint", () => {
  for (const parts of models.values()) for (const part of parts) expect(Object.keys(plainPaint)).toContain(part.material);
});

it.each(maps.map((map) => [map.id, map] as const))("stands models past the edge of %s, and none on the field", (_, map) => {
  const onField: string[] = [];
  for (const piece of fieldScenery(map).models) {
    const { positions } = laid(piece);
    expect(positions.length, `${piece.file} has a ${piece.name}`).toBeGreaterThan(0);
    // A parapet runs on from the field's own trench and overlaps its end by a step; a bough may hang over the edge.
    const step = /^(bank|ridge|trunk)/.test(piece.name) ? 2 : 0;
    let inside = 0;
    for (let i = 0; i < positions.length; i += 3)
      if (Math.abs(positions[i]) < map.width / 2 - step && Math.abs(positions[i + 2]) < map.depth / 2 - step) inside++;
    if (inside) onField.push(`${piece.name} at ${piece.x}, ${piece.z}`);
  }
  expect(onField).toEqual([]);
});

it("turns and stretches a model with its faces still to the light", () => {
  const {
    positions: p,
    normals: n,
    indices,
  } = laid({ file: "far_ruins", name: "cottage", x: 200, y: 3, z: -40, yaw: 1.1, lean: 0.1, size: [1, 1.4, 0.8] });
  let wrong = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => indices[i + k] * 3),
      u = [0, 1, 2].map((j) => p[b + j] - p[a + j]),
      v = [0, 1, 2].map((j) => p[c + j] - p[a + j]);
    if ((u[1] * v[2] - u[2] * v[1]) * n[a] + (u[2] * v[0] - u[0] * v[2]) * n[a + 1] + (u[0] * v[1] - u[1] * v[0]) * n[a + 2] < -1e-6)
      wrong++;
  }
  expect(wrong).toBe(0);
});

it("lays nothing for a model that never came", () => {
  const mesh = emptyBoxMesh();
  layBeyond(mesh, () => undefined, { file: "far_ruins", name: "church", x: 0, y: 0, z: 0 });
  expect(mesh.positions).toHaveLength(0);
});
