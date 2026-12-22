import { describe, expect, it } from "vitest";
import { propDetailDiffusePS, propDetailFade, propDetailPixels } from "./prop-detail";

describe("prop detail", () => {
  const data = propDetailPixels(128);
  it("averages to the painted colour, so the fade never shifts it", () => {
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
      sum += ((0.76 + r * 0.48) * (1 - g * 0.22) * (1 - b * 0.25 * 0.67)) / 0.945;
    }
    expect(sum / (data.length / 4)).toBeCloseTo(1, 1);
  });
  it("fades in near the eye and keeps vertex colours", () => {
    expect(propDetailFade[0]).toBeLessThan(propDetailFade[1]);
    expect(propDetailDiffusePS.glsl).toMatch(/vVertexColor\.\{STD_DIFFUSE_VERTEX_CHANNEL\}/);
    expect(propDetailDiffusePS.glsl).toMatch(/uniform vec3 prop_eye;/);
  });
});
