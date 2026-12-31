import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { forestGeometry, type ForestShape } from "./forest-geometry";
import { readGlb } from "./glb-read";
import { propParts } from "./prop-parts";
import { shelledTree } from "./shelled-trees";

const file = readFileSync("public/models/trees.glb"),
  models = propParts(await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
const reach = ({ positions: p }: { positions: number[] }, from = -Infinity) => {
  let wide = 0,
    top = 0,
    foot = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (p[i + 1] >= from) wide = Math.max(wide, Math.hypot(p[i], p[i + 2]));
    top = Math.max(top, p[i + 1]);
    foot = Math.min(foot, p[i + 1]);
  }
  return { wide, top, foot };
};

describe.each(["spar", "snag", "deadLimbs"] as ForestShape[])("Blender's %s", (shape) => {
  it.each([0, 1, 2, 3])("stands where today's does, for no more triangles (%i)", (variant) => {
    const made = shelledTree(models, shape, variant)!,
      today = forestGeometry(shape, variant);
    expect(made.indices.length).toBeLessThan(today.indices.length * 1.1);
    expect(made.shadow!.length).toBeLessThan(made.indices.length);
    expect(made.colors!.length).toBe((made.positions.length / 3) * 4);
    const { wide, top, foot } = reach(made, 0.2),
      own = reach(today, 0.2);
    // A trunk as thick as the one that stops a round, above its roots.
    expect(wide).toBeLessThan(shape === "deadLimbs" ? 0.36 : own.wide * 1.3);
    expect(wide).toBeGreaterThan(own.wide * 0.85);
    expect(Math.abs(top - own.top)).toBeLessThan(0.2);
    // Into the ground, so that it stands on a slope.
    if (shape !== "deadLimbs") expect(foot).toBeLessThan(-0.03);
  });

  it("comes in four different ones", () => {
    const all = [0, 1, 2, 3].map((v) => shelledTree(models, shape, v)!.positions.join());
    expect(new Set(all).size).toBe(4);
  });
});

it("leaves living trees and undergrowth to the shapes made by code", () => {
  for (const shape of ["trunk", "limbs", "fern", "grass"] as ForestShape[]) expect(shelledTree(models, shape, 0)).toBeUndefined();
});
