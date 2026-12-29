import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { minimapPoint, minimapRadius, minimapRadiusFor } from "./minimap";
import { dulled, flagKey, flagStrength, type FlagLook } from "./minimap-marks";

describe("heading-up minimap", () => {
  it("puts the player in the middle and nearby points at their true offset", () => {
    expect(minimapPoint({ x: 10, z: -4 }, { x: 10, z: -4 })).toEqual({ left: 50, top: 50, edge: false });
    const ahead = minimapPoint({ x: 0, z: 0 }, { x: 0, z: -minimapRadius / 2 });
    expect(ahead.left).toBeCloseTo(50);
    expect(ahead.top).toBeCloseTo(25);
    expect(ahead.edge).toBe(false);
  });
  it("comes closer on a small field", () => {
    expect(minimapRadiusFor({ playArea: { width: 44, depth: 44 } })).toBeLessThan(minimapRadius);
    expect(minimapRadiusFor({ playArea: { width: 160, depth: 120 } })).toBe(minimapRadius);
  });
  it("holds distant flags on the rim along their bearing", () => {
    const far = minimapPoint({ x: 0, z: 0 }, { x: 300, z: 300 });
    expect(far.edge).toBe(true);
    const dx = far.left - 50,
      dz = far.top - 50;
    expect(dx).toBeCloseTo(dz);
    // Inside the frame, so it is never clipped away.
    expect(Math.hypot(dx, dz)).toBeLessThan(45);
    expect(Math.hypot(dx, dz)).toBeGreaterThan(40);
  });
  it("is one upright picture: nothing on the page turns over the 3D view", () => {
    // A turned layer over the game canvas made Chrome on an M3 wait ~13 ms a frame for the GPU (A/B 2026-12-13).
    const css = readFileSync(new URL("./style.css", import.meta.url), "utf8");
    const rules = [...css.matchAll(/[^{}]*minimap[^{}]*\{[^}]*\}/g)].map((m) => m[0]);
    expect(rules.length).toBeGreaterThan(1);
    for (const rule of rules) expect(rule).not.toMatch(/rotate|will-change|translateZ|translate3d/);
  });
});

describe("the minimap's flags", () => {
  const open: FlagLook = { id: "A", state: "red", status: "open", active: true, rim: false, old: false, level: "" };
  it("draws a flag again only when it looks different", () => {
    expect(flagKey({ ...open }, false)).toBe(flagKey(open, false));
    const others: FlagLook[] = [
      { ...open, id: "B" },
      { ...open, state: "blue" },
      { ...open, status: "locked" },
      { ...open, active: false },
      { ...open, rim: true },
      { ...open, old: true },
      { ...open, level: "up" },
    ];
    expect(new Set([open, ...others].map((f) => flagKey(f, false))).size).toBe(8);
    expect(flagKey(open, true)).not.toBe(flagKey(open, false));
  });
  it("shows flags out of play smaller, fainter and grey", () => {
    expect(flagStrength(open)).toEqual({ alpha: 1, size: 1 });
    const shut = flagStrength({ ...open, active: false, status: "locked" });
    expect(shut.alpha).toBeLessThan(1);
    expect(shut.size).toBeLessThan(1);
    const [r, g, b] = dulled("#e38e77").match(/\d+/g)!.map(Number);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(30);
  });
  it("fades a flag whose last report is old", () => {
    expect(flagStrength({ ...open, active: false, old: true }).alpha).toBeLessThan(0.5);
  });
});
