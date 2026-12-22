import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { minimapPoint, minimapRadius } from "./minimap";

describe("heading-up minimap", () => {
  it("puts the player in the middle and nearby points at their true offset", () => {
    expect(minimapPoint({ x: 10, z: -4 }, { x: 10, z: -4 })).toEqual({ left: 50, top: 50, edge: false });
    const ahead = minimapPoint({ x: 0, z: 0 }, { x: 0, z: -minimapRadius / 2 });
    expect(ahead.left).toBeCloseTo(50);
    expect(ahead.top).toBeCloseTo(25);
    expect(ahead.edge).toBe(false);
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
  it("keeps the turning map off its own composited layer, so the 3D view keeps its display layer", () => {
    // With will-change on the rotor, Chrome on an M3 waited ~13 ms a frame for the GPU (A/B 2026-12-13).
    const css = readFileSync(new URL("./style.css", import.meta.url), "utf8");
    const rule = css.match(/\n\.minimap-rotor \{[^}]*\}/)?.[0] ?? "";
    expect(rule).toContain("inset: 0");
    expect(rule).not.toMatch(/will-change|translateZ|translate3d/);
  });
  it("masks the square frame, so Chrome draws the minimap as its own upright surface", () => {
    // Round clip-path: 2.3 ms GPU wait a frame; square without a mask: 14.6 ms (M3 A/B 2026-12-13).
    const css = readFileSync(new URL("./style.css", import.meta.url), "utf8");
    const frame = css.match(/\n#minimap \{[^}]*\}/)?.[0] ?? "";
    expect(frame).toMatch(/(^|\s)mask-image: linear-gradient/);
  });
});
