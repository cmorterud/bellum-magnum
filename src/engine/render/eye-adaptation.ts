import * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// Eye adaptation (Medium and High). The eye opens up in the dark and is
// dazzled stepping back into daylight: out of a dugout, Fort Vaux's
// galleries or the Zeppelin's hull, the open field burns white for a moment
// and settles; under a roof the gloom slowly lifts.
//
// Every frame a one-pixel pass averages the scene's log luminance over an
// 8x8 grid (EyePass, before tone mapping, so the adaptation never sees
// itself) and moves the exposure on from the last frame's pixel. It all stays
// on the graphics card, and the compose pass reads the exposure from that
// pixel. The page used to read the luminance back: however it was asked for,
// Chrome held the page until everything queued had run, 4 of 15 seconds on
// Night Raid (M3 trace, 2026-12-22). The exposure:
//
// - The target is relative to `base`, a slow memory of how bright this map
//   has looked, not to an absolute key. Each map's look was tuned at exposure
//   1, so a night map stays dark and a midday map stays bright; only a change
//   against what the eye has been seeing moves it.
// - The memory climbs toward brighter scenes in ~15 s and sinks toward
//   darker ones in ~90 s, so a long stay in a dugout eventually reads as
//   "normal" again but a quick duck under cover keeps its contrast.
// - Opening up (darker) takes ~1.4 s, closing down (brighter) ~0.4 s: the
//   dazzle fades fast, the dark lifts slowly, as an eye does.
// - Only partial, and only past a dead zone (looking at the floor or the
//   sky changes nothing): the exposure moves by the ratio's power 0.55 and stays
//   within 0.6..2.1, so a dark corner never turns grey-flat and a flash never
//   blacks the screen. A shell burst or muzzle flash in view barely moves it
//   (each sample's luminance is capped before averaging).
//
// `?adapt=0` keeps the exposure at 1.

export const eyeRules = {
  // Seconds for the exposure to cover ~63% of the way to its target.
  openSeconds: 1.4,
  closeSeconds: 0.4,
  // Seconds for the remembered brightness to follow a brighter / darker scene.
  baseRiseSeconds: 15,
  baseFallSeconds: 90,
  strength: 0.55,
  // Changes within this much (natural log, ~1.65x) of the memory don't move
  // the exposure at all: looking down at the trench floor or up at the sky
  // must not make the picture pump. A dugout is 5-20x darker than the field.
  deadZone: 0.5,
  min: 0.6,
  max: 2.1,
  // Luminance cap per sample, so flashes and the sun disc don't count for much.
  sampleCap: 4,
};

export const eyeAdaptationEnabled = () => typeof location === "undefined" || new URLSearchParams(location.search).get("adapt") !== "0";

// What the eye remembers: the log luminance it is used to, and its exposure.
export type EyeState = { base: number; exposure: number };

const approach = (from: number, to: number, dt: number, seconds: number) => to + (from - to) * Math.exp(-dt / seconds);

// One step of the eye over dt seconds of a scene of log luminance `log`. The
// shader below is this, line for line; this one is for tests.
export function stepEye(state: EyeState | undefined, log: number, dt: number): EyeState {
  if (!state) return { base: log, exposure: 1 };
  const base = approach(state.base, log, dt, log > state.base ? eyeRules.baseRiseSeconds : eyeRules.baseFallSeconds);
  const d = base - log,
    beyond = Math.sign(d) * Math.max(0, Math.abs(d) - eyeRules.deadZone);
  const target = Math.min(eyeRules.max, Math.max(eyeRules.min, Math.exp(beyond * eyeRules.strength)));
  const seconds = target > state.exposure ? eyeRules.openSeconds : eyeRules.closeSeconds;
  return { base, exposure: approach(state.exposure, target, dt, seconds) };
}

const f = (n: number) => n.toFixed(4);

// The pixel: red = base, green = exposure, alpha = 1 once there is a memory.
export const eyeSource = (r = eyeRules) => `
uniform sampler2D sourceTexture;
uniform highp sampler2D bmEyeBefore;
uniform float bmEyeSeconds;
varying vec2 uv0;
float approach(float from, float to, float seconds) { return to + (from - to) * exp(-bmEyeSeconds / seconds); }
void main() {
  float sum = 0.0;
  float weight = 0.0;
  for (float x = 0.0; x < 8.0; ++x) {
    for (float y = 0.0; y < 8.0; ++y) {
      vec2 uv = (vec2(x, y) + 0.5) / 8.0;
      float w = 1.0 - 0.6 * length(uv - 0.5) * 1.4142;
      vec3 c = texture2DLod(sourceTexture, uv, 0.0).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // A broken pixel must not get into the memory, which would keep it.
      if (!(l >= 0.0)) continue;
      sum += log(clamp(l, 1e-5, ${f(r.sampleCap)})) * w;
      weight += w;
    }
  }
  vec4 before = texelFetch(bmEyeBefore, ivec2(0), 0);
  float lum = weight > 0.0 ? sum / weight : before.r;
  if (!(before.a > 0.5)) {
    gl_FragColor = vec4(lum, 1.0, 0.0, weight > 0.0 ? 1.0 : 0.0);
    return;
  }
  float base = approach(before.r, lum, lum > before.r ? ${f(r.baseRiseSeconds)} : ${f(r.baseFallSeconds)});
  float d = base - lum;
  float beyond = sign(d) * max(0.0, abs(d) - ${f(r.deadZone)});
  float target = clamp(exp(beyond * ${f(r.strength)}), ${f(r.min)}, ${f(r.max)});
  float exposure = approach(before.g, target, target > before.g ? ${f(r.openSeconds)} : ${f(r.closeSeconds)});
  gl_FragColor = vec4(base, exposure, 0.0, 1.0);
}
`;

export const eyeSourceWGSL = (r = eyeRules) => `
var sourceTexture: texture_2d<f32>;
var sourceTextureSampler: sampler;
var bmEyeBefore: texture_2d<uff>;
uniform bmEyeSeconds: f32;
varying uv0: vec2f;
fn approach(old: f32, goal: f32, seconds: f32) -> f32 { return goal + (old - goal) * exp(-uniform.bmEyeSeconds / seconds); }
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  var sum = 0.0;
  var weight = 0.0;
  for (var x = 0; x < 8; x++) {
    for (var y = 0; y < 8; y++) {
      let uv = (vec2f(f32(x), f32(y)) + 0.5) / 8.0;
      let w = 1.0 - 0.6 * length(uv - 0.5) * 1.4142;
      let c = textureSampleLevel(sourceTexture, sourceTextureSampler, uv, 0.0).rgb;
      let l = dot(c, vec3f(0.2126, 0.7152, 0.0722));
      if (!(l >= 0.0)) { continue; }
      sum += log(clamp(l, 1e-5, ${f(r.sampleCap)})) * w;
      weight += w;
    }
  }
  let before = textureLoad(bmEyeBefore, vec2i(0), 0);
  var lum = before.r;
  if (weight > 0.0) { lum = sum / weight; }
  if (!(before.a > 0.5)) {
    output.color = vec4f(lum, 1.0, 0.0, select(0.0, 1.0, weight > 0.0));
    return output;
  }
  let base = approach(before.r, lum, select(${f(r.baseFallSeconds)}, ${f(r.baseRiseSeconds)}, lum > before.r));
  let d = base - lum;
  let beyond = sign(d) * max(0.0, abs(d) - ${f(r.deadZone)});
  let goal = clamp(exp(beyond * ${f(r.strength)}), ${f(r.min)}, ${f(r.max)});
  let exposure = approach(before.g, goal, select(${f(r.closeSeconds)}, ${f(r.openSeconds)}, goal > before.g));
  output.color = vec4f(base, exposure, 0.0, 1.0);
  return output;
}
`;

type Utils = { createShader(device: pc.GraphicsDevice, options: object): pc.Shader };

// The compose shader reads the exposure from this pixel (tone-curve.ts).
const publish = (device: pc.GraphicsDevice, texture: pc.Texture) => device.scope.resolve("bmEyeState").setValue(texture);

// An eye that never adapts, for frames without the pass.
const resting = new WeakMap<pc.GraphicsDevice, pc.Texture>();
export function restEye(device: pc.GraphicsDevice) {
  const texture =
    resting.get(device) ??
    new pc.Texture(device, {
      name: "EyeAtRest",
      width: 1,
      height: 1,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: false,
      minFilter: pc.FILTER_NEAREST,
      magFilter: pc.FILTER_NEAREST,
      levels: [new Uint8Array([255, 255, 255, 255])],
    });
  resting.set(device, texture);
  publish(device, texture);
}

// The pass needs a pixel fine enough for a memory that moves over 90 s.
export const eyePassSupported = (device: pc.GraphicsDevice) => (device.isWebGL2 || device.isWebGPU) && !!device.textureFloatRenderable;

// The one-pixel eye, drawn each frame from the HDR scene texture into one of
// two targets while it reads the other.
export class EyePass extends pc.RenderPassShaderQuad {
  // Seconds of play since the last draw; none while paused.
  elapsed = 0;
  private readonly targets: pc.RenderTarget[];
  private readonly source: pc.ScopeId;
  private readonly previous: pc.ScopeId;
  private readonly seconds: pc.ScopeId;
  private index = 0;
  constructor(
    device: pc.GraphicsDevice,
    private sceneTexture: pc.Texture,
  ) {
    super(device);
    const chunks = deviceChunks(device)!,
      utils = (pc as unknown as { ShaderUtils: Utils }).ShaderUtils;
    chunks.map.set("bmEyePS", chunks.language === "wgsl" ? eyeSourceWGSL() : eyeSource());
    this.shader = utils.createShader(device, {
      uniqueName: "BmEyeAdaptation",
      attributes: { aPosition: pc.SEMANTIC_POSITION },
      vertexChunk: "quadVS",
      fragmentChunk: "bmEyePS",
    });
    this.targets = [0, 1].map((i) => {
      const colorBuffer = new pc.Texture(device, {
        name: `Eye-${i}`,
        width: 1,
        height: 1,
        format: pc.PIXELFORMAT_RGBA32F,
        mipmaps: false,
        minFilter: pc.FILTER_NEAREST,
        magFilter: pc.FILTER_NEAREST,
      });
      return new pc.RenderTarget({ name: `Eye-${i}`, colorBuffer, depth: false });
    });
    this.init(this.targets[0]);
    this.source = device.scope.resolve("sourceTexture");
    this.previous = device.scope.resolve("bmEyeBefore");
    this.seconds = device.scope.resolve("bmEyeSeconds");
  }
  // Once a frame, before the passes run: draw into the other target.
  turn() {
    this.index = 1 - this.index;
    this.renderTarget = this.targets[this.index];
  }
  before() {
    const last = this.targets[1 - this.index].colorBuffer;
    this.source.setValue(this.sceneTexture);
    this.previous.setValue(last);
    this.seconds.setValue(Math.min(this.elapsed, 0.25));
    this.elapsed = 0;
  }
  after() {
    publish(this.device, this.targets[this.index].colorBuffer);
  }
  destroy() {
    super.destroy();
    restEye(this.device);
    for (const target of this.targets) {
      target.destroyTextureBuffers();
      target.destroy();
    }
  }
}
