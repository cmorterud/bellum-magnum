import { expect, test } from "vitest";
import * as pc from "playcanvas";
import { installSkipUnseenLight, skipSharpSkyChunk, skipShadedLightChunk } from "./skip-unseen-light";

const engine = (pc as unknown as { shaderChunks: Record<string, string> }).shaderChunks;

test("a face turned from the sun is done before the shadow map is read", () => {
  const chunk = skipShadedLightChunk(engine.lightFunctionLightPS)!;
  const facing = chunk.indexOf("getLightDiffuse(litArgs_worldNormal, vec3(0.0)"),
    done = chunk.indexOf("if (dAtten <= 0.0) return;"),
    shadow = chunk.indexOf("float shadow = getShadow{i}");
  expect(facing).toBeGreaterThan(0);
  expect(done).toBeGreaterThan(facing);
  expect(shadow).toBeGreaterThan(done);
});

test("the sharp sky is read only where it counts", () => {
  const chunk = skipSharpSkyChunk(engine.reflectionEnvHQPS)!;
  expect(chunk).toMatch(/if \(level < 1\.0\) sharp = \{reflectionCubemapDecode\}/);
  // It is still worth nothing from level 1 on, or the change would be seen.
  expect(chunk).toContain("mix(sharp, mix(roughA, roughB, flevel), min(level, 1.0))");
});

test("both go into the device's chunks, and an engine of another shape is left alone", () => {
  const device = new pc.NullGraphicsDevice(),
    chunks = pc.ShaderChunks.get(device, pc.SHADERLANGUAGE_GLSL);
  for (const name of ["lightFunctionLightPS", "reflectionEnvHQPS"]) chunks.set(name, engine[name]);
  expect(installSkipUnseenLight(device)).toBe(2);
  expect(skipShadedLightChunk("void evaluateLight0() {}")).toBeUndefined();
  expect(skipSharpSkyChunk("vec3 calcReflection() {}")).toBeUndefined();
});
