import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bagWallMesh } from "./bag-walls";
import { fineFace } from "./engine/render/fine-faces";
import { siteRules } from "./field-works";
import { readGlb } from "./glb-read";
import { sandbagMesh } from "./masonry-geometry";
import { propParts } from "./prop-parts";

const file = readFileSync("public/models/sandbags.glb"),
  parts = propParts(await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
const reach = (m: { positions: number[] }, axis: number) => {
  const v = m.positions.filter((_, i) => i % 3 === axis);
  return [Math.min(...v), Math.max(...v)];
};
const walls = [
  { id: "along-x", w: 3, d: 0.7, h: 0.75 },
  { id: "along-z", w: 0.8, d: 4.4, h: 0.95 },
  { id: "tower", w: 2, d: 2, h: 3 },
  { id: "low", w: 0.8, d: 2, h: 0.5 },
  { id: "engineer-0", w: siteRules.wall.length, d: siteRules.wall.thickness, h: siteRules.wall.height },
];

describe("a wall of Blender's bags", () => {
  it.each(walls)("fills the box $id stands for and stays inside it", ({ h, ...b }) => {
    const m = bagWallMesh(parts, b, h);
    for (const [axis, size] of [
      [0, b.w],
      [2, b.d],
    ]) {
      const [low, high] = reach(m, axis);
      expect(low).toBeGreaterThan(-size / 2 - 0.05);
      expect(high).toBeLessThan(size / 2 + 0.05);
      expect(high - low).toBeGreaterThan(size * 0.93);
    }
    const [, top] = reach(m, 1);
    expect(top).toBeLessThan(h + 0.04);
    expect(top).toBeGreaterThan(h - 0.06);
  });

  it.each(walls)("faces out all round ($id)", ({ h, ...b }) => {
    const { positions: p, normals: n, indices } = bagWallMesh(parts, b, h);
    let wrong = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, c, e] = [0, 1, 2].map((k) => [0, 1, 2].map((x) => p[indices[i + k] * 3 + x])),
        u = c.map((v, k) => v - a[k]),
        w = e.map((v, k) => v - a[k]),
        face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const light = [0, 1, 2].map((x) => n[indices[i] * 3 + x] + n[indices[i + 1] * 3 + x] + n[indices[i + 2] * 3 + x]);
      if (face[0] * light[0] + face[1] * light[1] + face[2] * light[2] < 0) wrong++;
    }
    expect(wrong / (indices.length / 3)).toBeLessThan(0.02);
  });

  it("costs its shadow twelve triangles at most, and a yard of wall under 800", () => {
    const m = bagWallMesh(parts, { id: "x", w: 3, d: 0.7 }, 0.95),
      casting = m.indices.filter((i) => m.colors[i * 4 + 3] !== fineFace).length / 3;
    expect(casting).toBeLessThanOrEqual(12);
    expect(m.indices.length / 3 / 3).toBeLessThan(800);
  });

  it("costs less from far off than today's wall, and lies between the same corners", () => {
    const b = { id: "x", w: 3, d: 0.7 },
      m = bagWallMesh(parts, b, 0.95);
    expect(m.far.length).toBeLessThan(sandbagMesh(b, 0.95).indices.length);
    expect(Math.max(...m.far)).toBeLessThan(m.positions.length / 3);
  });

  it("is lower once half down, with what fell at its foot no higher than a boot", () => {
    const b = { id: "x", w: 3, d: 0.7 },
      m = bagWallMesh(parts, b, 0.57, true);
    expect(reach(m, 1)[1]).toBeLessThan(0.64);
    for (let i = 0; i < m.positions.length; i += 3)
      if (Math.abs(m.positions[i + 2]) > b.d / 2 + 0.08) expect(m.positions[i + 1]).toBeLessThan(0.26);
  });

  it("is the same wall every time", () => {
    expect(bagWallMesh(parts, { id: "x", w: 3, d: 0.7 }, 0.95)).toEqual(bagWallMesh(parts, { id: "x", w: 3, d: 0.7 }, 0.95));
  });
});
