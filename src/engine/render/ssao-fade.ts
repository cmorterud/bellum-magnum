import * as pc from "playcanvas";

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

type ShaderChunkMap = Map<string, string>;
type Chunks = { get(device: pc.GraphicsDevice, language: string): ShaderChunkMap };
type Utils = {
  addScreenDepthChunkDefines(params: unknown, defines: Map<string, string>): string;
  createShader(device: pc.GraphicsDevice, options: object): pc.Shader;
};

// Swaps the occlusion pass's shader for the faded one (WebGL2 only). Returns
// whether it did; anything unexpected leaves the engine's shader in place.
export function fadeSsaoPass(pass: { shader: pc.Shader } | null | undefined, device: pc.GraphicsDevice, camera: pc.CameraComponent) {
  const chunks = (pc as unknown as { ShaderChunks?: Chunks }).ShaderChunks,
    utils = (pc as unknown as { ShaderUtils?: Utils }).ShaderUtils;
  if (!pass || !chunks || !utils || !device.isWebGL2) return false;
  const glsl = chunks.get(device, pc.SHADERLANGUAGE_GLSL),
    source = glsl.get("ssaoPS"),
    faded = source && fadedSsaoSource(source);
  if (!faded) return false;
  glsl.set("ssaoFadedPS", faded);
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
