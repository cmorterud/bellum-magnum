import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { bombModel, type BombShape } from "../bomb-geometry";
import { readGlb } from "../glb-read";

const file = readFileSync("public/models/explosives.glb"),
  parts = await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const shapes: BombShape[] = ["egg", "pineapple", "stick", "tin", "ball", "canister", "rifle", "charge"];
const box = (all: readonly { positions: ArrayLike<number> }[]) => {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of all)
    for (let i = 0; i < positions.length; i++) {
      min[i % 3] = Math.min(min[i % 3], positions[i]);
      max[i % 3] = Math.max(max[i % 3], positions[i]);
    }
  return { min, max };
};

it.each(shapes)("makes the %s the size of the one made in code, about the same middle", (shape) => {
  const made = parts.filter((p) => p.group === shape),
    a = box(made),
    b = box(bombModel(shape, "#444444", "#888888").parts.map((p) => p.mesh()));
  expect(made.reduce((n, p) => n + p.indices.length / 3, 0)).toBeLessThanOrEqual(shape === "charge" ? 2500 : 1500);
  for (const axis of [0, 1, 2]) {
    expect(Math.abs(a.min[axis] - b.min[axis])).toBeLessThan(0.025);
    expect(Math.abs(a.max[axis] - b.max[axis])).toBeLessThan(0.025);
  }
});

it("has a field gun's round in two pieces, the shell in the mouth of its case", () => {
  const brass = box(parts.filter((p) => p.group === "case")),
    shell = box(parts.filter((p) => p.group === "nose"));
  expect(shell.max[2]).toBeGreaterThan(brass.min[2]);
  expect(shell.min[2]).toBeLessThan(brass.min[2] - 0.15);
});
