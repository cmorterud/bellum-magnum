// The face of dug earth: trench walls, crater sides, cut banks. One shared
// 3 m tile, drawn on the terrain's side projections (src/environment-surface.ts)
// while the top projection keeps the clod tile. Heavy clay as a spade and the
// weather leave it: broken into slabs and clods with cracks between them, ledges
// where one bed stands out over the next, clean spade cuts, stones and roots.
// All neutral brown, so the map's own vertex colour and cut tint still decide
// what earth it is.
import { reliefNormals } from "./engine/render/relief-normals";
import { finish, type Work } from "./engine/sliced-work";

const fract = (n: number) => n - Math.floor(n);
const hash = (x: number, y: number, p: number) => fract(Math.sin((((x % p) + p) % p) * 127.1 + (((y % p) + p) % p) * 311.7) * 43758.5453);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The same smooth noise as `lookNoise`, read from a table of its lattice: a
// tile asks for some fifteen million values, and working out a sine for each
// corner took most of the bake.
const noiseTable = (period: number) => {
  const lattice = Float32Array.from({ length: period * period }, (_, i) => hash(i % period, Math.floor(i / period), period));
  return (x: number, z: number) => {
    const ix = Math.floor(x),
      iz = Math.floor(z),
      fx = x - ix,
      fz = z - iz,
      u = fx * fx * (3 - 2 * fx),
      v = fz * fz * (3 - 2 * fz),
      x0 = ((ix % period) + period) % period,
      x1 = x0 + 1 === period ? 0 : x0 + 1,
      z0 = (((iz % period) + period) % period) * period,
      z1 = z0 + period === period * period ? 0 : z0 + period;
    return (lattice[z0 + x0] * (1 - u) + lattice[z0 + x1] * u) * (1 - v) + (lattice[z1 + x0] * (1 - u) + lattice[z1 + x1] * u) * v;
  };
};

/** What a point of broken earth belongs to: which piece, how far from its middle and from its edge. */
interface Piece {
  id: number;
  dx: number;
  dy: number;
  /** 0 in the crack, growing inwards, in cells. */
  edge: number;
}
/** Earth broken into `cells` pieces a side, flat-faced and angular; `squash` lays them down. */
const pieceTable = (cells: number, seed: number, squash = 1.35) => {
  const down = Math.round(cells * squash),
    table = (a: number, b: number) =>
      Float32Array.from({ length: cells * down }, (_, i) => hash((i % cells) * 1.7 + a + seed, Math.floor(i / cells) * 2.3 + b, 4099)),
    ox = table(0, 0),
    oy = table(39, 17),
    out: Piece = { id: 0, dx: 0, dy: 0, edge: 0 };
  return {
    count: cells * down,
    /** Something of its own for each piece. */
    own: (k: number) => table(k * 7 + 3, k * 13 + 5),
    at(u: number, v: number) {
      const gx = u * cells,
        gy = v * down,
        ix = Math.floor(gx),
        iy = Math.floor(gy);
      let near = 9,
        next = 9;
      for (let cy = iy - 1; cy <= iy + 1; cy++) {
        const row = ((cy + down) % down) * cells;
        for (let cx = ix - 1; cx <= ix + 1; cx++) {
          const i = row + ((cx + cells) % cells),
            dx = gx - cx - ox[i],
            dy = gy - cy - oy[i],
            d = dx * dx + dy * dy;
          if (d < near) {
            next = near;
            near = d;
            out.id = i;
            out.dx = dx;
            out.dy = dy;
          } else if (d < next) next = d;
        }
      }
      out.edge = Math.sqrt(next) - Math.sqrt(near);
      return out;
    },
  };
};

/** Each height less the mean of those within `reach`, on a tile whose edges meet. */
function above(heights: Float32Array, size: number, reach: number) {
  const pass = (from: Float32Array, step: number, line: number) => {
    const to = new Float32Array(from.length),
      n = reach * 2 + 1;
    for (let l = 0; l < size; l++) {
      const o = l * line;
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += from[o + ((k + size) % size) * step];
      for (let k = 0; k < size; k++) {
        to[o + k * step] = sum / n;
        sum += from[o + ((k + reach + 1) % size) * step] - from[o + ((k - reach + size) % size) * step];
      }
    }
    return to;
  };
  const mean = pass(pass(heights, 1, size), size, 1);
  for (let i = 0; i < mean.length; i++) mean[i] = heights[i] - mean[i];
  return mean;
}

interface Root {
  x: number;
  top: number;
  length: number;
  sway: number;
  width: number;
  lean: number;
}

/** World metres one tile covers on a side. */
export const cutEarthTile = 3;
/** Texels on a side: about 340 a metre, the clod tile's density. */
export const cutEarthSize = 1024;

export function cutEarthPixels(size = cutEarthSize) {
  return finish(cutEarthPixelsWork(size));
}
export function* cutEarthPixelsWork(size = cutEarthSize): Work<{ diffuse: Uint8Array; normal: Uint8Array }> {
  const diffuse = new Uint8Array(size * size * 4),
    height = new Float32Array(size * size),
    tones = new Float32Array(size * size),
    // How far from soil to stone a texel's colour is.
    greys = new Float32Array(size * size),
    shine = new Uint8Array(size * size);
  // Roots: a few as thick as a finger, and bunches of threads.
  const roots: Root[] = Array.from({ length: 34 }, (_, i) => {
    const thick = i < 5,
      bunch = Math.floor(i / 6);
    return {
      x: fract(hash(thick ? i : bunch + 60, 3, 97) + (thick ? 0 : (hash(i, 4, 97) - 0.5) * 0.09)),
      top: fract(hash(thick ? i : bunch + 60, 5, 97) + (thick ? 0 : hash(i, 6, 97) * 0.04)),
      length: thick ? 0.12 + hash(i, 7, 97) * 0.16 : 0.03 + hash(i, 7, 97) * 0.1,
      sway: 0.004 + hash(i, 9, 97) * 0.012,
      width: thick ? 0.0022 + hash(i, 11, 97) * 0.0018 : 0.0008 + hash(i, 11, 97) * 0.0006,
      lean: (hash(i, 13, 97) - 0.5) * 0.7,
    };
  });
  const noise4 = noiseTable(4),
    noise8 = noiseTable(8),
    noise24 = noiseTable(24),
    noise64 = noiseTable(64),
    noise256 = noiseTable(256),
    speck = Float32Array.from({ length: 8191 }, (_, i) => hash(i * 1.31, i * 0.73, 4096));
  const slabs = pieceTable(7, 1),
    clods = pieceTable(27, 2, 1.2),
    crumbs = pieceTable(76, 3, 1.1);
  const [slabX, slabY, slabHigh] = [0, 1, 2].map(slabs.own),
    [clodX, clodY, clodHigh, clodStone] = [0, 1, 2, 3].map(clods.own),
    [crumbX, crumbY, crumbHigh, crumbStone] = [0, 1, 2, 3].map(crumbs.own);
  const beds = 5,
    bedTones = Float64Array.from({ length: beds }, (_, n) => (hash(n, 1, 5) - 0.5) * 0.2);
  for (let y = 0; y < size; y++) {
    if (y % 8 === 0) yield;
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        o = y * size + x;
      const broad = noise4(u * 4, v * 4),
        coarse = noise8(u * 8, v * 8),
        other = noise8(u * 8 + 3, v * 8 + 1),
        middle = noise24(u * 24 + 5, v * 24),
        fine = noise64(u * 64 + 11, v * 64),
        grain = (noise256(u * 256, v * 256) + speck[(x * 7 + y * 131) % speck.length]) * 0.5;
      // Pieces' edges are ragged.
      const ru = u + (middle - 0.5) * 0.024 + (fine - 0.5) * 0.009,
        rv = v + (noise24(u * 24, v * 24 + 9) - 0.5) * 0.016 + (noise64(u * 64, v * 64 + 7) - 0.5) * 0.008;
      // Beds, one standing out over the next: the overhang throws the shade.
      const bedV = (v + (broad - 0.5) * 0.13 + (coarse - 0.5) * 0.05 + (middle - 0.5) * 0.014) * beds,
        bed = Math.floor(bedV),
        inBed = bedV - bed,
        tone0 = bedTones[((bed % beds) + beds) % beds],
        tone1 = bedTones[(((bed + 1) % beds) + beds) % beds],
        ledge = smooth(0.35, 0.65, other),
        lip = smooth(0, 0.8, inBed) * (1 - smooth(0.93, 0.985, inBed)) * ledge;
      let h = lip * 6,
        tone = 0.72 + tone0 + (tone1 - tone0) * smooth(0.8, 1, inBed) + (coarse - 0.5) * 0.12 + (middle - 0.5) * 0.08,
        grey = 0;
      // Where the spade went down clean and it has not crumbled since.
      const cut = smooth(0.585, 0.68, noise4(u * 4 + 2, v * 4 + 1) * 0.6 + coarse * 0.4),
        broken = 1 - cut;
      // Slabs, split from each other by cracks that open and close.
      const slab = slabs.at(ru, rv);
      h +=
        ((slabX[slab.id] - 0.5) * slab.dx + (slabY[slab.id] - 0.5) * slab.dy) * 4 * broken * smooth(0, 0.3, slab.edge) +
        slabHigh[slab.id] * 3 * smooth(0, 0.35, slab.edge) * broken;
      const crack = smooth(0.03 + middle * 0.04, 0, slab.edge) * smooth(0.6, 0.8, noise8(u * 8 + 5, v * 8 + 6)) * broken;
      h -= crack * 2.2;
      tone -= crack * 0.2;
      // Clods in them.
      const falling = smooth(0.3, 0.55, broad * 0.45 + other * 0.55) * broken,
        clod = clods.at(ru, rv),
        stone = clodStone[clod.id] < 0.03 ? smooth(0.12, 0.2, clod.edge) : 0;
      if (stone > 0) {
        h += (1.7 + (clodX[clod.id] - 0.5) * clod.dx * 5 + (clodY[clod.id] - 0.5) * clod.dy * 5) * stone;
        tone += (0.5 + clodHigh[clod.id] * 0.18 + (fine - 0.5) * 0.16 - tone) * stone;
        grey = stone;
      } else {
        const there = smooth(0.5, 0.95, clodHigh[clod.id]),
          seat = clodStone[clod.id] < 0.03 ? smooth(0.03, 0.12, clod.edge) : 0;
        h +=
          (((clodX[clod.id] - 0.5) * clod.dx + (clodY[clod.id] - 0.5) * clod.dy) * 2.5 * there +
            // Lumps, rounded by rain, and not all of them there.
            Math.sqrt(Math.min(0.6, clod.edge)) * 10 * there) *
            (0.2 + 0.8 * falling) *
            (0.25 + 0.75 * broken) -
          seat * 0.8;
        tone += there * 0.04 * falling - seat * 0.12;
      }
      // Crumbs, thick where it is falling away, and the smallest stones.
      const crumb = crumbs.at(ru + (fine - 0.5) * 0.004, rv),
        pebble = crumbStone[crumb.id] < 0.022 && stone === 0 ? smooth(0.1, 0.24, crumb.edge) : 0,
        loose = smooth(0.34, 0.6, noise8(u * 8 + 1, v * 8 + 4) * 0.6 + middle * 0.4) * broken * (1 - stone);
      if (pebble > 0) {
        h += (0.9 + crumbHigh[crumb.id] * 0.4) * pebble;
        tone += (0.52 + crumbHigh[crumb.id] * 0.22 - tone) * pebble;
        grey = Math.max(grey, pebble);
      } else {
        h +=
          (((crumbX[crumb.id] - 0.5) * crumb.dx + (crumbY[crumb.id] - 0.5) * crumb.dy) * 1.2 +
            Math.sqrt(Math.min(0.6, crumb.edge)) * (0.3 + smooth(0.45, 1, crumbHigh[crumb.id]) * 4.6)) *
          (0.35 + 0.65 * loose);
        tone += (crumbHigh[crumb.id] - 0.5) * 0.08 * loose;
      }
      // A spade's cuts lie side by side, each hollow across and scored by its edge.
      if (cut > 0.01) {
        const spit = v * 7 + (broad - 0.5) * 0.8,
          row = Math.floor(spit),
          across = u * 15 + hash(((row % 7) + 7) % 7, 21, 7) * 15 + (coarse - 0.5) * 0.8 + (middle - 0.5) * 0.12 + fract(spit) * 0.35,
          inCut = across - Math.floor(across),
          foot = smooth(0.1, 0, fract(spit)),
          hollow = (inCut - 0.5) ** 2 * 4,
          ridge = smooth(0.07, 0, Math.min(inCut, 1 - inCut)),
          worn = 0.25 + 0.75 * smooth(0.35, 0.7, noise24(u * 24 + 2, v * 24 + 3) * 0.5 + other * 0.5),
          score = noise256(across * 9, v * 9) - 0.5;
        h += cut * (hollow * 2 + foot * 1.6 + inCut * 2.2 * smooth(1, 0.86, inCut) + score * 0.5) * worn;
        tone += cut * (0.05 + score * 0.1 - (ridge * 0.05 + foot * 0.05) * worn);
      }
      let root = 0,
        thread = 0;
      for (const r of roots) {
        let below = r.top - v;
        if (below < 0) below += 1;
        if (below > r.length) continue;
        const away = fract(u - r.x + 0.5) - 0.5;
        if (away > 0.12 || away < -0.12) continue;
        const along = below / r.length,
          line = Math.sin(below * 60 + r.x * 90) * r.sway * along + r.lean * below + (middle - 0.5) * 0.008,
          w = r.width * (1 - along * 0.7),
          d = Math.abs(away - line);
        if (d > w * 2.2) continue;
        root = Math.max(root, smooth(w, w * 0.4, d));
        thread = Math.max(thread, smooth(w * 2.2, w, d));
      }
      h += root * 1.3 + grain * 0.55 + (fine - 0.5) * 1.3 + (noise64(u * 128, v * 128) - 0.5) * 0.9 * (1 - grey);
      // Rain has run down it.
      const run = smooth(0.55, 0.8, noise64(u * 64 + middle * 1.2, v * 4) * 0.6 + noise24(u * 24 + 7, v * 4) * 0.4);
      h -= run * 0.7;
      tone += run * 0.05 + (grain - 0.5) * 0.17 - (thread - root) * 0.14;
      tone += (0.44 - tone) * root * 0.8;
      height[o] = h;
      tones[o] = tone;
      greys[o] = grey * (1 - root);
      shine[o] = 12 + (1 - coarse) * 16 + grey * 34 + cut * 26 + root * 12;
    }
  }
  yield;
  // Light finds what stands out and not what lies behind it, at three reaches.
  const scale = size / 1024,
    near = above(height, size, Math.max(1, Math.round(3 * scale)));
  yield;
  const about = above(height, size, Math.max(1, Math.round(11 * scale)));
  yield;
  const wide = above(height, size, Math.max(1, Math.round(34 * scale)));
  yield;
  for (let o = 0; o < tones.length; o++) {
    const out = near[o] * 0.075 + about[o] * 0.07 + wide[o] * 0.05,
      tone = Math.max(
        0.12,
        Math.min(1, tones[o] * (1 + (out < 0 ? (1.25 * out) / (1 - out * 1.1) : (0.55 * out) / (1 + out * 1.6))) + 0.035),
      ),
      grey = greys[o],
      i = o * 4;
    diffuse[i] = tone * (255 - grey * 13);
    diffuse[i + 1] = tone * (235 - grey * 3);
    diffuse[i + 2] = tone * (202 + grey * 16);
    diffuse[i + 3] = 255;
  }
  return { diffuse, normal: reliefNormals(height, size, 0.95 * scale, shine) };
}
