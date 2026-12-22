import type { ChunkPair } from "./engine/render/shader-chunks";
// Close-up wear on painted vehicle steel: tanks, the Model T and sidecars,
// and field guns. Their own colours (paint, mud up the lower hull) stay in
// vertex colours and the material; this is one tiling plate, laid over them
// in the object's own metres through a second UV set, so it sticks to a
// moving tank and never stretches with the size of a face.
// Channels, all linear 0..1: r paint shade (0.5 = as painted), g chipped
// paint (0.3+ primer, 0.7+ bare steel), b rust runs, a 1 - oil and grease.
// Render-only and pure: no simulation state, no RNG.
export const vehiclePlateSize = 512;
/** Metres one plate tile covers. */
export const vehiclePlateTile = 1.6;

const fract = (v: number) => v - Math.floor(v);
const hash2 = (x: number, y: number, seed: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const band = (t: number, lo: number, hi: number) => smooth(clamp01((t - lo) / (hi - lo)));
// Value noise on a lattice that wraps at the tile edge.
function noise(u: number, v: number, px: number, py: number, seed: number) {
  const x = u * px,
    y = v * py,
    ix = Math.floor(x),
    iy = Math.floor(y),
    fx = smooth(x - ix),
    fy = smooth(y - iy);
  const x0 = ((ix % px) + px) % px,
    y0 = ((iy % py) + py) % py,
    x1 = (x0 + 1) % px,
    y1 = (y0 + 1) % py;
  const a = hash2(x0, y0, seed),
    b = hash2(x1, y0, seed),
    c = hash2(x0, y1, seed),
    d = hash2(x1, y1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(u: number, v: number, px: number, py: number, seed: number, octaves = 4) {
  let sum = 0,
    amp = 0.5,
    total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(u, v, px, py, seed + o * 13) * amp;
    total += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / total;
}

/** One texel: v runs up (rust runs fall towards smaller v). */
export function vehiclePlateTexel(u: number, v: number) {
  // Brushed and sprayed paint: broad patches and a fine orange peel.
  const shade = 0.5 + (fbm(u, v, 5, 5, 1) - 0.5) * 0.45 + (fbm(u, v, 64, 64, 2, 2) - 0.5) * 0.12;
  // Chips cluster where boots, tools and shell splinters hit: ragged flakes
  // inside a few zones, scattered single flakes elsewhere.
  const zone = band(fbm(u, v, 4, 4, 3, 3), 0.5, 0.72);
  const flake = fbm(u, v, 22, 22, 4, 3);
  const chip = band(flake, 0.66 - zone * 0.1, 0.74 - zone * 0.1) * (0.25 + zone * 0.75);
  const core = band(flake, 0.7 - zone * 0.08, 0.8 - zone * 0.08) * zone;
  // A few long scratches through the paint.
  const scratch =
    clamp01(1 - Math.abs(fract(u * 3 + v * 7 + fbm(u, v, 3, 3, 5, 2) * 0.4) - 0.5) / 0.006) * band(noise(u, v, 5, 3, 6), 0.8, 0.9);
  // Rust starts at bare steel and a few small spots; vehiclePlatePixels
  // runs it down the plate from there.
  const spot = band(fbm(u, v, 24, 24, 7, 2), 0.73, 0.8) * 0.7;
  const rust = clamp01(Math.max(spot, core * 0.8));
  // Where a run can hang: thin streaks down the plate.
  const streak = band(fbm(u, v, 70, 3, 8, 2), 0.45, 0.75);
  // Oil and grease: dark smears in a few places.
  const oil = band(fbm(u, v, 6, 4, 9, 3), 0.66, 0.84) * 0.6;
  const height = -Math.max(chip, scratch * 0.7) * 0.8 + (fbm(u, v, 64, 64, 2, 2) - 0.5) * 0.15 - rust * 0.15;
  return { shade: clamp01(shade), chip: clamp01(Math.max(chip * 0.65 + core * 0.35, scratch * 0.75)), rust, streak, oil, height };
}

/** The plate's detail (channels above) and normal maps, RGBA8 linear. */
export function vehiclePlatePixels(size = vehiclePlateSize) {
  const detail = new Uint8Array(size * size * 4),
    normal = new Uint8Array(size * size * 4),
    heights = new Float32Array(size * size),
    sources = new Float32Array(size * size),
    streaks = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = vehiclePlateTexel(x / size, y / size),
        at = y * size + x;
      heights[at] = t.height;
      detail[at * 4] = Math.round(t.shade * 255);
      detail[at * 4 + 1] = Math.round(t.chip * 255);
      sources[at] = t.rust;
      streaks[at] = t.streak;
      detail[at * 4 + 3] = Math.round((1 - t.oil) * 255);
    }
  // Rust runs: each column carried down from the top (v runs up, so rows
  // fall), twice round so the tile wraps, fading about 15 cm below its spot.
  const decay = Math.exp(-1 / (size * 0.09));
  for (let x = 0; x < size; x++) {
    let run = 0;
    for (let pass = 0; pass < 2; pass++)
      for (let y = size - 1; y >= 0; y--) {
        const at = y * size + x;
        run = Math.max(sources[at], run * decay);
        if (pass) detail[at * 4 + 2] = Math.round(clamp01(Math.max(sources[at], run * streaks[at])) * 255);
      }
  }
  const strength = (1.6 * size) / 512;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const h = (i: number, j: number) => heights[((j + size) % size) * size + ((i + size) % size)];
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength,
        dy = (h(x, y + 1) - h(x, y - 1)) * strength,
        len = Math.hypot(dx, dy, 1),
        at = (y * size + x) * 4;
      normal[at] = Math.round(128 - (dx / len) * 127);
      normal[at + 1] = Math.round(128 - (dy / len) * 127);
      normal[at + 2] = Math.round(128 + 127 / len);
      normal[at + 3] = 255;
    }
  return { detail, normal };
}

/**
 * Second UVs for a vehicle mesh: each vertex projected on the object-space
 * plane its normal faces most, in plate tiles, with v up on every side face.
 */
export function vehicleUv1(positions: ArrayLike<number>, normals: ArrayLike<number>) {
  const uvs: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    const [ax, ay, az] = [Math.abs(normals[i]), Math.abs(normals[i + 1]), Math.abs(normals[i + 2])];
    if (ay >= ax && ay >= az) uvs.push(x / vehiclePlateTile + 0.37, z / vehiclePlateTile);
    else if (ax >= az) uvs.push(z / vehiclePlateTile + 0.61, y / vehiclePlateTile);
    else uvs.push(x / vehiclePlateTile, y / vehiclePlateTile + 0.19);
  }
  return uvs;
}

/**
 * Lines for the model wear chunk (src/model-wear.ts), after the vertex
 * colours: the plate darkens chipped paint towards primer and bare steel and
 * stains rust runs and grease, multiplying, so mud and paint colours carry on
 * through it. vehicleWear: x chips, y rust.
 */
export const vehiclePlateLines = {
  glsl: `
  #if defined(STD_DIFFUSE_TEXTURE) && defined(STD_DIFFUSEDETAIL_TEXTURE)
    // The atlas's small metal tiles stretch across whole plates: on metal
    // (tiles 4 and 6 of the 4 x 2 atlas) its pattern is flattened to its own
    // local mean, so the plate below carries the wear.
    vec2 atlasTile = floor({STD_DIFFUSE_TEXTURE_UV} * vec2(4.0, 2.0));
    if (atlasTile.y > 0.5 && (atlasTile.x < 0.5 || abs(atlasTile.x - 2.0) < 0.5)) {
      vec3 atlasMean = {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, 7.0)).rgb;
      dAlbedo *= mix(albedoTexture, atlasMean, 0.85) / max(albedoTexture, vec3(0.02));
    }
  #endif
  #ifdef STD_DIFFUSEDETAIL_TEXTURE
    vec4 plate = texture2DBias({STD_DIFFUSEDETAIL_TEXTURE_NAME}, {STD_DIFFUSEDETAIL_TEXTURE_UV}, {STD_TEXTURE_BIAS});
    dAlbedo *= 0.72 + plate.r * 0.56;
    float primer = smoothstep(0.2, 0.45, plate.g) * vehicleWear.x;
    float bare = smoothstep(0.55, 0.85, plate.g) * vehicleWear.x;
    dAlbedo *= mix(vec3(1.0), vec3(0.5, 0.3, 0.22), primer);
    dAlbedo *= mix(vec3(1.0), vec3(0.42, 0.42, 0.44), bare);
    dAlbedo *= mix(vec3(1.0), vec3(0.62, 0.32, 0.16), plate.b * vehicleWear.y);
    dAlbedo *= 0.55 + 0.45 * plate.a;
  #endif
`,
  wgsl: `
  #if defined(STD_DIFFUSE_TEXTURE) && defined(STD_DIFFUSEDETAIL_TEXTURE)
    let atlasTile = floor({STD_DIFFUSE_TEXTURE_UV} * vec2f(4.0, 2.0));
    if (atlasTile.y > 0.5 && (atlasTile.x < 0.5 || abs(atlasTile.x - 2.0) < 0.5)) {
      let atlasMean = {STD_DIFFUSE_TEXTURE_DECODE}(textureSampleBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_NAME}Sampler, {STD_DIFFUSE_TEXTURE_UV}, 7.0)).rgb;
      dAlbedo *= mix(albedoTexture, atlasMean, 0.85) / max(albedoTexture, vec3f(0.02));
    }
  #endif
  #ifdef STD_DIFFUSEDETAIL_TEXTURE
    let plate = textureSampleBias({STD_DIFFUSEDETAIL_TEXTURE_NAME}, {STD_DIFFUSEDETAIL_TEXTURE_NAME}Sampler, {STD_DIFFUSEDETAIL_TEXTURE_UV}, {STD_TEXTURE_BIAS});
    dAlbedo *= 0.72 + plate.r * 0.56;
    let primer = smoothstep(0.2, 0.45, plate.g) * uniform.vehicleWear.x;
    let bare = smoothstep(0.55, 0.85, plate.g) * uniform.vehicleWear.x;
    dAlbedo *= mix(vec3f(1.0), vec3f(0.5, 0.3, 0.22), primer);
    dAlbedo *= mix(vec3f(1.0), vec3f(0.42, 0.42, 0.44), bare);
    dAlbedo *= mix(vec3f(1.0), vec3f(0.62, 0.32, 0.16), plate.b * uniform.vehicleWear.y);
    dAlbedo *= 0.55 + 0.45 * plate.a;
  #endif
`,
};

/** The model wear chunk with the plate laid in after the vertex colours. */
export function vehicleWearChunk(modelWear: ChunkPair): ChunkPair {
  const lay = (language: keyof ChunkPair, uniform: string, soil: string) => {
    const chunk = modelWear[language],
      at = chunk.indexOf(`  dAlbedo = mix(dAlbedo, ${soil}`);
    if (at < 0) throw new Error("model wear chunk changed: no soil line to lay the plate before");
    return `${uniform}\n${chunk.slice(0, at)}${vehiclePlateLines[language]}${chunk.slice(at)}`;
  };
  return {
    glsl: lay("glsl", "uniform vec2 vehicleWear;", "wearSoil"),
    wgsl: lay("wgsl", "uniform vehicleWear: vec2f;", "uniform.wearSoil"),
  };
}
