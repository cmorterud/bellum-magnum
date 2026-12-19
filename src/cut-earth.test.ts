import { describe, expect, it } from "vitest";
import { cutEarthPixels } from "./cut-earth";
import { bakeSurface } from "./surface-bake";

describe("cut earth", () => {
  const a = cutEarthPixels(128);
  it("is deterministic, opaque and brown like the clod tile it sits beside", () => {
    expect(Buffer.from(a.diffuse).equals(Buffer.from(cutEarthPixels(128).diffuse))).toBe(true);
    let r = 0,
      b = 0;
    for (let i = 0; i < a.diffuse.length; i += 4) {
      expect(a.diffuse[i + 3]).toBe(255);
      r += a.diffuse[i];
      b += a.diffuse[i + 2];
    }
    const n = a.diffuse.length / 4;
    // Mean sRGB red near the earth tile's (about 0.7), warmer than blue.
    expect(r / n / 255).toBeGreaterThan(0.6);
    expect(r / n / 255).toBeLessThan(0.82);
    expect(r).toBeGreaterThan(b);
  });
  it("carries relief in its normals and gloss in their alpha", () => {
    const tilts = new Set<number>();
    for (let i = 0; i < a.normal.length; i += 4) {
      const v = Array.from(a.normal.slice(i, i + 3), (c) => (c / 255) * 2 - 1);
      expect(Math.hypot(...v)).toBeCloseTo(1, 1);
      tilts.add(a.normal[i]);
      expect(a.normal[i + 3]).toBeLessThan(120);
    }
    expect(tilts.size).toBeGreaterThan(20);
  });
  it("is what the worker bakes", () => {
    expect(bakeSurface("cut-earth").gloss.length).toBe(0);
  });
});
