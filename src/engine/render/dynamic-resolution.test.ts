import { describe, expect, it } from "vitest";
import { DynamicResolution, dynamicResolutionRules as rules, pixelRatioFor, snapRefresh } from "./dynamic-resolution";

const run = (d: DynamicResolution, ms: number, windows: number, active = true) => {
  const changes: number[] = [];
  for (let i = 0; i < windows * rules.window; i++) {
    const s = d.frame(ms, active);
    if (s !== undefined) changes.push(s);
  }
  return changes;
};

describe("dynamic resolution", () => {
  it("starts at the old 1x canvas and never goes below it", () => {
    const d = new DynamicResolution(2);
    expect(d.scale).toBe(0.5);
    expect(d.pixelRatio).toBe(1);
    run(d, 40, 10);
    expect(d.scale).toBe(0.5);
  });

  it("does nothing on a 1x screen", () => {
    const d = new DynamicResolution(pixelRatioFor(1));
    expect(run(d, 16.7, 20)).toEqual([]);
    expect(d.scale).toBe(1);
  });

  it("caps the pixel ratio at 2", () => {
    expect(pixelRatioFor(3)).toBe(2);
    expect(pixelRatioFor(0)).toBe(1);
  });

  it("snaps frame intervals to display rates", () => {
    expect(snapRefresh(16.9)).toBeCloseTo(1000 / 60);
    expect(snapRefresh(8.2)).toBeCloseTo(1000 / 120);
  });

  it("climbs while frames keep pace with the display", () => {
    const d = new DynamicResolution(2);
    run(d, 1000 / 60, rules.keepWindows * rules.steps + 2);
    expect(d.scale).toBe(1);
    expect(d.pixelRatio).toBe(2);
  });

  it("holds still while the pace is slowed, and can still drop", () => {
    const d = new DynamicResolution(2),
      paced = 1000 / 48;
    run(d, 1000 / 60, rules.keepWindows * 2);
    expect(d.level).toBe(2);
    for (let i = 0; i < 20 * rules.window; i++) d.frame(paced, true, paced, true);
    expect(d.level).toBe(2);
    for (let i = 0; i < rules.window; i++) d.frame(paced * 1.2, true, paced, true);
    expect(d.level).toBe(1);
  });

  it("only learns the refresh while inactive", () => {
    const d = new DynamicResolution(2);
    expect(run(d, 1000 / 60, 10, false)).toEqual([]);
    expect(d.refresh).toBeCloseTo(1000 / 60);
    expect(d.scale).toBe(0.5);
  });

  it("drops when frames miss and bars the dropped step for a while", () => {
    const d = new DynamicResolution(2);
    run(d, 1000 / 60, rules.keepWindows * 2);
    expect(d.level).toBe(2);
    run(d, 20, 1);
    expect(d.level).toBe(1);
    // Keeping pace again: the barred step 2 waits out its bar (8 s at 60 Hz is ~11 windows).
    run(d, 1000 / 60, rules.keepWindows * 2);
    expect(d.level).toBe(1);
    run(d, 1000 / 60, 12);
    expect(d.level).toBeGreaterThan(1);
  });

  it("counts a steady 60 fps on a 120 Hz screen as keeping up", () => {
    const d = new DynamicResolution(2);
    run(d, 1000 / 120, 4, false);
    expect(d.refresh).toBeCloseTo(1000 / 120);
    run(d, 1000 / 60, rules.keepWindows * rules.steps + 2);
    expect(d.scale).toBe(1);
  });

  it("drops two steps on a big miss", () => {
    const d = new DynamicResolution(2);
    run(d, 1000 / 60, rules.keepWindows * 3);
    expect(d.level).toBe(3);
    run(d, 30, 1);
    expect(d.level).toBe(1);
  });
});
