import { expect, it } from "vitest";
import {
  craterMark,
  craterMarkPatches,
  craterMarkReach,
  CraterMarkIndex,
  craterMarkRules,
  craterSoil,
  freshScorch,
  paintCraterMarks,
} from "./crater-marks";
import { artilleryExplosionProfile, deformExplosion, runtimeMap, type Crater } from "./destruction";
import { groundHeight } from "./map";
// The classic 45 m layout: these test crater and route mechanics, not Ypres's field.
import { classicTrenchMap as trenchMap } from "./classic-trench-map";
import { terrainGeometry } from "./terrain-geometry";
import { fillCrater } from "./no-mans-land";
import { freshPondLevel, freshPondRules, weatherRules } from "./weather";

const crater = (over: Partial<Crater> = {}): Crater => ({ id: 3, x: 0, y: 0, z: 0, radius: 2.5, depth: 1, ...over });

it("throws spray in streaks just past the rim and keeps the bowl darker", () => {
  const c = crater();
  expect(craterMark(c, 0, 0)).toEqual({ spray: 0, scorch: 1 });
  // Past the farthest streak nothing is marked.
  expect(craterMark(c, craterMarkReach(c) + 0.1, 0)).toEqual({ spray: 0, scorch: 0 });
  // Round the rim the spray is uneven: rays, not a ring.
  const ring = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    return craterMark(c, Math.cos(a) * 2.5 * 1.6, Math.sin(a) * 2.5 * 1.6).spray;
  });
  expect(Math.max(...ring)).toBeGreaterThan(0.2);
  expect(Math.min(...ring)).toBeLessThan(Math.max(...ring) * 0.4);
  // Just outside the rim, every direction is covered.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    expect(craterMark(c, Math.cos(a) * 2.6, Math.sin(a) * 2.6).spray).toBeGreaterThan(0.3);
  }
});

it("paints chalk spray above alpha 1 and soil spray up to 1, darkening only marked vertices", () => {
  const positions = [0, 0, 0, 2.7, 0, 0, 40, 0, 40];
  const colors = [0.4, 0.4, 0.4, 1, 0.4, 0.4, 0.4, 0, 0.4, 0.4, 0.4, 0];
  const c = [crater()];
  const chalk = paintCraterMarks(positions, colors, c, "chalk", true);
  const soil = paintCraterMarks(positions, colors, c, "soil", true);
  expect(chalk[7]).toBeGreaterThan(1.5);
  expect(soil[7]).toBeGreaterThan(0.5);
  expect(soil[7]).toBeLessThanOrEqual(1);
  // The bowl's centre darkens; a far vertex is untouched.
  expect(soil[0]).toBeLessThan(0.4);
  expect(Array.from(soil).slice(8)).toEqual(colors.slice(8).map((v) => Math.fround(v)));
  // Maps without the earth shader only darken.
  expect(paintCraterMarks(positions, colors, c, "soil", false)[7]).toBe(0);
  // No craters: the same array comes back.
  expect(paintCraterMarks(positions, colors, undefined, "soil", true)).toBe(colors);
  expect(craterSoil("chalk")).toBe("chalk");
  expect(craterSoil("stone")).toBe("soil");
});

it("indexes each crater once under every patch its spray reaches", () => {
  const index = new CraterMarkIndex(),
    c = crater({ x: 7.5, z: 0.5 });
  const keys = index.add(c);
  expect(keys).toEqual(craterMarkPatches(c));
  expect(keys).toContain("1,0");
  expect(keys).toContain("0,0");
  expect(index.add(c)).toEqual([]);
  expect(index.near("1,0")).toEqual([c]);
  expect(index.near("9,9")).toBeUndefined();
});

it("draws the nearest fresh craters and fades each over a minute", () => {
  const fresh = Array.from({ length: 12 }, (_, i) => ({ crater: crater({ id: i, x: i * 10 }), bornAt: 0 }));
  const out = freshScorch(fresh, 30, { x: 0, z: 0 });
  expect(out.length).toBe(craterMarkRules.freshSlots * 4);
  expect(out[0]).toBe(0);
  expect(out[3]).toBeCloseTo(0.5);
  // The farthest four are left out.
  expect(Array.from(out).filter((_, i) => i % 4 === 0)).not.toContain(110);
  expect(freshScorch(fresh, 61, { x: 0, z: 0 }).every((v) => v === 0)).toBe(true);
});

it("paints a real shell crater into the Ypres ground without touching the simulation's geometry", () => {
  const map = runtimeMap(trenchMap);
  const x = 0,
    z = 6;
  const change = deformExplosion(map, { x, y: groundHeight(x, z, map) + 0.1, z }, artilleryExplosionProfile, () => 1)!;
  expect(change.crater).toBeTruthy();
  const index = new CraterMarkIndex();
  const keys = index.add(change.crater!);
  for (const key of change.patches) expect(keys).toContain(key);
  const data = terrainGeometry(map, change.patches[0]);
  const painted = paintCraterMarks(data.positions, data.colors, index.near(change.patches[0]), "mud", true);
  expect(painted.length).toBe(data.colors.length);
  let darker = 0;
  for (let i = 0; i < painted.length; i += 4) if (painted[i] < data.colors[i] - 1e-6) darker++;
  expect(darker).toBeGreaterThan(10);
});

it("fills a fresh Ypres crater from dry toward an old shell hole's level", () => {
  const map = runtimeMap(trenchMap);
  const x = 0,
    z = 6;
  const change = deformExplosion(map, { x, y: groundHeight(x, z, map) + 0.1, z }, artilleryExplosionProfile, () => 1)!;
  const c = change.crater!;
  const start = performance.now();
  const pond = fillCrater({ x: c.x, z: c.z, radius: c.radius }, map, weatherRules.pondDepth, 0.08, true);
  expect(performance.now() - start).toBeLessThan(50);
  expect(pond).toBeTruthy();
  const p = { low: pond!.floor - 0.05, high: pond!.y };
  expect(freshPondLevel(p, 0, 1)).toBeLessThan(pond!.floor);
  expect(freshPondLevel(p, freshPondRules.fillSeconds, 1)).toBeCloseTo(p.high);
  expect(freshPondLevel(p, freshPondRules.fillSeconds / 2, 1)).toBeGreaterThan(pond!.floor);
});

it("paints a heavily shelled patch in a few milliseconds", () => {
  const map = runtimeMap(trenchMap);
  const index = new CraterMarkIndex();
  for (let i = 0; i < 16; i++) {
    const x = 1 + (i % 4) * 2,
      z = 1 + Math.floor(i / 4) * 2;
    const change = deformExplosion(map, { x, y: groundHeight(x, z, map) + 0.1, z }, artilleryExplosionProfile, () => 1);
    if (change?.crater) index.add(change.crater);
  }
  const data = terrainGeometry(map, "0,0");
  const start = performance.now();
  for (let i = 0; i < 5; i++) paintCraterMarks(data.positions, data.colors, index.near("0,0"), "mud", true);
  const each = (performance.now() - start) / 5;
  expect(data.positions.length / 3).toBeGreaterThan(1000);
  console.log("paint ms", each.toFixed(2), data.positions.length / 3);
  expect(each).toBeLessThan(15);
});
