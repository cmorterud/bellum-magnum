import { expect, it } from "vitest";
import { strawDummyParts, strawDummyRules, strawDummySwing } from "./straw-dummy";
import { groundHeight } from "./map";
import { bayonetLane, trainingMap } from "./training-map";

it("hangs a straw sack at chest height from a frame wide enough to stab between the posts", () => {
  const parts = strawDummyParts(),
    sack = parts.find((p) => p.name === "straw sack")!;
  expect(sack.hangs).toBe(true);
  // Chest height on a man: where the thrust's torso hit sphere sits.
  expect(sack.at[1] - sack.size[1] / 2).toBeLessThan(1.1);
  expect(sack.at[1] + sack.size[1] / 2).toBeGreaterThan(1.6);
  const posts = parts.filter((p) => p.name === "frame post");
  expect(posts).toHaveLength(2);
  expect(Math.min(...posts.map((p) => Math.abs(p.at[0]) - p.size[0] / 2))).toBeGreaterThan(sack.size[0] / 2 + 0.3);
  expect(parts.every((p) => !p.hangs || p.at[1] <= strawDummyRules.bar)).toBe(true);
});

it("swings a struck sack back off the blade and lets it settle, harder for a charge", () => {
  expect(strawDummySwing(0, undefined)).toEqual({ swing: 0, twist: 0 });
  expect(strawDummySwing(1, "bayonet").swing).toBeGreaterThan(0);
  const peak = (kind: "bayonet" | "charge") => Math.max(...Array.from({ length: 30 }, (_, t) => strawDummySwing(t, kind).swing));
  expect(peak("charge")).toBeGreaterThan(peak("bayonet"));
  expect(Math.abs(strawDummySwing(90, "charge").swing)).toBeLessThan(0.05);
  expect(strawDummySwing(500, "charge")).toEqual({ swing: 0, twist: 0 });
});

it("digs the charge lane's trench with sloped sides along the lane", () => {
  const { x, z, floor, ramp, depth } = bayonetLane.trench;
  expect(groundHeight(x, z, trainingMap)).toBeLessThan(depth + 0.2);
  // Down one side and up the other, never a step a running man can't take.
  let last = groundHeight(x, z + floor / 2 + ramp + 1, trainingMap),
    steepest = 0;
  for (let at = z + floor / 2 + ramp + 1; at >= z - floor / 2 - ramp - 1; at -= 0.1) {
    const y = groundHeight(x, at, trainingMap);
    steepest = Math.max(steepest, Math.abs(y - last));
    last = y;
  }
  expect(steepest).toBeLessThan(0.1);
  expect(groundHeight(x, z + floor / 2 + ramp + 0.5, trainingMap)).toBeCloseTo(0, 1);
});
