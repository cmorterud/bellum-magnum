import { describe, expect, it } from "vitest";
import { dustPoints, siegeMarks } from "./fort-marks";
import { fortThumps, thumpShake } from "./fort-siege";
import { fortVauxMap, fortVaultHeight, inFortRect } from "./fort-vaux-map";
import { trenchMap } from "./trench-map";

describe("Fort Vaux under siege (polish E6)", () => {
  it("thumps on a fixed timetable, every 8 to 20 seconds", () => {
    const thumps = fortThumps(0, 30 * 600);
    expect(thumps[0].tick).toBe(180);
    for (let i = 1; i < thumps.length; i++) {
      const gap = thumps[i].tick - thumps[i - 1].tick;
      expect(gap).toBeGreaterThanOrEqual(240);
      expect(gap).toBeLessThan(600);
    }
    // Any window gives the same thumps, so sound and sight agree.
    expect(fortThumps(1000, 4000)).toEqual(thumps.filter((t) => t.tick >= 1000 && t.tick <= 4000));
    for (const t of thumps) expect(t.strength).toBeGreaterThanOrEqual(0.35);
  });
  it("shakes hardest just after a thump and settles within a few seconds", () => {
    const t = fortThumps(0, 600)[0],
      at = { x: t.x, z: t.z };
    expect(thumpShake(t.tick - 1, at)).toBe(0);
    expect(thumpShake(t.tick + 1, at)).toBeGreaterThan(0.3);
    expect(thumpShake(t.tick + 50, at)).toBeLessThan(0.01);
  });
  it("lets dust fall from inside the fort's ceilings", () => {
    const fort = fortVauxMap.fort!,
      points = dustPoints(fort, fortVaultHeight);
    expect(points.length).toBeGreaterThan(40);
    for (const p of points) {
      const low = p.floor === fort.levels.cistern;
      expect(low || p.floor === fort.levels.gallery).toBe(true);
      const plan = low ? [...fort.lowRooms, ...fort.lowPassages] : [...fort.rooms, ...fort.passages, ...fort.stairs];
      expect(plan.some((r) => inFortRect(p, r))).toBe(true);
      expect(p.y - p.floor).toBeGreaterThan(2.7);
      expect(p.y - p.floor).toBeLessThan(4.4);
    }
  });
  it("lands the shells on the slopes, clear of the men on the roof", () => {
    for (const t of fortThumps(0, 30 * 600, 300))
      expect(Math.abs(t.x) > 61 || Math.abs(t.z) > 32 || Math.hypot(t.x / 61, t.z / 32) > 1).toBe(true);
  });
  it("marks the walls without blocking any route, and leaves other maps alone", () => {
    const fort = fortVauxMap.fort!,
      marks = siegeMarks(fortVauxMap);
    expect(marks.length).toBeGreaterThan(80);
    expect(siegeMarks(trenchMap)).toEqual([]);
    const above = (b: { y: number }) => b.y - (b.y >= fort.levels.gallery - 0.2 ? fort.levels.gallery : 0);
    // Wall marks are plates on the faces; anything standing on the floor
    // (bags, tins) stays low and hugs a wall or the walkway.
    for (const b of marks.filter((m) => above(m) < 0.5 && Math.min(m.w, m.d) > 0.05)) {
      expect(above(b) + b.h).toBeLessThan(0.7);
      expect(Object.values(fortVauxMap.spawn).every((s) => Math.hypot(s.x - b.x, s.z - b.z) > 2)).toBe(true);
      expect(fortVauxMap.sectors.every((s) => Math.abs(s.y! - b.y) > 3 || Math.hypot(s.x - b.x, s.z - b.z) > 2.5)).toBe(true);
    }
    // Every mark stands inside the walls of its own level.
    for (const b of marks) {
      const plan =
        b.y >= fort.levels.gallery - 0.2 ? [...fort.rooms, ...fort.passages, fort.yard] : [...fort.lowRooms, ...fort.lowPassages];
      expect(plan.some((r) => inFortRect({ x: b.x, z: b.z }, { x0: r.x0 - 0.05, x1: r.x1 + 0.05, z0: r.z0 - 0.05, z1: r.z1 + 0.05 }))).toBe(
        true,
      );
    }
  });
});

describe("the drumfire on the roof while the match stands to", () => {
  it("thumps every second or two through the intro, then the siege goes on", () => {
    const standTo = 300;
    const drum = fortThumps(0, standTo, standTo);
    expect(drum.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...drum.map((t) => t.tick))).toBeLessThanOrEqual(standTo - 30);
    for (let i = 1; i < drum.length; i++) expect(drum[i].tick - drum[i - 1].tick).toBeLessThanOrEqual(76);
    // After the hold, the usual timetable, moved on by the hold.
    expect(fortThumps(standTo, standTo + 6000, standTo).map((t) => t.tick - standTo)).toEqual(fortThumps(0, 6000).map((t) => t.tick));
    expect(fortThumps(0, 150)).toEqual([]);
  });
});
