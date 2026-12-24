import * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// A blur, a loss of colour or a dimming over the whole view: shell shock and
// the player's own death. As a CSS filter on the canvas, Chrome worked it out
// again for every picture over the full screen, at a Retina screen's pixels:
// 72 FPS fell to 28 on an M3 for as long as it lasted (2026-12-24). Here the
// finished picture is copied and drawn back through a small blur, once across
// and once down, at the canvas's own size. Costs nothing while nothing shows.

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

const source = `
uniform sampler2D bmViewMap;
uniform vec4 bmViewBlur; // xy: across or down; z: deviation in pixels; w: steps
uniform vec3 bmViewTone; // saturate, contrast, brightness
void main() {
  vec2 texel = 1.0 / vec2(textureSize(bmViewMap, 0));
  vec3 sum = texture2D(bmViewMap, gl_FragCoord.xy * texel).rgb;
  float weight = 1.0, fall = -0.5 / max(bmViewBlur.z * bmViewBlur.z, 1e-4);
  for (int i = 0; i < int(bmViewBlur.w); i++) {
    // Two neighbours in one read, between them where their weights balance.
    float a = float(i) * 2.0 + 1.0, b = a + 1.0;
    float wa = exp(a * a * fall), wb = exp(b * b * fall), w = wa + wb;
    vec2 d = bmViewBlur.xy * (w > 0.0 ? (a * wa + b * wb) / w : a);
    sum += w * (texture2D(bmViewMap, (gl_FragCoord.xy + d) * texel).rgb + texture2D(bmViewMap, (gl_FragCoord.xy - d) * texel).rgb);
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
  // One pixel each until the first time they are needed.
  private readonly targets: pc.RenderTarget[];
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
    this.ids = ["bmViewMap", "bmViewBlur", "bmViewTone"].map((name) => device.scope.resolve(name));
    this.targets = [target(device), target(device)];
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
    const [taken, across] = this.targets;
    // While the shader compiles its draws are skipped (src/rendering.ts). So it
    // is asked for from the first picture on, on the menu, long before it is needed.
    if (!(this.shader as unknown as { ready: boolean }).ready) return this.pass(taken.colorBuffer, [0, 0, 0, 0], [1, 1, 1], across);
    if (!tone || !width || !height) return;
    for (const t of this.targets) if (t.width !== width || t.height !== height) t.resize(width, height);
    this.take(taken.colorBuffer);
    this.shown = true;
    const sigma = tone.blur * (width / (device.canvas.clientWidth || width)),
      steps = blurSteps(sigma);
    if (steps) this.pass(taken.colorBuffer, [1, 0, sigma, steps], [1, 1, 1], across);
    this.pass((steps ? across : taken).colorBuffer, [0, 1, sigma, steps], [tone.saturate, tone.contrast, tone.brightness], null);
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
    [map, blur, tone].forEach((value, i) => this.ids[i].setValue(value));
    const device = this.app.graphicsDevice;
    device.setDrawStates(pc.BlendState.NOBLEND, pc.DepthState.NODEPTH, pc.CULLFACE_NONE);
    pc.drawQuadWithShader(device, to, this.shader);
  }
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
