// The face of dug earth: trench walls, crater sides, cut banks. One shared
// 3 m tile, drawn on the terrain's side projections (src/environment-surface.ts)
// while the top projection keeps the clod tile. Level strata of differing
// tone, stones bedded in them, roots hanging through, and the scoops a spade
// leaves, all neutral brown so the map's own vertex colour and cut tint
// still decide what earth it is.
import { finish, type Work } from "./engine/sliced-work";
import { lookNoise } from "./battlefield-look";

const fract = (n: number) => n - Math.floor(n);
const hash = (x: number, y: number, p: number) => fract(Math.sin((((x % p) + p) % p) * 127.1 + (((y % p) + p) % p) * 311.7) * 43758.5453);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** World metres one tile covers on a side. */
export const cutEarthTile = 3;
/** Texels on a side: about 340 a metre, the clod tile's density. */
export const cutEarthSize = 1024;

export function cutEarthPixels(size = cutEarthSize) {
  return finish(cutEarthPixelsWork(size));
}
export function* cutEarthPixelsWork(size = cutEarthSize): Work<{ diffuse: Uint8Array; normal: Uint8Array }> {
  const diffuse = new Uint8Array(size * size * 4),
    normal = new Uint8Array(diffuse.length),
    height = new Float32Array(size * size),
    shine = new Float32Array(size * size);
  // Roots: a few wandering strands per tile, each over part of the height.
  const roots = Array.from({ length: 6 }, (_, i) => ({
    x: hash(i, 3, 97),
    top: 0.45 + hash(i, 5, 97) * 0.55,
    length: 0.2 + hash(i, 7, 97) * 0.45,
    sway: 0.01 + hash(i, 9, 97) * 0.03,
    width: 0.004 + hash(i, 11, 97) * 0.004,
  }));
  for (let y = 0; y < size; y++) {
    if (y % 8 === 0) yield;
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      const wobble = (lookNoise(u * 4, v * 4, 4) - 0.5) * 0.12 + (lookNoise(u * 16, v * 16, 16) - 0.5) * 0.03;
      // Strata: five beds of their own tone, with a darker parting between.
      const bedV = (v + wobble) * 5,
        bed = Math.floor(bedV),
        inBed = fract(bedV),
        bedTone = (hash(((bed % 5) + 5) % 5, 1, 5) - 0.5) * 0.24,
        parting = smooth(0.08, 0, inBed) + smooth(0.92, 1, inBed) * 0.5;
      // Stones bedded in the earth: cellular, only some cells hold one.
      const gx = u * 16,
        gy = v * 16;
      let stone = 0,
        stoneTone = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const cx = Math.floor(gx) + dx,
            cy = Math.floor(gy) + dy;
          if (hash(cx + 7, cy + 13, 16) < 0.8) continue;
          const r = 0.12 + hash(cx + 3, cy + 1, 16) * 0.3;
          const ox = gx - cx - 0.2 - hash(cx, cy, 16) * 0.6,
            oy = (gy - cy - 0.2 - hash(cx + 39, cy + 17, 16) * 0.6) * 1.5;
          const d = (Math.hypot(ox, oy) / r) * (0.8 + lookNoise(u * 64, v * 64, 64) * 0.45);
          if (d < 1) {
            const dome = Math.sqrt(1 - d * d);
            if (dome > stone) {
              stone = dome;
              stoneTone = hash(cx + 5, cy + 9, 16);
            }
          }
        }
      // Spade scoops: slanting facets a blade's width apart.
      const scoopU = u * 14 + v * 1.4 + (lookNoise(u * 4 + 9, v * 4, 4) - 0.5) * 0.8,
        scoop = fract(scoopU),
        scoopH = scoop * scoop * 0.5 * smooth(0.25, 0.6, lookNoise(u * 4 + 2, v * 4 + 5, 4));
      let root = 0;
      for (const r of roots) {
        if (v > r.top || v < r.top - r.length) continue;
        const along = (r.top - v) / r.length,
          px = r.x + Math.sin(v * 13 + r.x * 20) * r.sway + Math.sin(v * 5 + r.x * 7) * r.sway * 1.5,
          du = Math.abs(fract(u - px + 0.5) - 0.5),
          w = r.width * (1 - along * 0.7);
        root = Math.max(root, smooth(w, w * 0.3, du));
      }
      const grain = (lookNoise(u * 256, v * 256, 256) + hash(x * 1.31, y * 0.73, 4096)) * 0.5,
        coarse = lookNoise(u * 8, v * 8, 8),
        grit = Math.max(0, (lookNoise(u * 64 + 11, v * 64, 64) - 0.7) / 0.3);
      let tone = 0.68 + bedTone + (coarse - 0.5) * 0.22 + (grain - 0.5) * 0.16 - parting * 0.12 + grit * 0.16 - scoopH * 0.18;
      tone = Math.min(0.98, tone) * (1 - root * 0.4);
      const i = (y * size + x) * 4;
      if (stone > 0.05) {
        const s = 0.56 + stoneTone * 0.22 + grain * 0.1 + stone * 0.12;
        diffuse.set([s * 236, s * 230, s * 220, 255], i);
      } else diffuse.set([tone * 255, tone * 235, tone * 202, 255], i);
      height[y * size + x] = stone * 0.9 + grain * 0.12 + grit * 0.25 - parting * 0.25 + scoopH + root * 0.3;
      shine[y * size + x] = stone > 0.05 ? 40 + stone * 30 : 14 + (1 - coarse) * 20 + root * 30;
    }
  }
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 4,
        dy = (at(x, y - 1) - at(x, y + 1)) * 4;
      const length = Math.hypot(dx, dy, 1);
      normal.set(
        [((dx / length) * 0.5 + 0.5) * 255, ((dy / length) * 0.5 + 0.5) * 255, ((1 / length) * 0.5 + 0.5) * 255, shine[y * size + x]],
        (y * size + x) * 4,
      );
    }
  return { diffuse, normal };
}
