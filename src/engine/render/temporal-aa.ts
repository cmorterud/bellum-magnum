import * as pc from "playcanvas";
import { comicEdgeGLSL, comicLook } from "./comic-look";
import { printEdgeGLSL } from "./print-look";
import { sceneGlowGLSL, sceneGlowOf } from "./scene-glow";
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
// - Fire, bullets above all, shows whole in the frame it is drawn in.
// - Luma-weighted blend so what is left of a muzzle flash or shell burst (HDR, many times
//   brighter than the scene) cannot leave a bright trail or flicker.
// - The alpha channel carries the keylines of a printed scene (print-look.ts),
//   found from the same jittered depth and settled the same way. Where no edge
//   is near, what a passing soldier left behind fades within a few frames.
// - The light of bursts is laid on here too (scene-glow.ts).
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
  // Keylines: farther than this in a frame is a cut or a flick, and starts them
  // afresh; off an edge, this share of what a passing shape left goes each frame.
  jumpPixels: 48,
  edgeFade: 0.8,
  // Fire is taken at once from the first of these to the second (how far red
  // stands over blue in the scene's own light, which no lit surface reaches).
  // A bullet is in one place for one frame: blended like the rest, it was a
  // few hundredths of itself and nobody saw it. So is what lies right beside
  // it, or a round would lose its dark rim.
  hot: [0.6, 0.95],
  // Neighbourhood standard deviations the history may sit from the mean.
  clipSigma: 1.25,
  // Extra contrast-adaptive sharpening on top of the finish's (post-finish.ts)
  // to win back the texture detail the history blend softens.
  extraSharpness: 0.1,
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
  // The edges come before the uniform named textureSize, which hides the
  // GLSL function they call.
  return `
#include "sampleCatmullRomPS"
#include "screenDepthPS"
${comicLook() ? comicEdgeGLSL : printEdgeGLSL}
${sceneGlowGLSL}
uniform sampler2D sourceTexture;
uniform sampler2D historyTexture;
uniform mat4 matrix_viewProjectionPrevious;
uniform mat4 matrix_viewProjectionInverse;
uniform vec4 jitters;
uniform vec2 textureSize;
uniform float taaFresh;
uniform vec4 bmPrint;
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
  float linearDepth = getLinearScreenDepth(uv0);
  vec3 lit, air;
  bmGlow(uv0, linearDepth, lit, air);
  source.rgb = bmGlowOn(source.rgb, lit, air);
  vec3 current = toYCoCg(source.rgb);
  vec3 m1 = vec3(0.0);
  vec3 m2 = vec3(0.0);
  float hot = 0.0;
  for (float x = -1.0; x <= 1.0; ++x) {
    for (float y = -1.0; y <= 1.0; ++y) {
      vec3 raw = texture2D(sourceTexture, uv0 + vec2(x, y) / textureSize).rgb;
      hot = max(hot, raw.r - raw.b);
      vec3 s = toYCoCg(bmGlowOn(raw, lit, air));
      m1 += s;
      m2 += s * s;
    }
  }
  vec3 mean = m1 / 9.0;
  vec3 sigma = sqrt(max(m2 / 9.0 - mean * mean, vec3(0.0)));

  // An edge belongs to what stands in front: it moves with the nearest thing
  // about it, or a turn takes half of each edge pixel's history from behind.
  float nearest = linearDepth;
  vec2 around = 1.0 / textureSize;
  nearest = min(nearest, getLinearScreenDepth(uv0 + around));
  nearest = min(nearest, getLinearScreenDepth(uv0 - around));
  nearest = min(nearest, getLinearScreenDepth(uv0 + vec2(around.x, -around.y)));
  nearest = min(nearest, getLinearScreenDepth(uv0 + vec2(-around.x, around.y)));
  bool viewModel = nearest < ${f(t.viewModelDepth)};
  vec2 historyUv = viewModel ? uv0 : reproject(uv0, delinearizeDepth(nearest));
  bool outside = historyUv.x < 0.0 || historyUv.x > 1.0 || historyUv.y < 0.0 || historyUv.y > 1.0;
  bool broken = false;
  float edge = bmPrint.x > 0.5 ? bmPrintEdge(uv0, broken) : 0.0;
  if (outside || taaFresh > 0.5) {
    gl_FragColor = vec4(source.rgb, edge);
    return;
  }

  vec4 before = SampleTextureCatmullRom(TEXTURE_PASS(historyTexture), historyUv, textureSize);
  vec3 history = toYCoCg(max(before.rgb, vec3(0.0)));
  history = clipToBox(mean - ${f(t.clipSigma)} * sigma, mean + ${f(t.clipSigma)} * sigma, history);

  float pixels = length((uv0 - historyUv) * textureSize);
  float blend = mix(${f(t.stillBlend)}, ${f(t.movingBlend)}, clamp(pixels / ${f(t.fastPixels)}, 0.0, 1.0));
  // What was there before a burst is too dark now: kept, it left dark specks in the grass.
  float fresh = max(blend, bmGlowRise * clamp(lit.r * 8.0, 0.0, 1.0));
  fresh = max(fresh, smoothstep(${f(t.hot[0])}, ${f(t.hot[1])}, hot));
  float wCurrent = fresh / (1.0 + current.x);
  float wHistory = (1.0 - fresh) / (1.0 + history.x);
  vec3 resolved = (current * wCurrent + history * wHistory) / (wCurrent + wHistory);
  // No clipping box holds the edges, so what they were must go at once where
  // nothing is broken now, and wherever the view has jumped.
  float renew = pixels > ${f(t.jumpPixels)} ? 1.0 : broken ? blend : ${f(t.edgeFade)};
  gl_FragColor = vec4(max(fromYCoCg(resolved), vec3(0.0)), clamp(mix(before.a, edge, renew), -1.0, 1.0));
}
`;
}

type Utils = {
  addScreenDepthChunkDefines(params: unknown, defines: Map<string, string>): string;
  createShader(device: pc.GraphicsDevice, options: object): pc.Shader;
};
export type TaaPass = {
  shader: pc.Shader;
  sourceTexture: pc.Texture;
  historyTexture: pc.Texture;
  historyTextures: pc.Texture[];
  historyRenderTargets: pc.RenderTarget[];
  init(target: pc.RenderTarget, options: { resizeSource: pc.Texture }): void;
  before(): void;
};

// The engine keeps the history in the scene's own format, which has no alpha.
function keepAlpha(pass: TaaPass, device: pc.GraphicsDevice) {
  pass.historyTextures.forEach((old, i) => {
    pass.historyRenderTargets[i].destroy();
    old.destroy();
    const colorBuffer = (pass.historyTextures[i] = new pc.Texture(device, {
      name: `TAA history with edges ${i}`,
      width: 4,
      height: 4,
      format: pc.PIXELFORMAT_RGBA16F,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    }));
    pass.historyRenderTargets[i] = new pc.RenderTarget({ colorBuffer, depth: false });
  });
  pass.historyTexture = pass.historyTextures[0];
  pass.init(pass.historyRenderTargets[0], { resizeSource: pass.sourceTexture });
}

// Swaps the engine TAA pass's resolve shader for temporalAaSource and adds
// the fresh start after a resize. Returns whether it did;
// anything unexpected leaves the engine's own resolve in place.
export function tuneTaaPass(pass: TaaPass | null | undefined, device: pc.GraphicsDevice, camera: pc.CameraComponent) {
  const chunks = deviceChunks(device),
    utils = (pc as unknown as { ShaderUtils?: Utils }).ShaderUtils;
  if (!pass || !chunks || !utils || typeof pass.before !== "function") return false;
  if (!chunks.get("sampleCatmullRomPS") || !chunks.get("screenDepthPS")) return false;
  chunks.set("bmTaaResolvePS", temporalAaSource());
  const defines = new Map<string, string>();
  const depthKey = utils.addScreenDepthChunkDefines(camera.shaderParams, defines);
  pass.shader = utils.createShader(device, {
    uniqueName: `BmTaaResolveShader${depthKey}`,
    attributes: { aPosition: pc.SEMANTIC_POSITION },
    vertexChunk: "quadVS",
    fragmentChunk: "bmTaaResolvePS",
    fragmentDefines: defines,
  });
  if (pass.historyTextures.length) keepAlpha(pass, device);
  const fresh = device.scope.resolve("taaFresh"),
    engineBefore = pass.before.bind(pass);
  let width = 0,
    height = 0;
  pass.before = () => {
    engineBefore();
    sceneGlowOf(device).aim(camera.camera as unknown as { viewMatrix: pc.Mat4; projectionMatrix: pc.Mat4 });
    const { width: w, height: h } = pass.sourceTexture;
    fresh.setValue(w !== width || h !== height ? 1 : 0);
    width = w;
    height = h;
  };
  return true;
}
