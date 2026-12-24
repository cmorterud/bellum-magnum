import { describe, expect, it } from "vitest";
import { groundHeight, inWire } from "./map";
import { pathfind } from "./navigation";
import { stEloiCraters, stEloiDugouts, stEloiMap } from "./st-eloi-map";
import { floodDepth } from "./standing-water";

const length = (path: { x: number; z: number }[]) =>
  path.reduce((n, p, i) => (i ? n + Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z) : 0), 0);

describe("the St Eloi craters", () => {
  it("are the same ground from either end", () => {
    const hill = stEloiMap.terrain!.hill!;
    for (let i = 0; i < hill.values.length; i += 37) expect(hill.values[i]).toBeCloseTo(hill.values[hill.values.length - 1 - i], 4);
    for (const [i, c] of stEloiCraters.entries()) {
      const twin = stEloiCraters[6 - i];
      expect([twin.x + c.x, twin.z + c.z]).toEqual([0, 0]);
      expect(stEloiMap.sectors[i].name).toBe(`Crater ${i + 1}`);
    }
  });

  it("each have a high lip, water in the bottom and a dry hump for the flag", () => {
    for (const c of stEloiCraters) {
      const field = stEloiMap.terrain!.bankHeight;
      const lip = Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return groundHeight(c.x + Math.cos(a) * c.radius, c.z + Math.sin(a) * c.radius, stEloiMap) - field;
      });
      expect(Math.max(...lip), c.name).toBeGreaterThan(1.6);
      expect(floodDepth(c.x, c.z, stEloiMap), c.name).toBe(0);
      expect(floodDepth(c.x + 3.6, c.z, stEloiMap), c.name).toBeGreaterThan(0.25);
      expect(floodDepth(c.x, c.z - 3.6, stEloiMap), c.name).toBeLessThan(1.1);
    }
  });

  it("can all be walked to from both trenches, and so can every dugout", () => {
    for (const team of ["blue", "red"] as const) {
      const from = stEloiMap.spawn[team];
      for (const to of [...stEloiMap.sectors, ...stEloiMap.ctfLayout!.pickups]) {
        const path = pathfind(from, to, stEloiMap, true);
        expect(path.length, `${team} to ${to.id}`).toBeGreaterThan(0);
        const end = path[path.length - 1];
        expect(Math.hypot(end.x - to.x, end.z - to.z)).toBeLessThan(1);
        expect(length([from, ...path]), `${team} to ${to.id}`).toBeLessThan(175);
      }
    }
  }, 30_000);

  it("keep wire off the ways up and the dugouts", () => {
    for (const r of stEloiMap.terrain!.ramps)
      for (const team of ["blue", "red"] as const) expect(inWire(r.x, r.z, stEloiMap, team)).toBe(false);
    for (const d of stEloiDugouts) expect(inWire(d.x, d.z, stEloiMap, "red")).toBe(false);
  });
});
