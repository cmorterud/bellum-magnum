import { reliefNormals } from "./engine/render/relief-normals";

// Deterministic presentation noise. Never consumes the simulation's random stream.
const fract = (n: number) => n - Math.floor(n);
// Corners of the lattice worked out lately: neighbouring points share theirs, and the sine is most of the cost.
const kept = 8192,
  keptX = new Int32Array(kept),
  keptZ = new Int32Array(kept),
  corners = new Float64Array(kept).fill(-1);
const cornerValue = (a: number, b: number) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
const corner = (a: number, b: number) => {
  const i = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & (kept - 1);
  if (keptX[i] === a && keptZ[i] === b && corners[i] >= 0) return corners[i];
  keptX[i] = a;
  keptZ[i] = b;
  const value = cornerValue(a, b);
  // A corner too far out for the table's whole numbers is not kept.
  corners[i] = keptX[i] === a && keptZ[i] === b ? value : -1;
  return value;
};
// A tile's corners come round again, so each size of tile has them all in a table.
const tiles = new Map<number, Float64Array>();
let lastTile = 0,
  lastCorners: Float64Array = new Float64Array(0);
function tileCorners(period: number, periodZ: number) {
  const key = period * 4096 + periodZ;
  if (key === lastTile) return lastCorners;
  let table = tiles.get(key);
  if (!table)
    tiles.set(key, (table = Float64Array.from({ length: period * periodZ }, (_, i) => cornerValue(i % period, Math.floor(i / period)))));
  lastTile = key;
  return (lastCorners = table);
}
export const lookNoise = (x: number, z: number, period = 0, periodZ = period): number => {
  const ix = Math.floor(x),
    iz = Math.floor(z),
    fx = x - ix,
    fz = z - iz;
  const u = fx * fx * (3 - 2 * fx),
    v = fz * fz * (3 - 2 * fz);
  if (!period)
    return (corner(ix, iz) * (1 - u) + corner(ix + 1, iz) * u) * (1 - v) + (corner(ix, iz + 1) * (1 - u) + corner(ix + 1, iz + 1) * u) * v;
  const table = tileCorners(period, periodZ),
    x0 = ((ix % period) + period) % period,
    x1 = x0 + 1 === period ? 0 : x0 + 1,
    row = ((iz % periodZ) + periodZ) % periodZ,
    z0 = row * period,
    z1 = row + 1 === periodZ ? 0 : z0 + period;
  return (table[z0 + x0] * (1 - u) + table[z0 + x1] * u) * (1 - v) + (table[z1 + x0] * (1 - u) + table[z1 + x1] * u) * v;
};
export type SurfaceKind = "mud" | "wood" | "bark" | "plaster" | "floorboards";
export function surfacePixels(kind: SurfaceKind, size = 256) {
  const diffuse = new Uint8Array(size * size * 4),
    gloss = new Uint8Array(diffuse.length);
  const heights = new Float32Array(size * size);
  const isWood = kind === "wood" || kind === "floorboards";
  const paint = kind === "plaster" ? limeRender : kind === "bark" ? oldBark : isWood ? sawnWood : wetMud,
    green = kind === "bark" ? 244 : isWood ? 246 : 252,
    blue = kind === "bark" ? 220 : isWood ? 226 : 245,
    texel: SurfaceTexel = { tone: 0, height: 0, shine: 0, planks: kind === "floorboards" };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = (y * size + x) * 4;
      paint(u, v, lookNoise(u * 8, v * 8, 8), lookNoise(u * 64, v * 64, 64), texel);
      const tone = Math.max(0, Math.min(0.98, texel.tone));
      diffuse[i] = tone * 255;
      diffuse[i + 1] = tone * green;
      diffuse[i + 2] = tone * blue;
      diffuse[i + 3] = 255;
      heights[y * size + x] = texel.height;
      gloss[i] = gloss[i + 1] = gloss[i + 2] = texel.shine;
      gloss[i + 3] = 255;
    }
  return { diffuse, normal: reliefNormals(heights, size, 2), gloss };
}
interface SurfaceTexel {
  tone: number;
  height: number;
  shine: number;
  /** Seams between boards. */
  planks: boolean;
}
type Paint = (u: number, v: number, large: number, grain: number, t: SurfaceTexel) => void;
const sawnWood: Paint = (u, v, large, grain, t) => {
  const ridge = Math.sin(u * Math.PI * 2 * 23 + large * 4 + Math.sin(v * Math.PI * 4) * 0.6),
    knot = Math.sin(v * Math.PI * 2) * Math.sin(u * Math.PI * 2 * 3),
    split = Math.max(0, 1 - Math.abs(Math.sin(u * Math.PI * 2 * 13 + large * 2 + knot * 0.5)) / 0.045),
    pore = Math.max(0, grain - 0.65) * 0.4,
    seam = t.planks && (u * 8) % 1 < 0.025 ? 1 : 0;
  t.tone = -0.13 * seam + 0.7 + large * 0.1 + ridge * 0.025 + grain * 0.045 - split * 0.12 - pore * 0.5;
  t.height = ridge * 0.025 + grain * 0.02 - split * 0.06 - seam * 0.1;
  t.shine = 20;
};
const wetMud: Paint = (u, v, large, grain, t) => {
  t.tone = 0.63 + large * 0.3 + grain * 0.16 - Math.max(0, lookNoise(u * 32, v * 32, 32) - 0.64) * 0.5;
  t.height = large * 0.5 + grain * 0.25;
  t.shine = 22 + Math.max(0, 0.5 - large) * 210;
};
// Old bark: long plates between deep furrows that part and join again,
// each plate its own tone and cracked across.
const oldBark: Paint = (u, v, large, grain, t) => {
  const wander = lookNoise(u * 12, v * 6, 12, 6) * 1.6,
    furrow = 1 - Math.abs(2 * lookNoise(u * 44 + wander, v * 8, 44, 8) - 1),
    crackAcross = 1 - Math.abs(2 * lookNoise(u * 40, v * 44, 40, 44) - 1),
    fissure = Math.min(1, Math.max(0, (furrow - 0.6) / 0.32)) + 0.4 * Math.max(0, (crackAcross - 0.86) / 0.14),
    plate = lookNoise(u * 44 + 7, v * 14, 44, 14);
  t.tone = 0.46 + large * 0.14 + plate * 0.2 + grain * 0.12 - fissure * 0.34;
  t.height = grain * 0.12 + plate * 0.3 - fissure * 0.85;
  t.shine = 9;
};
// Rough lime render: swirled trowel work, hairline crazing, a fine
// crack or two, pits and grime, all small enough not to show a repeat.
const limeRender: Paint = (u, v, large, grain, t) => {
  const swirl = lookNoise(u * 18 + 4, v * 18, 18),
    craze = Math.max(0, 1 - Math.abs(Math.sin(u * Math.PI * 40 + swirl * 9 + Math.sin(v * Math.PI * 26) * 1.3)) / 0.05),
    crack = Math.max(0, 1 - Math.abs(Math.sin(u * Math.PI * 10 + large * 7 + Math.sin(v * Math.PI * 6) * 1.6)) / 0.02),
    pits = Math.max(0, lookNoise(u * 128, v * 128, 128) - 0.8) * 2;
  t.tone =
    0.8 +
    grain * 0.12 -
    large * 0.14 +
    (swirl - 0.5) * 0.08 -
    craze * 0.05 -
    crack * 0.14 -
    pits * 0.2 -
    Math.max(0, Math.sin(u * 31 + large * 4) * Math.sin(v * 23 + large * 7) - 0.94) * 3;
  t.height = grain * 0.05 + large * 0.03 + swirl * 0.05 - crack * 0.08 - craze * 0.02 - pits * 0.08;
  t.shine = 12;
};
export function dustPixels(size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1),
        v = y / (size - 1),
        r = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2);
      const billow = lookNoise(u * 7 + 11, v * 7 + 19) * 0.65 + lookNoise(u * 19, v * 19) * 0.35;
      const edge = Math.max(0, Math.min(1, (1 - r) / 0.42));
      const alpha = edge * edge * (3 - 2 * edge) * Math.max(0, (billow - 0.18) / 0.82);
      const shade = 198 + billow * 57;
      data.set([shade, shade, shade, alpha * 255], (y * size + x) * 4);
    }
  return data;
}
export function overcastPixels(width = 512, height = 256) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / (height - 1),
        // PlayCanvas sphere UVs put the upper hemisphere in v < 0.5.
        high = Math.max(0, (0.5 - v) * 2);
      const cloud = lookNoise(u * 12, v * 12, 12) * 0.7 + lookNoise(u * 32, v * 32, 32) * 0.3;
      const brightness = high * (cloud - 0.45) * 38;
      data.set([164 - high * 26 + brightness, 176 - high * 24 + brightness, 183 - high * 20 + brightness, 255], (y * width + x) * 4);
    }
  return data;
}
// Broad wet patches and subtle strata remain fixed in world space as terrain is rebuilt.
export function soilColor(x: number, y: number, z: number, dark: boolean, cut: number): number[] {
  const damp = (y < 1 ? 0.9 : 1) * (0.9 + lookNoise(x * 0.19 + 71, z * 0.19 - 37) * 0.16);
  // Map-sized materials provide old weathered variation. Runtime excavation adds
  // warm exposed clay and a darker deep center, rather than recoloring old scars.
  const fresh = Math.min(1, cut * 1.3);
  const shade = (dark ? 0.86 : 1) * damp;
  const strata = dark ? 1 + Math.sin(y * 11 + lookNoise(x * 0.4, z * 0.4) * 2) * 0.045 : 1;
  const soil = [0.65 - fresh * 0.07, 0.59 - fresh * 0.15, 0.48 - fresh * 0.19];
  return soil.map((v) => (v * shade * strata) ** 2.2);
}
// Vertex alpha is an excavation mask, not opacity. Any meaningful runtime cut
// fully replaces the old grass/paving; existing vertical earth is soil too.
export const exposedEarth = (cut: number, wall = false) => (wall ? 1 : Math.max(0, Math.min(1, cut * 20)));
