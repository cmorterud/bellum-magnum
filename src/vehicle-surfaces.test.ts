import { describe, expect, it } from "vitest";
import { modelWearDiffusePS } from "./model-wear";
import { vehiclePlatePixels, vehiclePlateTile, vehicleUv1, vehicleWearChunk } from "./vehicle-surfaces";

describe("vehicle plate", () => {
  const { detail, normal } = vehiclePlatePixels(128);
  const channel = (c: number) => detail.filter((_, i) => i % 4 === c);
  it("chips, rusts and greases only part of the plate", () => {
    for (const c of [1, 2]) {
      const marked = channel(c).filter((v) => v > 128).length / (128 * 128);
      expect(marked).toBeGreaterThan(0.002);
      expect(marked).toBeLessThan(0.25);
    }
    expect(Math.min(...channel(3))).toBeLessThan(200);
    expect(normal.length).toBe(detail.length);
  });
  it("runs rust down the plate below its spots", () => {
    // More rust somewhere just below a spot than the same distance above it.
    let below = 0,
      above = 0;
    for (let y = 8; y < 120; y++)
      for (let x = 0; x < 128; x++) {
        const at = (y * 128 + x) * 4 + 2;
        if (detail[at] < 150) continue;
        below += detail[at - 6 * 128 * 4];
        above += detail[at + 6 * 128 * 4];
      }
    expect(below).toBeGreaterThan(above);
  });
  it("lays second UVs in metres of plate, v up on side faces", () => {
    const uv = vehicleUv1([1, 2, 0, 1, 3.6, 0], [1, 0, 0, 1, 0, 0]);
    expect(uv[3] - uv[1]).toBeCloseTo(1.6 / vehiclePlateTile);
  });
  it("lays the plate into the model wear chunk before the soil", () => {
    const chunk = vehicleWearChunk(modelWearDiffusePS).glsl;
    expect(chunk).toMatch(/uniform vec2 vehicleWear;/);
    expect(chunk.indexOf("STD_DIFFUSEDETAIL_TEXTURE_NAME")).toBeLessThan(chunk.indexOf("wearSoil * "));
  });
});
