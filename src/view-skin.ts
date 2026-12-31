// The skin of the player's own hands, close to: the fine diamond creases of
// real skin, pores, and trench dirt that has worked into them. A small tile
// drawn here, laid over the hand made in Blender: nothing to download.
import { reliefNormals } from "./engine/render/relief-normals";

/** Metres one tile covers. */
export const skinTile = 0.05;
const hash = (x: number, y: number, s: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (u: number, v: number, n: number, s: number) => {
  const x = u * n,
    y = v * n,
    i = Math.floor(x),
    j = Math.floor(y),
    fx = (x - i) ** 2 * (3 - 2 * (x - i)),
    fy = (y - j) ** 2 * (3 - 2 * (y - j)),
    at = (a: number, b: number) => hash(a % n, b % n, s);
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
};
/** How near the edge between two cells, 0 on it: `n` cells across the tile. */
function cells(u: number, v: number, n: number, s: number) {
  const x = u * n,
    y = v * n,
    ci = Math.floor(x),
    cj = Math.floor(y);
  let a = 9,
    b = 9;
  for (let j = cj - 1; j <= cj + 1; j++)
    for (let i = ci - 1; i <= ci + 1; i++) {
      const wi = (i + n) % n,
        wj = (j + n) % n,
        d = Math.hypot(i + 0.15 + 0.7 * hash(wi, wj, s) - x, j + 0.15 + 0.7 * hash(wi, wj, s + 1) - y);
      if (d < a) [a, b] = [d, a];
      else if (d < b) b = d;
    }
  return b - a;
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function skinPixels(size = 512) {
  const heights = new Float32Array(size * size),
    diffuse = new Uint8Array(size * size * 4),
    shine = new Uint8Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        o = y * size + x,
        broad = 1 - smooth(0, 0.22, cells(u, v, 22, 3)),
        fine = 1 - smooth(0, 0.3, cells(u, v, 48, 7)),
        blotch = noise(u, v, 4, 11) * 0.6 + noise(u, v, 11, 12) * 0.4,
        dirty = smooth(0.35, 0.75, noise(u, v, 5, 13) * 0.7 + noise(u, v, 17, 14) * 0.3),
        pore = hash(x, y, 15);
      heights[o] = -broad * 0.00009 - fine * 0.00006 + blotch * 0.0001 + pore * 0.000012;
      const shade = 0.93 + (blotch - 0.5) * 0.2 - (broad * 0.07 + fine * 0.05) * (0.5 + dirty) - dirty * 0.05;
      const red = (blotch - 0.4) * 0.12;
      diffuse[o * 4] = Math.min(255, shade * (1 + red * 0.4) * 255);
      diffuse[o * 4 + 1] = shade * (1 - red * 0.6) * 255;
      diffuse[o * 4 + 2] = shade * (1 - red) * 255;
      diffuse[o * 4 + 3] = (1 - dirty * (0.03 + 0.1 * broad)) * 255;
      shine[o] = (0.36 - dirty * 0.15 - broad * 0.12) * 255;
    }
  return { diffuse, normal: reliefNormals(heights, size, size / (2 * skinTile), shine, true) };
}
