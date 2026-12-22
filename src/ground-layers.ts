// What grows and is laid on the ground: a close turf of grass blades, and
// roads of small stone setts. Both live in one tiling texture that the earth
// shader (src/environment-surface.ts) reads over the painted soil, so a map
// gains them for one sampler and, past the near range, no extra reads beyond
// a tint. Where they lie is packed into the painted ground's alpha.
//
// Channels: R turf height (blade tips bright), G turf dryness, B sett height
// (domed stones over a low joint), A sett tone.
import { finish, type Work } from "./engine/sliced-work";
import { lookNoise } from "./battlefield-look";
import { hexColor, type MapLook } from "./map-look";
import type { Quality } from "./graphics-quality";

export const groundLayerSize = 512;
/** World metres one tile covers on a side. */
export const groundLayerTile = 2.4;
/** Mean of the R and A channels, 0..1: what the far ground is tinted as. */
export const groundLayerMean = 0.5;

const fract = (n: number) => n - Math.floor(n);
const hash = (a: number, b: number) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

export function groundLayerPixels(size = groundLayerSize) {
  return finish(groundLayerPixelsWork(size));
}
export function* groundLayerPixelsWork(size = groundLayerSize): Work<Uint8Array> {
  const turf = new Float32Array(size * size),
    dry = new Float32Array(size * size),
    sett = new Float32Array(size * size),
    tone = new Float32Array(size * size);
  // Thatch: the dark ground between the blades, in soft clumps.
  for (let y = 0; y < size; y++) {
    if (y % 32 === 0) yield;
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = y * size + x;
      turf[i] = 0.12 + lookNoise(u * 12, v * 12, 12) * 0.14 + lookNoise(u * 96, v * 96, 96) * 0.1;
      dry[i] = lookNoise(u * 7 + 3, v * 7, 7);
    }
  }
  // Blades: short strokes lying every way, later ones over earlier, each
  // brightening toward its tip.
  const blades = Math.round(15000 * (size / groundLayerSize) ** 2);
  for (let b = 0; b < blades; b++) {
    if (b % 2000 === 0) yield;
    let x = hash(b, 1) * size,
      y = hash(b, 2) * size;
    const clump = lookNoise((x / size) * 12, (y / size) * 12, 12),
      angle = hash(b, 3) * Math.PI * 2,
      length = (0.03 + hash(b, 4) * 0.05) * (size / groundLayerTile) * (0.7 + clump * 0.6),
      bend = (hash(b, 5) - 0.5) * 0.06,
      top = 0.3 + (b / blades) * 0.3 + clump * 0.25 + hash(b, 6) * 0.15,
      straw = hash(b, 7);
    let a = angle;
    for (let s = 0; s < length; s++) {
      const t = s / length,
        i = ((Math.floor(y) + size) % size) * size + ((Math.floor(x) + size) % size);
      turf[i] = top * (0.5 + t * 0.6);
      dry[i] = straw * 0.55 + dry[i] * 0.45;
      // Broad at the root, a texel wide at the tip.
      if (t < 0.6) turf[((Math.floor(y + 1) + size) % size) * size + ((Math.floor(x) + size) % size)] = top * (0.42 + t * 0.5);
      x += Math.cos(a);
      y += Math.sin(a);
      a += bend;
    }
  }
  // Setts: courses of cubes about 13 cm across, each a little out of true.
  const rows = 18,
    columns = 18;
  for (let y = 0; y < size; y++) {
    if (y % 32 === 0) yield;
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = y * size + x,
        wander = (lookNoise(u * 6, v * 6, 6) - 0.5) * 0.35,
        vv = v * rows + wander,
        row = Math.floor(vv),
        rowKey = ((row % rows) + rows) % rows,
        uu = u * columns + hash(rowKey, 11) + (lookNoise(u * 9, v * 9, 9) - 0.5) * 0.25,
        column = ((Math.floor(uu) % columns) + columns) % columns,
        cu = fract(uu),
        cv = fract(vv),
        inset = 0.05 + hash(column, rowKey + 40) * 0.05,
        ex = Math.max(0, Math.min(cu, 1 - cu) - inset),
        ey = Math.max(0, Math.min(cv, 1 - cv) - inset),
        // Rounded corners: both edges close in together.
        dome = Math.min(1, Math.hypot(Math.min(ex, 0.16), Math.min(ey, 0.16)) / 0.2) * (ex > 0 && ey > 0 ? 1 : 0),
        grain = lookNoise(u * 128, v * 128, 128),
        stone = hash(column + 5, rowKey + 7);
      sett[i] = dome > 0 ? 0.35 + Math.sqrt(dome) * 0.5 + (stone - 0.5) * 0.12 + (grain - 0.5) * 0.06 : 0.08 + grain * 0.12;
      tone[i] = dome > 0 ? 0.42 + (stone - 0.5) * 0.26 + dome * 0.14 + (grain - 0.5) * 0.12 : 0.2 + grain * 0.1;
    }
  }
  // Both tones average the same mid grey, so near and far ground match.
  const level = (values: Float32Array) => {
    let sum = 0;
    for (const v of values) sum += v;
    const scale = groundLayerMean / (sum / values.length);
    for (let i = 0; i < values.length; i++) values[i] = Math.min(1, values[i] * scale);
  };
  level(turf);
  level(tone);
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    pixels[i * 4] = turf[i] * 255;
    pixels[i * 4 + 1] = Math.min(1, dry[i]) * 255;
    pixels[i * 4 + 2] = Math.min(1, sett[i]) * 255;
    pixels[i * 4 + 3] = tone[i] * 255;
  }
  return pixels;
}

// Turf and road weights in one 0..255 alpha: bare soil in the middle, grass
// above it and setts below, so grass always gives way to a dirt verge before
// the stone starts.
export const packLayers = (turf: number, road: number) => Math.round(127.5 + Math.max(0, turf - road) * 127.5 - Math.min(1, road) * 127.5);

// The painted ground under these colours (the vertex soil tint the earth
// shader multiplies everything by, src/battlefield-look.ts soilColor).
const soil = [0.65 ** 2.2, 0.59 ** 2.2, 0.48 ** 2.2];
const overSoil = (hex: string): [number, number, number] =>
  hexColor(hex).map((v, i) => v ** 2.2 / (soil[i] * 0.93)) as [number, number, number];

// How far out the turf and setts keep their relief, in metres; Low has none.
const reliefRange: Record<Quality, number> = { low: 0, medium: 12, high: 20 };
export interface GroundLayerUniforms {
  green: [number, number, number];
  straw: [number, number, number];
  setts: [number, number, number];
  // x: on, y: metres of relief, z: tiles per metre.
  layers: [number, number, number];
}
export function groundLayerUniforms(look: Pick<MapLook, "ground">, quality: Quality): GroundLayerUniforms {
  const g = look.ground;
  return {
    green: overSoil(g?.green ?? "#000000"),
    straw: overSoil(g?.straw ?? "#000000"),
    setts: overSoil(g?.setts ?? "#000000"),
    layers: [g ? 1 : 0, reliefRange[quality], 1 / groundLayerTile],
  };
}

// Shader side, spliced into the earth material's diffuse and normal chunks.
// `layGround` paints turf and setts over the soil colour and leaves their
// slope and weight for the normal chunk, which runs after it.
export const groundLayersGLSL = `
uniform sampler2D groundLayerMap;
uniform vec3 turfGreen;
uniform vec3 turfStraw;
uniform vec3 settStone;
uniform vec3 groundLayers;
vec3 groundLayerSlope = vec3(0.0);
vec3 layGround(vec3 painted, float packed, float bare, float far) {
  float up = smoothstep(0.62, 0.86, dVertexNormalW.y) * (1.0 - bare);
  float turf = clamp(packed * 2.0 - 1.0, 0.0, 1.0) * up;
  float road = clamp(1.0 - packed * 2.0, 0.0, 1.0) * up;
  if (turf + road < 0.004) return painted;
  vec2 at = vPositionW.xz * groundLayers.z;
  vec4 t = vec4(${groundLayerMean}, 0.5, 0.6, ${groundLayerMean});
  if (far < 1.0) t = mix(texture2DBias(groundLayerMap, at, -0.4), t, far);
  // Meadow and pasture vary over tens of metres; one slow read of the earth tile.
  float drift = texture2D(earthDiffuse, vPositionW.xz * 0.019).r + texture2D(earthDiffuse, vPositionW.zx * 0.0071 + 0.4).r;
  float dryness = clamp(smoothstep(0.62, 1.15, drift) * 0.85 + (t.g - 0.5) * 0.7, 0.0, 1.0);
  // Grass thins blade by blade; setts sink stone by stone into the dirt.
  float grass = mix(smoothstep(0.15, 0.7, turf), smoothstep(0.0, 0.25, turf * 1.3 + t.r * 0.7 - 0.62), 1.0 - far);
  float stone = mix(smoothstep(0.2, 0.7, road), smoothstep(0.0, 0.2, road * 1.25 + t.b * 0.7 - 0.72), 1.0 - far);
  vec3 blades = mix(turfGreen, turfStraw, dryness) * (0.3 + t.r * 1.4);
  vec3 setts = settStone * (0.2 + t.a * 1.6) * (0.86 + drift * 0.14);
  float depth = gl_FragCoord.z / gl_FragCoord.w;
  float relief = groundLayers.y > 0.0 ? 1.0 - smoothstep(groundLayers.y * 0.5, groundLayers.y, depth) : 0.0;
  if (relief > 0.0) {
    float step = 1.5 / ${groundLayerSize.toFixed(1)};
    vec4 x1 = texture2DBias(groundLayerMap, at + vec2(step, 0.0), -0.4);
    vec4 z1 = texture2DBias(groundLayerMap, at + vec2(0.0, step), -0.4);
    vec2 slope = vec2(t.r - x1.r, t.r - z1.r) * 1.1 * grass + vec2(t.b - x1.b, t.b - z1.b) * 2.4 * stone;
    groundLayerSlope = vec3(slope * relief, max(grass, stone));
  } else groundLayerSlope.z = max(grass, stone);
  return mix(mix(painted, blades, grass), setts, stone);
}
`;
export const groundLayersWGSL = `
var groundLayerMap: texture_2d<f32>;
var groundLayerMapSampler: sampler;
uniform turfGreen: vec3f;
uniform turfStraw: vec3f;
uniform settStone: vec3f;
uniform groundLayers: vec3f;
var<private> groundLayerSlope: vec3f = vec3f(0.0);
@diagnostic(off, derivative_uniformity)
fn layGround(painted: vec3f, packed: f32, bare: f32, far: f32) -> vec3f {
  let up = smoothstep(0.62, 0.86, dVertexNormalW.y) * (1.0 - bare);
  let turf = clamp(packed * 2.0 - 1.0, 0.0, 1.0) * up;
  let road = clamp(1.0 - packed * 2.0, 0.0, 1.0) * up;
  if (turf + road < 0.004) { return painted; }
  let at = vPositionW.xz * uniform.groundLayers.z;
  var t = vec4f(${groundLayerMean}, 0.5, 0.6, ${groundLayerMean});
  if (far < 1.0) { t = mix(textureSampleBias(groundLayerMap, groundLayerMapSampler, at, -0.4), t, far); }
  let drift = textureSample(earthDiffuse, earthDiffuseSampler, vPositionW.xz * 0.019).r + textureSample(earthDiffuse, earthDiffuseSampler, vPositionW.zx * 0.0071 + 0.4).r;
  let dryness = clamp(smoothstep(0.62, 1.15, drift) * 0.85 + (t.g - 0.5) * 0.7, 0.0, 1.0);
  let grass = mix(smoothstep(0.15, 0.7, turf), smoothstep(0.0, 0.25, turf * 1.3 + t.r * 0.7 - 0.62), 1.0 - far);
  let stone = mix(smoothstep(0.2, 0.7, road), smoothstep(0.0, 0.2, road * 1.25 + t.b * 0.7 - 0.72), 1.0 - far);
  let blades = mix(uniform.turfGreen, uniform.turfStraw, dryness) * (0.3 + t.r * 1.4);
  let setts = uniform.settStone * (0.2 + t.a * 1.6) * (0.86 + drift * 0.14);
  let depth = pcPosition.z / pcPosition.w;
  var relief = 0.0;
  if (uniform.groundLayers.y > 0.0) { relief = 1.0 - smoothstep(uniform.groundLayers.y * 0.5, uniform.groundLayers.y, depth); }
  groundLayerSlope.z = max(grass, stone);
  if (relief > 0.0) {
    let step = 1.5 / ${groundLayerSize.toFixed(1)};
    let x1 = textureSampleBias(groundLayerMap, groundLayerMapSampler, at + vec2f(step, 0.0), -0.4);
    let z1 = textureSampleBias(groundLayerMap, groundLayerMapSampler, at + vec2f(0.0, step), -0.4);
    let slope = vec2f(t.r - x1.r, t.r - z1.r) * 1.1 * grass + vec2f(t.b - x1.b, t.b - z1.b) * 2.4 * stone;
    groundLayerSlope = vec3f(slope * relief, max(grass, stone));
  }
  return mix(mix(painted, blades, grass), setts, stone);
}
`;
