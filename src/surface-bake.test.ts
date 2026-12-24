import { describe, expect, it } from "vitest";
import { architecturePixels } from "./architecture-surfaces";
import { surfacePixels } from "./battlefield-look";
import { bakeSurface, battlefieldSurfaces, SurfaceBaker, surfaceSize, weaponBake } from "./surface-bake";
import { weaponSurfaceMaps, weaponSurfaceSizes } from "./weapon-surfaces";

describe("surface bake", () => {
  it("bakes the pixels the renderer would", () => {
    // Compared as buffers: toEqual walks a megabyte of pixels one by one, 5 s on a busy machine.
    expect(Buffer.from(bakeSurface("plaster").diffuse).equals(Buffer.from(surfacePixels("plaster", 512).diffuse))).toBe(true);
    expect(surfaceSize("brick")).toBe(512);
    expect(Buffer.from(bakeSurface("brick").normal).equals(Buffer.from(architecturePixels("brick", 512).normal))).toBe(true);
  });
  it("bakes weapon surfaces with gloss in the normal map's alpha", () => {
    const set = bakeSurface(weaponBake("brass", 64));
    const page = weaponSurfaceMaps("brass", 64);
    expect(Buffer.from(set.diffuse).equals(Buffer.from(page.diffuse))).toBe(true);
    expect(Buffer.from(set.normal).equals(Buffer.from(page.normal))).toBe(true);
    expect(set.normal.length).toBe(64 * 64 * 4);
    expect(new Set(set.normal.filter((_, i) => i % 4 === 3)).size).toBeGreaterThan(8);
    expect(weaponSurfaceSizes("high").walnut).toBe(1024);
    expect(weaponSurfaceSizes("low").walnut).toBeLessThan(1024);
  });
  it("leaves the fort's stone to Fort Vaux", () => {
    expect(battlefieldSurfaces(false)).not.toContain("fort-stone");
    expect(battlefieldSurfaces(true)).toContain("fort-concrete");
    expect(battlefieldSurfaces(true)).not.toContain("mud");
  });
  it("without a worker, asks the page to bake and never waits", () => {
    const baker = new SurfaceBaker(false);
    baker.want(["wood"]);
    expect(baker.ready(["wood"])).toBeUndefined();
    expect(baker.take("wood")).toBeUndefined();
  });
});
