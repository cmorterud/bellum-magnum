import { expect, it } from "vitest";
import { artilleryExplosionProfile, grenadeExplosionProfile, slumpRules } from "./destruction";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { groundHeight, walkSegment } from "./map";
// The classic, narrower Ypres layout these coordinates were written for.
import { classicTrenchMap as trenchMap } from "./classic-trench-map";

// Ypres's British front trench: floor at x -30.5..-28 (height 0), west wall
// at x -30.06 rising to the 2.4 m bank.
const game = () => new Game(new WorldCollision(trenchMap), false, 1200, 12345, undefined, { map: trenchMap, ambientArtillery: false });
const blast = (g: Game, x: number, z: number, profile = artilleryExplosionProfile) => {
  g.explode({ x, y: groundHeight(x, z, g.map) + 0.15, z }, -1, null, profile);
  return g.events.find((e) => e.type === "destruction")?.change;
};

it("brings a shelled trench wall down into the trench as a mound below the bank top", () => {
  const g = game();
  const change = blast(g, -30, -60)!;
  expect(change.wallSamples).toBeGreaterThanOrEqual(slumpRules.minSamples);
  const across = Array.from({ length: 11 }, (_, i) => groundHeight(-30.5 + i * 0.25, -60, g.map));
  const peak = Math.max(...across.slice(0, 6));
  // A mound on the old floor: higher than it was, never near the bank top.
  expect(peak).toBeGreaterThan(0.5);
  expect(peak).toBeLessThanOrEqual(trenchMap.terrain!.bankHeight - slumpRules.clearance + 1e-6);
  expect(peak).toBeLessThanOrEqual(slumpRules.height + 1e-6);
});

it("can be climbed over along the trench", () => {
  const g = game();
  blast(g, -30, -60);
  const lanes = [-29.8, -29.5, -29.2, -28.9, -28.6, -28.3].map((x) => walkSegment({ x, z: -56 }, { x, z: -64 }, g.map));
  expect(lanes.some(Boolean)).toBe(true);
});

it("does not slump for grenades or for shells in the open", () => {
  const g = game();
  const before = groundHeight(-29.5, -60, g.map);
  blast(g, -30, -60, grenadeExplosionProfile);
  expect(groundHeight(-29.5, -60, g.map)).toBeLessThanOrEqual(before + 1e-6);
  const open = blast(game(), 0, 6)!;
  expect(open.wallSamples).toBeLessThan(slumpRules.minSamples);
});
