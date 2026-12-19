import { describe, expect, it } from "vitest";
import { architecturePixels } from "./architecture-surfaces";
import { surfacePixels } from "./battlefield-look";
import { bakeSurface, battlefieldSurfaces, SurfaceBaker, surfaceSize } from "./surface-bake";

describe("surface bake", () => {
  it("bakes the pixels the renderer would", () => {
    expect(bakeSurface("plaster").diffuse).toEqual(surfacePixels("plaster", 512).diffuse);
    expect(surfaceSize("brick")).toBe(512);
    expect(Buffer.from(bakeSurface("brick").normal).equals(Buffer.from(architecturePixels("brick", 512).normal))).toBe(true);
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
