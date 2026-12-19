import { expect, it } from "vitest";
import { botSettingsFor, botLongAim, botLongRange, botReach, botEngagementCap, lineReach } from "./bot-settings";
import { trenchMap } from "./trench-map";
import { verdunMap } from "./verdun-map";
import { openness } from "./open-ground";
import type { Box, MapDefinition } from "./map";

it("gives every map the same reach cap; the ground decides each line", () => {
  expect(botSettingsFor(trenchMap).engagementRange).toBe(botLongRange.reach);
  expect(botSettingsFor(verdunMap).engagementRange).toBe(botLongRange.reach);
  expect(botReach(botSettingsFor(verdunMap))).toBe(botLongRange.reach);
  // A test or tool that narrows the cap still holds bots to it.
  expect(lineReach(trenchMap, { x: 0, y: 0, z: 0 }, { x: 90, y: 0, z: 0 }, 40)).toBe(40);
});

it("loosens bot aim only past 60 m: double the error at 110 m", () => {
  expect(botLongAim(10)).toBe(1);
  expect(botLongAim(60)).toBe(1);
  expect(botLongAim(85)).toBeCloseTo(1.5);
  expect(botLongAim(110)).toBeCloseTo(2);
});

const field = (boxes: Box[]) => ({ id: "test-field", width: 240, depth: 120, boxes, sectors: [], spawn: {} }) as unknown as MapDefinition;
const wood = (): Box[] => {
  const trees: Box[] = [];
  for (let x = -40; x <= 40; x += 6) for (let z = -30; z <= 30; z += 6) trees.push({ x, y: 0, z, w: 0.6, d: 0.6, h: 8, kind: "tree" });
  return trees;
};

it("reaches the full long range across bare ground, the close reach through a wood", () => {
  const a = { x: -50, y: 0, z: 0 },
    b = { x: 45, y: 0, z: 0 };
  expect(openness(field([]), a, b)).toBe(1);
  expect(lineReach(field([]), a, b, botLongRange.reach)).toBe(botLongRange.reach);
  expect(openness(field(wood()), a, b)).toBeLessThan(0.25);
  expect(lineReach(field(wood()), a, b, botLongRange.reach)).toBe(botEngagementCap);
  // Within the close reach nothing changes.
  expect(lineReach(field(wood()), a, { x: 0, y: 0, z: 0 }, botLongRange.reach)).toBe(botEngagementCap);
});

it("lets Ypres's lines trade fire across their 90 m of no man's land", () => {
  const posts = trenchMap.terrain!.firingPositions!;
  const blue = posts.filter((p) => p.team === "blue"),
    red = posts.filter((p) => p.team === "red");
  let reached = 0;
  for (const a of blue) {
    const b = red.reduce((m, q) => (Math.hypot(q.x - a.x, q.z - a.z) < Math.hypot(m.x - a.x, m.z - a.z) ? q : m));
    if (lineReach(trenchMap, a, b, botLongRange.reach) > Math.hypot(b.x - a.x, b.z - a.z)) reached++;
  }
  expect(reached / blue.length).toBeGreaterThan(0.6);
});
