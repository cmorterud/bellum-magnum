import { test, expect } from "vitest";
import * as pc from "playcanvas";
import { installNearShadowFilter, nearShadowFilterChunk, setNearShadowFilter } from "./shadow-filter";

test("the engine's PCF5 chunk gets a depth switch to PCF3 past the near distance", () => {
  const device = new pc.NullGraphicsDevice();
  const chunks = pc.ShaderChunks.get(device, pc.SHADERLANGUAGE_GLSL);
  // An application fills the device's chunks from the engine's defaults.
  const engine = (pc as unknown as { shaderChunks: Record<string, string> }).shaderChunks.shadowPCF5PS;
  chunks.set("shadowPCF5PS", engine);
  expect(engine).toContain("_getShadowPCF5x5");
  const chunk = nearShadowFilterChunk(engine, { near: 14, seam: 4 })!;
  expect(chunk).toBeDefined();
  expect(chunk).toContain("_bmShadowPCF3x3");
  expect(chunk).toMatch(/bmDepth > bmShadowNear \+ bmDither \* 4\.0\) return _bmShadowPCF3x3/);
  // Spot lights keep the full filter.
  expect(chunk).toMatch(/getShadowSpotPCF5x5[^}]*_getShadowPCF5x5/);
  expect(installNearShadowFilter(device)).toBe(true);
  expect(chunks.get("shadowPCF5PS")).toBe(chunk);
  const near = device.scope.resolve("bmShadowNear");
  expect(near.value).toBe(14);
  setNearShadowFilter(device, false);
  expect(near.value).toBeLessThan(-4);
});

test("an engine chunk of another shape is left alone", () => {
  expect(nearShadowFilterChunk("float getShadowPCF5x5() { return 1.0; }")).toBeUndefined();
});
