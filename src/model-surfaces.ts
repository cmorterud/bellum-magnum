import { limbFold } from "./cloth-folds";

// Shared neutral surface atlas: vertex/material tint supplies faction colors.
// Padded tiles keep uniforms, skin and equipment on one corpse material. Where
// each lies in the 4 x 2 grid, and its side: bare steel and flat colour need no fine
// detail, so they share one place.
export const modelTiles = {
  cloth: [0, 0, 1],
  webbing: [1, 0, 1],
  leather: [2, 0, 1],
  skin: [3, 0, 1],
  metal: [0, 1, 1],
  walnut: [1, 1, 1],
  folds: [2, 1, 1],
  steel: [3, 1, 0.5],
  solid: [3.5, 1, 0.5],
} as const satisfies Record<string, readonly [number, number, number]>;
export type ModelSurface = keyof typeof modelTiles;
export const modelSurfaces = Object.keys(modelTiles) as ModelSurface[];
export const modelAtlasSize = { width: 2048, height: 1024 };
export function modelUV(u: number, v: number, surface: ModelSurface): [number, number] {
  const [x, y, side] = modelTiles[surface],
    pad = 3 / 128;
  return [(x + side * (pad + u * (1 - 2 * pad))) / 4, (y + side * (pad + v * (1 - 2 * pad))) / 2];
}
export function modelSurfaceFor(name: string): ModelSurface {
  if (/^bare /.test(name)) return "skin";
  if (/^(upper arm|forearm|thigh|shin)$/.test(name)) return "folds";
  if (/eye|cartridge|recognition|armband|brow|moustache/.test(name)) return "solid";
  if (/helmet|button|buckle|canister|mess tin|gamelle|rivet|badge/.test(name)) return "metal";
  if (/helve|haft/.test(name)) return "walnut";
  if (/hand|head|nose|ear|chin|neck|wrist|\blip\b/.test(name)) return "skin";
  if (/boot|pouch|strap|flap|scabbard|spade|peak/.test(name)) return "leather";
  if (/belt|pack|blanket|webbing|bag|bottle|canteen|sling|carrier/.test(name)) return "webbing";
  return "cloth";
}
// Tileable value noise on a period-`cells` lattice, so each tile wraps
// round a part without a seam.
const lattice = (() => {
  const t = new Float32Array(256 * 256);
  for (let i = 0; i < t.length; i++) {
    const n = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    t[i] = n - Math.floor(n);
  }
  return t;
})();
// Adds one row of it, `v` up the tile, to `out`: `weight` times its value at each texel.
function addNoise(out: Float64Array, v: number, cells: number, seed: number, weight: number) {
  const y = v * cells,
    iy = Math.floor(y),
    fy = y - iy,
    sy = fy * fy * (3 - 2 * fy),
    ox = seed * 37,
    oy = seed * 59,
    y0 = (((iy % cells) + oy) & 255) << 8,
    y1 = ((((iy + 1) % cells) + oy) & 255) << 8;
  let ix = -1,
    a = 0,
    b = 0,
    c = 0,
    d = 0;
  for (let i = 0; i < texels; i++) {
    const x = (i / texels) * cells,
      cell = Math.floor(x);
    if (cell !== ix) {
      ix = cell;
      const x0 = (ix + ox) & 255,
        x1 = (((ix + 1) % cells) + ox) & 255;
      a = lattice[y0 + x0];
      b = lattice[y0 + x1];
      c = lattice[y1 + x0];
      d = lattice[y1 + x1];
    }
    const fx = x - ix,
      sx = fx * fx * (3 - 2 * fx);
    out[i] += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * weight;
  }
}
const texels = 512;
/**
 * So many octaves of noise at (u, v), 0 to 1, `u` a whole texel round. Worked out
 * a row at a time and the last row kept: a tile is drawn along its rows, and
 * texel by texel this was most of a second.
 */
const octaves = (weights: number[]) => {
  const total = weights.reduce((sum, w) => sum + w, 0),
    // Up to 64 cells and 128 seeds, at full length: a sparse array is slow to read.
    rows = new Array<{ v: number; row: Float64Array } | undefined>(65 * 128).fill(undefined);
  return (u: number, v: number, cells: number, seed: number) => {
    const key = cells * 128 + seed,
      kept = (rows[key] ??= { v: NaN, row: new Float64Array(texels) });
    if (kept.v !== v) {
      kept.v = v;
      kept.row.fill(0);
      for (const [i, weight] of weights.entries()) addNoise(kept.row, v, cells << i, seed + i, weight);
    }
    return kept.row[u * texels] / total;
  };
};
const noise = octaves([1]);
const fbm = octaves([4, 2, 1]);
// Five octaves: the broad shape plus the fine break-up a 512 px tile needs.
const fbm5 = octaves([16, 8, 4, 2, 1]);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/**
 * One texel of a tile: `h` height (for the normal map), `shade` (0..1 grey,
 * multiplied by the part's tint), `shine` (0..255 gloss) and `grime` (0..1,
 * how much of the map's soil lies on it: stored as 1 - alpha and laid on in
 * the material's shader with the map's own soil colour, src/render/materials.ts).
 * `u` runs round a part, `v` from its bottom (0) to its top (1).
 */
interface Texel {
  h: number;
  shade: number;
  shine: number;
  grime: number;
}
type TileFn = (x: number, y: number, u: number, v: number, t: Texel) => void;

// Soil that gathers at a part's lower edge (hems, cuffs, the bottom of a
// shin over the boot, a puttee's lower turns), broken into splashes.
function hemGrime(u: number, v: number, seed: number) {
  // Well above the hem there is none, and nothing to work out.
  if (v >= 0.55) return 0;
  const edge = v < 0.4 ? 1 - smooth(0.0, 0.18 + noise(u, v, 6, seed) * 0.22, v) : 0,
    splash = smooth(0.64, 0.8, fbm(u, v, 20, seed + 3)) * (1 - smooth(0.1, 0.55, v)),
    smear = edge && smooth(0.35, 0.75, fbm5(u, v, 8, seed + 5));
  return clamp01(edge * smear * 0.75 + splash * 0.55);
}

// Wool serge: a 45 degree twill (period 4 texels round the part), felted
// fibre fuzz, dye that faded unevenly, a darker side seam, pilled and
// worn-shiny patches, and soil at the hem.
function serge(hash: (x: number, y: number) => number, x: number, y: number, u: number, v: number, t: Texel) {
  const twill = Math.sin(((x + y) * Math.PI) / 2) * 0.5 + 0.5,
    rib = Math.sin((x * Math.PI) / 2) * 0.5 + 0.5,
    fuzz = hash(x * 0.7, y * 1.3),
    felt = fbm5(u, v, 16, 3),
    fade = fbm5(u, v, 3, 21),
    seam = Math.exp(-(Math.min(u, 1 - u) ** 2) * 900),
    pill = smooth(0.66, 0.8, fbm(u, v, 24, 33)),
    worn = smooth(0.58, 0.78, fbm5(u, v, 5, 41)),
    damp = smooth(0.6, 0.8, fbm5(u, v, 3, 47));
  t.h = twill * 0.5 + rib * 0.12 + fuzz * 0.22 + felt * 0.5 - seam * 0.6 + pill * 0.2;
  t.shade =
    0.72 + twill * 0.1 + fuzz * 0.07 + (felt - 0.5) * 0.14 + (fade - 0.5) * 0.34 - seam * 0.16 + worn * 0.1 - pill * 0.04 - damp * 0.14;
  t.shine = 14 + twill * 10 + worn * 40 + damp * 20;
  t.grime = hemGrime(u, v, 51);
}

const tiles: Record<ModelSurface, { bump: number; texel: (T: number, hash: (x: number, y: number) => number, wool: TileFn) => TileFn }> = {
  // Wool serge, creased a little everywhere.
  cloth: {
    bump: 0.11,
    texel: (_, _hash, wool) => (x, y, u, v, t) => {
      wool(x, y, u, v, t);
      // Compression folds: creases that run round a part, bunched toward its
      // ends, wandering and broken.
      const bunch = 0.45 + 0.55 * Math.max(1 - smooth(0.0, 0.35, v), smooth(0.65, 1, v)),
        wander = noise(u, v, 4, 37) * 5 + noise(u, v, 8, 39) * 1.5,
        crease = (1 - Math.abs(Math.sin(v * Math.PI * 7 + wander))) ** 4 * smooth(0.4, 0.7, fbm(u, v, 3, 43)) * bunch;
      t.h += crease * 7;
      t.shade -= crease * 0.16;
    },
  },
  // The same serge on an arm or a leg, which folds it where it bends (src/cloth-folds.ts).
  folds: {
    bump: 0.11,
    texel: (_, _hash, wool) => {
      const f = { height: 1, depth: 0 };
      return (x, y, u, v, t) => {
        wool(x, y, u, v, t);
        limbFold(u, v, noise, f);
        const low = 1 - f.height;
        t.h += f.height * f.depth * 44;
        // Little light gets into a crease; the roll beside it is rubbed paler.
        t.shade += f.depth * (0.16 * f.height ** 3 - 0.55 * low * low - 0.06);
        t.shine += f.depth * f.height * 8;
      };
    },
  },
  // Cotton webbing: tight ribs along the strap, bound edges, sweat and oil stains.
  webbing: {
    bump: 0.12,
    texel: (_, hash) => (x, y, u, v, t) => {
      const rib = Math.abs(Math.sin((y * Math.PI) / 3)),
        weft = Math.sin((x * Math.PI) / 2) * 0.5 + 0.5,
        edge = Math.exp(-(Math.min(u, 1 - u) ** 2) * 500),
        stain = smooth(0.55, 0.85, fbm5(u, v, 4, 61)),
        fray = hash(x, y);
      t.h = rib * 0.7 + weft * 0.25 + fray * 0.12 + edge * 0.3;
      t.shade = 0.74 + rib * 0.1 + weft * 0.05 + fray * 0.06 + edge * 0.06 - stain * 0.18 + (fbm(u, v, 3, 67) - 0.5) * 0.12;
      t.shine = 20 + stain * 30;
      t.grime = hemGrime(u, v, 71) * 0.6;
    },
  },
  // Leather: pebbled grain, deep creases, pale scuffs, dubbin shine,
  // stitched edges, and the boots' muddy welts.
  leather: {
    bump: 0.09,
    texel: (_, hash) => (x, y, u, v, t) => {
      const grain = fbm(u, v, 64, 5),
        crease = 1 - Math.abs(fbm5(u, v, 6, 11) * 2 - 1),
        fold = 1 - Math.abs(noise(u, v * 0.5, 9, 13) * 2 - 1),
        scuff = smooth(0.6, 0.8, fbm5(u, v, 10, 17)),
        e = Math.min(u, 1 - u),
        stitch = e < 0.055 && e > 0.035 && y % 8 < 4 ? 1 : 0,
        wear = Math.exp(-(Math.min(v, 1 - v) ** 2) * 160);
      t.h = grain * 0.5 - crease ** 8 * 1.2 - fold ** 12 * 0.6 + hash(x, y) * 0.1 - stitch * 0.4;
      t.shade = 0.66 + grain * 0.12 - crease ** 8 * 0.22 + scuff * 0.2 + wear * 0.1 - stitch * 0.18 + (fbm(u, v, 3, 19) - 0.5) * 0.16;
      t.shine = 70 + grain * 40 - crease ** 8 * 60 - scuff * 50;
      t.grime = hemGrime(u, v, 81) * 0.8;
    },
  },
  // Skin: pores, ruddy and sallow blotches, a little dirt in the creases.
  skin: {
    bump: 0.02,
    texel: (_, hash) => (x, y, u, v, t) => {
      const pore = hash(x, y),
        blotch = fbm5(u, v, 6, 7),
        dirt = smooth(0.62, 0.86, fbm5(u, v, 9, 9));
      t.h = fbm(u, v, 48, 7) * 0.4 + pore * 0.25;
      t.shade = 0.86 + (blotch - 0.5) * 0.16 + pore * 0.03 - dirt * 0.12;
      t.shine = 28 + (1 - blotch) * 22;
      t.grime = dirt * 0.35;
    },
  },
  // Painted steel (helmets, tins, buckles): sand-stippled matt paint,
  // dents, chips to dark metal with bright rims, scratches and rust bloom.
  metal: {
    bump: 0.05,
    texel: (_, hash) => (x, y, u, v, t) => {
      const stipple = hash(x, y),
        dent = fbm5(u, v, 4, 13),
        chipField = fbm5(u, v, 36, 41),
        chip = chipField > 0.7 ? 1 : 0,
        rim = chipField > 0.665 && !chip ? 1 : 0,
        scratch = Math.abs(Math.sin(u * 61 + v * 23 + noise(u, v, 4, 43) * 6)) > 0.9985 ? 1 : 0,
        rust = smooth(0.64, 0.82, fbm5(u, v, 7, 47));
      t.h = dent * 0.8 + stipple * 0.25 - chip * 0.3 - scratch * 0.2;
      t.shade = 0.76 + stipple * 0.08 + (dent - 0.5) * 0.1 - chip * 0.38 + rim * 0.1 + scratch * 0.09 - rust * 0.12;
      t.shine = chip || scratch ? 170 : 55 + stipple * 30 + dent * 20 - rust * 30;
      t.grime = rust * 0.35 + hemGrime(u, v, 91) * 0.3;
    },
  },
  // Walnut tool handles: grain lines with figure, oil-dark where held.
  walnut: {
    bump: 0.04,
    texel: (_, hash) => (x, y, u, v, t) => {
      const ring = Math.sin(u * 140 + Math.sin(v * 6.28) * 3 + fbm(u, v, 5, 3) * 9) * 0.5 + 0.5,
        held = smooth(0.3, 0.7, fbm(u, v, 2, 5));
      t.h = ring * 0.6 + hash(x, y) * 0.1;
      t.shade = 0.64 + ring * 0.2 + hash(x, y) * 0.04 - held * 0.12;
      t.shine = 60 + held * 60;
      t.grime = 0;
    },
  },
  // Bare steel: brushed and worn bright.
  steel: {
    bump: 0.02,
    texel: (_, hash) => (x, y, u, v, t) => {
      const brush = hash(x * 0.2, y * 3);
      t.h = brush * 0.3;
      t.shade = 0.8 + brush * 0.1 + (fbm(u, v, 4, 23) - 0.5) * 0.12;
      t.shine = 140 + brush * 60;
      t.grime = 0;
    },
  },
  // Flat colour for eyes, armbands and badges: tint alone.
  solid: {
    bump: 0,
    texel: (_, hash) => (x, y, _u, _v, t) => {
      t.h = 0;
      t.shade = 0.94 + hash(x, y) * 0.04;
      t.shine = 40;
      t.grime = 0;
    },
  },
};

// The atlas as pixels. Each tile is a height field (weave, grain, creases, dents), its
// shade, its shine and its grime (alpha, see Texel above).
export function modelSurfaceAtlas(atlasSize = modelAtlasSize) {
  const { width, height } = atlasSize,
    unit = width / 4,
    diffuse = new Uint8Array(width * height * 4),
    normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length);
  // Per-texel noise keyed on 512-texel coordinates, so a smaller atlas
  // (tests) is the same picture at lower resolution.
  const hash = (x: number, y: number) => lattice[(Math.floor(y) & 255) * 256 + (Math.floor(x * 1.618 + y * 0.37) & 255)];
  const field = new Float32Array((unit + 2) * (unit + 2)),
    texel: Texel = { h: 0, shade: 1, shine: 30, grime: 0 };
  // Two tiles are of the one wool: woven once, worn twice.
  const woven = new Float32Array(unit * unit * 4).fill(NaN);
  const wool: TileFn = (x, y, u, v, t) => {
    const i = (Math.round(v * unit) * unit + Math.round(u * unit)) * 4;
    if (Number.isNaN(woven[i])) {
      serge(hash, x, y, u, v, t);
      woven[i] = t.h;
      woven[i + 1] = t.shade;
      woven[i + 2] = t.shine;
      woven[i + 3] = t.grime;
    } else {
      t.h = woven[i];
      t.shade = woven[i + 1];
      t.shine = woven[i + 2];
      t.grime = woven[i + 3];
    }
  };
  for (const kind of modelSurfaces) {
    const [left, top, side] = modelTiles[kind],
      T = unit * side,
      scale = T / 512,
      place = (x: number, y: number) => ((top * unit + y) * width + left * unit + x) * 4,
      byte = (n: number) => Math.round(clamp01(n) * 255);
    const spec = tiles[kind],
      at = spec.texel(T, hash, wool);
    for (let y = -1; y <= T; y++)
      for (let x = -1; x <= T; x++) {
        const wx = (x + T) % T,
          wy = (y + T) % T,
          u = wx / T,
          v = wy / T;
        at(wx / scale, wy / scale, u, v, texel);
        field[(y + 1) * (T + 2) + x + 1] = texel.h;
        if (x >= 0 && y >= 0 && x < T && y < T) {
          const o = place(x, y);
          diffuse[o] = diffuse[o + 1] = diffuse[o + 2] = byte(texel.shade);
          diffuse[o + 3] = byte(1 - clamp01(texel.grime));
          gloss[o] = gloss[o + 1] = gloss[o + 2] = Math.round(Math.max(0, Math.min(255, texel.shine)));
          gloss[o + 3] = 255;
        }
      }
    const bump = spec.bump * 4 * 127 * scale;
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const o = place(x, y),
          gx = field[(y + 1) * (T + 2) + x + 2] - field[(y + 1) * (T + 2) + x],
          gy = field[(y + 2) * (T + 2) + x + 1] - field[y * (T + 2) + x + 1];
        normal[o] = Math.round(Math.max(0, Math.min(255, 128 - gx * bump)));
        normal[o + 1] = Math.round(Math.max(0, Math.min(255, 128 - gy * bump)));
        normal[o + 2] = normal[o + 3] = 255;
      }
  }
  return { diffuse, normal, gloss };
}

// The renderer's copy when no worker baked one (tests, tools, the fallback
// path): one atlas per page, since it is a pure function and takes most of a second.
let shared: ReturnType<typeof modelSurfaceAtlas> | undefined;
export const sharedModelAtlas = () => (shared ??= modelSurfaceAtlas());
