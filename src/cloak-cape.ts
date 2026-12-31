// What a whole cloak looks like laid flat, over the weave of src/cloak-cloth.ts:
// the long folds that hang from the shoulders, the pulls between them, creases,
// seams, a darned patch, and how far the mud has splashed. Its folds are too
// fine for the cloth's own corners, so light finds them here. One for wool and
// one for proofed cotton; every army's cut lays its own sheet on it.
import type { CloakCloth } from "./cloak-look";

/** Metres of cloth the picture shows, across and down. */
const wide = 1.5,
  tall = 1;
/** Times the weave repeats across the picture and down it, 0.34 m each. */
export const weaves = [wide / 0.34, tall / 0.34] as const;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const bell = (x: number) => Math.exp(-x * x);
const dice = (seed: number) => () => {
  seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
  const t = Math.imul(seed ^ (seed >>> 12), 0x297a2d39);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
};
const lattice = (x: number, y: number, seed: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, y: number, seed: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    fx = (x - i) ** 2 * (3 - 2 * (x - i)),
    fy = (y - j) ** 2 * (3 - 2 * (y - j));
  return (
    (lattice(i, j, seed) * (1 - fx) + lattice(i + 1, j, seed) * fx) * (1 - fy) +
    (lattice(i, j + 1, seed) * (1 - fx) + lattice(i + 1, j + 1, seed) * fx) * fy
  );
}

/** 1 on the edges between flat pieces of all sizes, as in crumpled sheeting, 0 within them. */
function facets(x: number, y: number, seed: number) {
  const ci = Math.floor(x),
    cj = Math.floor(y);
  let a = 9,
    b = 9;
  for (let j = cj - 1; j <= cj + 1; j++)
    for (let i = ci - 1; i <= ci + 1; i++) {
      const d = Math.hypot(i + lattice(i, j, seed) - x, j + lattice(i, j, seed + 50) - y);
      if (d < a) [a, b] = [d, a];
      else if (d < b) b = d;
    }
  return Math.max(0, 1 - (b - a) / 0.3) ** 1.6;
}

/** A fold: its middle, which way it runs (0 straight down), how long, wide and high it is, and how it bows. Metres. */
interface Fold {
  x: number;
  y: number;
  lean: number;
  long: number;
  wide: number;
  high: number;
  bow: number;
}
function folds(wool: boolean): Fold[] {
  const roll = dice(wool ? 1914 : 1916),
    out: Fold[] = [],
    either = () => (roll() - 0.5) * 2;
  // Down from the shoulders, fanning out as the cloth widens; no two alike.
  let x = -0.5;
  for (let i = 0; x < 0.5; i++, x += 0.045 + roll() * 0.055) {
    const broad = 0.6 + roll() * 1.1;
    out.push({
      x: x * wide,
      y: 0.72 + either() * 0.18,
      lean: x * 0.32 + either() * 0.08,
      long: 0.55 + roll() * 0.5,
      wide: (wool ? 0.021 : 0.016) * broad,
      high: (wool ? 0.012 : 0.009) * broad * (0.6 + roll() * 0.6),
      bow: either() * 0.3,
    });
  }
  // Slack that sags from a shoulder toward the middle of the back.
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1;
    out.push({
      x: side * (0.16 + roll() * 0.12),
      y: 0.17 + i * 0.04 + roll() * 0.03,
      lean: side * -(0.8 + roll() * 0.4),
      long: 0.3 + roll() * 0.2,
      wide: 0.018 + roll() * 0.012,
      high: 0.005 + roll() * 0.004,
      bow: side * (0.4 + roll() * 0.8),
    });
  }
  return out;
}

const cells = 384;
function foldHeights(wool: boolean) {
  const heights = new Float32Array(cells * cells),
    across = wide / cells,
    down = tall / cells;
  for (const f of folds(wool)) {
    const s = Math.sin(f.lean),
      c = Math.cos(f.lean),
      reach = f.long / 2 + f.wide * 3;
    const from = Math.max(0, Math.floor((f.y - reach) / down)),
      to = Math.min(cells - 1, Math.ceil((f.y + reach) / down)),
      left = Math.max(0, Math.floor((f.x - reach + wide / 2) / across)),
      right = Math.min(cells - 1, Math.ceil((f.x + reach + wide / 2) / across));
    for (let j = from; j <= to; j++)
      for (let i = left; i <= right; i++) {
        const px = (i + 0.5) * across,
          py = (j + 0.5) * down,
          // Nothing in cloth runs straight.
          x = px - wide / 2 - f.x + (noise(px * 5, py * 4, 31) - 0.5) * 0.05 + (noise(px * 13, py * 10, 32) - 0.5) * 0.016,
          y = py - f.y,
          l = x * s + y * c,
          k = (l / f.long) * 2;
        if (k * k >= 1) continue;
        const end = (1 - k * k) ** 1.4,
          t = (x * c - y * s - f.bow * l * l) / (f.wide * (0.55 + 0.45 * end));
        // Cloth rolls over and turns under on one side; proofed cotton breaks where wool bends.
        const crown = wool ? bell(t) : Math.max(0, 1 - Math.abs(t) * 0.8) ** 1.3;
        const o = j * cells + i,
          h = f.high * end * (crown - 0.6 * bell((t + 1.25) * 1.9)),
          was = heights[o];
        // Where two meet, the greater swallows the less.
        heights[o] = (was * Math.abs(was) + h * Math.abs(h)) / (Math.abs(was) + Math.abs(h) + 1e-6);
      }
  }
  // Crumples between: sharp in proofed cotton, soft in wool.
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const x = i * across + (noise(i * across * 7, j * down * 7, 33) - 0.5) * 0.12,
        y = j * down + (noise(i * across * 7, j * down * 7, 34) - 0.5) * 0.12,
        ridge = (n: number, seed: number, power: number) => (1 - Math.abs(2 * noise(x * n, y * n * 0.8, seed) - 1)) ** power,
        patchy = smooth(0.3, 0.7, noise(x * 4, y * 3, 35));
      heights[j * cells + i] += wool
        ? 0.0022 * ridge(9, 36, 3) * patchy
        : (0.0026 * facets(x * 7, y * 5, 36) + 0.0014 * facets(x * 17, y * 13, 37)) * (0.3 + 0.7 * patchy);
    }
  return heights;
}

export type CapeBake = `cape-${CloakCloth}-${number}`;
export const capeBake = (cloth: CloakCloth, fine: boolean): CapeBake => `cape-${cloth}-${fine ? 1024 : 512}`;

/**
 * Red: how much light gets to it (0.5 as on flat cloth). Blue: how readily mud reaches it.
 * Green and alpha: its slope down and across, as PlayCanvas reads a normal map of two channels.
 */
export function capePixels(cloth: CloakCloth, size: number): Uint8Array {
  const wool = cloth === "wool",
    coarse = foldHeights(wool),
    heights = new Float32Array(size * size),
    out = new Uint8Array(size * size * 4),
    lit = new Float32Array(size * size);
  const at = (x: number, y: number) => {
    const i = Math.max(0, Math.min(cells - 1.001, x)),
      j = Math.max(0, Math.min(cells - 1.001, y)),
      i0 = Math.floor(i),
      j0 = Math.floor(j),
      fx = i - i0,
      fy = j - j0,
      o = j0 * cells + i0;
    return (coarse[o] * (1 - fx) + coarse[o + 1] * fx) * (1 - fy) + (coarse[o + cells] * (1 - fx) + coarse[o + cells + 1] * fx) * fy;
  };
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const o = j * size + i,
        gx = ((i + 0.5) / size) * cells - 0.5,
        gy = ((j + 0.5) / size) * cells - 0.5,
        x = ((i + 0.5) / size - 0.5) * wide,
        y = ((j + 0.5) / size) * tall;
      let h = at(gx, gy);
      // Against what lies a hand's breadth round it, and close by.
      const far = (at(gx - 9, gy) + at(gx + 9, gy) + at(gx, gy - 13) + at(gx, gy + 13)) / 4,
        near = (at(gx - 3, gy) + at(gx + 3, gy) + at(gx, gy - 4) + at(gx, gy + 4)) / 4,
        deep = (h - far) * 95 + (h - near) * 160;
      let light = 0.5 + (deep < 0 ? (0.62 * deep) / (1.3 - deep) : (0.4 * deep) / (1.3 + deep));
      light += (noise(x * 14, y * 14, 21) - 0.5) * 0.1 + (noise(x * 46, y * 46, 22) - 0.5) * 0.07;
      const wander = (noise(y * 9, 3, 23) - 0.5) * 0.006;
      // Two breadths sewn together down the back, the seam laid over and stitched twice.
      const seam = x - 0.004 - wander * 0.3;
      h += 0.0011 * smooth(0.011, 0.008, seam) * smooth(-0.001, 0.001, seam);
      light -= 0.3 * bell(seam / 0.0016);
      for (const row of [0.003, 0.008]) light += Math.abs(seam - row) < 0.0011 ? ((y / 0.007) % 1 < 0.62 ? 0.12 : -0.16) : 0;
      if (!wool)
        // A groundsheet is carried folded, and keeps the marks.
        for (const d of [x - 0.27 - wander, x + 0.26 - wander, y - 0.36 - wander, y - 0.68 + wander]) {
          const worn = 0.4 + 0.6 * noise(x * 20 + 5, y * 20, 24);
          h += 0.0016 * Math.max(0, 1 - Math.abs(d) / 0.007) * worn;
          light += 0.1 * bell(d / 0.0024) * worn;
        }
      // A tear mended with a square of the same cloth.
      const px = Math.abs(x + 0.21 + (y - 0.74) * 0.12),
        py = Math.abs(y - 0.74 - (x + 0.21) * 0.09),
        rim = Math.max(px / 0.052, py / 0.043);
      if (rim < 1.12) {
        h += 0.0012 * smooth(1.02, 0.97, rim);
        light += rim < 1 ? 0.045 : 0;
        light -= 0.26 * bell((rim - 1.015) / 0.02);
        if (rim > 0.86 && rim < 0.92) light += ((px > py ? y : x) / 0.009 + 40) % 1 < 0.6 ? 0.13 : -0.12;
      }
      heights[o] = h + (noise(x * 120, y * 120, 25) - 0.5) * 0.0003;
      lit[o] = light;
      // Drops thrown up by his heels: big ones low down, fine ones above.
      const drop = noise(x * 34, y * 26, 26) * 0.5 + noise(x * 90, y * 70, 27) * 0.32 + noise(x * 9, y * 5, 28) * 0.36 - 0.09;
      out[o * 4 + 2] = Math.round(clamp(0.5 + (drop - 0.5) * 1.7) * 255);
    }
  const strengthX = size / (2 * wide),
    strengthY = size / (2 * tall);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const o = j * size + i,
        dx = (heights[o - (i ? 1 : 0)] - heights[o + (i + 1 < size ? 1 : 0)]) * strengthX,
        dy = (heights[o - (j ? size : 0)] - heights[o + (j + 1 < size ? size : 0)]) * strengthY,
        length = Math.sqrt(dx * dx + dy * dy + 1);
      out[o * 4] = Math.round(clamp(lit[o]) * 255);
      out[o * 4 + 1] = Math.round(128 + (dy / length) * 127);
      out[o * 4 + 3] = Math.round(128 + (dx / length) * 127);
    }
  return out;
}
