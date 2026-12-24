import { describe, expect, it } from "vitest";
import { blurSteps, mixTones } from "./view-filter";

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
});
