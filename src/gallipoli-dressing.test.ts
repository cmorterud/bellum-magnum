import { describe, expect, it } from "vitest";
import {
  dugoutParts,
  gallipoliDressingBoxes,
  gallipoliDugouts,
  gallipoliDumps,
  gallipoliPaths,
  hollyOakParts,
  monashCentre,
} from "./gallipoli-dressing";
import { gallipoliMap } from "./gallipoli-map";
import { trenchMap } from "./trench-map";
import { dist, groundHeight } from "./map";
import { groundField } from "./ground-surface";

describe("Gallipoli out of graybox (polish E5 PR 1)", () => {
  it("draws the scrub in four holly-oak shapes, lobes swaying, inside the bush", () => {
    const b = gallipoliMap.vegetation!.find((v) => v.kind === "brush")!;
    const shapes = new Set<number>();
    for (let seed = 0; seed < 8; seed++) {
      const parts = hollyOakParts(b, b.baseY ?? 0, b.h, seed);
      shapes.add(parts.length);
      expect(parts.some((p) => p.sway)).toBe(true);
      for (const p of parts) {
        expect(Math.abs(p.at[0] - b.x)).toBeLessThan(b.w);
        expect(Math.abs(p.at[2] - b.z)).toBeLessThan(b.d);
        if (p.type === "sphere") expect(p.size[1]).toBeGreaterThanOrEqual(Math.min(p.size[0], p.size[2]) * 0.69);
      }
    }
    expect(shapes.size).toBeGreaterThan(2);
  });
  it("cuts dugouts into both sides of Monash Valley, facing across it", () => {
    const dugouts = gallipoliDugouts(gallipoliMap);
    expect(dugouts.length).toBeGreaterThan(8);
    expect(dugouts.some((d) => d.facing === 1) && dugouts.some((d) => d.facing === -1)).toBe(true);
    for (const d of dugouts) {
      // On the wall, above the valley floor, on the side it faces away from.
      expect(Math.sign(monashCentre(d.z) - d.x)).toBe(d.facing);
      expect(d.floor).toBeGreaterThan(groundHeight(monashCentre(d.z), d.z, gallipoliMap) + 1);
      expect(dugoutParts(d).length).toBeGreaterThan(15);
    }
    expect(gallipoliDugouts(trenchMap)).toEqual([]);
  });
  it("keeps the dumps off spawns and flags", () => {
    const spawns = [
      gallipoliMap.spawn.blue,
      gallipoliMap.spawn.red,
      ...gallipoliMap.offensive!.phases.flatMap((p) => Object.values(p.spawn ?? {}) as { x: number; z: number }[]),
    ];
    for (const d of gallipoliDumps) {
      expect(spawns.every((s) => dist(s, d) > 10)).toBe(true);
      expect(gallipoliMap.sectors.every((s) => dist(s, d) > 10)).toBe(true);
    }
    expect(gallipoliDressingBoxes(gallipoliMap).length).toBeGreaterThan(300);
    expect(gallipoliDressingBoxes(trenchMap)).toEqual([]);
  });
  it("wears the Monash Valley path into the ground", () => {
    const valley = gallipoliPaths()[0][4];
    expect(groundField(gallipoliMap, valley.x, valley.z).wear).toBeGreaterThan(0.25);
  });
});
