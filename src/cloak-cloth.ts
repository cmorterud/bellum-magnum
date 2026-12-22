// The cloth of the cloaks as repeating tiles: wool twill, and the plain
// weave of proofed cotton. Colour comes from src/cloak-look.ts; a tile holds
// the threads (rgb), broad fading and staining (alpha) and their relief.
import type { CloakCloth } from "./cloak-look";

export const cloakClothSize = 256;

const lattice = (x: number, y: number, seed: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
function noise(u: number, v: number, cells: number, seed: number) {
  const x = u * cells,
    y = v * cells,
    ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy),
    at = (i: number, j: number) => lattice((ix + i) % cells, (iy + j) % cells, seed);
  return (at(0, 0) * (1 - sx) + at(1, 0) * sx) * (1 - sy) + (at(0, 1) * (1 - sx) + at(1, 1) * sx) * sy;
}
const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x)));

export function cloakClothPixels(cloth: CloakCloth, size = cloakClothSize): { diffuse: Uint8Array; normal: Uint8Array } {
  const height = new Float32Array(size * size),
    diffuse = new Uint8Array(size * size * 4),
    normal = new Uint8Array(size * size * 4),
    wool = cloth === "wool",
    turn = Math.PI * 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = y * size + x,
        broad = noise(u, v, 4, 1) * 0.5 + noise(u, v, 9, 2) * 0.3 + noise(u, v, 21, 3) * 0.2,
        fuzz = lattice(x, y, 4),
        lump = noise(u, v, 32, 5);
      let h: number, shade: number;
      if (wool) {
        // Ribs on the slant, felted over with loose fibre.
        const twill = 0.5 + 0.5 * Math.sin((u + v) * 40 * turn + (lump - 0.5) * 1.6),
          fibre = noise(u, v, 64, 6);
        h = twill * 0.55 + fibre * 0.5 + fuzz * 0.25;
        shade = 0.72 + twill * 0.12 + fibre * 0.14 + fuzz * 0.06;
      } else {
        // Threads over and under, some thicker; fine creases set in the proofing.
        const warp = Math.sin(u * 48 * turn),
          weft = Math.sin(v * 48 * turn),
          slub = noise(u, 0.5, 48, 7) * 0.5 + noise(0.5, v, 48, 8) * 0.5,
          crease = (1 - Math.abs(noise(u, v, 6, 9) * 2 - 1)) ** 14 + (1 - Math.abs(noise(u, v, 11, 10) * 2 - 1)) ** 18 * 0.6;
        h = 0.3 * (0.5 + 0.5 * warp * weft) + slub * 0.25 + crease * 0.8;
        shade = 0.78 + warp * weft * 0.06 + slub * 0.12 + fuzz * 0.04 + crease * 0.1;
      }
      height[i] = h;
      const o = i * 4;
      diffuse[o] = diffuse[o + 1] = diffuse[o + 2] = byte(shade * 255);
      diffuse[o + 3] = byte((0.5 + (broad - 0.5) * 1.7) * 255);
    }
  const bump = (wool ? 0.42 : 0.5) * 127 * (size / 256);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (dx: number, dy: number) => height[((y + dy + size) % size) * size + ((x + dx + size) % size)],
        o = (y * size + x) * 4;
      normal[o] = byte(128 - (at(1, 0) - at(-1, 0)) * bump);
      normal[o + 1] = byte(128 - (at(0, 1) - at(0, -1)) * bump);
      normal[o + 2] = normal[o + 3] = 255;
    }
  return { diffuse, normal };
}
