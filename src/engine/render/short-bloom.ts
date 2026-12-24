import * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// The glow round flashes and fires in 6 passes instead of 15.
//
// The engine halves the bright parts of the picture eight times, down to a few
// pixels, and adds each step back onto the one before: 15 passes, each of which
// must wait for the last. The small ones hold almost no pixels, but a graphics
// chip that draws in tiles (every Mac) still starts and ends each on its own.
//
// Here the halving stops at a picture about 25 pixels high. One pass works out
// what all the smaller steps would have added, as four wide blurs of it, and
// one more lays every step over the largest at once. No pixel is further from the
// engine's glow than 3% of its brightest point (short-bloom.test.ts).
// `?shortbloom=0` keeps the engine's chain.

export const shortBloom = {
  // The halving stops under this many pixels (the shorter side): the engine
  // would halve that picture four more times.
  stopUnder: 32,
  // What those four steps amount to: blurs this wide (pixels), added up.
  widths: [2.2, 4.9, 9.5, 24],
  // Under this many pixels in the halved scene, the engine's chain is short already.
  smallest: 64,
};

// How many halvings, of a scene already halved to width x height.
export function bloomSteps(width: number, height: number, rules = shortBloom) {
  let side = Math.min(width, height),
    steps = 0;
  if (side < rules.smallest) return 0;
  do {
    side = Math.floor(side / 2);
    steps++;
  } while (side >= rules.stopUnder);
  return steps;
}

// The engine enlarges a small step once for every larger one, softening it a
// little each time. Enlarging it at once needs a slightly wider tent, in the
// step's own pixels. `step` is 1 for the second largest.
export const tentWidth = (step: number) => {
  let sum = 0;
  for (let i = 0; i < step; i++) sum += 4 ** -i;
  return Math.sqrt(sum);
};

const f = (n: number) => n.toFixed(5);

export const wideSource = (widths = shortBloom.widths) => `
uniform sampler2D sourceTexture;
varying vec2 uv0;
void main() {
  ivec2 size = textureSize(sourceTexture, 0);
  ivec2 here = ivec2(gl_FragCoord.xy);
  const vec4 falloff = vec4(${widths.map((w) => f(-1 / (2 * w * w))).join(", ")});
  mat4x3 sum = mat4x3(0.0);
  vec4 weight = vec4(0.0);
  for (int y = 0; y < size.y; y++) {
    for (int x = 0; x < size.x; x++) {
      vec2 d = vec2(x - here.x, y - here.y);
      vec4 w = exp(dot(d, d) * falloff);
      sum += outerProduct(texelFetch(sourceTexture, ivec2(x, y), 0).rgb, w);
      weight += w;
    }
  }
  gl_FragColor = vec4(texelFetch(sourceTexture, here, 0).rgb + sum * (1.0 / weight), 1.0);
}
`;

export const layersSource = (layers: number) => `
${Array.from({ length: layers }, (_, i) => `uniform sampler2D bmGlow${i};`).join("\n")}
varying vec2 uv0;
vec3 tent(sampler2D map, float width) {
  vec2 d = width / vec2(textureSize(map, 0));
  vec3 sum = texture2D(map, uv0).rgb * 0.25;
  sum += (texture2D(map, uv0 + vec2(d.x, 0.0)).rgb + texture2D(map, uv0 - vec2(d.x, 0.0)).rgb +
          texture2D(map, uv0 + vec2(0.0, d.y)).rgb + texture2D(map, uv0 - vec2(0.0, d.y)).rgb) * 0.125;
  sum += (texture2D(map, uv0 + d).rgb + texture2D(map, uv0 - d).rgb +
          texture2D(map, uv0 + vec2(d.x, -d.y)).rgb + texture2D(map, uv0 + vec2(-d.x, d.y)).rgb) * 0.0625;
  return sum;
}
void main() {
  gl_FragColor = vec4(${Array.from({ length: layers }, (_, i) => `tent(bmGlow${i}, ${f(tentWidth(i + 1))})`).join(" + ")}, 1.0);
}
`;

type Utils = { createShader(device: pc.GraphicsDevice, options: object): pc.Shader };

class GlowPass extends pc.RenderPassShaderQuad {
  private readonly ids: pc.ScopeId[];
  constructor(
    device: pc.GraphicsDevice,
    name: string,
    source: string,
    uniforms: string[],
    private readonly textures: pc.Texture[],
  ) {
    super(device);
    deviceChunks(device)!.set(`${name}PS`, source);
    this.shader = (pc as unknown as { ShaderUtils: Utils }).ShaderUtils.createShader(device, {
      uniqueName: name,
      attributes: { aPosition: pc.SEMANTIC_POSITION },
      vertexChunk: "quadVS",
      fragmentChunk: `${name}PS`,
    });
    this.ids = uniforms.map((u) => device.scope.resolve(u));
  }
  execute() {
    this.ids.forEach((id, i) => id.setValue(this.textures[i]));
    super.execute();
  }
}

// The engine's bloom pass: `renderTargets` hold its steps, largest first, and
// its glow is what ends up in the first.
export type BloomPass = {
  _sourceTexture: pc.Texture;
  renderTargets: pc.RenderTarget[];
  beforePasses: pc.RenderPass[];
  frameUpdate(): void;
  calcMipLevels(width: number, height: number, minSize: number): number;
  createRenderPasses(count: number): void;
  destroyRenderPasses(): void;
  destroyRenderTargets(from?: number): void;
};

// Shortens the engine's chain. Returns whether it did; anything unexpected
// leaves the engine's own.
export function shortenBloom(pass: BloomPass | null | undefined, device: pc.GraphicsDevice) {
  const methods = ["frameUpdate", "calcMipLevels", "createRenderPasses", "destroyRenderPasses", "destroyRenderTargets"] as const;
  if (!pass || !device.isWebGL2 || !deviceChunks(device) || !(pc as unknown as { ShaderUtils?: Utils }).ShaderUtils) return false;
  if (methods.some((m) => typeof pass[m] !== "function")) return false;
  const update = pass.frameUpdate.bind(pass),
    levels = pass.calcMipLevels.bind(pass),
    chain = pass.createRenderPasses.bind(pass);
  let short = false;
  pass.frameUpdate = () => {
    const { width, height } = pass._sourceTexture,
      now = bloomSteps(width, height) > 0;
    if (now !== short) {
      pass.destroyRenderPasses();
      pass.destroyRenderTargets(1);
      short = now;
    }
    update();
  };
  // One target for each halving, and one for the wide blurs.
  pass.calcMipLevels = (width, height, minSize) => (short ? bloomSteps(width, height) + 1 : levels(width, height, minSize));
  pass.createRenderPasses = (count) => {
    if (!short) return chain(count);
    const steps = count - 1,
      targets = pass.renderTargets,
      last = targets[steps - 1].colorBuffer,
      wide = targets[steps];
    // The engine's halvings, without its way back up.
    chain(steps);
    for (const up of pass.beforePasses.splice(steps)) up.destroy();
    const blurs = new GlowPass(device, "BmGlowWide", wideSource(), ["sourceTexture"], [last]);
    blurs.init(wide, { resizeSource: last, scaleX: 1, scaleY: 1 });
    blurs.setClearColor(pc.Color.BLACK);
    const layers = [...targets.slice(1, steps - 1), wide].map((t) => t.colorBuffer),
      lay = new GlowPass(
        device,
        `BmGlowLayers${layers.length}`,
        layersSource(layers.length),
        layers.map((_, i) => `bmGlow${i}`),
        layers,
      );
    lay.init(targets[0]);
    lay.blendState = pc.BlendState.ADDBLEND;
    pass.beforePasses.push(blurs, lay);
  };
  return true;
}
