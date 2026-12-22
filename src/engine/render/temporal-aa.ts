import * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// Temporal anti-aliasing on Medium and High, in place of 2x multisampling
// (`?taa=0` turns it off).
//
// Multisampling smooths only triangle edges, and on Cody's M3 the 2x samples
// cost about 6 ms of a 20 ms GPU frame on Spring Offensive (2026-12-18 A/B:
// msaa=1 took the GPU frame from 20.2 to 14.5 ms). TAA nudges the camera by a
// sub-pixel each frame and blends each pixel with where it was last frame, so
// it also calms what multisampling never touched: barbed wire, grass blades,
// fence pickets and specular glints that crawl as the view moves. Its own
// cost is one full-screen pass reading the scene, its depth and a history.
//
// PlayCanvas ships a TAA pass (CameraFrame.taa); this swaps its resolve
// shader for one tuned to a shooter:
// - Variance clipping in YCoCg (the history is pulled toward the mean of the
//   pixel's 3x3 neighbourhood, not boxed by its min/max), which leaves much
//   less of a smear behind running soldiers. The engine reprojects with the
//   camera only (no per-object motion), so this is what stops the ghosting.
// - The first-person rifle and hands ride with the camera, so reprojecting
//   them as if they stood in the world would smear them on every turn. Pixels
//   nearer than `viewModelDepth` take their history from the same screen spot.
// - More of the current frame the faster a pixel moves on screen: turning
//   stays sharp, holding still converges to the smoothest edges.
// - Luma-weighted blend so a muzzle flash or shell burst (HDR, many times
//   brighter than the scene) cannot leave a bright trail or flicker.
// - A fresh start (no history) on the frame after dynamic resolution resizes
//   the target, whose history textures then hold nothing.
//
// On by default since the M3 profile of 2026-12-20 (mirrored A/B on Spring,
// Verdun, Night Raid): FPS and frame p95 the same or better than 2x MSAA, every
// GPU pass cheaper. `?taa=0` turns it off; `npm run profile -- --ab "taa=0"`
// compares.

export const temporalAa = {
  // Linear view depth (m) under which a pixel belongs to the first-person
  // view model: the rifle's muzzle sits about 0.75 m out, a fixed bayonet
  // under 1.1 m, and nothing of the world is drawn nearer than the eye's
  // collision radius lets it get except a wall pressed against.
  viewModelDepth: 1.15,
  // Share of the current frame when the pixel is still, and when it moves
  // `fastPixels` or more on screen since the last frame.
  stillBlend: 0.09,
  movingBlend: 0.22,
  fastPixels: 24,
  // Neighbourhood standard deviations the history may sit from the mean.
  clipSigma: 1.25,
  // Extra contrast-adaptive sharpening on top of the finish's (post-finish.ts)
  // to win back the texture detail the history blend softens.
  extraSharpness: 0.2,
  // Camera jitter in pixels (the engine's Halton sequence, ±half this).
  jitter: 1,
};

export function temporalAaEnabled() {
  return typeof location !== "undefined" && new URLSearchParams(location.search).get("taa") !== "0";
}

const f = (n: number) => n.toFixed(4);

// The resolve shader (GLSL, WebGL2). The uniforms are the ones the engine's
// RenderPassTAA sets each frame, plus taaFresh.
export function temporalAaSource(t = temporalAa) {
  return `
#include "sampleCatmullRomPS"
#include "screenDepthPS"
uniform sampler2D sourceTexture;
uniform sampler2D historyTexture;
uniform mat4 matrix_viewProjectionPrevious;
uniform mat4 matrix_viewProjectionInverse;
uniform vec4 jitters;
uniform vec2 textureSize;
uniform float taaFresh;
varying vec2 uv0;

vec2 reproject(vec2 uv, float depth) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  ndc.xy -= jitters.xy;
  vec4 world = matrix_viewProjectionInverse * ndc;
  world /= world.w;
  vec4 previous = matrix_viewProjectionPrevious * world;
  return (previous.xy / previous.w) * 0.5 + 0.5;
}

vec3 toYCoCg(vec3 c) {
  return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25)));
}
vec3 fromYCoCg(vec3 c) {
  return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z);
}

// Pulls q toward the box centre until it lies inside the box (clipping keeps
// the hue of the history where clamping per channel would shift it).
vec3 clipToBox(vec3 lo, vec3 hi, vec3 q) {
  vec3 centre = 0.5 * (hi + lo);
  vec3 extent = 0.5 * (hi - lo) + 1e-5;
  vec3 offset = q - centre;
  vec3 units = abs(offset / extent);
  float far = max(units.x, max(units.y, units.z));
  return far > 1.0 ? centre + offset / far : q;
}

void main() {
  vec4 source = texture2D(sourceTexture, uv0);
  vec3 current = toYCoCg(source.rgb);
  vec3 m1 = vec3(0.0);
  vec3 m2 = vec3(0.0);
  for (float x = -1.0; x <= 1.0; ++x) {
    for (float y = -1.0; y <= 1.0; ++y) {
      vec3 s = toYCoCg(texture2D(sourceTexture, uv0 + vec2(x, y) / textureSize).rgb);
      m1 += s;
      m2 += s * s;
    }
  }
  vec3 mean = m1 / 9.0;
  vec3 sigma = sqrt(max(m2 / 9.0 - mean * mean, vec3(0.0)));

  float linearDepth = getLinearScreenDepth(uv0);
  bool viewModel = linearDepth < ${f(t.viewModelDepth)};
  vec2 historyUv = viewModel ? uv0 : reproject(uv0, delinearizeDepth(linearDepth));
  bool outside = historyUv.x < 0.0 || historyUv.x > 1.0 || historyUv.y < 0.0 || historyUv.y > 1.0;
  if (outside || taaFresh > 0.5) {
    gl_FragColor = source;
    return;
  }

  vec3 history = toYCoCg(max(SampleTextureCatmullRom(TEXTURE_PASS(historyTexture), historyUv, textureSize).rgb, vec3(0.0)));
  history = clipToBox(mean - ${f(t.clipSigma)} * sigma, mean + ${f(t.clipSigma)} * sigma, history);

  float pixels = length((uv0 - historyUv) * textureSize);
  float blend = mix(${f(t.stillBlend)}, ${f(t.movingBlend)}, clamp(pixels / ${f(t.fastPixels)}, 0.0, 1.0));
  float wCurrent = blend / (1.0 + current.x);
  float wHistory = (1.0 - blend) / (1.0 + history.x);
  vec3 resolved = (current * wCurrent + history * wHistory) / (wCurrent + wHistory);
  gl_FragColor = vec4(max(fromYCoCg(resolved), vec3(0.0)), source.a);
}
`;
}

// The same resolve for WebGPU, whose images start at the top row and whose
// clip space runs 0 to 1 in depth.
export function temporalAaWGSL(t = temporalAa) {
  return `
#include "sampleCatmullRomPS"
#include "screenDepthPS"
var sourceTexture: texture_2d<f32>;
var sourceTextureSampler: sampler;
var historyTexture: texture_2d<f32>;
var historyTextureSampler: sampler;
uniform matrix_viewProjectionPrevious: mat4x4f;
uniform matrix_viewProjectionInverse: mat4x4f;
uniform jitters: vec4f;
uniform textureSize: vec2f;
uniform taaFresh: f32;
varying uv0: vec2f;

fn reproject(uv: vec2f, depth: f32) -> vec2f {
  let ndc = vec4f(vec2f(uv.x, 1.0 - uv.y) * 2.0 - 1.0 - uniform.jitters.xy, depth, 1.0);
  var world = uniform.matrix_viewProjectionInverse * ndc;
  world /= world.w;
  let previous = uniform.matrix_viewProjectionPrevious * world;
  let at = (previous.xy / previous.w) * 0.5 + 0.5;
  return vec2f(at.x, 1.0 - at.y);
}
fn toYCoCg(c: vec3f) -> vec3f {
  return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25)));
}
fn fromYCoCg(c: vec3f) -> vec3f {
  return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z);
}
fn clipToBox(lo: vec3f, hi: vec3f, q: vec3f) -> vec3f {
  let centre = 0.5 * (hi + lo);
  let extent = 0.5 * (hi - lo) + 1e-5;
  let offset = q - centre;
  let units = abs(offset / extent);
  let furthest = max(units.x, max(units.y, units.z));
  return select(q, centre + offset / furthest, furthest > 1.0);
}

@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let source = textureSampleLevel(sourceTexture, sourceTextureSampler, uv0, 0.0);
  let current = toYCoCg(source.rgb);
  var m1 = vec3f(0.0);
  var m2 = vec3f(0.0);
  for (var x = -1; x <= 1; x++) {
    for (var y = -1; y <= 1; y++) {
      let s = toYCoCg(textureSampleLevel(sourceTexture, sourceTextureSampler, uv0 + vec2f(f32(x), f32(y)) / uniform.textureSize, 0.0).rgb);
      m1 += s;
      m2 += s * s;
    }
  }
  let mean = m1 / 9.0;
  let sigma = sqrt(max(m2 / 9.0 - mean * mean, vec3f(0.0)));

  let linearDepth = getLinearScreenDepth(uv0);
  let viewModel = linearDepth < ${f(t.viewModelDepth)};
  var historyUv = uv0;
  if (!viewModel) { historyUv = reproject(uv0, delinearizeDepth(linearDepth)); }
  let outside = historyUv.x < 0.0 || historyUv.x > 1.0 || historyUv.y < 0.0 || historyUv.y > 1.0;
  if (outside || uniform.taaFresh > 0.5) {
    output.color = source;
    return output;
  }

  var history = toYCoCg(max(SampleTextureCatmullRom(historyTexture, historyTextureSampler, historyUv, uniform.textureSize).rgb, vec3f(0.0)));
  history = clipToBox(mean - ${f(t.clipSigma)} * sigma, mean + ${f(t.clipSigma)} * sigma, history);

  let pixels = length((uv0 - historyUv) * uniform.textureSize);
  let blend = mix(${f(t.stillBlend)}, ${f(t.movingBlend)}, clamp(pixels / ${f(t.fastPixels)}, 0.0, 1.0));
  let wCurrent = blend / (1.0 + current.x);
  let wHistory = (1.0 - blend) / (1.0 + history.x);
  let resolved = (current * wCurrent + history * wHistory) / (wCurrent + wHistory);
  output.color = vec4f(max(fromYCoCg(resolved), vec3f(0.0)), source.a);
  return output;
}
`;
}

type Utils = {
  addScreenDepthChunkDefines(params: unknown, defines: Map<string, string>): string;
  createShader(device: pc.GraphicsDevice, options: object): pc.Shader;
};
type TaaPass = { shader: pc.Shader; sourceTexture: pc.Texture; before(): void };

// Swaps the engine TAA pass's resolve shader for temporalAaSource and adds
// the fresh start after a resize. Returns whether it did;
// anything unexpected leaves the engine's own resolve in place.
export function tuneTaaPass(pass: TaaPass | null | undefined, device: pc.GraphicsDevice, camera: pc.CameraComponent) {
  const chunks = deviceChunks(device),
    utils = (pc as unknown as { ShaderUtils?: Utils }).ShaderUtils;
  if (!pass || !chunks || !utils || typeof pass.before !== "function") return false;
  const { map, language } = chunks;
  if (!map.get("sampleCatmullRomPS") || !map.get("screenDepthPS")) return false;
  map.set("bmTaaResolvePS", language === "wgsl" ? temporalAaWGSL() : temporalAaSource());
  const defines = new Map<string, string>();
  const depthKey = utils.addScreenDepthChunkDefines(camera.shaderParams, defines);
  pass.shader = utils.createShader(device, {
    uniqueName: `BmTaaResolveShader${depthKey}`,
    attributes: { aPosition: pc.SEMANTIC_POSITION },
    vertexChunk: "quadVS",
    fragmentChunk: "bmTaaResolvePS",
    fragmentDefines: defines,
  });
  const fresh = device.scope.resolve("taaFresh"),
    engineBefore = pass.before.bind(pass);
  let width = 0,
    height = 0;
  pass.before = () => {
    engineBefore();
    const { width: w, height: h } = pass.sourceTexture;
    fresh.setValue(w !== width || h !== height ? 1 : 0);
    width = w;
    height = h;
  };
  return true;
}
