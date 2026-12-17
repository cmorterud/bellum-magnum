import { describe, expect, it } from "vitest";
import { finishShader, postFinishFor } from "./post-finish";

describe("post finish", () => {
  it("keeps bloom above sunlit surfaces and adds more glow and grain at night", () => {
    const day = postFinishFor(false),
      night = postFinishFor(true);
    expect(day.bloomThreshold).toBeGreaterThanOrEqual(0.8);
    expect(night.bloomThreshold).toBeLessThan(day.bloomThreshold);
    expect(night.grain).toBeGreaterThan(day.grain);
    expect(day.sharpness).toBeGreaterThan(0);
    expect(day.dither).toBe(true);
  });

  it("turns everything off with ?finish=0", () => {
    expect(postFinishFor(false, false)).toEqual({ bloom: 0, bloomThreshold: 0, sharpness: 0, grain: 0, dither: false });
    expect(finishShader(postFinishFor(true, false))).toEqual({ declarations: "", end: "" });
  });

  it("adds grain and dither in display space and decodes back to linear", () => {
    const shader = finishShader(postFinishFor(false));
    expect(shader.declarations).toContain("uniform float uFinishTime;");
    expect(shader.end).toContain("pow(max(result, vec3(0.0)), vec3(1.0 / 2.2))");
    expect(shader.end).toContain("/ 255.0");
    expect(shader.end).toContain("result = pow(max(finishG, vec3(0.0)), vec3(2.2));");
    expect(finishShader({ grain: 0, dither: true }).end).not.toContain("uFinishTime");
  });
});
