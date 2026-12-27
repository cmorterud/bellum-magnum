// The face of dug earth: trench walls, crater sides, cut banks. One shared
// 3 m tile, drawn on the terrain's side projections (src/environment-surface.ts)
// while the top projection keeps the clod tile. Level strata of differing
// tone, stones bedded in them, roots hanging through, and the scoops a spade
// leaves, all neutral brown so the map's own vertex colour and cut tint
// still decide what earth it is.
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
// How far up a rounded clod a point is, 0 in the gaps to 1 on top: cells of a
// jittered grid, their edges broken up by `rough`.
const clodTable = (cells: number) => {
  const table = (a: number, b: number) =>
      Float32Array.from({ length: cells * cells }, (_, i) => hash((i % cells) + a, Math.floor(i / cells) + b, cells)),
    ox = table(0, 0),
    oy = table(39, 17),
    size = table(5, 3).map((v) => 1 / (0.7 + v * 0.5));
  return (u: number, v: number, rough: number) => {
    const gx = u * cells + (rough - 0.5) * 0.7,
      gy = v * cells + (rough - 0.5) * 0.5,
      ix = Math.floor(gx),
      iy = Math.floor(gy);
    let near = 1;
    for (let cy = iy - 1; cy <= iy + 1; cy++)
      for (let cx = ix - 1; cx <= ix + 1; cx++) {
        const i = (((cy % cells) + cells) % cells) * cells + (((cx % cells) + cells) % cells),
          dx = gx - cx - ox[i],
          dy = gy - cy - oy[i],
          d = (dx * dx + dy * dy) * size[i] * size[i];
        if (d < near) near = d;
      }
    return near < 1 ? (1 - Math.sqrt(near)) ** 1.3 : 0;
  };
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
  // Roots: thin strands wandering down, each over part of the height, some forked.
  const roots = Array.from({ length: 9 }, (_, i) => ({
    x: hash(i, 3, 97),
    top: 0.5 + hash(i, 5, 97) * 0.5,
    length: 0.1 + hash(i, 7, 97) * 0.26,
    sway: 0.008 + hash(i, 9, 97) * 0.02,
    width: 0.0014 + hash(i, 11, 97) * 0.0022,
    fork: hash(i, 13, 97) < 0.5 ? (hash(i, 15, 97) - 0.5) * 0.22 : 0,
  }));
  const noise4 = noiseTable(4),
    noise8 = noiseTable(8),
    noise9 = noiseTable(9),
    noise24 = noiseTable(24),
    noise64 = noiseTable(64),
    noise256 = noiseTable(256),
    speck = Float32Array.from({ length: 8191 }, (_, i) => hash(i * 1.31, i * 0.73, 4096)),
    lumps = clodTable(26),
    crumbs = clodTable(61);
  // The few cells that hold a stone, so a texel asks a table and not five hashes.
  const beds = [
    { cells: 12, share: 0.1, shift: 0 },
    { cells: 30, share: 0.08, shift: 50 },
  ].map(({ cells, share, shift }) => ({
    cells,
    stones: Array.from({ length: cells * cells }, (_, i) => {
      const cx = i % cells,
        cy = Math.floor(i / cells),
        lean = (hash(cx + 1, cy + 5, cells) - 0.5) * 1.2;
      if (hash(cx + 7 + shift, cy + 13, cells) > share) return undefined;
      return {
        r: 0.16 + hash(cx + 3, cy + 1 + shift, cells) * 0.3,
        cos: Math.cos(lean),
        sin: Math.sin(lean),
        x: 0.25 + hash(cx + shift, cy, cells) * 0.5,
        y: 0.25 + hash(cx + 39, cy + 17, cells) * 0.5,
        tone: hash(cx + 5, cy + 9, cells),
      };
    }),
  }));
  for (let y = 0; y < size; y++) {
    if (y % 8 === 0) yield;
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      const broad = noise4(u * 4, v * 4),
        coarse = noise8(u * 8, v * 8),
        middle = noise24(u * 24 + 5, v * 24),
        fine = noise64(u * 64 + 11, v * 64),
        wobble = (broad - 0.5) * 0.12 + (coarse - 0.5) * 0.05 + (middle - 0.5) * 0.02;
      // Strata: five beds of their own tone that run into each other, the
      // parting between two showing only in places.
      const bedV = (v + wobble) * 5,
        bed = Math.floor(bedV),
        inBed = fract(bedV),
        toneOf = (n: number) => (hash(((n % 5) + 5) % 5, 1, 5) - 0.5) * 0.26,
        bedTone = toneOf(bed) + (toneOf(bed + 1) - toneOf(bed)) * smooth(0.72, 1, inBed),
        parting = smooth(0.1, 0, Math.abs(inBed - 0.9)) * smooth(0.45, 0.75, noise8(u * 8 + 3, v * 8 + 1));
      // Crumbled earth: clods of every size falling out of the face, thick in
      // some places and none in others, and dark where one came away.
      const crumbled = smooth(0.38, 0.72, broad * 0.5 + coarse * 0.5),
        lump = lumps(u, v, middle),
        crumb = crumbs(u, v, fine),
        clod = (lump * 0.6 + crumb * 0.4) * (0.3 + crumbled * 0.7),
        gap = smooth(0.3, 0.05, lump) * crumbled;
      // Stones bedded in the earth, few of them large, each with a dark seat.
      let stone = 0,
        stoneTone = 0,
        seat = 0;
      for (const { cells, stones } of beds) {
        const gx = u * cells,
          gy = v * cells;
        for (let cy = Math.floor(gy) - 1; cy <= Math.floor(gy) + 1; cy++)
          for (let cx = Math.floor(gx) - 1; cx <= Math.floor(gx) + 1; cx++) {
            const s = stones[((cy + cells) % cells) * cells + ((cx + cells) % cells)];
            if (!s) continue;
            const ox = gx - cx - s.x,
              oy = gy - cy - s.y,
              ax = Math.abs(ox * s.cos + oy * s.sin),
              ay = (oy * s.cos - ox * s.sin) * 1.7;
            if (ax > s.r * 1.6 || Math.abs(ay) > s.r * 1.6) continue;
            // Squared off a little: broken stone, not a pebble.
            const d = ((ax ** 2.6 + Math.abs(ay) ** 2.6) ** (1 / 2.6) / s.r) * (0.86 + fine * 0.28);
            seat = Math.max(seat, smooth(1.3, 1, d));
            if (d < 1) {
              const dome = Math.min(1, (1 - d) * 2.6) * 0.8 + 0.2 * Math.max(0, ay / s.r);
              if (dome > stone) {
                stone = Math.max(0.06, dome);
                stoneTone = s.tone;
              }
            }
          }
      }
      // Where the spade went in: slanting cuts of uneven width, a spit deep,
      // each row of them starting elsewhere; most have crumbled away.
      const spit = v * 9 + (coarse - 0.5) * 0.9,
        row = Math.floor(spit),
        cutU = u * 9 + hash(row, 21, 9) * 9 + (middle - 0.5) * 0.45 + fract(spit) * 0.3,
        inCut = fract(cutU),
        kept = smooth(0.5, 0.72, noise9(u * 9 + 2, v * 9 + 5)),
        scoop = (inCut * 0.35 + smooth(0.12, 0, inCut) * 0.35 * smooth(0.02, 0.2, fract(spit))) * kept,
        edge = smooth(0.05, 0, inCut) * kept;
      let root = 0;
      for (const r of roots) {
        if (v > r.top || v < r.top - r.length) continue;
        const along = (r.top - v) / r.length;
        // Nowhere near this strand, whichever way it sways or forks.
        if (Math.abs(fract(u - r.x + 0.5) - 0.5) > 0.2) continue;
        const line = r.x + Math.sin(v * 23 + r.x * 20) * r.sway + Math.sin(v * 9 + r.x * 7) * r.sway * 1.7;
        for (const px of r.fork && along > 0.4 ? [line, line + (along - 0.4) * r.fork] : [line]) {
          const du = Math.abs(fract(u - px + 0.5) - 0.5),
            w = r.width * (1 - along * 0.75);
          root = Math.max(root, smooth(w, w * 0.35, du));
        }
      }
      const grain = (noise256(u * 256, v * 256) + speck[(x * 7 + y * 131) % speck.length]) * 0.5,
        grit = Math.max(0, (fine - 0.7) / 0.3);
      let tone =
        0.7 +
        bedTone +
        (coarse - 0.5) * 0.2 +
        (middle - 0.5) * 0.14 +
        (grain - 0.5) * 0.18 -
        parting * 0.1 +
        grit * 0.14 -
        gap * 0.13 +
        clod * 0.1 -
        edge * 0.14 +
        scoop * 0.08;
      tone = Math.min(0.98, tone * (1 - (stone > 0.05 ? 0 : seat * 0.2))) * (1 - root * 0.38);
      const i = (y * size + x) * 4;
      if (stone > 0.05) {
        const s = 0.5 + stoneTone * 0.2 + (grain - 0.5) * 0.16 + (fine - 0.5) * 0.12 + stone * 0.1;
        diffuse.set([s * 240, s * 230, s * 214, 255], i);
      } else diffuse.set([tone * 255, tone * 235, tone * 202, 255], i);
      height[y * size + x] =
        stone * 1.1 -
        (stone > 0.05 ? 0 : seat * 0.3) +
        grain * 0.12 +
        grit * 0.3 -
        parting * 0.3 -
        gap * 0.2 +
        clod * 1.5 +
        middle * 0.7 +
        scoop * 1.1 +
        root * 0.35;
      shine[y * size + x] = stone > 0.05 ? 36 + stone * 20 : 14 + (1 - coarse) * 20 + root * 20;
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
