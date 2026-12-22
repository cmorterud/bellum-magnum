import * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// Screen-space ambient occlusion works from the depth of neighbouring pixels.
// Past a few dozen metres a pixel spans more than the occlusion radius
// (1.4 m), so the neighbours are a fence post, the ground 50 m behind it and
// the sky: the "occlusion" there is noise. It speckled and haloed every far
// post, wire picket, ruin and soldier, and crawled as the view moved: much of
// the grain on distant detail. Real contact shadow at that range is smaller
// than a pixel anyway.
//
// So the occlusion fades out with distance. Up close (trench walls, soldiers,
// dugouts) it is untouched; the shader gains one smoothstep.
export const ssaoFade = { start: 30, end: 60 };

const target = "ao = pow(ao, uPower);";

// The engine's occlusion shader with the distance fade, or undefined when the
// engine's source no longer has the line it hooks onto.
export function fadedSsaoSource(source: string, fade = ssaoFade) {
  if (!source.includes(target) || !source.includes("highp vec3 origin")) return undefined;
  return source.replace(
    target,
    `${target}\n\t\tao = mix(ao, 1.0, smoothstep(${fade.start.toFixed(1)}, ${fade.end.toFixed(1)}, abs(origin.z)));`,
  );
}

// The same for WebGPU, whose rows run downwards. The surface's direction is
// taken from the pixel beside and the pixel above; the engine's version takes
// the one below, so a wall just over a nearer box read the box and went dark.
// A half-size pixel also sits between two depth rows: the quarter texel takes
// the upper one, as WebGL does (gpu-api.ts).
export function fadedSsaoWGSL(source: string, fade = ssaoFade) {
  const edits = [
    [
      "let uv: vec2f = snapToDepthTexelCenter(input.uv0);",
      "let uv: vec2f = snapToDepthTexelCenter(input.uv0 - vec2f(0.0, 0.25 / f32(textureDimensions(uSceneDepthMap, 0).y)));",
    ],
    [
      "snapToDepthTexelCenter(uv + vec2f(0.0, uniform.uInvResolution.y))",
      "snapToDepthTexelCenter(uv - vec2f(0.0, uniform.uInvResolution.y))",
    ],
    ["let dpdy: vec3f = py - position;", "let dpdy: vec3f = position - py;"],
    [
      "ao = pow(ao, uniform.uPower);",
      `ao = pow(ao, uniform.uPower);\n\t\tao = mix(ao, 1.0, smoothstep(${fade.start.toFixed(1)}, ${fade.end.toFixed(1)}, abs(origin.z)));`,
    ],
  ];
  if (!source.includes("let origin: vec3f") || edits.some(([line]) => !source.includes(line))) return undefined;
  return edits.reduce((code, [line, ours]) => code.replace(line, ours), source);
}

type Utils = {
  addScreenDepthChunkDefines(params: unknown, defines: Map<string, string>): string;
  createShader(device: pc.GraphicsDevice, options: object): pc.Shader;
};

// Swaps the occlusion pass's shader for the faded one. Returns
// whether it did; anything unexpected leaves the engine's shader in place.
export function fadeSsaoPass(pass: { shader: pc.Shader } | null | undefined, device: pc.GraphicsDevice, camera: pc.CameraComponent) {
  const chunks = deviceChunks(device),
    utils = (pc as unknown as { ShaderUtils?: Utils }).ShaderUtils;
  if (!pass || !chunks || !utils) return false;
  const source = chunks.map.get("ssaoPS"),
    faded = source && (chunks.language === "wgsl" ? fadedSsaoWGSL(source) : fadedSsaoSource(source));
  if (!faded) return false;
  chunks.map.set("ssaoFadedPS", faded);
  const defines = new Map<string, string>();
  const depthKey = utils.addScreenDepthChunkDefines(camera.shaderParams, defines);
  pass.shader = utils.createShader(device, {
    uniqueName: `SsaoFadedShader${depthKey}`,
    attributes: { aPosition: pc.SEMANTIC_POSITION },
    vertexChunk: "quadVS",
    fragmentChunk: "ssaoFadedPS",
    fragmentDefines: defines,
  });
  return true;
}
