import { finish, type Work } from "./engine/sliced-work";
import { lookNoise } from "./battlefield-look";
import { craterMarkRules } from "./crater-marks";
import { cloudShadowGLSL, cloudShadowWGSL } from "./engine/render/cloud-shadow";
import { cutEarthTile } from "./cut-earth";
import { groundLayersGLSL, groundLayersWGSL } from "./ground-layers";

const fract = (n: number) => n - Math.floor(n);
const hash = (x: number, y: number, p: number) => fract(Math.sin((((x % p) + p) % p) * 127.1 + (((y % p) + p) % p) * 311.7) * 43758.5453);

// One shared 1.6 m tile. Cellular clods, embedded grit and dark fissures supply
// real albedo/height/roughness detail rather than a uniform brown noise wash.
// `chalk`: the white Upper Chalk under the Picardy topsoil, broken into
// blocks along its joints with dark flint nodules in bands.
export function earthPixels(size = 512, chalk = false) {
  return finish(earthPixelsWork(size, chalk));
}
export function* earthPixelsWork(size = 512, chalk = false): Work<{ diffuse: Uint8Array; normal: Uint8Array; gloss: Uint8Array }> {
  const diffuse = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (x === 0 && y % 16 === 0) yield;
      const u = x / size,
        v = y / size;
      const gx = u * 18 + (lookNoise(u * 8, v * 8, 8) - 0.5) * 1.2;
      const gy = v * 18 + (lookNoise(u * 8 + 3, v * 8 + 7, 8) - 0.5) * 1.2;
      let first = 9,
        second = 9;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const cx = Math.floor(gx) + dx,
            cy = Math.floor(gy) + dy;
          const d = Math.hypot(gx - cx - hash(cx, cy, 18), gy - cy - hash(cx + 39, cy + 17, 18));
          if (d < first) {
            second = first;
            first = d;
          } else second = Math.min(second, d);
        }
      const fissure = Math.max(0, 1 - (second - first) / 0.1) * Math.max(0, (lookNoise(u * 8 + 3, v * 8, 8) - 0.35) / 0.65);
      const grain = lookNoise(u * 128, v * 128, 128);
      const coarse = lookNoise(u * 8, v * 8, 8);
      const pebble = Math.max(0, (lookNoise(u * 64 + 11, v * 64, 64) - 0.72) / 0.28);
      const clod = Math.max(0, 1 - first / 0.68);
      const tone = Math.min(0.98, 0.45 + coarse * 0.3 + clod * clod * 0.16 + grain * 0.16 - fissure * 0.12 + pebble * 0.2);
      const i = (y * size + x) * 4;
      if (chalk) {
        // Bedding planes run level through the tile; flints lie along them.
        const bed = Math.abs(Math.sin(v * Math.PI * 8 + coarse * 0.8));
        const flint = (bed < 0.1 && pebble > 0.1) || pebble > 0.8;
        const white = Math.min(1, 0.86 + coarse * 0.06 + grain * 0.06 - fissure * 0.06 - (bed < 0.05 && coarse > 0.45 ? 0.06 : 0));
        if (flint) diffuse.set([0.3 * 255, 0.3 * 255, 0.32 * 255, 255], i);
        else diffuse.set([white * 255, white * 250, white * 236, 255], i);
      } else diffuse.set([tone * 255, tone * 235, tone * 202, 255], i);
      height[y * size + x] = clod * clod * 0.55 - fissure * 0.08 + grain * 0.14 + pebble * 0.4;
      const shine = 15 + (1 - coarse) * 24 + fissure * 28;
      gloss.set([shine, shine, shine, 255], i);
    }
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 3,
        dy = (at(x, y - 1) - at(x, y + 1)) * 3;
      const length = Math.hypot(dx, dy, 1);
      normal.set(
        [((dx / length) * 0.5 + 0.5) * 255, ((dy / length) * 0.5 + 0.5) * 255, ((1 / length) * 0.5 + 0.5) * 255, gloss[(y * size + x) * 4]],
        (y * size + x) * 4,
      );
    }
  return { diffuse, normal, gloss };
}

// Vertex alpha is an excavation mask, not opacity. Any meaningful runtime cut
// fully replaces the old grass/paving; existing vertical earth is soil too.
export const exposedEarth = (cut: number, wall = false) => (wall ? 1 : Math.max(0, Math.min(1, cut * 20)));

// Past `earthDiffuseFar.x` metres the triplanar earth (three reads, three
// more for chalk) blends to one top-down read, reached by `.y`. At that range
// a texel is smaller than a pixel, so nothing shows, and most of the screen's
// ground is far ground. The branch is coherent across screen regions.
const earthSampling = `
uniform sampler2D earthDiffuse;
uniform vec2 earthDiffuseFar;
float earthFar() {
  return smoothstep(earthDiffuseFar.x, earthDiffuseFar.y, gl_FragCoord.z / gl_FragCoord.w);
}
vec3 earthWeights() {
  vec3 w = pow(abs(dVertexNormalW), vec3(4.0));
  return w / max(dot(w, vec3(1.0)), 0.0001);
}
// Side projections (walls, crater sides) read \`side\`: the cut-earth tile
// (src/cut-earth.ts) for soil, the chalk itself for chalk.
uniform sampler2D cutDiffuse;
vec3 earthTriplanarSides(sampler2D map, sampler2D side, float sideScale, float far) {
  vec3 p = vPositionW * 0.625;
  vec3 top = texture2DBias(map, p.xz, -0.5 * (1.0 - far)).rgb;
  if (far >= 1.0) return top;
  vec3 w = earthWeights();
  vec3 q = vPositionW * sideScale;
  // The side tile's strata and stones are for faces close by: past ~7 m they
  // hand back to the clod tile so a long hillside shows no repeat.
  float handBack = smoothstep(7.0, 18.0, gl_FragCoord.z / gl_FragCoord.w);
  vec3 sx = vec3(0.0), sz = vec3(0.0);
  if (handBack < 1.0) {
    sx = texture2DBias(side, q.zy, -0.5).rgb;
    sz = texture2DBias(side, q.xy, -0.5).rgb;
  }
  if (handBack > 0.0) {
    sx = mix(sx, texture2DBias(map, p.zy, -0.5).rgb, handBack);
    sz = mix(sz, texture2DBias(map, p.xy, -0.5).rgb, handBack);
  }
  // Both the atlas and earth albedo use sRGB textures. Samples are already
  // linear here; blend them once without a second gamma conversion.
  vec3 near = sx * w.x + top * w.y + sz * w.z;
  return mix(near, top, far);
}
vec3 earthTriplanar(sampler2D map, float far) {
  return earthTriplanarSides(map, map, 0.625, far);
}
vec3 earthAlbedo(float far) {
  return earthTriplanarSides(earthDiffuse, cutDiffuse, ${(1 / cutEarthTile).toFixed(4)}, far);
}
`;
const earthSamplingWGSL = `
var earthDiffuse: texture_2d<f32>;
var earthDiffuseSampler: sampler;
uniform earthDiffuseFar: vec2f;
fn earthFar() -> f32 {
  return smoothstep(uniform.earthDiffuseFar.x, uniform.earthDiffuseFar.y, pcPosition.z / pcPosition.w);
}
fn earthWeights() -> vec3f {
  let w = pow(abs(dVertexNormalW), vec3f(4.0));
  return w / max(dot(w, vec3f(1.0)), 0.0001);
}
var cutDiffuse: texture_2d<f32>;
var cutDiffuseSampler: sampler;
@diagnostic(off, derivative_uniformity)
fn earthTriplanarSides(map: texture_2d<f32>, mapSampler: sampler, side: texture_2d<f32>, sideSampler: sampler, sideScale: f32, far: f32) -> vec3f {
  let p = vPositionW * 0.625;
  let top = textureSampleBias(map, mapSampler, p.xz, -0.5 * (1.0 - far)).rgb;
  if (far >= 1.0) { return top; }
  let w = earthWeights();
  let q = vPositionW * sideScale;
  let handBack = smoothstep(7.0, 18.0, pcPosition.z / pcPosition.w);
  var sx = vec3f(0.0);
  var sz = vec3f(0.0);
  if (handBack < 1.0) {
    sx = textureSampleBias(side, sideSampler, q.zy, -0.5).rgb;
    sz = textureSampleBias(side, sideSampler, q.xy, -0.5).rgb;
  }
  if (handBack > 0.0) {
    sx = mix(sx, textureSampleBias(map, mapSampler, p.zy, -0.5).rgb, handBack);
    sz = mix(sz, textureSampleBias(map, mapSampler, p.xy, -0.5).rgb, handBack);
  }
  let near = sx * w.x + top * w.y + sz * w.z;
  return mix(near, top, far);
}
`;
// Below chalkLine (world height) a cut face is chalk rather than soil: a
// trench on the downs shows a thin brown band of topsoil over white.
export const earthDiffusePS = {
  glsl: `${earthSampling}${cloudShadowGLSL}${groundLayersGLSL}
uniform vec3 material_diffuse;
uniform sampler2D chalkDiffuse;
uniform float chalkLine;
// Multiplies exposed soil on steep faces: Gallipoli's gully sides and trench
// walls are pale yellow clay and sandstone under the scrub. White elsewhere.
uniform vec3 cutTint;
uniform vec4 freshCraters[${craterMarkRules.freshSlots}];
void getAlbedo() {
  vec4 paintedRaw = texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS});
  vec3 painted = {STD_DIFFUSE_TEXTURE_DECODE}(paintedRaw).rgb;
  float far = earthFar();
  vec3 soil = earthAlbedo(far);
  float clumps = texture2DBias(earthDiffuse, vPositionW.xz * 0.21, 0.0).r;
  float chalky = 1.0 - smoothstep(chalkLine - 0.15, chalkLine + 0.15, vPositionW.y + (clumps - 0.5) * 0.5);
  // Vertex alpha above 1 is chalk thrown out of a crater (src/crater-marks.ts),
  // broken into clods by the same noise.
  float spray = smoothstep(clumps * 0.6 + 0.2, clumps * 0.6 + 0.45, vVertexColor.a - 1.0);
  chalky = max(chalky, spray);
  if (chalky > 0.0) soil = mix(soil, earthTriplanar(chalkDiffuse, far), chalky);
  soil *= mix(vec3(1.0), cutTint, smoothstep(0.3, 0.75, 1.0 - abs(dVertexNormalW.y)) * (0.75 + clumps * 0.25));
  float depth = gl_FragCoord.z / gl_FragCoord.w;
  vec3 detail = mix(vec3(1.0), soil / vec3(0.50, 0.42, 0.30), 0.5);
  float cover = clamp(vVertexColor.a, 0.0, 1.0);
  // Thrown earth lies in clods at its fringe rather than as a smooth wash.
  cover = cover >= 0.999 ? 1.0 : smoothstep(clumps * 0.5, clumps * 0.5 + 0.5, cover);
  float exposed = max(cover, smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  // A crater's first minute: a black scorch that fades into the darker
  // earth already painted in the vertex colours.
  float burn = 0.0;
  for (int i = 0; i < ${craterMarkRules.freshSlots}; i++) {
    vec4 c = freshCraters[i];
    if (c.w <= 0.0) continue;
    float d = length(vPositionW.xz - c.xy) / c.z + (clumps - 0.5) * 0.6;
    burn = max(burn, c.w * (1.0 - smoothstep(0.3, 1.25, d)));
  }
  painted *= detail;
  // Turf and setts lie over the soil (src/ground-layers.ts) with their own grain.
  if (groundLayers.x > 0.0) painted = layGround(painted, paintedRaw.a, exposed, far);
  dAlbedo = material_diffuse * vVertexColor.rgb * mix(painted, soil, exposed) * (1.0 - 0.85 * burn) * cloudShade();
  // Close to the eye a second, finer read of the earth (2.3x, offset) breaks
  // the soft texels of both layers into grit, so the floor holds up at 1 m.
  float close = 1.0 - smoothstep(3.0, 11.0, depth);
  if (close > 0.0) {
    // Level ground only: cut faces have the cut-earth tile's own grain.
    float grit = texture2DBias(earthDiffuse, vPositionW.xz * 1.44 + 0.37, 0.0).g / 0.42;
    dAlbedo *= mix(1.0, clamp(0.55 + grit * 0.45, 0.5, 1.4), close * 0.75 * earthWeights().y * (1.0 - groundLayerSlope.z));
  }
}
`,
  wgsl: `${earthSamplingWGSL}${cloudShadowWGSL}${groundLayersWGSL}
uniform material_diffuse: vec3f;
var chalkDiffuse: texture_2d<f32>;
var chalkDiffuseSampler: sampler;
uniform chalkLine: f32;
uniform cutTint: vec3f;
uniform freshCraters: array<vec4f, ${craterMarkRules.freshSlots}>;
@diagnostic(off, derivative_uniformity)
fn getAlbedo() {
  let paintedRaw = textureSampleBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_NAME}Sampler, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS});
  var painted = {STD_DIFFUSE_TEXTURE_DECODE}(paintedRaw).rgb;
  let far = earthFar();
  var soil = earthTriplanarSides(earthDiffuse, earthDiffuseSampler, cutDiffuse, cutDiffuseSampler, ${(1 / cutEarthTile).toFixed(4)}, far);
  let clumps = textureSample(earthDiffuse, earthDiffuseSampler, vPositionW.xz * 0.21).r;
  var chalky = 1.0 - smoothstep(uniform.chalkLine - 0.15, uniform.chalkLine + 0.15, vPositionW.y + (clumps - 0.5) * 0.5);
  let spray = smoothstep(clumps * 0.6 + 0.2, clumps * 0.6 + 0.45, vVertexColor.a - 1.0);
  chalky = max(chalky, spray);
  if (chalky > 0.0) {
    soil = mix(soil, earthTriplanarSides(chalkDiffuse, chalkDiffuseSampler, chalkDiffuse, chalkDiffuseSampler, 0.625, far), chalky);
  }
  soil *= mix(vec3f(1.0), uniform.cutTint, smoothstep(0.3, 0.75, 1.0 - abs(dVertexNormalW.y)) * (0.75 + clumps * 0.25));
  let depth = pcPosition.z / pcPosition.w;
  let detail = mix(vec3f(1.0), soil / vec3f(0.50, 0.42, 0.30), 0.5);
  var cover = clamp(vVertexColor.a, 0.0, 1.0);
  if (cover >= 0.999) { cover = 1.0; } else { cover = smoothstep(clumps * 0.5, clumps * 0.5 + 0.5, cover); }
  let exposed = max(cover, smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  var burn = 0.0;
  for (var i = 0; i < ${craterMarkRules.freshSlots}; i++) {
    let c = uniform.freshCraters[i];
    if (c.w <= 0.0) { continue; }
    let d = length(vPositionW.xz - c.xy) / c.z + (clumps - 0.5) * 0.6;
    burn = max(burn, c.w * (1.0 - smoothstep(0.3, 1.25, d)));
  }
  painted *= detail;
  if (uniform.groundLayers.x > 0.0) { painted = layGround(painted, paintedRaw.a, exposed, far); }
  dAlbedo = uniform.material_diffuse * vVertexColor.rgb * mix(painted, soil, exposed) * (1.0 - 0.85 * burn) * cloudShade();
  let close = 1.0 - smoothstep(3.0, 11.0, depth);
  if (close > 0.0) {
    let grit = textureSample(earthDiffuse, earthDiffuseSampler, vPositionW.xz * 1.44 + 0.37).g / 0.42;
    dAlbedo *= mix(1.0, clamp(0.55 + grit * 0.45, 0.5, 1.4), close * 0.75 * earthWeights().y * (1.0 - groundLayerSlope.z));
  }
}
`,
};
export const earthGlossPS = {
  glsl: `
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,
  wgsl: `
uniform material_gloss: f32;
@diagnostic(off, derivative_uniformity)
fn getGlossiness() {
  let oldGloss = textureSampleBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_NAME}Sampler, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  let exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = uniform.material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,
};
// World-space normal detail on all three axes avoids stretched dirt on steep
// crater/trench faces. Geometric normals and the authored broad normal remain.
export const earthNormalPS = {
  glsl: `
uniform sampler2D earthNormal;
uniform sampler2D cutNormal;
uniform vec2 earthNormalFar;
float earthGlossiness;
uniform float material_bumpiness;
void getNormal() {
  vec3 broad = {STD_NORMAL_TEXTURE_DECODE}(texture2DBias({STD_NORMAL_TEXTURE_NAME}, {STD_NORMAL_TEXTURE_UV}, {STD_TEXTURE_BIAS}));
  vec3 n = normalize(dTBN * mix(vec3(0.0, 0.0, 1.0), broad, material_bumpiness * (1.0-clamp(vVertexColor.a, 0.0, 1.0))));
  vec3 p = vPositionW * 0.625;
  // Far ground (src/environment-surface.ts earthSampling): one top-down read
  // gives the gloss; the clod relief is below a pixel there and fades out.
  float far = smoothstep(earthNormalFar.x, earthNormalFar.y, gl_FragCoord.z / gl_FragCoord.w);
  vec4 ay = texture2DBias(earthNormal, p.xz, -0.5 * (1.0 - far));
  if (far >= 1.0) {
    earthGlossiness = ay.a;
    dNormalW = n;
    return;
  }
  vec3 w = pow(abs(dVertexNormalW), vec3(4.0));
  w /= max(dot(w, vec3(1.0)), 0.0001);
  vec3 q = vPositionW * ${(1 / cutEarthTile).toFixed(4)};
  float handBack = smoothstep(7.0, 18.0, gl_FragCoord.z / gl_FragCoord.w);
  vec4 ax = handBack < 0.5 ? texture2DBias(cutNormal, q.zy, -0.5) : texture2DBias(earthNormal, p.zy, -0.5);
  vec4 az = handBack < 0.5 ? texture2DBias(cutNormal, q.xy, -0.5) : texture2DBias(earthNormal, p.xy, -0.5);
  earthGlossiness = mix(ax.a*w.x + ay.a*w.y + az.a*w.z, ay.a, far);
  vec2 a = ax.rg * 2.0 - 1.0;
  vec2 b = mix(ay.rg * 2.0 - 1.0, groundLayerSlope.xy, groundLayerSlope.z);
  vec2 c = az.rg * 2.0 - 1.0;
  vec3 perturb = vec3(0.0,a.y,a.x)*w.x + vec3(b.x,0.0,b.y)*w.y + vec3(c.x,c.y,0.0)*w.z;
  dNormalW = normalize(n + (perturb - n*dot(n,perturb)) * 0.48 * (1.0 - far));
}
`,
  wgsl: `
var earthNormal: texture_2d<f32>;
var earthNormalSampler: sampler;
var cutNormal: texture_2d<f32>;
var cutNormalSampler: sampler;
uniform earthNormalFar: vec2f;
var<private> earthGlossiness: f32;
uniform material_bumpiness: f32;
@diagnostic(off, derivative_uniformity)
fn getNormal() {
  let broad = {STD_NORMAL_TEXTURE_DECODE}(textureSampleBias({STD_NORMAL_TEXTURE_NAME}, {STD_NORMAL_TEXTURE_NAME}Sampler, {STD_NORMAL_TEXTURE_UV}, {STD_TEXTURE_BIAS}));
  let n = normalize(dTBN * mix(vec3f(0.0, 0.0, 1.0), broad, uniform.material_bumpiness * (1.0 - clamp(vVertexColor.a, 0.0, 1.0))));
  let p = vPositionW * 0.625;
  let far = smoothstep(uniform.earthNormalFar.x, uniform.earthNormalFar.y, pcPosition.z / pcPosition.w);
  let ay = textureSampleBias(earthNormal, earthNormalSampler, p.xz, -0.5 * (1.0 - far));
  if (far >= 1.0) {
    earthGlossiness = ay.a;
    dNormalW = n;
    return;
  }
  var w = pow(abs(dVertexNormalW), vec3f(4.0));
  w /= max(dot(w, vec3f(1.0)), 0.0001);
  let q = vPositionW * ${(1 / cutEarthTile).toFixed(4)};
  let handBack = smoothstep(7.0, 18.0, pcPosition.z / pcPosition.w);
  var ax: vec4f;
  var az: vec4f;
  if (handBack < 0.5) {
    ax = textureSampleBias(cutNormal, cutNormalSampler, q.zy, -0.5);
    az = textureSampleBias(cutNormal, cutNormalSampler, q.xy, -0.5);
  } else {
    ax = textureSampleBias(earthNormal, earthNormalSampler, p.zy, -0.5);
    az = textureSampleBias(earthNormal, earthNormalSampler, p.xy, -0.5);
  }
  earthGlossiness = mix(ax.a * w.x + ay.a * w.y + az.a * w.z, ay.a, far);
  let a = ax.rg * 2.0 - 1.0;
  let b = mix(ay.rg * 2.0 - 1.0, groundLayerSlope.xy, groundLayerSlope.z);
  let c = az.rg * 2.0 - 1.0;
  let perturb = vec3f(0.0, a.y, a.x) * w.x + vec3f(b.x, 0.0, b.y) * w.y + vec3f(c.x, c.y, 0.0) * w.z;
  dNormalW = normalize(n + (perturb - n * dot(n, perturb)) * 0.48 * (1.0 - far));
}
`,
};

// Where the earth's detail hands over to the cheap far read, in metres of view
// depth: [starts, done]. Low starts sooner (it has no AO or grade to hide it).
export const earthDetailRange = (quality: "low" | "medium" | "high"): [number, number] => (quality === "low" ? [18, 26] : [30, 42]);
