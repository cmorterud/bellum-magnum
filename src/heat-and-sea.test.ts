import { describe, expect, it } from "vitest";
import {
  craftAt,
  craftBoxes,
  flyAt,
  flySwarms,
  harbourCraft,
  heatAtlasPixels,
  heatAndSeaOn,
  shimmerBands,
  shimmerCount,
} from "./heat-and-sea";
import { gallipoliMap } from "./gallipoli-map";
import { trenchMap } from "./trench-map";
import { groundHeight } from "./map";
import { coastalRules } from "./coastal-scenery";
import { shoreX } from "./gallipoli-terrain";
import { mapLooks } from "./map-look";

describe("Gallipoli heat and sea (polish E5 PR 2)", () => {
  it("is Gallipoli only, under a high midday sun", () => {
    expect(heatAndSeaOn(gallipoliMap)).toBe(true);
    expect(heatAndSeaOn(trenchMap)).toBe(false);
    expect(flySwarms(trenchMap)).toEqual([]);
    expect(mapLooks.gallipoli.sun.elevation).toBeGreaterThan(55);
  });
  it("keeps every craft afloat and off the beach through a whole cycle", () => {
    for (const c of harbourCraft)
      for (let t = 0; t < 300; t += 7) {
        const at = craftAt(c, t);
        expect(at.x).toBeLessThan(shoreX(at.z) - 6);
        expect(Math.abs(at.y - coastalRules.seaLevel)).toBeLessThan(0.1);
        expect(Number.isFinite(at.yaw)).toBe(true);
      }
    // Freeboard: some of every hull stands above the water.
    for (const kind of ["pinnace", "lighter", "cutter"] as const)
      expect(Math.max(...craftBoxes(kind).map((b) => b.y + b.h))).toBeGreaterThan(0.5);
  });
  it("tows the lighters astern of their pinnace both ways", () => {
    const [pinnace, first] = harbourCraft;
    for (const t of [30, 150]) {
      const p = craftAt(pinnace, t),
        l = craftAt(first, t);
      const ahead = (l.x - p.x) * Math.sin(p.yaw) + (l.z - p.z) * Math.cos(p.yaw);
      expect(ahead).toBeLessThan(-5);
    }
  });
  it("keeps flies over the front trench floors", () => {
    const swarms = flySwarms(gallipoliMap);
    expect(swarms.length).toBeGreaterThan(10);
    for (const s of swarms) {
      expect(groundHeight(s.x, s.z, gallipoliMap) - s.y).toBeLessThan(0.01);
      for (let i = 0; i < 4; i++) {
        const f = flyAt(s, i, 12.3);
        expect(Math.hypot(f.x - s.x, f.z - s.z)).toBeLessThan(0.75);
        expect(f.y - s.y).toBeGreaterThan(0.1);
      }
    }
  });
  it("stands shimmer over land ahead of the viewer, none on Low", () => {
    const eye = { x: -60, y: 21, z: 0 };
    const bands = shimmerBands(gallipoliMap, eye, { x: 1, z: 0 }, 5, shimmerCount.high);
    expect(bands.length).toBeGreaterThan(8);
    for (const b of bands) expect(b.x).toBeGreaterThan(eye.x + 15);
    expect(shimmerBands(gallipoliMap, { x: -100, y: 2, z: 0 }, { x: -1, z: 0 }, 5, shimmerCount.high)).toEqual([]);
    expect(shimmerCount.low).toBe(0);
    expect(heatAtlasPixels(16).length).toBe(64 * 32 * 4);
  });
});
