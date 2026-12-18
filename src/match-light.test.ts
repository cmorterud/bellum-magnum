import { describe, expect, test } from "vitest";
import { lookFor, mapLooks } from "./map-look";
import { fogAloft, fogLiftProgress, matchLight, sunProgress } from "./match-light";
import { gatherMud, mudCover, mudLook } from "./uniform-mud";
import { rainIntensity, showerRules } from "./weather";

describe("the sun over a match", () => {
  test("climbs on Spring Offensive and Verdun, from the map's own sun to its path's end", () => {
    for (const id of ["spring-offensive", "verdun"] as const) {
      const look = mapLooks[id],
        path = look.sunPath!;
      expect(matchLight(look, 0).elevation).toBeCloseTo(look.sun.elevation, 6);
      expect(matchLight(look, path.seconds).elevation).toBeCloseTo(path.elevation, 6);
      expect(matchLight(look, path.seconds * 3).elevation).toBeCloseTo(path.elevation, 6);
      let last = -Infinity;
      for (let t = 0; t <= path.seconds; t += 15) {
        const light = matchLight(look, t);
        expect(light.elevation).toBeGreaterThanOrEqual(last);
        last = light.elevation;
      }
      expect(matchLight(look, path.seconds).intensity).toBeGreaterThan(look.sun.intensity);
    }
  });
  test("stays put on maps without a path", () => {
    for (const id of ["trenches", "night-raid", "gallipoli"] as const) {
      const look = mapLooks[id];
      expect(sunProgress(look, 400)).toBe(0);
      expect(matchLight(look, 400).elevation).toBe(look.sun.elevation);
      expect(matchLight(look, 400).fogEnd).toBe(look.fog.end);
    }
  });
});

describe("Ypres showers", () => {
  const sweep = (from: number, to: number) => Array.from({ length: Math.round((to - from) / 2) }, (_, i) => rainIntensity(from + i * 2));
  test("open in steady rain, then come and go between drizzle and downpour", () => {
    expect(rainIntensity(0)).toBeGreaterThan(0.5);
    const levels = sweep(0, 1800);
    expect(Math.min(...levels)).toBeLessThan(showerRules.drizzle + 0.03);
    expect(Math.max(...levels)).toBeGreaterThan(0.95);
    for (const l of levels) {
      expect(l).toBeGreaterThan(0);
      expect(l).toBeLessThanOrEqual(1);
    }
    // Several distinct showers in half an hour, each with a lull.
    let showers = 0,
      wet = false;
    for (const l of levels) {
      if (!wet && l > 0.7) showers++;
      wet = l > 0.7 ? true : l < 0.3 ? false : wet;
    }
    expect(showers).toBeGreaterThanOrEqual(7);
    expect(showers).toBeLessThanOrEqual(12);
  });
  test("change smoothly", () => {
    for (let t = 0; t < 1200; t += 0.5) expect(Math.abs(rainIntensity(t + 0.5) - rainIntensity(t))).toBeLessThan(0.05);
  });
  test("a lull opens the distance and lifts the light toward the dry day", () => {
    const dry = lookFor({ id: "trenches" }),
      wet = lookFor({ id: "trenches" }, true);
    const pour = matchLight(dry, 100, wet, 1),
      lull = matchLight(dry, 100, wet, showerRules.drizzle);
    expect(lull.fogEnd).toBeGreaterThan(pour.fogEnd);
    expect(lull.intensity).toBeGreaterThan(pour.intensity);
    expect(lull.fogEnd).toBeLessThan(dry.fog.end);
    expect(pour.fogEnd).toBeLessThanOrEqual(wet.fog.end);
  });
});

describe("mud on uniforms", () => {
  test("climbs from the boots: shin first, then thigh, faster on the move and wading", () => {
    const map = { id: "trenches" as const };
    let still = 0,
      walking = 0,
      wading = 0;
    for (let i = 0; i < 60 * 30; i++) {
      still = gatherMud(still, 1 / 30, map, 0, 0);
      walking = gatherMud(walking, 1 / 30, map, 1, 0);
      wading = gatherMud(wading, 1 / 30, map, 1, 1);
    }
    expect(still).toBeLessThan(walking);
    expect(walking).toBeLessThan(wading);
    expect(mudCover(0)).toEqual({ shin: 0, thigh: 0 });
    expect(mudCover(0.3).thigh).toBe(0);
    expect(mudCover(1)).toEqual({ shin: 1, thigh: 1 });
    expect(gatherMud(0.999, 100, map, 1, 1)).toBe(1);
  });
  test("chalk on Spring Offensive, none in the Zeppelin", () => {
    expect(mudLook({ id: "spring-offensive" })!.color).not.toBe(mudLook({ id: "trenches" })!.color);
    expect(gatherMud(0, 100, { id: "zeppelin" }, 1, 1)).toBe(0);
  });
});

describe("fogLiftProgress", () => {
  const lift = { seconds: 180 };
  test("follows the clock for the player's own view", () => {
    expect(fogLiftProgress(lift, 0)).toBe(0);
    expect(fogLiftProgress(lift, 90)).toBeCloseTo(0.5);
    expect(fogLiftProgress(lift, 400)).toBe(1);
  });
  test("lifts the fog for a filmed camera high over the field, and gives it back on the drop", () => {
    expect(fogLiftProgress(lift, 0, fogAloft.full + 10)).toBe(1);
    expect(fogLiftProgress(lift, 0, 1.6)).toBe(0);
    const mid = fogLiftProgress(lift, 0, (fogAloft.from + fogAloft.full) / 2);
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(0.7);
    // Never thicker than the clock has it.
    expect(fogLiftProgress(lift, 170, 1.6)).toBeCloseTo(fogLiftProgress(lift, 170));
  });
});
