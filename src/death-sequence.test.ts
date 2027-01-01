import { describe, expect, it } from "vitest";
import { type EyeStyle, deathFrame, deathScreen, deathSide, deathTimeline, fallCurve, fallTicks } from "./death-sequence";
import { deathStyleTicks } from "./death-style";
import { redeployTicks } from "./offensive";

const styles: Exclude<EyeStyle, "limp">[] = ["fall", "crumple", "spin", "thrown", "sag", "doubled", "driven"];

describe("player death sequence", () => {
  it("lands the eye when the body's own fall ends", () => {
    for (const style of styles) {
      const t = deathStyleTicks[style];
      expect(fallTicks(style)).toBe(t.fall + t.lie);
      expect(deathFrame(style, fallTicks(style), 1).fall).toBe(1);
      expect(deathFrame(style, fallTicks(style) - 1, 1).phase).toBe("fall");
    }
  });

  it("fits every phase inside the 3 s redeploy", () => {
    expect(redeployTicks).toBe(150);
    for (const style of styles) for (const low of [false, true]) expect(deathTimeline(style, low).lift).toBeLessThanOrEqual(redeployTicks);
  });

  it("drops a soldier already on the ground quickly", () => {
    expect(fallTicks("sag", true)).toBeLessThan(fallTicks("sag"));
  });

  it("starts clear and runs fall, lie, dark, lift in order", () => {
    const first = deathFrame("fall", 0, 1);
    expect(first.fall).toBe(0);
    expect(first.blur).toBe(0);
    expect(first.saturation).toBe(1);
    expect(first.red).toBeGreaterThan(0.5);
    expect(first.card).toBe(0);
    const phases = Array.from({ length: 160 }, (_, i) => deathFrame("fall", i, 1).phase);
    const order = phases.filter((p, i) => p !== phases[i - 1]);
    expect(order).toEqual(["fall", "lie", "dark", "lift", "after"]);
  });

  it("drains the colour, closes in, muffles and stops the heart before lifting out", () => {
    const t = deathTimeline("fall");
    const lie = deathFrame("fall", (t.fall + t.lie) / 2, 1),
      dark = deathFrame("fall", t.dark - 1, 1),
      after = deathFrame("fall", t.lift + 5, 1);
    expect(lie.saturation).toBeLessThan(0.6);
    expect(lie.muffle).toBeGreaterThan(0.75);
    expect(dark.dark).toBeGreaterThan(0.9);
    expect(dark.heart).toBe(0);
    expect(after.lift).toBe(1);
    expect(after.dark).toBeLessThan(0.5);
    expect(after.card).toBe(1);
    expect(after.roll).toBe(deathFrame("fall", t.fall + 1, 1).roll);
  });

  it("slows the heart on the ground", () => {
    const t = deathTimeline("fall");
    expect(deathFrame("fall", t.lie - 1, 1).heart).toBeLessThan(deathFrame("fall", t.fall + 1, 1).heart);
  });

  it("marks the landing once", () => {
    const t = fallTicks("fall");
    expect(deathFrame("fall", t, 1, false, t - 0.5).landed).toBe(true);
    expect(deathFrame("fall", t + 1, 1, false, t).landed).toBe(false);
  });

  it("rests on a cheek, or on the back after a throw", () => {
    expect(Math.abs(deathFrame("fall", 40, 1).roll)).toBeGreaterThan(60);
    expect(deathFrame("fall", 40, -1).roll).toBeLessThan(0);
    expect(Math.abs(deathFrame("thrown", 40, 1).roll)).toBeLessThan(20);
    expect(deathFrame("thrown", 40, 1).pitch).toBeGreaterThan(0.3);
  });

  it("throws the body up before it drops", () => {
    expect(fallCurve("thrown", 0.2)).toBeLessThan(0);
    expect(fallCurve("thrown", 1)).toBeCloseTo(1);
    for (const style of styles) expect(fallCurve(style, 1)).toBeCloseTo(1);
  });

  it("keeps the same cheek for one life", () => {
    expect(deathSide(3, 2)).toBe(deathSide(3, 2));
    const sides = new Set(Array.from({ length: 8 }, (_, i) => deathSide(0, i)));
    expect(sides.size).toBe(2);
  });

  it("clears the screen when alive", () => {
    expect(deathScreen(null)).toEqual({ veil: 0, red: 0 });
    const tone = deathScreen(deathFrame("fall", 60, 1)).tone!;
    expect(tone.blur).toBeGreaterThan(0);
    expect(Math.max(tone.saturate!, tone.brightness!)).toBeLessThan(1);
  });
});
