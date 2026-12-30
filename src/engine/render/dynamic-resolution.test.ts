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

  it("may start under 1x on a computer that can't keep up, and comes back to 1x when it can", () => {
    const slow = new DynamicResolution(1, rules, undefined, 0.7);
    expect(slow.pixelRatio).toBeCloseTo(0.7);
    expect(run(slow, 40, 10)).toEqual([]);
    const quick = new DynamicResolution(1, rules, undefined, 0.7);
    run(quick, 1000 / 60, rules.keepWindows * rules.steps + 2);
    expect(quick.pixelRatio).toBe(1);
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

  it("takes one step more on a computer that crawls, until it no longer does", () => {
    const basic = () => {
      const d = new DynamicResolution(1.5, undefined, undefined, 0.7, 0.5);
      // The menu shows it a 60 Hz display.
      run(d, 1000 / 60, 1, false);
      return d;
    };
    const spells = (d: DynamicResolution, ms: number, seconds: number) => {
      for (let t = 0; t < seconds * 1000; t += ms) d.frame(ms, true);
    };
    const slow = basic();
    spells(slow, 40, 30);
    expect(slow.pixelRatio).toBeCloseTo(0.7);
    // A freeze or two among fair frames is no crawl.
    for (let i = 0; i < 6; i++) {
      slow.frame(1400, true);
      spells(slow, 40, 4);
    }
    expect(slow.pixelRatio).toBeCloseTo(0.7);
    // Over a quarter of a second too, which the steps above take for stalls.
    for (const ms of [170, 400]) {
      const d = basic();
      spells(d, ms, 9);
      expect(d.pixelRatio).toBeCloseTo(0.5);
      spells(d, 40, 20);
      expect(d.pixelRatio).toBeCloseTo(0.5);
      spells(d, 1000 / 60, 9);
      expect(d.pixelRatio).toBeGreaterThan(0.69);
    }
    // Shadows go only where the coarser picture was not enough, and come back with the finer one.
    const slowest = basic();
    spells(slowest, 170, 9);
    expect([slowest.last, slowest.shadeless]).toEqual([true, false]);
    spells(slowest, 45, 30);
    expect(slowest.shadeless).toBe(false);
    spells(slowest, 60, 13);
    expect([slowest.last, slowest.shadeless]).toEqual([true, true]);
    spells(slowest, 40, 20);
    expect(slowest.shadeless).toBe(true);
    spells(slowest, 1000 / 60, 9);
    expect([slowest.last, slowest.shadeless]).toEqual([false, false]);
    const able = new DynamicResolution(1.5);
    spells(able, 170, 30);
    expect(able.pixelRatio).toBe(1);
  });

  describe("where the graphics chip can be timed", () => {
    const timed = (cost: (pixels: number) => number) => {
      let asked = 0;
      const d: DynamicResolution = new DynamicResolution(2, undefined, {
        // The first answer takes a window, as in the browser.
        ask: () => (asked++ ? cost(d.pixelRatio ** 2) : undefined),
        rest: () => void (asked = 0),
      });
      return d;
    };

    it("stays where the larger picture would not fit, though frames keep pace", () => {
      const d = timed((pixels) => 14 * pixels);
      expect(run(d, 1000 / 60, 100)).toEqual([]);
      expect(d.pixelRatio).toBe(1);
    });

    it("climbs as far as there is room", () => {
      const d = timed((pixels) => 5 * pixels);
      run(d, 1000 / 60, 100);
      expect(d.pixelRatio).toBe(1.75);
    });

    it("climbs once the chip has room again", () => {
      let each = 14;
      const d = timed((pixels) => each * pixels);
      run(d, 1000 / 60, 20);
      expect(d.level).toBe(0);
      each = 4;
      run(d, 1000 / 60, 60);
      expect(d.level).toBe(rules.steps);
    });

    it("asks for more room at a step it had to drop", () => {
      // 11 ms: 17 for the next step up, a little over the 16.7 there are.
      const d = timed((pixels) => 11 * pixels);
      run(d, 1000 / 60, rules.keepWindows + 1);
      expect(d.level).toBe(1);
      run(d, 19, 1);
      expect(d.level).toBe(0);
      expect(run(d, 1000 / 60, 200)).toEqual([]);
    });
  });
});
