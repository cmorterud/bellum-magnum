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
    const dx = far.left - 50, dz = far.top - 50;
    expect(dx).toBeCloseTo(dz);
    // Inside the frame, so it is never clipped away.
    expect(Math.hypot(dx, dz)).toBeLessThan(45);
    expect(Math.hypot(dx, dz)).toBeGreaterThan(40);
  });
  it("keeps the frame a clip-path surface, so the turning layer never costs the 3D view its own display layer", () => {
    // Without it Verdun on an M3 waited ~14 ms a frame for the GPU (54 -> 42 FPS, PR 444 bisect).
    const css = readFileSync(new URL("./style.css", import.meta.url), "utf8");
    const rule = css.match(/#minimap \{[^}]*\}/)?.[0] ?? "";
    expect(rule).toMatch(/clip-path:/);
  });
});
