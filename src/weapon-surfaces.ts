// Weapon surfaces: oiled walnut, blued steel and bare worn steel, drawn
// procedurally (no photos, no simulation RNG). Diffuse is authored in sRGB
// (the textures are uploaded as sRGB); normal and gloss are linear.
//
// Every texture tiles: the noise lattice wraps at the tile edge, so a stock
// or barrel shows no seam where its lathe UVs meet. On lathe parts u runs
// round the part and v along it, so grain and machining run along v.
import { reliefNormals } from "./engine/render/relief-normals";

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
// Value noise on lattices that wrap at the tile edge, `px` by `py` cells and
// twice as fine each octave. A surface is drawn a row at a time, so a whole
// row is worked out when `v` changes, and kept.
type Field = (u: number, v: number) => number;
// Texels on a side of the surface being drawn.
let side = 0;
function fbm(px: number, py: number, seed: number, octaves = 4): Field {
  const texels = side,
    row = new Float64Array(texels),
    value = new Float64Array(px << (octaves - 1)),
    // For each octave and texel: the cell it is in, and how far across, eased.
    cell = new Uint16Array(texels * octaves),
    across = new Float64Array(texels * octaves);
  let at = Number.NaN,
    total = 0;
  for (let o = 0; o < octaves; o++) {
    total += 0.5 ** (o + 1);
    for (let i = 0; i < texels; i++) {
      const x = (i / texels) * (px << o);
      cell[o * texels + i] = Math.floor(x);
      across[o * texels + i] = smooth(x - Math.floor(x));
    }
  }
  const turn = (v: number) => {
    at = v;
    row.fill(0);
    for (let o = 0; o < octaves; o++) {
      const columns = px << o,
        rows = py << o,
        amp = 0.5 ** (o + 1),
        first = o * texels,
        y = v * rows,
        iy = Math.floor(y),
        fy = smooth(y - iy);
      for (let ix = 0; ix < columns; ix++) {
        const a = hash2(ix, iy % rows, seed + o * 13);
        value[ix] = a + (hash2(ix, (iy + 1) % rows, seed + o * 13) - a) * fy;
      }
      for (let i = 0; i < texels; i++) {
        const ix = cell[first + i],
          a = value[ix];
        row[i] += (a + (value[ix + 1 === columns ? 0 : ix + 1] - a) * across[first + i]) * amp;
      }
    }
  };
  return (u, v) => {
    if (v !== at) turn(v);
    return row[u * texels] / total;
  };
}
const noise = (px: number, py: number, seed: number) => fbm(px, py, seed, 1);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
type Colour = [number, number, number];
/** Each texel's colour is mixed in place: a megapixel of them makes no arrays. */
const set = (c: Colour, [r, g, b]: Colour) => {
  c[0] = r;
  c[1] = g;
  c[2] = b;
};
const lay = (c: Colour, over: Colour, t: number) => {
  c[0] += (over[0] - c[0]) * t;
  c[1] += (over[1] - c[1]) * t;
  c[2] += (over[2] - c[2]) * t;
};
const times = (c: Colour, k: number) => {
  c[0] *= k;
  c[1] *= k;
  c[2] *= k;
};

// Height (for the normal map), colour 0..255 sRGB and gloss 0..1 at one texel.
/** `color` is the same array every time. */
type Texel = { height: number; color: Colour; gloss: number };
const band = (t: number, lo: number, hi: number) => smooth(clamp01((t - lo) / (hi - lo)));
// A thin line (0..1) across the tile: `t` steps through lines, `width` in tile fractions.
const line = (t: number, width: number) => clamp01(1 - Math.abs(fract(t) - 0.5) / width);
const pale: Colour = [138, 92, 54],
  light: Colour = [112, 70, 40],
  dark: Colour = [58, 34, 19],
  sweat: Colour = [44, 26, 15],
  hollow: Colour = [34, 20, 12],
  scratched: Colour = [150, 108, 70];
function walnut(): (u: number, v: number) => Texel {
  const warpAt = fbm(3, 2, 1),
    warpAt2 = fbm(2, 5, 2),
    lateAt = fbm(5, 2, 6, 2),
    fineAt = fbm(90, 3, 21, 2),
    figuredAt = fbm(3, 2, 22, 3),
    rippleAt = fbm(4, 6, 23, 2),
    poreAt = fbm(110, 6, 3, 2),
    heartAt = fbm(4, 1, 24, 3),
    streakAt = fbm(9, 1, 4, 3),
    handledAt = fbm(2, 3, 5, 3),
    dingAt = fbm(34, 22, 25, 2),
    scratchAt = fbm(3, 3, 26, 2),
    scratchAt2 = noise(7, 4, 27),
    color: Colour = [0, 0, 0];
  return (u, v) => {
    // Straight grain along the stock: the lines wander gently over its
    // length and bunch here and there across it, never swirl.
    const warp = warpAt(u, v) * 0.9 + warpAt2(u, v) * 0.35;
    const rings = Math.sin((u * 26 + warp * 2.2 + Math.sin(v * Math.PI * 4 + u * 9) * 0.05) * Math.PI * 2) * 0.5 + 0.5;
    // Ring contrast wanders, so the figure is strong in places and faint in others.
    const late = Math.pow(rings, 4) * (0.35 + 0.65 * lateAt(u, v));
    // Fine secondary grain between the rings.
    const fine = fineAt(u, v);
    // Fiddleback: ripples across the grain in figured patches, catching the
    // light differently from one ripple to the next.
    const figured = band(figuredAt(u, v), 0.5, 0.7);
    const ripple = (Math.sin((v * 64 + rippleAt(u, v) * 5 + u * 3) * Math.PI * 2) * 0.5 + 0.5) * figured;
    // Open pores: short dark dashes running along the grain.
    const pore = clamp01((poreAt(u, v) - 0.64) * 6);
    // Heartwood and paler sapwood streaks running the length of the blank.
    const heart = heartAt(u, v);
    const streak = streakAt(u, v);
    // Hands: broad patches darkened by sweat and linseed, and glossier for it.
    const handled = band(handledAt(u, v), 0.48, 0.72);
    // Dents and dings: small crushed spots with a darker floor.
    const ding = band(dingAt(u, v), 0.72, 0.86);
    // A few scratches through the oil into paler wood, at a slant to the grain.
    const scratch = line(u * 5 + v * 11 + scratchAt(u, v) * 0.5, 0.025) * band(scratchAt2(u, v), 0.72, 0.85);
    set(color, pale);
    lay(color, light, band(heart, 0.3, 0.62));
    lay(color, dark, clamp01(late * 0.6 + (streak - 0.3) * 0.55 + (fine - 0.5) * 0.25));
    times(color, 0.94 + ripple * 0.1);
    lay(color, sweat, handled * 0.45);
    lay(color, hollow, pore * 0.7 + ding * 0.35);
    lay(color, scratched, scratch * 0.6);
    // Oiled finish: glossier on the dense late wood and handled patches, dull in pores, dings and scratches.
    const gloss = 0.46 + late * 0.1 + ripple * 0.1 + handled * 0.2 - pore * 0.25 - ding * 0.15 - scratch * 0.25;
    return { height: late * 0.5 - pore * 0.9 + streak * 0.2 + ripple * 0.18 - ding * 1.2 - scratch * 0.5, color, gloss };
  };
}
const blueBlack: Colour = [40, 40, 42],
  slate: Colour = [76, 75, 76],
  bright: Colour = [112, 112, 108],
  plum: Colour = [84, 76, 72],
  gone: Colour = [112, 111, 107],
  rust: Colour = [74, 46, 30];
function steel(bare: boolean): (u: number, v: number) => Texel {
  const mottleAt = fbm(5, 5, 11, 4),
    linesAt = fbm(3, 40, 12, 2),
    rubAt = fbm(16, 10, 13, 4),
    rubAt2 = fbm(90, 60, 19, 2),
    thinAt = fbm(40, 3, 16, 3),
    scratchAt = fbm(2, 6, 14, 2),
    scratchAt2 = noise(9, 3, 15),
    pitAt = fbm(70, 70, 17, 2),
    pitAt2 = fbm(4, 3, 18, 2),
    color: Colour = [0, 0, 0],
    worn: Colour = [0, 0, 0];
  return (u, v) => {
    // Bluing: blue-black, mottled where it took unevenly.
    const mottle = mottleAt(u, v);
    // Fine machining lines across the part (turned and milled), never perfectly even.
    const lines = Math.sin(v * Math.PI * 2 * 180 + linesAt(u, v) * 4) * 0.5 + 0.5;
    // Wear: the bluing rubbed through in irregular patches, thinned in long
    // streaks along the part where hands and slings run, and a few scratches.
    const rub = band(rubAt(u, v), bare ? 0.12 : 0.6, bare ? 0.3 : 0.86) * (bare ? 1 : 0.55 + 0.45 * rubAt2(u, v));
    const thin = band(thinAt(u, v), 0.6, 0.8) * 0.3;
    const scratch = line(u * 9 + scratchAt(u, v) * 0.6, 0.007) * clamp01((scratchAt2(u, v) - 0.7) * 6);
    const wear = clamp01(rub + thin + scratch * 0.8);
    // Pitting: rust freckles where the oil missed, dull and a touch sunken.
    const pit = band(pitAt(u, v), 0.72, 0.84) * band(pitAt2(u, v), 0.55, 0.7);
    // Worn bluing goes plum-brown first, then bright where it is gone entirely.
    set(worn, bare ? bright : plum);
    if (!bare) lay(worn, gone, band(rub, 0.7, 1));
    set(color, blueBlack);
    lay(color, slate, mottle);
    lay(color, worn, wear * (bare ? 1 : 0.7));
    times(color, 0.94 + lines * 0.06);
    lay(color, rust, pit * 0.6);
    const gloss = (bare ? 0.74 : 0.66) + mottle * 0.06 + wear * 0.12 - (1 - lines) * 0.04 - pit * 0.45;
    return { height: lines * 0.12 - scratch * 0.8 - rub * 0.1 - pit * 0.6, color, gloss };
  };
}
const polished: Colour = [196, 156, 84],
  tarnished: Colour = [128, 96, 50],
  verdigrised: Colour = [98, 104, 70],
  handledBright: Colour = [222, 190, 118];
function brass(): (u: number, v: number) => Texel {
  const drawnAt = fbm(120, 4, 31, 2),
    tarnishAt = fbm(8, 6, 32, 4),
    verdigrisAt = fbm(12, 12, 33, 3),
    rubbedAt = fbm(3, 8, 34, 3),
    dentAt = fbm(24, 18, 35, 2),
    color: Colour = [0, 0, 0];
  return (u, v) => {
    // Cartridge and fittings brass: drawn lines along the part, dull
    // tarnish in patches, rubbed bright where it is handled, a dent here and there.
    const drawn = drawnAt(u, v);
    const tarnish = band(tarnishAt(u, v), 0.4, 0.75) * 0.7;
    const verdigris = band(verdigrisAt(u, v), 0.74, 0.86) * tarnish;
    const rubbed = band(rubbedAt(u, v), 0.55, 0.75);
    const dent = band(dentAt(u, v), 0.76, 0.88);
    set(color, polished);
    lay(color, tarnished, tarnish * (1 - rubbed * 0.7));
    lay(color, verdigrised, verdigris * 0.6);
    times(color, 0.95 + drawn * 0.1);
    lay(color, handledBright, rubbed * 0.35);
    const gloss = 0.62 + rubbed * 0.2 - tarnish * 0.22 - verdigris * 0.2 + drawn * 0.04;
    return { height: drawn * 0.2 - dent * 0.9, color, gloss };
  };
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
  const diffuse = new Uint8Array(size * size * 4);
  side = size;
  const texel = kind === "walnut" ? walnut() : kind === "brass" ? brass() : steel(kind === "edge");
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
  return { diffuse, normal: reliefNormals(heights, size, strength, glosses, true) };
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
