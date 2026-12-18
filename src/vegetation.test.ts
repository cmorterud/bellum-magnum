import { expect, test } from "vitest";
import type { MapDefinition } from "./map";
import { crownLevel, crownThinAt, foliageBlocks } from "./vegetation";

const tree = { id: "t", kind: "tree", x: 0, z: 0, w: 0.6, h: 10, d: 0.6, baseY: 0 } as MapDefinition["boxes"][number];
const woods = (hp: number, stage = 0) =>
  ({
    vegetation: [tree],
    destruction: { objects: { t: { id: "t", original: tree, hp, maxHp: 180, stage, lining: false } } },
  }) as unknown as MapDefinition;

test("a crown thins before the trunk breaks, and is gone once it does", () => {
  const object = (hp: number, stage = 0) => woods(hp, stage).destruction!.objects.t;
  expect(crownLevel(tree)).toBe(2);
  expect(crownLevel(tree, object(180))).toBe(2);
  expect(crownLevel(tree, object(180 * crownThinAt))).toBe(2);
  expect(crownLevel(tree, object(180 * crownThinAt - 1))).toBe(1);
  expect(crownLevel(tree, object(60, 1))).toBe(0);
  expect(crownLevel({ ...tree, treeStyle: "bare" }, object(180))).toBe(0);
  expect(crownLevel({ ...tree, kind: "brush" }, object(180))).toBe(0);
});

test("a torn crown hides less than a full one", () => {
  // A sight line through the full crown's middle, 6.5 m up.
  const a = { x: -4, y: 6.5, z: 0 },
    b = { x: 4, y: 6.5, z: 0 };
  expect(foliageBlocks(woods(180), a, b)).toBe(true);
  expect(foliageBlocks(woods(120), a, b)).toBe(false);
  expect(foliageBlocks(woods(60, 1), a, b)).toBe(false);
});
