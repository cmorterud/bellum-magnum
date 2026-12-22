import { describe, expect, it } from "vitest";
import {
  centredSway,
  clothSway,
  driftSpeed,
  flagDroop,
  mapWind,
  rootedSway,
  swayKinds,
  windStrength,
  windStrengthGLSL,
  windTransformVS,
} from "./wind";
import { battlefields } from "./battlefields";
import { fortVauxMap } from "./fort-vaux-map";

describe("map wind", () => {
  it("gives every map one unit direction and a strength in range", () => {
    for (const map of battlefields) {
      const wind = mapWind(map);
      expect(Math.hypot(wind.dir.x, wind.dir.z)).toBeCloseTo(1, 6);
      expect(wind.strength).toBeGreaterThanOrEqual(0);
      expect(wind.strength).toBeLessThanOrEqual(1);
      expect(wind.gust).toBeGreaterThanOrEqual(0);
    }
  });
  it("is still inside the fort and nearly still on the windless Ypres front", () => {
    const fort = mapWind(fortVauxMap);
    expect(fort.strength + fort.gust).toBe(0);
    for (let t = 0; t < 60; t += 3.7) expect(windStrength(fort, t, 10, -4)).toBe(0);
    expect(mapWind({ id: "trenches" }).strength).toBeLessThan(mapWind({ id: "verdun" }).strength);
    expect(mapWind({ id: "gallipoli" }).strength).toBeGreaterThan(mapWind({ id: "verdun" }).strength);
  });
  it("is the same every match: a pure function of the map", () => {
    expect(mapWind({ id: "gallipoli" })).toEqual(mapWind({ id: "gallipoli" }));
    expect(windStrength(mapWind({ id: "verdun" }), 12.5, 3, 4)).toBe(windStrength(mapWind({ id: "verdun" }), 12.5, 3, 4));
  });
  it("swells and gusts within bounds, and gust fronts travel downwind", () => {
    const wind = mapWind({ id: "verdun" });
    let lo = Infinity,
      hi = -Infinity;
    for (let t = 0; t < 300; t += 0.25) {
      const s = windStrength(wind, t, 0, 0);
      lo = Math.min(lo, s);
      hi = Math.max(hi, s);
    }
    expect(lo).toBeGreaterThanOrEqual(wind.strength * 0.55);
    expect(hi).toBeLessThanOrEqual(wind.strength + wind.gust + 1e-9);
    expect(hi - lo).toBeGreaterThan(wind.gust * 0.5);
    // Where along the wind the front peaks at two moments: later is further downwind.
    const peak = (t: number) => {
      let best = -Infinity,
        at = 0;
      for (let d = -60; d <= 60; d += 0.5) {
        const s = windStrength(wind, t, wind.dir.x * d, wind.dir.z * d);
        if (s > best) {
          best = s;
          at = d;
        }
      }
      return at;
    };
    const a = peak(40),
      b = peak(41);
    expect(b - a).toBeGreaterThan(3);
    expect(b - a).toBeLessThan(12);
  });
  it("drifts smoke faster in a stronger wind", () => {
    expect(driftSpeed(0.8)).toBeGreaterThan(driftSpeed(0.2));
    expect(driftSpeed(0)).toBeGreaterThan(0);
  });
  it("flies a flag out in a breeze and lets it hang in calm air", () => {
    expect(flagDroop(mapWind({ id: "gallipoli" }))).toBeLessThan(flagDroop(mapWind({ id: "trenches" })));
    expect(flagDroop({ dir: { x: 1, z: 0 }, strength: 0, gust: 0 })).toBe(34);
  });
});

describe("sway streams", () => {
  it("hold roots still and move tops for rooted plants", () => {
    const s = rootedSway([0, 0, 0, 0.1, 0.5, 0.1, 0, 1, 0], 1);
    expect(s.length).toBe(12);
    expect(s[0]).toBe(0);
    expect(s[1]).toBe(0);
    expect(s[4]).toBeCloseTo(0.25);
    expect(s[8]).toBe(1);
    expect(s[9]).toBe(1);
    expect(rootedSway([0, 1, 0], 0)[1]).toBe(0);
  });
  it("move a crown nearly whole and a grass blade from its foot", () => {
    const crown = centredSway([0, -0.5, 0, 0, 0.5, 0], 0.7, 1),
      blade = centredSway([0, -0.5, 0, 0, 0.5, 0], 0, 1);
    expect(crown[0]).toBeCloseTo(0.7);
    expect(crown[4]).toBeCloseTo(1);
    expect(blade[0]).toBe(0);
    expect(blade[4]).toBe(1);
  });
  it("hold the hoist and ripple the fly end of a cloth", () => {
    const s = clothSway([0, 0, 0, 1.3, -0.5, 0], 1.3);
    expect(s[0]).toBe(0);
    expect(s[4]).toBeCloseTo(1);
    expect(s[6]).toBeGreaterThan(s[2]);
  });
});

describe("shader", () => {
  it("bends both passes through the engine's transform entry points", () => {
    for (const name of [
      "vec4 getPosition()",
      "vec3 getWorldPosition()",
      "vec4 evalWorldPosition(",
      "attribute vec4 wind_sway",
      "uniform vec3 wind_amp",
    ])
      expect(windTransformVS.glsl).toContain(name);
    expect(windTransformVS.glsl).toContain(windStrengthGLSL);
  });
  it("mirrors the CPU wind's numbers so smoke and leaves agree", () => {
    for (const k of ["0.78", "0.22", "0.53", "0.07", "0.31", "0.045", "0.13", "1.7"]) expect(windStrengthGLSL).toContain(k);
  });
  it("keeps every sway kind small next to a soldier", () => {
    for (const kind of Object.values(swayKinds)) {
      expect(kind.bend).toBeLessThan(0.5);
      expect(kind.flutter).toBeLessThan(0.1);
    }
  });
});
