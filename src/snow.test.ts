import { expect, it } from "vitest";
import { christmasTree, treeStacks } from "./christmas-trees";
import { sawmillChristmasScene } from "./maps/sawmill/christmas";
import { sawmillScene } from "./maps/sawmill/scene";
import { sawmillMap } from "./sawmill-map";
import { flakeAt, flakeBox, snowCaps, snowTops, snowy } from "./snow";

it("changes only what is seen: the ground is painted from the same plan", () => {
  // The workers that paint the ground don't know the season, and read only this of it.
  expect(sawmillChristmasScene.look.ground?.cover).toBe(sawmillScene.look.ground?.cover);
  expect(sawmillChristmasScene.look.ground?.setts).toBe(sawmillScene.look.ground?.setts);
  expect(snowy(sawmillMap)).toBe(false);
});

it("lays snow on roofs and walls with open sky over them, inside their edges", () => {
  const tops = snowTops(sawmillMap),
    ids = tops.map((b) => b.id);
  expect(ids).toContain("sawmill-w-shed-roof");
  expect(ids).toContain("sawmill-w-blockhouse-roof");
  expect(ids).not.toContain("sawmill-w-blockhouse-plinth");
  // Under its own roof.
  expect(ids).not.toContain("sawmill-w-shed-back");
  const caps = snowCaps(tops);
  expect(caps.positions.every(Number.isFinite)).toBe(true);
  expect(Math.max(...caps.indices)).toBeLessThan(caps.positions.length / 3);
  expect(caps.indices.length / 3).toBeLessThan(40_000);
});

it("stands a tree on a stack by each half's road, its boughs over a man's head", () => {
  const stacks = treeStacks(sawmillMap);
  expect(stacks).toHaveLength(2);
  expect([stacks[0].x + stacks[1].x, stacks[0].z + stacks[1].z]).toEqual([0, 0]);
  for (const [i, stack] of stacks.entries()) {
    const tree = christmasTree(sawmillMap, stack, i);
    let low = Infinity;
    for (let k = 1; k < tree.boughs.positions.length; k += 3) low = Math.min(low, tree.boughs.positions[k]);
    expect(tree.y + low - (stack.baseY ?? 0)).toBeGreaterThan(1.8);
  }
});

it("keeps every flake in the box round the eye, and moves it without a jump", () => {
  const eye = { x: 40, y: 3, z: -20 },
    wind = { x: 0.4, z: 0.1 };
  for (let i = 0; i < 50; i++) {
    const a = flakeAt(i, eye, 90, wind, [0, 0, 0]),
      b = flakeAt(i, eye, 90 + 1 / 60, wind, [0, 0, 0]);
    expect(Math.abs(a[0] - eye.x)).toBeLessThanOrEqual(flakeBox.span / 2);
    expect(Math.abs(a[1] - eye.y)).toBeLessThanOrEqual(flakeBox.height / 2);
    const moved = Math.abs(a[1] - b[1]);
    expect(Math.min(moved, flakeBox.height - moved)).toBeLessThan(0.05);
  }
});
