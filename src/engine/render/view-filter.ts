import * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// A blur, a loss of colour or a dimming over the whole view: shell shock and
// the player's own death. As a CSS filter on the canvas, Chrome worked it out
// again for every picture over the full screen, at a Retina screen's pixels:
// 72 FPS fell to 28 on an M3 for as long as it lasted (2026-12-24). Here the
// finished picture is copied and drawn back through a small blur, once across
// and once down, at the canvas's own size. A strong blur leaves nothing finer
// than two pixels, so it is worked out at half the size, with a quarter of the
// reads: a close shell is the worst moment to slow down. Costs nothing while
// nothing shows.

export interface ViewTone {
  /** The blur's standard deviation in CSS pixels, as in CSS. */
  blur?: number;
  saturate?: number;
  contrast?: number;
  brightness?: number;
}

// Two pixels a step at most, read between them, out to 2.5 deviations.
export const blurSteps = (sigma: number) => (sigma < 0.05 ? 0 : Math.min(16, Math.ceil((sigma * 2.5) / 2)));

/** Several at once: colours multiply, blurs add as blurs do. */
export function mixTones(tones: Iterable<ViewTone>): Required<ViewTone> | undefined {
  let all: Required<ViewTone> | undefined;
  for (const t of tones) {
    all ??= { blur: 0, saturate: 1, contrast: 1, brightness: 1 };
    all.blur = Math.hypot(all.blur, t.blur ?? 0);
    all.saturate *= t.saturate ?? 1;
    all.contrast *= t.contrast ?? 1;
    all.brightness *= t.brightness ?? 1;
  }
  return all;
}

/** From this deviation on, in the canvas's pixels, the blur is worked out at half the size. */
export const halfSizeFrom = 2;
// What making the picture smaller and larger again blurs by itself, in square
// pixels: four averaged into one, then a blend between neighbours twice as wide.
export const halfSizeOwn = 0.25 + 0.75;

export interface BlurPass {
  /** Of the picture it draws. */
  size: "whole" | "half";
  across: 0 | 1;
  /** Deviation in pixels of the picture it reads. */
  sigma: number;
  steps: number;
}
/** The passes for a blur; the last one draws to the canvas. */
export function blurPasses(sigma: number, from = halfSizeFrom): BlurPass[] {
  const steps = blurSteps(sigma);
  if (!steps) return [{ size: "whole", across: 0, sigma: 0, steps: 0 }];
  if (sigma < from)
    return [
      { size: "whole", across: 1, sigma, steps },
      { size: "whole", across: 0, sigma, steps },
    ];
  const left = Math.sqrt(sigma * sigma - halfSizeOwn);
  return [
    { size: "half", across: 1, sigma: left, steps: blurSteps(left) },
    { size: "half", across: 0, sigma: left / 2, steps: blurSteps(left / 2) },
    { size: "whole", across: 0, sigma: 0, steps: 0 },
  ];
}

const source = `
uniform sampler2D bmViewMap;
uniform vec3 bmViewSize; // of the picture it draws; z: 1 when it reads one twice as large
uniform vec4 bmViewBlur; // xy: across or down; z: deviation in pixels; w: steps
uniform vec3 bmViewTone; // saturate, contrast, brightness
void main() {
  vec2 texel = 1.0 / vec2(textureSize(bmViewMap, 0));
  vec2 at = gl_FragCoord.xy / bmViewSize.xy;
  vec3 sum = texture2D(bmViewMap, at).rgb;
  float weight = 1.0, fall = -0.5 / max(bmViewBlur.z * bmViewBlur.z, 1e-4);
  for (int i = 0; i < int(bmViewBlur.w); i++) {
    // Two neighbours in one read, between them where their weights balance.
    float a = float(i) * 2.0 + 1.0, b = a + 1.0;
    float wa = exp(a * a * fall), wb = exp(b * b * fall), w = wa + wb;
    float away = w > 0.0 ? (a * wa + b * wb) / w : a;
    // Half the size: it stands between two pixels already, and so does every second one from there.
    if (bmViewSize.z > 0.5) {
      away = b;
      w = wb;
    }
    vec2 d = bmViewBlur.xy * texel * away;
    sum += w * (texture2D(bmViewMap, at + d).rgb + texture2D(bmViewMap, at - d).rgb);
    weight += 2.0 * w;
  }
  vec3 c = sum / weight;
  // As CSS has them, on the colours as shown.
  c = clamp(mix(vec3(dot(c, vec3(0.213, 0.715, 0.072))), c, bmViewTone.x), 0.0, 1.0);
  c = clamp((c - 0.5) * bmViewTone.y + 0.5, 0.0, 1.0) * bmViewTone.z;
  gl_FragColor = vec4(c, 1.0);
}
`;

type Utils = { createShader(device: pc.GraphicsDevice, options: object): pc.Shader };
type Device = pc.GraphicsDevice & {
  gl: WebGL2RenderingContext;
  activeFramebuffer: WebGLFramebuffer | null;
  backBuffer: { impl: { _glResolveFrameBuffer?: WebGLFramebuffer | null } };
  setTexture(texture: pc.Texture, unit: number): void;
};

export class ViewFilter {
  private readonly tones = new Map<string, ViewTone>();
  private readonly shader: pc.Shader;
  private readonly ids: pc.ScopeId[];
  private readonly taken: pc.RenderTarget;
  private readonly whole: pc.RenderTarget;
  private readonly half: pc.RenderTarget[];
  /** halfSizeFrom, but tools/gpu-frame-cost.mjs prices the blur at full size too. */
  halfFrom = halfSizeFrom;
  /** Whether the last picture went through it. */
  shown = false;
  constructor(private readonly app: pc.AppBase) {
    const device = app.graphicsDevice;
    deviceChunks(device)!.set("bmViewFilterPS", source);
    this.shader = (pc as unknown as { ShaderUtils: Utils }).ShaderUtils.createShader(device, {
      uniqueName: "BmViewFilter",
      attributes: { aPosition: pc.SEMANTIC_POSITION },
      vertexChunk: "quadVS",
      fragmentChunk: "bmViewFilterPS",
    });
    this.ids = ["bmViewMap", "bmViewBlur", "bmViewTone", "bmViewSize"].map((name) => device.scope.resolve(name));
    this.taken = target(device);
    this.whole = target(device);
    this.half = [target(device), target(device)];
    app.on("postrender", () => this.draw());
  }

  /** What one cause (`by`) does to the view; nothing ends it. */
  set(by: string, tone: ViewTone | undefined) {
    if (tone) this.tones.set(by, tone);
    else this.tones.delete(by);
  }

  private draw() {
    const tone = mixTones(this.tones.values()),
      device = this.app.graphicsDevice,
      { width, height } = device;
    this.shown = false;
    // While the shader compiles its draws are skipped (src/rendering.ts). So it
    // is asked for from the first picture on, on the menu, long before it is needed.
    if (!(this.shader as unknown as { ready: boolean }).ready)
      return this.pass(this.taken.colorBuffer, [0, 0, 0, 0], [1, 1, 1], this.whole);
    if (!width || !height) return;
    // So is the memory: a close shell is no time to find it.
    fit(this.taken, width, height);
    fit(this.whole, width, height);
    for (const t of this.half) fit(t, Math.ceil(width / 2), Math.ceil(height / 2));
    if (!tone) return;
    this.take(this.taken.colorBuffer);
    this.shown = true;
    const passes = blurPasses(tone.blur * (width / (device.canvas.clientWidth || width)), this.halfFrom);
    let from = this.taken;
    passes.forEach(({ size, across, sigma, steps }, i) => {
      const last = i === passes.length - 1,
        to = last ? null : size === "half" ? this.half[i] : this.whole;
      this.pass(
        from.colorBuffer,
        [across, 1 - across, sigma, steps],
        last ? [tone.saturate, tone.contrast, tone.brightness] : [1, 1, 1],
        to,
      );
      if (to) from = to;
    });
  }

  // The canvas's finished picture. Where it is drawn with several samples a
  // pixel (Low) the engine has them averaged by the end of its last pass. Its
  // own copy would take the samples themselves, which fails.
  private take(into: pc.Texture) {
    const device = this.app.graphicsDevice as Device,
      { gl } = device;
    device.setTexture(into, 0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, device.backBuffer.impl._glResolveFrameBuffer ?? null);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, into.width, into.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, device.activeFramebuffer);
  }

  private pass(map: pc.Texture, blur: number[], tone: number[], to: pc.RenderTarget | null) {
    const device = this.app.graphicsDevice,
      { width, height } = to ?? device;
    [map, blur, tone, [width, height, map.width > width ? 1 : 0]].forEach((value, i) => this.ids[i].setValue(value));
    device.setDrawStates(pc.BlendState.NOBLEND, pc.DepthState.NODEPTH, pc.CULLFACE_NONE);
    pc.drawQuadWithShader(device, to, this.shader);
  }
}

function fit(t: pc.RenderTarget, width: number, height: number) {
  if (t.width !== width || t.height !== height) t.resize(width, height);
}

function target(device: pc.GraphicsDevice) {
  const colorBuffer = new pc.Texture(device, {
    name: "view filter",
    width: 1,
    height: 1,
    format: pc.PIXELFORMAT_RGB8,
    mipmaps: false,
    minFilter: pc.FILTER_LINEAR,
    magFilter: pc.FILTER_LINEAR,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE,
    addressV: pc.ADDRESS_CLAMP_TO_EDGE,
  });
  return new pc.RenderTarget({ colorBuffer, depth: false });
}

const filters = new WeakMap<pc.AppBase, ViewFilter>();
/** The app's own. Ask for it early: that is when its shader is compiled. */
export function viewFilter(app: pc.AppBase) {
  let filter = filters.get(app);
  if (!filter) filters.set(app, (filter = new ViewFilter(app)));
  return filter;
}
