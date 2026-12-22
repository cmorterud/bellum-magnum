import { describe, expect, it } from "vitest";
import { BreathClock, breathing, dropletLayer, faceLayer, maskKindFor, maskPose, maskStyles, viewOutline } from "./gas-mask-look";

describe("gas mask look", () => {
  it("gives each army its own respirator", () => {
    expect(maskKindFor("british")).toBe("sbr");
    expect(maskKindFor("anzac")).toBe("sbr");
    expect(maskKindFor("german")).toBe("gummimaske");
    expect(maskKindFor("ottoman")).toBe("gummimaske");
    expect(maskKindFor("french")).toBe("m2");
    expect(maskKindFor(undefined, "red")).toBe("gummimaske");
    expect(maskKindFor(undefined, "blue")).toBe("sbr");
  });

  it("keeps two separate round eyepieces that never overlap", () => {
    for (const s of Object.values(maskStyles)) {
      const { rx, left, right } = s.lens;
      expect(right - left - 2 * rx).toBeGreaterThan(0);
      expect(left + right).toBe(160);
    }
  });

  it("keeps the facepiece and rims off the aim point, but takes the edges of sight", () => {
    for (const s of Object.values(maskStyles)) {
      const { rx, ry, cy, left, brow, nose } = s.lens;
      // The crosshair is at 80, 45. The rim reaches about 2 units into the view.
      expect(cy - brow).toBeLessThan(45 - 12);
      expect(cy + nose).toBeGreaterThan(45 + 12);
      expect(viewOutline(s)).toContain(`80 ${+(cy - brow).toFixed(2)}`);
      // The two dips leave each eyepiece before the middle, so the outline never folds over itself.
      expect(left + rx).toBeLessThan(80);
      const seen = (2 * Math.PI * rx * ry) / (160 * 90);
      expect(seen).toBeGreaterThan(0.55);
      expect(seen).toBeLessThan(0.75);
      expect(viewOutline(s)).not.toContain("NaN");
    }
  });

  it("draws the same facepiece every time, with army ids so the drawings never clash", () => {
    expect(faceLayer(maskStyles.sbr)).toBe(faceLayer(maskStyles.sbr));
    expect(faceLayer(maskStyles.sbr)).toContain('id="gm-sbr-eyes"');
    expect(faceLayer(maskStyles.m2)).not.toContain("gm-sbr-");
    expect(dropletLayer(maskStyles.gummimaske)).toBe(dropletLayer(maskStyles.gummimaske));
  });

  it("breathes faster with effort and mists the glass after each breath out", () => {
    const clock = new BreathClock();
    let peak = 0,
      trough = 1;
    for (let i = 0; i < 38; i++) {
      clock.advance(0.1, 0);
      peak = Math.max(peak, clock.mist());
      trough = Math.min(trough, clock.mist());
    }
    expect(clock.cycle).toBe(1);
    expect(peak).toBeGreaterThan(0.95);
    expect(trough).toBeLessThan(0.35);
    for (let i = 0; i < 300; i++) clock.advance(0.1, 1);
    expect(clock.period).toBeLessThan(breathing.restPeriod * 0.55);
    for (let i = 0; i < 300; i++) clock.advance(0.1, 0);
    expect(clock.period).toBeGreaterThan(breathing.restPeriod * 0.97);
  });

  it("brings the mask up from the chin, snugs it with the straps, and takes it off downwards", () => {
    expect(maskPose(0, true)).toMatchObject({ y: 0, hands: 0 });
    const early = maskPose(0.3, true),
      late = maskPose(0.9, true),
      done = maskPose(1, true);
    expect(early.y).toBeGreaterThan(30);
    expect(early.hands).toBe(1);
    expect(late.y).toBeLessThan(2);
    expect(late.spread).toBeGreaterThan(0);
    expect(done).toMatchObject({ y: 0, scale: 1, hands: 0 });
    expect(Math.abs(done.rotate)).toBe(0);
    expect(maskPose(0.4, false).y).toBeGreaterThan(maskPose(0.8, false).y);
  });
});
