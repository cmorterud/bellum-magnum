import { describe, expect, it } from "vitest";
import { modelSurfaceAtlas, modelSurfaces, modelUV } from "./model-surfaces";
import { modelWear, modelWearDiffusePS } from "./model-wear";

const small = { width: 256, height: 128 };
// Mean grime (1 - alpha) over a band of one tile, v0..v1 from the part's bottom.
function grime(atlas: Uint8Array, tile: number, v0: number, v1: number) {
  const T = small.width / 4;
  let sum = 0,
    n = 0;
  for (let y = Math.floor(v0 * T); y < Math.floor(v1 * T); y++)
    for (let x = 0; x < T; x++) {
      const at = ((Math.floor(tile / 4) * T + y) * small.width + (tile % 4) * T + x) * 4;
      sum += 1 - atlas[at + 3] / 255;
      n++;
    }
  return sum / n;
}

describe("soldier wear", () => {
  it("soils hems and cuffs, not the middle of a part, and never flat colour", () => {
    const atlas = modelSurfaceAtlas(small).diffuse,
      cloth = modelSurfaces.indexOf("cloth"),
      solid = modelSurfaces.indexOf("solid");
    expect(grime(atlas, cloth, 0, 0.12)).toBeGreaterThan(grime(atlas, cloth, 0.45, 0.6) + 0.15);
    expect(grime(atlas, solid, 0, 1)).toBe(0);
    expect(modelUV(0.5, 0.5, "cloth")[0]).toBeLessThan(0.25);
  });
  it("takes each map's own earth: chalk dust at the Kaiserschlacht, wet clay at Ypres", () => {
    const chalk = modelWear({ id: "spring-offensive" }),
      clay = modelWear({ id: "trenches" }),
      indoors = modelWear({ id: "zeppelin" });
    expect(chalk.soil[0]).toBeGreaterThan(clay.soil[0]);
    expect(chalk.dustAmount).toBeGreaterThan(clay.dustAmount);
    expect(indoors.soilAmount).toBeLessThan(clay.soilAmount);
    for (const w of [chalk, clay, indoors])
      for (const c of [...w.soil, ...w.dust]) expect(c).toBeGreaterThanOrEqual(0), expect(c).toBeLessThanOrEqual(1);
  });
  it("keeps the engine's diffuse hooks the chunk replaces", () => {
    for (const hook of ["{STD_DIFFUSE_TEXTURE_DECODE}", "{STD_DIFFUSE_TEXTURE_NAME}", "STD_DIFFUSE_VERTEX", "void getAlbedo()"])
      expect(modelWearDiffusePS.glsl).toContain(hook);
  });
});
