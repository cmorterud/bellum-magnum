import { describe, expect, it } from "vitest";
import { eyeRules, eyeSource, stepEye, type EyeState } from "./eye-adaptation";

class Eye {
  state?: EyeState;
}
// Feeds a scene of steady luminance for `seconds`.
const run = (eye: Eye, luminance: number, seconds: number, dt = 1 / 60) => {
  for (let t = 0; t < seconds; t += dt) eye.state = stepEye(eye.state, Math.log(luminance), dt);
  return eye.state!.exposure;
};

describe("eye adaptation", () => {
  it("leaves a map's own brightness at exposure 1, night or day", () => {
    expect(run(new Eye(), 0.02, 5)).toBeCloseTo(1, 5);
    expect(run(new Eye(), 0.6, 5)).toBeCloseTo(1, 5);
  });

  it("does not pump when looking down at the floor or up at the sky", () => {
    const eye = new Eye();
    run(eye, 0.2, 10);
    expect(run(eye, 0.2 / 1.6, 2)).toBeCloseTo(1, 2);
    expect(run(eye, 0.2 * 1.6, 2)).toBeCloseTo(1, 2);
  });

  it("opens up slowly in a dugout and is dazzled stepping back out", () => {
    const eye = new Eye();
    run(eye, 0.3, 20);
    // Inside, ten times darker: the gloom lifts over a few seconds.
    const early = run(eye, 0.03, 0.5);
    const settled = run(eye, 0.03, 4);
    expect(early).toBeGreaterThan(1);
    expect(settled).toBeGreaterThan(early);
    expect(settled).toBeLessThanOrEqual(eyeRules.max);
    // Back out: overexposed at first, close to normal within about a second.
    expect(run(eye, 0.3, 1 / 60)).toBeGreaterThan(1.3);
    expect(run(eye, 0.3, 1.2)).toBeLessThan(1.15);
  });

  it("a long stay somewhere dark slowly becomes the new normal", () => {
    const eye = new Eye();
    run(eye, 0.3, 20);
    const soon = run(eye, 0.03, 5);
    const later = run(eye, 0.03, 240);
    expect(later).toBeLessThan(soon);
    expect(later).toBeGreaterThanOrEqual(1);
  });

  it("holds still while no time passes", () => {
    const state = { base: -1, exposure: 1.4 };
    expect(stepEye(state, 1, 0)).toEqual(state);
  });

  it("gives the shader the same rules", () => {
    const source = eyeSource({ ...eyeRules, openSeconds: 1.25, deadZone: 0.75 });
    expect(source).toContain("1.2500");
    expect(source).toContain("abs(d) - 0.7500");
  });
});
