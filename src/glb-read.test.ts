import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readGlb } from "./glb-read";

const file = (name: string) => {
  const b = readFileSync(`public/models/${name}`);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const reach = (values: ArrayLike<number>, axis: number) => {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = axis; i < values.length; i += 3) {
    lo = Math.min(lo, values[i]);
    hi = Math.max(hi, values[i]);
  }
  return hi - lo;
};

// The Blender trial's two models (?blender), as art/make.sh packs them.
it("reads the rifle's moving parts apart", async () => {
  const parts = await readGlb(file("smle.glb"));
  expect(new Set(parts.map((p) => p.group))).toEqual(new Set(["body", "bolt", "clip", "rounds"]));
  for (const p of parts) {
    const count = p.positions.length / 3;
    expect([p.normals.length / 3, p.uvs.length / 2, p.colors.length / 4]).toEqual([count, count, count]);
    expect(Math.max(...p.indices.slice(0, 3000))).toBeLessThan(count);
    for (let i = 0; i < 30; i += 3) expect(Math.hypot(p.normals[i], p.normals[i + 1], p.normals[i + 2])).toBeCloseTo(1, 1);
  }
});

it("reads the wreck at the tank's own size", async () => {
  const [wreck, ...more] = await readGlb(file("mark_iv_wreck.glb"));
  expect(more).toEqual([]);
  expect(wreck.indices.length / 3).toBeLessThan(14_000);
  // Eight metres of hull, and the track that ran off in front of it.
  expect(reach(wreck.positions, 2)).toBeGreaterThan(7.5);
  expect(reach(wreck.positions, 2)).toBeLessThan(11);
  expect(reach(wreck.positions, 1)).toBeLessThan(3.6);
});

it("refuses what is no glTF model, and one not packed", async () => {
  await expect(readGlb(new ArrayBuffer(64))).rejects.toThrow("Not a glTF model");
  await expect(readGlb(file("church.glb"))).rejects.toThrow("Not packed");
});
