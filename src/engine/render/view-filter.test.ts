import { describe, expect, it } from "vitest";
import { blurPasses, blurSteps, halfSizeFrom, halfSizeOwn, mixTones } from "./view-filter";

describe("the filter over the view", () => {
  it("does nothing without a cause", () => expect(mixTones([])).toBeUndefined());
  it("multiplies colours and adds blurs as blurs add", () => {
    const both = mixTones([
      { blur: 3, saturate: 0.5 },
      { blur: 4, saturate: 0.5, brightness: 0.8 },
    ])!;
    expect(both.blur).toBeCloseTo(5);
    expect(both).toMatchObject({ saturate: 0.25, contrast: 1, brightness: 0.8 });
  });
  it("reads as far as the blur goes, and no pixel twice without one", () => {
    expect(blurSteps(0)).toBe(0);
    // Two pixels a step, out past 2.5 deviations, at the strongest shell shock on a plain and a Retina canvas.
    for (const sigma of [4, 8]) expect(blurSteps(sigma) * 2).toBeGreaterThanOrEqual(sigma * 2.5);
    expect(blurSteps(100)).toBe(16);
  });
  it("works a strong blur out at half the size, as wide as at full size and for far less", () => {
    const reads = (sigma: number) => blurPasses(sigma).reduce((n, p) => n + (1 + 2 * p.steps) * (p.size === "half" ? 0.25 : 1), 0);
    for (const sigma of [2, 3, 4, 8]) {
      const [across, down, up] = blurPasses(sigma);
      expect([across.size, down.size, up.size]).toEqual(["half", "half", "whole"]);
      expect([across.across, down.across, up.steps]).toEqual([1, 0, 0]);
      // The same width both ways; making it smaller and larger again adds its own.
      expect(down.sigma * 2).toBeCloseTo(across.sigma);
      expect(across.sigma ** 2 + halfSizeOwn).toBeCloseTo(sigma ** 2);
    }
    expect(reads(4)).toBeLessThan((1 + 2 * blurSteps(4)) * 2 * 0.3);
  });
  it("keeps a faint blur at full size, and only copies without one", () => {
    expect(blurPasses(halfSizeFrom - 0.01).map((p) => p.size)).toEqual(["whole", "whole"]);
    expect(blurPasses(0)).toEqual([{ size: "whole", across: 0, sigma: 0, steps: 0 }]);
  });
});
