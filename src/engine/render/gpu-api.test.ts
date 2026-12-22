import * as pc from "playcanvas";
import { expect, test } from "vitest";
import ssaoWGSL from "../../../node_modules/playcanvas/build/playcanvas/src/scene/shader-lib/wgsl/chunks/render-pass/frag/ssao.js";
import { shaderChunksWGSL } from "../../../node_modules/playcanvas/build/playcanvas/src/scene/shader-lib/wgsl/collections/shader-chunks-wgsl.js";
import { clampedDepthWGSL, fillMissingNormals } from "./gpu-api";
import { fadedSsaoWGSL } from "./ssao-fade";
import { nearShadowFilterWGSL } from "./shadow-filter";

const mesh = () => {
  const device = new pc.NullGraphicsDevice(undefined as unknown as HTMLCanvasElement);
  return new pc.Mesh(device);
};
const normals = (m: pc.Mesh) => {
  const out: number[] = [];
  m.getNormals(out);
  return out;
};

test("a mesh without normals gets zeros, and one that only moves its points keeps its own", () => {
  fillMissingNormals();
  const bare = mesh();
  bare.setPositions([0, 0, 0, 1, 0, 0, 0, 0, 1]);
  bare.update();
  expect(normals(bare)).toEqual(new Array(9).fill(0));
  // More points than its buffer holds: made again, zeros again.
  bare.setPositions(new Array(18).fill(1));
  bare.update();
  expect(normals(bare)).toEqual(new Array(18).fill(0));

  const up = [0, 1, 0, 0, 1, 0, 0, 1, 0],
    pool = mesh();
  pool.setPositions([0, 0, 0, 1, 0, 0, 0, 0, 1]);
  pool.setNormals(up);
  pool.update();
  pool.setPositions([0, 1, 0, 1, 1, 0, 0, 1, 1]);
  pool.update();
  expect(normals(pool)).toEqual(up);
});

test("the engine's WebGPU depth read still has the line the edge clamp hooks onto", () => {
  expect(clampedDepthWGSL(shaderChunksWGSL.screenDepthPS)).toContain("clamp(vec2i(uv * vec2f(textureSize)");
});

test("the engine's WebGPU occlusion and shadow shaders still have the lines ours hook onto", () => {
  expect(fadedSsaoWGSL(ssaoWGSL)).toContain("smoothstep(30.0, 60.0, abs(origin.z))");
  expect(nearShadowFilterWGSL(shaderChunksWGSL.shadowPCF5PS)).toContain("_bmShadowPCF3x3(shadowMap, shadowMapSampler");
});
