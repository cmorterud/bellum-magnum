import * as pc from "playcanvas";

// Eye adaptation (Medium and High). The eye opens up in the dark and is
// dazzled stepping back into daylight: out of a dugout, Fort Vaux's
// galleries or the Zeppelin's hull, the open field burns white for a moment
// and settles; under a roof the gloom slowly lifts.
//
// Every frame a one-pixel pass averages the scene's log luminance over an
// 8x8 grid (LuminancePass, before tone mapping, so the adaptation never sees
// itself). Every few frames that pixel is read back without stalling (a
// pixel-pack buffer and a fence, Texture.read). The exposure then follows:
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
  // Frames between read-backs.
  readEvery: 5,
};

export const eyeAdaptationEnabled = () => typeof location === "undefined" || new URLSearchParams(location.search).get("adapt") !== "0";

const approach = (from: number, to: number, dt: number, seconds: number) => to + (from - to) * Math.exp(-dt / seconds);

// The adaptation state; luminance in, exposure out. Pure, for tests.
export class EyeAdaptation {
  exposure = 1;
  base: number | undefined;
  private target = 1;
  // A new measurement of the scene's average luminance (linear, pre-exposure).
  measure(luminance: number, dt: number) {
    if (!(luminance > 0)) return;
    const log = Math.log(luminance);
    if (this.base === undefined) this.base = log;
    else this.base = approach(this.base, log, dt, log > this.base ? eyeRules.baseRiseSeconds : eyeRules.baseFallSeconds);
    const d = this.base - log,
      beyond = Math.sign(d) * Math.max(0, Math.abs(d) - eyeRules.deadZone);
    const ratio = Math.exp(beyond * eyeRules.strength);
    this.target = Math.min(eyeRules.max, Math.max(eyeRules.min, ratio));
  }
  // Moves the exposure toward its target over dt seconds.
  advance(dt: number) {
    if (!(dt > 0)) return this.exposure;
    const opening = this.target > this.exposure;
    this.exposure = approach(this.exposure, this.target, Math.min(dt, 0.25), opening ? eyeRules.openSeconds : eyeRules.closeSeconds);
    return this.exposure;
  }
  // A new map or a cut (respawn, new match): no memory of the last view.
  reset() {
    this.exposure = 1;
    this.target = 1;
    this.base = undefined;
  }
}

// Log luminance is packed into the pixel's red and green bytes as a 16-bit
// fraction of [logMin, logMax] (natural log).
export const luminanceRange = { logMin: -12, logMax: 4 };
export function unpackLuminance(r: number, g: number) {
  const v = (r * 256 + g) / 65535;
  return Math.exp(luminanceRange.logMin + v * (luminanceRange.logMax - luminanceRange.logMin));
}

export const luminanceSource = (cap = eyeRules.sampleCap) => `
uniform sampler2D sourceTexture;
varying vec2 uv0;
void main() {
  float sum = 0.0;
  float weight = 0.0;
  for (float x = 0.0; x < 8.0; ++x) {
    for (float y = 0.0; y < 8.0; ++y) {
      vec2 uv = (vec2(x, y) + 0.5) / 8.0;
      float w = 1.0 - 0.6 * length(uv - 0.5) * 1.4142;
      vec3 c = texture2DLod(sourceTexture, uv, 0.0).rgb;
      float l = min(dot(c, vec3(0.2126, 0.7152, 0.0722)), ${cap.toFixed(2)});
      sum += log(max(l, 1e-5)) * w;
      weight += w;
    }
  }
  float v = clamp((sum / weight - (${luminanceRange.logMin.toFixed(1)})) / ${(luminanceRange.logMax - luminanceRange.logMin).toFixed(1)}, 0.0, 1.0);
  float packed = floor(v * 65535.0 + 0.5);
  float hi = floor(packed / 256.0);
  gl_FragColor = vec4(hi / 255.0, (packed - hi * 256.0) / 255.0, 0.0, 1.0);
}
`;

type Utils = { createShader(device: pc.GraphicsDevice, options: object): pc.Shader };
type Chunks = { get(device: pc.GraphicsDevice, language: string): Map<string, string> };

// The one-pixel average, drawn each frame from the HDR scene texture.
export class LuminancePass extends pc.RenderPassShaderQuad {
  readonly target: pc.RenderTarget;
  private readonly source: pc.ScopeId;
  private pending = false;
  private frames = 0;
  constructor(
    device: pc.GraphicsDevice,
    private sceneTexture: pc.Texture,
  ) {
    super(device);
    const chunks = (pc as unknown as { ShaderChunks: Chunks }).ShaderChunks,
      utils = (pc as unknown as { ShaderUtils: Utils }).ShaderUtils;
    chunks.get(device, pc.SHADERLANGUAGE_GLSL).set("bmLuminancePS", luminanceSource());
    this.shader = utils.createShader(device, {
      uniqueName: "BmSceneLuminance",
      attributes: { aPosition: pc.SEMANTIC_POSITION },
      vertexChunk: "quadVS",
      fragmentChunk: "bmLuminancePS",
    });
    const texture = new pc.Texture(device, {
      name: "SceneLuminance",
      width: 1,
      height: 1,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: false,
      minFilter: pc.FILTER_NEAREST,
      magFilter: pc.FILTER_NEAREST,
    });
    this.target = new pc.RenderTarget({ name: "SceneLuminance", colorBuffer: texture, depth: false });
    this.init(this.target);
    this.source = device.scope.resolve("sourceTexture");
  }
  before() {
    this.source.setValue(this.sceneTexture);
  }
  // Starts a read-back every few frames; `done` gets the luminance.
  poll(done: (luminance: number) => void) {
    if (this.pending || ++this.frames < eyeRules.readEvery) return;
    this.frames = 0;
    this.pending = true;
    const texture = this.target.colorBuffer as pc.Texture & {
      read(x: number, y: number, w: number, h: number, o: object): Promise<Uint8Array>;
    };
    // `frequent`: the copy out of the pixel-pack buffer waits for the start of
    // a frame. Done as soon as the fence passed, Chrome's copy waited for the
    // rest of the frame's commands queued ahead of it: ~4 ms of the page
    // thread blocked on each of these reads (M3 trace, 2026-12-20).
    texture
      .read(0, 0, 1, 1, { renderTarget: this.target, immediate: false, frequent: true })
      .then((px) => done(unpackLuminance(px[0], px[1])))
      .catch(() => undefined)
      .finally(() => {
        this.pending = false;
      });
  }
  destroy() {
    super.destroy();
    this.target.destroyTextureBuffers();
    this.target.destroy();
  }
}
