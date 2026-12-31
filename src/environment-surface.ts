import { finish, type Work } from "./engine/sliced-work";
import { lookNoise } from "./battlefield-look";
import { reliefNormals } from "./engine/render/relief-normals";
import { craterMarkRules } from "./crater-marks";
import { cloudShadowGLSL } from "./engine/render/cloud-shadow";
import { cutEarthTile } from "./cut-earth";
import { groundLayersGLSL } from "./ground-layers";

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
  const gloss = new Uint8Array(diffuse.length),
    shines = new Uint8Array(size * size);
  // Where the clod of each cell lies, so a texel asks a table and not eighteen sines.
  const cells = 18,
    clodX = Float64Array.from({ length: cells * cells }, (_, i) => hash(i % cells, Math.floor(i / cells), cells)),
    clodY = Float64Array.from({ length: cells * cells }, (_, i) => hash((i % cells) + 39, Math.floor(i / cells) + 17, cells));
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (x === 0 && y % 16 === 0) yield;
      const u = x / size,
        v = y / size;
      const gx = u * cells + (lookNoise(u * 8, v * 8, 8) - 0.5) * 1.2;
      const gy = v * cells + (lookNoise(u * 8 + 3, v * 8 + 7, 8) - 0.5) * 1.2;
      let first = 9,
        second = 9;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const cx = Math.floor(gx) + dx,
            cy = Math.floor(gy) + dy,
            cell = ((cy + cells) % cells) * cells + ((cx + cells) % cells),
            ox = gx - cx - clodX[cell],
            oy = gy - cy - clodY[cell],
            d = Math.sqrt(ox * ox + oy * oy);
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
        diffuse[i] = (flint ? 0.3 : white) * 255;
        diffuse[i + 1] = flint ? 0.3 * 255 : white * 250;
        diffuse[i + 2] = flint ? 0.32 * 255 : white * 236;
      } else {
        diffuse[i] = tone * 255;
        diffuse[i + 1] = tone * 235;
        diffuse[i + 2] = tone * 202;
      }
      diffuse[i + 3] = 255;
      height[y * size + x] = clod * clod * 0.55 - fissure * 0.08 + grain * 0.14 + pebble * 0.4;
      const shine = 15 + (1 - coarse) * 24 + fissure * 28;
      gloss[i] = gloss[i + 1] = gloss[i + 2] = shines[y * size + x] = shine;
      gloss[i + 3] = 255;
    }
  return { diffuse, normal: reliefNormals(height, size, 3, shines), gloss };
}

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
// A side that counts for less than this is not read: flat ground, which is most
// of it, reads only the map from above. The step is under a shade of the screen.
#define EARTH_SIDE_SHARE 0.004
vec3 earthTriplanarSides(sampler2D map, sampler2D side, float sideScale, float far) {
  vec3 p = vPositionW * 0.625;
  vec3 top = texture2DBias(map, p.xz, -0.5 * (1.0 - far)).rgb;
  if (far >= 1.0) return top;
  vec3 w = earthWeights();
  vec3 q = vPositionW * sideScale;
  // The side tile's strata and stones are for faces close by: past ~7 m they
  // hand back to the clod tile so a long hillside shows no repeat.
  float handBack = smoothstep(7.0, 18.0, gl_FragCoord.z / gl_FragCoord.w);
  vec3 sx = top, sz = top;
  if (w.x > EARTH_SIDE_SHARE) {
    if (handBack < 1.0) sx = texture2DBias(side, q.zy, -0.5).rgb;
    if (handBack > 0.0) sx = mix(sx, texture2DBias(map, p.zy, -0.5).rgb, handBack);
  }
  if (w.z > EARTH_SIDE_SHARE) {
    if (handBack < 1.0) sz = texture2DBias(side, q.xy, -0.5).rgb;
    if (handBack > 0.0) sz = mix(sz, texture2DBias(map, p.xy, -0.5).rgb, handBack);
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
// Below chalkLine (world height) a cut face is chalk rather than soil: a
// trench on the downs shows a thin brown band of topsoil over white.
export const earthDiffusePS = `${earthSampling}${cloudShadowGLSL}${groundLayersGLSL}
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
  // Chalk breaks as the earth does, and is as deep in its cracks.
  if (chalky > 0.0) soil = mix(soil, earthTriplanar(chalkDiffuse, far) * mix(1.0, clamp(soil.g / 0.45, 0.35, 1.25), 0.8 * smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y))), chalky);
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
`;
export const earthGlossPS = `
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`;
// World-space normal detail on all three axes avoids stretched dirt on steep
// crater/trench faces. Geometric normals and the authored broad normal remain.
export const earthNormalPS = `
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
  vec4 ax = vec4(0.5, 0.5, 1.0, ay.a), az = ax;
  if (w.x > EARTH_SIDE_SHARE) ax = handBack < 0.5 ? texture2DBias(cutNormal, q.zy, -0.5) : texture2DBias(earthNormal, p.zy, -0.5);
  if (w.z > EARTH_SIDE_SHARE) az = handBack < 0.5 ? texture2DBias(cutNormal, q.xy, -0.5) : texture2DBias(earthNormal, p.xy, -0.5);
  earthGlossiness = mix(ax.a*w.x + ay.a*w.y + az.a*w.z, ay.a, far);
  vec2 a = ax.rg * 2.0 - 1.0;
  vec2 b = mix(ay.rg * 2.0 - 1.0, groundLayerSlope.xy, groundLayerSlope.z);
  vec2 c = az.rg * 2.0 - 1.0;
  vec3 perturb = vec3(0.0,a.y,a.x)*w.x + vec3(b.x,0.0,b.y)*w.y + vec3(c.x,c.y,0.0)*w.z;
  dNormalW = normalize(n + (perturb - n*dot(n,perturb)) * 0.48 * (1.0 - far));
}
`;

// Where the earth's detail hands over to the cheap far read, in metres of view
// depth: [starts, done]. Low starts sooner (it has no AO or grade to hide it).
export const earthDetailRange = (quality: "low" | "medium" | "high"): [number, number] => (quality === "low" ? [18, 26] : [30, 42]);
