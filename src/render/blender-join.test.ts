import { expect, it } from "vitest";
import type { GlbPart } from "../glb-read";
import { joined, metalPeak, metals, shifted, surfaceOf } from "./blender-join";

const corner = (material: string, x: number): GlbPart => ({
  group: "body",
  material,
  positions: new Float32Array([x, 0, 0, x + 1, 0, 0, x, 1, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  uvs: new Float32Array(6),
  colors: new Float32Array(12).fill(0.5),
  indices: new Uint16Array([0, 1, 2]),
  others: {},
});

it("draws a gun's metals as one piece, each in its own colour", () => {
  const mesh = joined([corner("steel", 0), corner("brass", 5)]);
  expect([...mesh.indices]).toEqual([0, 1, 2, 3, 4, 5]);
  expect(mesh.positions[9]).toBe(5);
  // As lit: the corner's colour on a metal lifted to its peak.
  const lit = (at: number) => metalPeak.map((peak, i) => mesh.colors![at * 4 + i] * peak);
  lit(0).forEach((v, i) => expect(v).toBeCloseTo(0.5 * metals.steel[i]));
  expect(lit(3)[0]).toBeGreaterThan(lit(3)[2] * 3);
  expect(Math.max(...mesh.colors!)).toBeLessThanOrEqual(1);
});

it("keeps only wood apart", () => {
  expect(["walnut", "steel", "dark", "edge", "brass"].map(surfaceOf)).toEqual(["walnut", "steel", "steel", "steel", "steel"]);
});

it("moves a bayonet to the muzzle without touching the file's own numbers", () => {
  const part = corner("edge", 0),
    moved = shifted(part, 0.05, -0.75);
  expect(moved.positions[1]).toBeCloseTo(0.05);
  expect(moved.positions[2]).toBeCloseTo(-0.75);
  expect(part.positions[2]).toBe(0);
});
