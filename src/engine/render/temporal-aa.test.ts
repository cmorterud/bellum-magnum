import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import * as pc from "playcanvas";
import { temporalAa, temporalAaSource } from "./temporal-aa";

const engine = () => readFileSync(join(dirname(createRequire(import.meta.url).resolve("playcanvas")), "playcanvas.mjs"), "utf8");

// The resolve swaps in for the engine's and reads what its pass sets each
// frame. An engine update that renamed a uniform would leave it reading zero.
it("reads the uniforms and chunks the engine's TAA pass provides", () => {
  const source = engine(),
    start = source.indexOf("var taaResolve_default = `"),
    shader = source.slice(start, source.indexOf("`;", start));
  expect(start).toBeGreaterThan(0);
  for (const name of [
    "sourceTexture",
    "historyTexture",
    "matrix_viewProjectionPrevious",
    "matrix_viewProjectionInverse",
    "jitters",
    "textureSize",
    "sampleCatmullRomPS",
    "screenDepthPS",
    "getLinearScreenDepth",
    "SampleTextureCatmullRom",
  ]) {
    expect(shader, name).toContain(name);
    expect(temporalAaSource(), name).toContain(name);
  }
  const proto = pc as unknown as Record<string, Record<string, unknown>>;
  expect(typeof proto.ShaderUtils.createShader).toBe("function");
  expect(typeof pc.RenderPassTAA.prototype.before).toBe("function");
});

it("keeps the view model screen-steady and sharpens turning over holding still", () => {
  const source = temporalAaSource();
  expect(source).toContain(`nearest < ${temporalAa.viewModelDepth.toFixed(4)}`);
  // The rim of a sight goes with the sight, not with the ground a turn sweeps past behind it.
  expect(source).toContain("reproject(uv0, delinearizeDepth(nearest))");
  expect(temporalAa.viewModelDepth).toBeGreaterThan(1);
  expect(temporalAa.viewModelDepth).toBeLessThan(1.5);
  expect(temporalAa.movingBlend).toBeGreaterThan(temporalAa.stillBlend);
  // A fresh start shows the current frame alone.
  expect(source).toContain("taaFresh > 0.5");
});
