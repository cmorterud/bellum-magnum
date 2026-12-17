// Weapon surfaces: oiled walnut, blued steel and bare worn steel, drawn
// procedurally (no photos, no simulation RNG). Diffuse is authored in sRGB
// (the textures are uploaded as sRGB); normal and gloss are linear.
//
// Every texture tiles: the noise lattice wraps at the tile edge, so a stock
// or barrel shows no seam where its lathe UVs meet. On lathe parts u runs
// round the part and v along it, so grain and machining run along v.
export type WeaponSurface = "walnut" | "steel" | "edge";
export const weaponSurfaceSize = 384;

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
function walnut(u: number, v: number): Texel {
  // Growth rings stretched along the stock, bent by a slow warp: the figure.
  // Straight grain along the stock: the lines wander gently over its
  // length and bunch here and there across it, never swirl.
  const warp = fbm(u, v, 3, 2, 1) * 0.9 + fbm(u, v, 2, 5, 2) * 0.35;
  const rings = Math.sin((u * 26 + warp * 2.2 + Math.sin(v * Math.PI * 4 + u * 9) * 0.05) * Math.PI * 2) * 0.5 + 0.5;
  // Ring contrast wanders, so the figure is strong in places and faint in others.
  const late = Math.pow(rings, 4) * (0.35 + 0.65 * fbm(u, v, 5, 2, 6, 2));
  // Open pores: short dark dashes running along the grain.
  const pore = clamp01((fbm(u, v, 110, 6, 3, 2) - 0.64) * 6);
  // Darker streaks and handling grime in broad patches.
  const streak = fbm(u, v, 9, 1, 4, 3);
  const grime = clamp01((fbm(u, v, 3, 3, 5, 3) - 0.45) * 2.2);
  const light = [112, 72, 43],
    dark = [56, 33, 19];
  let color = mix(light, dark, clamp01(late * 0.55 + (streak - 0.3) * 0.6 + grime * 0.3));
  color = mix(color, [34, 20, 12], pore * 0.7);
  // Oiled finish: glossier on the dense late wood, dull in the pores and grime.
  const gloss = 0.5 + late * 0.1 - pore * 0.25 - grime * 0.12;
  return { height: late * 0.5 - pore * 0.9 + streak * 0.2, color, gloss };
}
function steel(u: number, v: number, bare: boolean): Texel {
  // Bluing: near black with a cold blue cast, mottled where it took unevenly.
  const mottle = fbm(u, v, 5, 5, 11, 4);
  // Fine machining lines across the part (turned and milled), never perfectly even.
  const lines = Math.sin(v * Math.PI * 2 * 180 + fbm(u, v, 3, 40, 12, 2) * 4) * 0.5 + 0.5;
  // Wear: the bluing rubbed through to grey steel in irregular patches and
  // a few long scratches along the part.
  const rub = clamp01((fbm(u, v, 16, 10, 13, 4) - (bare ? 0.08 : 0.7)) * 5);
  const scratch =
    clamp01(1 - Math.abs(fract(u * 9 + fbm(u, v, 2, 6, 14, 2) * 0.6) - 0.5) * 70) * clamp01((noise(u, v, 9, 3, 15) - 0.7) * 6);
  const wear = clamp01(rub + scratch * 0.8);
  const blued = mix([33, 33, 33], [58, 57, 56], mottle);
  const color = mix(blued, bare ? [118, 120, 117] : [74, 75, 75], wear * (bare ? 1 : 0.7)).map((c) => c * (0.94 + lines * 0.06));
  const gloss = (bare ? 0.74 : 0.66) + mottle * 0.06 + wear * 0.12 - (1 - lines) * 0.04;
  return { height: lines * 0.25 - scratch * 0.8 - rub * 0.1, color, gloss };
}

// The maps are pure functions of kind and size and cost ~0.3 s each to draw,
// so every renderer (each map load, each test scene) shares one copy.
// Callers only read the arrays (they are copied into GPU textures).
const drawn = new Map<string, ReturnType<typeof drawWeaponSurface>>();
export function weaponSurfaceMaps(kind: WeaponSurface, size = weaponSurfaceSize) {
  const key = `${kind}:${size}`;
  let maps = drawn.get(key);
  if (!maps) drawn.set(key, (maps = drawWeaponSurface(kind, size)));
  return maps;
}
function drawWeaponSurface(kind: WeaponSurface, size: number) {
  const heights = new Float32Array(size * size);
  const diffuse = new Uint8Array(size * size * 4),
    normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        t = kind === "walnut" ? walnut(u, v) : steel(u, v, kind === "edge");
      const at = y * size + x;
      heights[at] = t.height;
      diffuse.set([...t.color.map((c) => Math.round(Math.max(0, Math.min(255, c)))), 255], at * 4);
      const g = Math.round(clamp01(t.gloss) * 255);
      gloss.set([g, g, g, 255], at * 4);
    }
  // Normals from the height field's wrapped slopes.
  const strength = ((kind === "walnut" ? 2.2 : 1.4) * size) / 512;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const h = (i: number, j: number) => heights[((j + size) % size) * size + ((i + size) % size)];
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength,
        dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      normal.set(
        [Math.round(128 - (dx / len) * 127), Math.round(128 - (dy / len) * 127), Math.round(128 + 127 / len), 255],
        (y * size + x) * 4,
      );
    }
  return { diffuse, normal, gloss };
}

// How each weapon tint takes light. `shade` multiplies the diffuse map (the
// "dark" tint is the blued maps, blacker); gloss multiplies the gloss map.
// Steel's specular is bright and neutral (a dielectric would be ~0.04): the
// sky slides along a barrel. Oiled walnut keeps a soft warm sheen.
export const weaponLooks = {
  walnut: { shade: 1, gloss: 0.6, specular: "#2c2622", bump: 0.55 },
  steel: { shade: 1, gloss: 0.7, specular: "#36383a", bump: 0.35 },
  edge: { shade: 1, gloss: 0.78, specular: "#5c5f5e", bump: 0.3 },
  dark: { shade: 0.55, gloss: 0.5, specular: "#26292c", bump: 0.3 },
  // Cartridge brass: the bare-steel maps tinted warm.
  brass: { shade: 1, gloss: 0.8, specular: "#6b5530", bump: 0.2, tint: [1.15, 0.86, 0.45] },
} as Record<string, { shade: number; gloss: number; specular: string; bump: number; tint?: number[] }>;
