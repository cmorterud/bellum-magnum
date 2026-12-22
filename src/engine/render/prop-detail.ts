// Close-up detail for everything drawn in a flat colour (crates, posts,
// boxes, carts, furniture, loose kit): those meshes have no UVs, so one
// shared weathering tile is projected on them in world space (three planes,
// blended by the normal) and faded in only within a few metres of the eye,
// where flat colour reads as plastic. Past the fade the colour is exactly as
// before. Render-only and pure.
// Channels, linear 0..1: r grain (0.5 = as painted), g grime, b streaks down.
export const propDetailSize = 512;
/** Metres one tile covers. */
export const propDetailTile = 1.2;
/** Metres from the eye over which the detail fades out. */
export const propDetailFade = [6, 14] as const;

const hash2 = (x: number, y: number, seed: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const band = (t: number, lo: number, hi: number) => smooth(clamp01((t - lo) / (hi - lo)));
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

export function propDetailTexel(u: number, v: number) {
  // Grain at three scales: broad mottling, a fibrous middle, fine speckle.
  const grain =
    0.5 + (fbm(u, v, 4, 4, 1, 3) - 0.5) * 0.5 + (fbm(u, v, 40, 14, 2, 2) - 0.5) * 0.35 + (noise(u, v, 160, 160, 3) - 0.5) * 0.18;
  // Grime gathered in patches.
  const grime = band(fbm(u, v, 5, 5, 4, 4), 0.5, 0.8);
  // Rain streaks: thin and long on side faces (v is up there).
  const streak = band(fbm(u, v, 48, 2, 5, 2), 0.55, 0.8) * band(fbm(u, v, 3, 3, 6, 2), 0.4, 0.65);
  return { grain: clamp01(grain), grime, streak };
}

export function propDetailPixels(size = propDetailSize) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = propDetailTexel(x / size, y / size),
        at = (y * size + x) * 4;
      data[at] = Math.round(t.grain * 255);
      data[at + 1] = Math.round(t.grime * 255);
      data[at + 2] = Math.round(t.streak * 255);
      data[at + 3] = 255;
    }
  return data;
}

/** The engine's flat (or vertex-coloured) diffuse with the detail faded in near the eye (prop_eye). */
export const propDetailDiffusePS = {
  glsl: `
uniform vec3 material_diffuse;
uniform sampler2D prop_detail;
uniform vec3 prop_eye;
void getAlbedo() {
  dAlbedo = material_diffuse.rgb;
  #ifdef STD_DIFFUSE_VERTEX
    dAlbedo *= saturate(vVertexColor.{STD_DIFFUSE_VERTEX_CHANNEL});
  #endif
  float near = 1.0 - smoothstep(${propDetailFade[0].toFixed(1)}, ${propDetailFade[1].toFixed(1)}, distance(vPositionW, prop_eye));
  if (near > 0.0) {
    vec3 w = abs(dVertexNormalW);
    w /= max(w.x + w.y + w.z, 0.001);
    vec3 p = vPositionW / ${propDetailTile.toFixed(2)};
    vec3 t = texture2D(prop_detail, p.zy).rgb * w.x + texture2D(prop_detail, p.xz).rgb * w.y + texture2D(prop_detail, p.xy).rgb * w.z;
    // Streaks only run down side faces.
    float side = 1.0 - w.y;
    float shade = (0.76 + t.r * 0.48) * (1.0 - t.g * 0.22) * (1.0 - t.b * 0.25 * side);
    // Mean about 1 over the tile, so the fade never shifts the colour.
    dAlbedo *= mix(1.0, shade / 0.945, near);
  }
}
`,
  wgsl: `
uniform material_diffuse: vec3f;
var prop_detail: texture_2d<f32>;
var prop_detailSampler: sampler;
uniform prop_eye: vec3f;
@diagnostic(off, derivative_uniformity)
fn getAlbedo() {
  dAlbedo = uniform.material_diffuse.rgb;
  #ifdef STD_DIFFUSE_VERTEX
    dAlbedo *= saturate(vVertexColor.{STD_DIFFUSE_VERTEX_CHANNEL});
  #endif
  let near = 1.0 - smoothstep(${propDetailFade[0].toFixed(1)}, ${propDetailFade[1].toFixed(1)}, distance(vPositionW, uniform.prop_eye));
  if (near > 0.0) {
    var w = abs(dVertexNormalW);
    w /= max(w.x + w.y + w.z, 0.001);
    let p = vPositionW / ${propDetailTile.toFixed(2)};
    let t = textureSample(prop_detail, prop_detailSampler, p.zy).rgb * w.x + textureSample(prop_detail, prop_detailSampler, p.xz).rgb * w.y + textureSample(prop_detail, prop_detailSampler, p.xy).rgb * w.z;
    let side = 1.0 - w.y;
    let shade = (0.76 + t.r * 0.48) * (1.0 - t.g * 0.22) * (1.0 - t.b * 0.25 * side);
    dAlbedo *= mix(1.0, shade / 0.945, near);
  }
}
`,
};
