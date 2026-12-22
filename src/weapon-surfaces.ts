// Weapon surfaces: oiled walnut, blued steel and bare worn steel, drawn
// procedurally (no photos, no simulation RNG). Diffuse is authored in sRGB
// (the textures are uploaded as sRGB); normal and gloss are linear.
//
// Every texture tiles: the noise lattice wraps at the tile edge, so a stock
// or barrel shows no seam where its lathe UVs meet. On lathe parts u runs
// round the part and v along it, so grain and machining run along v.
export type WeaponSurface = "walnut" | "steel" | "edge" | "brass";
export const weaponSurfaces: WeaponSurface[] = ["walnut", "steel", "edge", "brass"];
/** What a renderer draws on the page when no worker bakes them (tests, tools). */
export const weaponSurfaceSize = 256;

const fract = (v: number) => v - Math.floor(v);
const hash2 = (x: number, y: number, seed: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
// Value noise on a lattice `px` by `py` cells that wraps at the tile edge.
function noise(u: number, v: number, px: number, py: number, seed: number) {
  const x = u * px,
    y = v * py,
    ix = Math.floor(x),
    iy = Math.floor(y),
    fx = smooth(x - ix),
    fy = smooth(y - iy);
  const x0 = ix % px,
    y0 = iy % py,
    x1 = (ix + 1) % px,
    y1 = (iy + 1) % py;
  const a = hash2(x0, y0, seed),
    b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed),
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
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t);

// Height (for the normal map), colour 0..255 sRGB and gloss 0..1 at one texel.
type Texel = { height: number; color: number[]; gloss: number };
const band = (t: number, lo: number, hi: number) => smooth(clamp01((t - lo) / (hi - lo)));
// A thin line (0..1) across the tile: `t` steps through lines, `width` in tile fractions.
const line = (t: number, width: number) => clamp01(1 - Math.abs(fract(t) - 0.5) / width);
function walnut(u: number, v: number): Texel {
  // Straight grain along the stock: the lines wander gently over its
  // length and bunch here and there across it, never swirl.
  const warp = fbm(u, v, 3, 2, 1) * 0.9 + fbm(u, v, 2, 5, 2) * 0.35;
  const rings = Math.sin((u * 26 + warp * 2.2 + Math.sin(v * Math.PI * 4 + u * 9) * 0.05) * Math.PI * 2) * 0.5 + 0.5;
  // Ring contrast wanders, so the figure is strong in places and faint in others.
  const late = Math.pow(rings, 4) * (0.35 + 0.65 * fbm(u, v, 5, 2, 6, 2));
  // Fine secondary grain between the rings.
  const fine = fbm(u, v, 90, 3, 21, 2);
  // Fiddleback: ripples across the grain in figured patches, catching the
  // light differently from one ripple to the next.
  const figured = band(fbm(u, v, 3, 2, 22, 3), 0.5, 0.7);
  const ripple = (Math.sin((v * 64 + fbm(u, v, 4, 6, 23, 2) * 5 + u * 3) * Math.PI * 2) * 0.5 + 0.5) * figured;
  // Open pores: short dark dashes running along the grain.
  const pore = clamp01((fbm(u, v, 110, 6, 3, 2) - 0.64) * 6);
  // Heartwood and paler sapwood streaks running the length of the blank.
  const heart = fbm(u, v, 4, 1, 24, 3);
  const streak = fbm(u, v, 9, 1, 4, 3);
  // Hands: broad patches darkened by sweat and linseed, and glossier for it.
  const handled = band(fbm(u, v, 2, 3, 5, 3), 0.48, 0.72);
  // Dents and dings: small crushed spots with a darker floor.
  const ding = band(fbm(u, v, 34, 22, 25, 2), 0.72, 0.86);
  // A few scratches through the oil into paler wood, at a slant to the grain.
  const scratch = line(u * 5 + v * 11 + fbm(u, v, 3, 3, 26, 2) * 0.5, 0.025) * band(noise(u, v, 7, 4, 27), 0.72, 0.85);
  const pale = [138, 92, 54],
    light = [112, 70, 40],
    dark = [58, 34, 19];
  let color = mix(pale, light, band(heart, 0.3, 0.62));
  color = mix(color, dark, clamp01(late * 0.6 + (streak - 0.3) * 0.55 + (fine - 0.5) * 0.25));
  color = color.map((c) => c * (0.94 + ripple * 0.1));
  color = mix(color, [44, 26, 15], handled * 0.45);
  color = mix(color, [34, 20, 12], pore * 0.7 + ding * 0.35);
  color = mix(color, [150, 108, 70], scratch * 0.6);
  // Oiled finish: glossier on the dense late wood and handled patches, dull in pores, dings and scratches.
  const gloss = 0.46 + late * 0.1 + ripple * 0.1 + handled * 0.2 - pore * 0.25 - ding * 0.15 - scratch * 0.25;
  return { height: late * 0.5 - pore * 0.9 + streak * 0.2 + ripple * 0.18 - ding * 1.2 - scratch * 0.5, color, gloss };
}
function steel(u: number, v: number, bare: boolean): Texel {
  // Bluing: blue-black, mottled where it took unevenly.
  const mottle = fbm(u, v, 5, 5, 11, 4);
  // Fine machining lines across the part (turned and milled), never perfectly even.
  const lines = Math.sin(v * Math.PI * 2 * 180 + fbm(u, v, 3, 40, 12, 2) * 4) * 0.5 + 0.5;
  // Wear: the bluing rubbed through in irregular patches, thinned in long
  // streaks along the part where hands and slings run, and a few scratches.
  const rub = band(fbm(u, v, 16, 10, 13, 4), bare ? 0.12 : 0.6, bare ? 0.3 : 0.86) * (bare ? 1 : 0.55 + 0.45 * fbm(u, v, 90, 60, 19, 2));
  const thin = band(fbm(u, v, 40, 3, 16, 3), 0.6, 0.8) * 0.3;
  const scratch = line(u * 9 + fbm(u, v, 2, 6, 14, 2) * 0.6, 0.007) * clamp01((noise(u, v, 9, 3, 15) - 0.7) * 6);
  const wear = clamp01(rub + thin + scratch * 0.8);
  // Pitting: rust freckles where the oil missed, dull and a touch sunken.
  const pit = band(fbm(u, v, 70, 70, 17, 2), 0.72, 0.84) * band(fbm(u, v, 4, 3, 18, 2), 0.55, 0.7);
  const blued = mix([40, 40, 42], [76, 75, 76], mottle);
  // Worn bluing goes plum-brown first, then bright where it is gone entirely.
  const worn = bare ? [112, 112, 108] : mix([84, 76, 72], [112, 111, 107], band(rub, 0.7, 1));
  let color = mix(blued, worn, wear * (bare ? 1 : 0.7)).map((c) => c * (0.94 + lines * 0.06));
  color = mix(color, [74, 46, 30], pit * 0.6);
  const gloss = (bare ? 0.74 : 0.66) + mottle * 0.06 + wear * 0.12 - (1 - lines) * 0.04 - pit * 0.45;
  return { height: lines * 0.12 - scratch * 0.8 - rub * 0.1 - pit * 0.6, color, gloss };
}
function brass(u: number, v: number): Texel {
  // Cartridge and fittings brass: drawn lines along the part, dull
  // tarnish in patches, rubbed bright where it is handled, a dent here and there.
  const drawn = fbm(u, v, 120, 4, 31, 2);
  const tarnish = band(fbm(u, v, 8, 6, 32, 4), 0.4, 0.75) * 0.7;
  const verdigris = band(fbm(u, v, 12, 12, 33, 3), 0.74, 0.86) * tarnish;
  const rubbed = band(fbm(u, v, 3, 8, 34, 3), 0.55, 0.75);
  const dent = band(fbm(u, v, 24, 18, 35, 2), 0.76, 0.88);
  let color = mix([196, 156, 84], [128, 96, 50], tarnish * (1 - rubbed * 0.7));
  color = mix(color, [98, 104, 70], verdigris * 0.6).map((c) => c * (0.95 + drawn * 0.1));
  color = mix(color, [222, 190, 118], rubbed * 0.35);
  const gloss = 0.62 + rubbed * 0.2 - tarnish * 0.22 - verdigris * 0.2 + drawn * 0.04;
  return { height: drawn * 0.2 - dent * 0.9, color, gloss };
}

/** Pixels on a side for each surface: the stock and blued steel fill the first-person view. */
export const weaponSurfaceSizes = (quality: "low" | "medium" | "high"): Record<WeaponSurface, number> =>
  quality === "high" ? { walnut: 1024, steel: 1024, edge: 512, brass: 256 } : { walnut: 512, steel: 512, edge: 256, brass: 128 };
/** Diffuse (sRGB) and normal (linear, gloss in alpha) for a surface, as the worker bakes them. */
export type WeaponSurfaceSet = { diffuse: Uint8Array; normal: Uint8Array };

// The maps are pure functions of kind and size and cost about a second each
// at 1024, so the surface worker bakes them (src/surface-bake.ts); every
// renderer that draws them on the page shares one copy. Callers only read the
// arrays (they are copied into GPU textures).
const drawn = new Map<string, WeaponSurfaceSet>();
export function weaponSurfaceMaps(kind: WeaponSurface, size = weaponSurfaceSize) {
  const key = `${kind}:${size}`;
  let maps = drawn.get(key);
  if (!maps) drawn.set(key, (maps = drawWeaponSurface(kind, size)));
  return maps;
}
export function drawWeaponSurface(kind: WeaponSurface, size: number): WeaponSurfaceSet {
  const heights = new Float32Array(size * size),
    glosses = new Uint8Array(size * size);
  const diffuse = new Uint8Array(size * size * 4),
    normal = new Uint8Array(diffuse.length);
  const texel = kind === "walnut" ? walnut : kind === "brass" ? brass : (u: number, v: number) => steel(u, v, kind === "edge");
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = texel(x / size, y / size);
      const at = y * size + x;
      heights[at] = t.height;
      for (let c = 0; c < 3; c++) diffuse[at * 4 + c] = Math.round(Math.max(0, Math.min(255, t.color[c])));
      diffuse[at * 4 + 3] = 255;
      glosses[at] = Math.round(clamp01(t.gloss) * 255);
    }
  // Normals from the height field's wrapped slopes; the same relief at any size.
  const strength = ((kind === "walnut" ? 2.2 : 1.4) * size) / 512;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const h = (i: number, j: number) => heights[((j + size) % size) * size + ((i + size) % size)];
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength,
        dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1),
        at = (y * size + x) * 4;
      normal[at] = Math.round(128 - (dx / len) * 127);
      normal[at + 1] = Math.round(128 - (dy / len) * 127);
      normal[at + 2] = Math.round(128 + 127 / len);
      normal[at + 3] = glosses[y * size + x];
    }
  return { diffuse, normal };
}

// How each weapon tint takes light. `shade` multiplies the diffuse map (the
// "dark" tint is the blued maps, blacker); gloss multiplies the gloss map.
// Steel's specular is bright and neutral (a dielectric would be ~0.04): the
// sky slides along a barrel. Oiled walnut keeps a soft warm sheen.
export const weaponLooks = {
  walnut: { shade: 1, gloss: 0.6, specular: "#2c2622", bump: 0.55 },
  steel: { shade: 1, gloss: 0.72, specular: "#585856", bump: 0.35 },
  edge: { shade: 1, gloss: 0.78, specular: "#5c5f5e", bump: 0.3 },
  dark: { shade: 0.55, gloss: 0.5, specular: "#262626", bump: 0.3 },
  // Cartridge brass: its own maps; a warm metallic specular.
  brass: { shade: 1, gloss: 0.8, specular: "#8a6c3a", bump: 0.25 },
} as Record<string, { shade: number; gloss: number; specular: string; bump: number; tint?: number[] }>;
