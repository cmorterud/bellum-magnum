import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { fineFace } from "./engine/render/fine-faces";
import { readGlb } from "./glb-read";
import { propParts } from "./prop-parts";
import type { PropMesh } from "./prop-build";
import { sceneryProp, stoneHeap } from "./scenery-props";

const load = async (name: string) => {
  const file = readFileSync(`public/models/${name}.glb`);
  return propParts(await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
};
const props = await load("props"),
  boards = await load("trench");
const things = [
  { id: "crate", kind: "wood", farmProp: "crate", w: 1.1, h: 0.8, d: 0.9 },
  { id: "crate-long", kind: "wood", farmProp: "crate", w: 0.9, h: 0.7, d: 1.2 },
  { id: "barrels", kind: "wood", farmProp: "barrels", w: 1.4, h: 0.9, d: 0.9 },
  { id: "timber", kind: "wood", farmProp: "timber", w: 3.4, h: 0.9, d: 1.4 },
  { id: "stack", kind: "wood", farmProp: "timber", w: 0.6, h: 1.1, d: 2.2 },
  { id: "cart", kind: "wood", farmProp: "cart", w: 2.6, h: 1.2, d: 1.4 },
  { id: "handcart", kind: "wood", farmProp: "cart", w: 1.3, h: 0.95, d: 2.4 },
  { id: "rail-wagon", kind: "wood", farmProp: "cart", w: 5.2, h: 1.9, d: 2.2 },
  { id: "log", kind: "log", w: 3.6, h: 0.42, d: 0.42 },
  { id: "pile", kind: "log", w: 1.1, h: 1.05, d: 6.5 },
  { id: "roof", kind: "log", w: 1.57, h: 0.25, d: 2.9 },
  { id: "post", kind: "log", w: 0.18, h: 2.18, d: 0.18 },
  { id: "stump", kind: "stump", w: 0.9, h: 0.7, d: 0.9 },
] as const;
const reach = ({ positions: p }: PropMesh, axis: number) => {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = axis; i < p.length; i += 3) [lo, hi] = [Math.min(lo, p[i]), Math.max(hi, p[i])];
  return [lo, hi];
};

test.each(things)("$id fills the box that stops a round, and little more", (b) => {
  for (const broken of [false, true]) {
    const made = sceneryProp(props, boards, b, b.h, broken)!,
      // Roots and lopped branches stand out.
      over = b.kind === "stump" ? 0.4 : 0.3;
    for (const [axis, size] of [
      [0, b.w],
      [2, b.d],
    ]) {
      const [lo, hi] = reach(made, axis);
      expect(Math.max(-lo, hi)).toBeLessThan(size / 2 + over);
      if (!broken) expect(hi - lo).toBeGreaterThan(size * 0.8);
    }
    const [, top] = reach(made, 1);
    expect(top).toBeLessThan(b.h + 0.35);
    if (!broken) expect(top).toBeGreaterThan(b.h * 0.85);
    expect(made.positions.every(Number.isFinite)).toBe(true);
    // Something of it casts a shadow.
    expect(made.colors.some((c, i) => i % 4 === 3 && c !== fineFace)).toBe(true);
    // From far off it takes less to draw.
    expect(made.far.length).toBeLessThan(made.indices.length);
    expect(made.far.length).toBeGreaterThan(0);
  }
});

test("the same thing is made alike every time, and others differ", () => {
  const [crate] = things,
    make = (id: string) => sceneryProp(props, boards, { ...crate, id }, 0.8, false)!.positions;
  expect(make("a")).toEqual(make("a"));
  expect(make("a")).not.toEqual(make("b"));
});

test("what has no model is left to the shapes made by code", () => {
  for (const b of [
    { id: "a", kind: "tree", w: 1, h: 5, d: 1 },
    { id: "b", kind: "wood", farmProp: "trough", w: 1, h: 1, d: 2 },
    { id: "c", kind: "wood", w: 1, h: 1, d: 2 },
  ] as const)
    expect(sceneryProp(props, boards, b, b.h, false)).toBeUndefined();
});

test("a heap of stone stays in its box", () => {
  const made = stoneHeap(props, { id: "heap", w: 1.8, d: 1.2 }, 0.55, "#a2967f");
  for (const [axis, size] of [
    [0, 1.8],
    [2, 1.2],
  ]) {
    const [lo, hi] = reach(made, axis);
    expect(Math.max(-lo, hi)).toBeLessThan(size / 2 + 0.2);
  }
  expect(reach(made, 1)[1]).toBeLessThan(0.75);
  expect(made.indices.length / 3).toBeLessThan(900);
});
