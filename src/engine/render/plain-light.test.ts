import { expect, it } from "vitest";
import * as pc from "playcanvas";
import { oneReadSky, screenColour } from "./plain-light";
import { toneMapChunk } from "./tone-curve";
import { skipSharpSkyChunk } from "./skip-unseen-light";

const engine = (pc as unknown as { shaderChunks: Record<string, string> }).shaderChunks;

it("reads the sky once, in the engine's own function and the one that skips the sharp sky", () => {
  for (const chunk of [engine.reflectionEnvPS, engine.reflectionEnvHQPS, skipSharpSkyChunk(engine.reflectionEnvHQPS)!]) {
    const plain = oneReadSky(chunk)!;
    expect(plain.match(/texture2D\(|textureCube\(/g)).toHaveLength(1);
    expect(plain).toContain("void addReflection(");
    expect(plain.match(/\{/g)!.length).toBe(plain.match(/\}/g)!.length);
  }
  expect(oneReadSky("void main() {}")).toBeUndefined();
});

it("lays the inks on the finished colour without going back to linear", () => {
  const colour = screenColour(toneMapChunk, engine.gammaPS)!;
  expect(colour.toneMap).not.toContain("vec3(2.2)");
  expect(colour.toneMap.match(/vec3\(1\.0 \/ 2\.2\)/g)).toHaveLength(1);
  expect(colour.toneMap.match(/\{/g)!.length).toBe(colour.toneMap.match(/\}/g)!.length);
  expect(colour.gamma).toContain("if (bmOnScreen) return color;");
  expect(screenColour("", engine.gammaPS)).toBeUndefined();
});
