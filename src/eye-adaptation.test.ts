import { describe, expect, it } from "vitest";
import { EyeAdaptation, eyeRules, luminanceRange, luminanceSource, unpackLuminance } from "./eye-adaptation";

// Feeds a scene of steady luminance for `seconds`, measured every read-back.
const run = (eye: EyeAdaptation, luminance: number, seconds: number, dt = 1 / 60) => {
  for (let t = 0; t < seconds; t += dt) {
    eye.measure(luminance, dt);
    eye.advance(dt);
  }
  return eye.exposure;
};

describe("eye adaptation", () => {
  it("leaves a map's own brightness at exposure 1, night or day", () => {
    expect(run(new EyeAdaptation(), 0.02, 5)).toBeCloseTo(1, 5);
    expect(run(new EyeAdaptation(), 0.6, 5)).toBeCloseTo(1, 5);
  });

  it("does not pump when looking down at the floor or up at the sky", () => {
    const eye = new EyeAdaptation();
    run(eye, 0.2, 10);
    expect(run(eye, 0.2 / 1.6, 2)).toBeCloseTo(1, 2);
    expect(run(eye, 0.2 * 1.6, 2)).toBeCloseTo(1, 2);
  });

  it("opens up slowly in a dugout and is dazzled stepping back out", () => {
    const eye = new EyeAdaptation();
    run(eye, 0.3, 20);
    // Inside, ten times darker: the gloom lifts over a few seconds.
    const early = run(eye, 0.03, 0.5);
    const settled = run(eye, 0.03, 4);
    expect(early).toBeGreaterThan(1);
    expect(settled).toBeGreaterThan(early);
    expect(settled).toBeLessThanOrEqual(eyeRules.max);
    // Back out: overexposed at first, close to normal within about a second.
    eye.measure(0.3, 1 / 60);
    expect(eye.exposure).toBeGreaterThan(1.3);
    expect(run(eye, 0.3, 1.2)).toBeLessThan(1.15);
  });

  it("a long stay somewhere dark slowly becomes the new normal", () => {
    const eye = new EyeAdaptation();
    run(eye, 0.3, 20);
    const soon = run(eye, 0.03, 5);
    const later = run(eye, 0.03, 240);
    expect(later).toBeLessThan(soon);
    expect(later).toBeGreaterThanOrEqual(1);
  });

  it("packs log luminance into two bytes and back", () => {
    for (const l of [0.001, 0.05, 0.3, 2]) {
      const v = (Math.log(l) - luminanceRange.logMin) / (luminanceRange.logMax - luminanceRange.logMin),
        packed = Math.round(v * 65535);
      expect(unpackLuminance(Math.floor(packed / 256), packed % 256) / l).toBeCloseTo(1, 3);
    }
    expect(luminanceSource()).toContain("min(dot(c, vec3(0.2126, 0.7152, 0.0722))");
  });
});
