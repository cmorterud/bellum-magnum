import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { bendHand } from "./blender-hand";
import { readGlb } from "./glb-read";
import { skeleton, type ViewHandPose } from "./view-hand";
import { skinTile } from "./view-skin";

const file = readFileSync("public/models/hands.glb"),
  [hand] = await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const poses: ViewHandPose[] = ["trigger", "cradle", "pinch", "press", "grip", "fist", "plant", "grenade", "beckon"];

it.each(poses)("puts the fingertips of the %s hand where the grip expects them", (pose) => {
  const { positions, normals, colors } = bendHand(hand, "right", pose);
  for (const digit of skeleton(pose).digits) {
    const tip = digit[2].b;
    let near = Infinity;
    for (let i = 0; i < positions.length; i += 3)
      near = Math.min(near, Math.hypot(positions[i] - tip[0], positions[i + 1] - tip[1], positions[i + 2] - tip[2]));
    // Skin within a finger's half width of the bone's end.
    expect(near).toBeLessThan(0.013);
  }
  expect([...positions, ...normals, ...colors].every(Number.isFinite)).toBe(true);
});

it("turns the right hand over for the left", () => {
  const right = bendHand(hand, "right", "fist"),
    left = bendHand(hand, "left", "fist");
  expect(left.positions[0]).toBeCloseTo(-right.positions[0]);
  expect(left.positions[1]).toBeCloseTo(right.positions[1]);
  expect([left.indices[1], left.indices[2]]).toEqual([right.indices[2], right.indices[1]]);
});

it("lays the skin's picture on without drawing it out", () => {
  const { indices, uvs, positions } = bendHand(hand, "right", "cradle"),
    apart = (from: ArrayLike<number>, n: number, a: number, b: number) =>
      Math.hypot(...Array.from({ length: n }, (_, r) => from[a * n + r] - from[b * n + r]));
  let long = 0,
    drawn = 0;
  for (let t = 0; t < indices.length; t += 3) {
    long += apart(positions, 3, indices[t], indices[t + 1]);
    drawn += apart(uvs, 2, indices[t], indices[t + 1]) * skinTile;
  }
  expect(drawn / long).toBeGreaterThan(0.8);
  expect(drawn / long).toBeLessThan(1.1);
});
