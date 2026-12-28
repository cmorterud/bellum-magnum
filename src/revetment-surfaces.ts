// Trench revetment finishes as full material maps: colour, relief and shine,
// laid once across a revetment panel's face (1 m by 0.45 m of wall, see
// src/render/destruction.ts). Each is a height field first, so the normals
// and the shading agree:
// - sandbag: two staggered courses of filled hessian bags, coarse weave,
//   tied necks, stitched seams, damp and earth soaking up from below;
// - corrugated: nine galvanised ribs, rust bleeding down from the bolt
//   holes and the top edge, scrapes to bright metal;
// - wicker: hazel withies woven between stakes, each rod its own shade;
// - concrete: poured slab with formwork board seams, tie holes, aggregate
//   and rain streaks.
import type { RevetmentStyle } from "./trench-dressing";

export const revetmentSize = { width: 512, height: 256 } as const;
export type Finish = Exclude<RevetmentStyle, "timber">;

const fract = (n: number) => n - Math.floor(n);
const hash2 = (x: number, y: number) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Value noise wrapped on a `period`-cell lattice in u (panels tile sideways).
function noise(u: number, v: number, cells: number, seed: number) {
  const x = u * cells,
    y = v * cells,
    ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    wrap = (n: number) => ((n % cells) + cells) % cells;
  const a = hash2(wrap(ix) + seed, iy),
    b = hash2(wrap(ix + 1) + seed, iy),
    c = hash2(wrap(ix) + seed, iy + 1),
    d = hash2(wrap(ix + 1) + seed, iy + 1),
    sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (u: number, v: number, cells: number, seed: number) =>
  (noise(u, v, cells, seed) * 4 + noise(u, v, cells * 2, seed + 7) * 2 + noise(u, v, cells * 4, seed + 13)) / 7;

interface Texel {
  h: number;
  rgb: [number, number, number];
  shine: number;
}

function sandbag(x: number, y: number, u: number, v: number, t: Texel) {
  // Two courses, the upper offset by half a bag, each bag a little different.
  const row = Math.floor(v * 2),
    shift = row % 2 ? 0.25 : 0,
    bag = Math.floor((u + shift) * 2),
    bu = fract((u + shift) * 2),
    bv = fract(v * 2),
    seed = row * 7 + bag;
  // A filled bag sags: rounder at the bottom, flatter on top, uneven sides.
  const sag = 0.06 * (hash2(seed, 1) - 0.5),
    ex = Math.abs(bu - 0.5 - sag) * 2,
    ey = Math.abs(bv - 0.45) * 2.1,
    edge = Math.max(ex ** 4 + ey ** 3.5, 0) * 0.92,
    bulge = Math.sqrt(Math.max(0, 1 - Math.min(1, edge))) * (0.85 + hash2(seed, 2) * 0.3);
  const gap = 1 - smooth(0.9, 1.02, edge);
  // Hessian: an open plain weave about 3 mm, slubby threads.
  const warp = Math.sin((x * Math.PI) / 1.5),
    weft = Math.sin((y * Math.PI) / 1.5),
    weave = (warp * weft > 0 ? 1 : 0) * 0.5 + Math.abs(warp) * 0.25 + Math.abs(weft) * 0.25,
    slub = noise(u * 6, v * 40, 8, 31) * 0.3;
  // A tied neck on one end, a stitched seam along the top.
  const neck = hash2(seed, 3) > 0.5 ? smooth(0.12, 0.0, bu) : smooth(0.88, 1.0, bu),
    stitch = Math.abs(bv - 0.8) < 0.012 && x % 6 < 3 ? 1 : 0;
  // Damp and earth wick up from the lower course and the bag's belly.
  const damp = smooth(0.55, 0.0, v) * (0.6 + fbm(u, v, 6, 41) * 0.6) + smooth(0.6, 1, ey) * (bv < 0.45 ? 0.35 : 0);
  const stain = smooth(0.55, 0.8, fbm(u, v, 5, 43)) + smooth(0.7, 0.9, fbm(u, v, 14, 45)) * 0.5,
    fade = hash2(seed, 4) - 0.5;
  t.h = bulge * 1.4 + weave * 0.12 + slub * 0.1 - neck * 0.25 - stitch * 0.1;
  const tone =
    (0.52 + fade * 0.12 + weave * 0.08 + slub * 0.2 - stain * 0.12 - damp * 0.2 - stitch * 0.1) *
    (0.35 + 0.65 * gap) *
    (0.8 + bulge * 0.25);
  t.rgb = [tone * 236, tone * 206, tone * 150];
  t.shine = 12 + damp * 40;
}

function corrugated(x: number, _y: number, u: number, v: number, t: Texel) {
  const rib = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 9);
  // Rust: bleeding down from bolt holes along the top and from the cut edge.
  const bolt = [0.08, 0.92].some((bv) => Math.hypot((fract(u * 4.5) - 0.5) / 2, v - bv) < 0.012),
    run = smooth(0.35, 0.8, noise(u * 9, 0, 9, 51) + 0.2) * smooth(0.0, 0.9, v) * (0.6 + noise(u * 30, v * 6, 30, 53) * 0.6),
    blotch = smooth(0.5, 0.85, fbm(u, v, 5, 57)),
    rust = Math.min(1, run * 0.7 + blotch * 0.6 * noise(u * 3, v * 3, 24, 63) + smooth(0.15, 0, v) * 0.5),
    scrape = Math.abs(Math.sin(u * 23 + v * 3)) > 0.9993 && noise(u, v, 6, 59) > 0.82 ? 1 : 0;
  const galv = 0.55 + rib * 0.18 + noise(u * 2, v * 2, 16, 61) * 0.12 + (x % 2) * 0.01;
  const rr = [galv * 200, galv * 198, galv * 192],
    rs = [118 * (0.65 + blotch * 0.35), 72 * (0.65 + blotch * 0.35), 44];
  t.h = rib * 1.2 - (bolt ? 0.5 : 0);
  t.rgb = scrape ? [205, 205, 200] : bolt ? [40, 30, 25] : (rr.map((c, i) => c + (rs[i] - c) * rust) as [number, number, number]);
  t.shine = scrape ? 200 : 90 - rust * 70 + rib * 20;
}

function wicker(_x: number, _y: number, u: number, v: number, t: Texel) {
  // Stakes every quarter metre; seven rods a course, passing over and under.
  const stakeU = fract(u * 4),
    stake = smooth(0.06, 0.035, Math.abs(stakeU - 0.5)),
    course = v * 14,
    rod = Math.floor(course),
    across = fract(course),
    side = (rod + Math.floor(u * 8)) % 2,
    // A rod rises over one stake and dips behind the next.
    over = 0.5 + 0.5 * Math.cos(fract(u * 8 + (side ? 0.5 : 0)) * Math.PI * 2),
    round = Math.sin(across * Math.PI),
    bark = noise(u * 20, v * 3, 160, 71) * 0.4 + noise(u * 60, v * 10, 480, 73) * 0.2,
    shade = 0.75 + hash2(rod, 5) * 0.35;
  t.h = stake > 0.1 ? 1.6 + stake * 0.4 : round * 0.6 + over * 0.7 + bark * 0.2;
  const tone = stake > 0.1 ? 0.42 + bark * 0.2 : (0.5 + over * 0.25 + bark * 0.25) * shade * (0.45 + round * 0.55);
  t.rgb = stake > 0.1 ? [tone * 170, tone * 128, tone * 86] : [tone * 200, tone * 150, tone * 92];
  t.shine = 22 + round * 18;
}

function concrete(x: number, y: number, u: number, v: number, t: Texel) {
  const board = fract(v * 4),
    seam = smooth(0.03, 0, Math.min(board, 1 - board)),
    tie = Math.hypot(fract(u * 4) - 0.5, (fract(v * 2) - 0.5) * 0.5) < 0.03,
    grain = Math.abs(Math.sin(v * 4 * Math.PI * 6 + noise(u, v, 12, 81) * 3)) * 0.06,
    aggregate = hash2(Math.floor(x / 2), Math.floor(y / 2)) > 0.93 ? 1 : 0,
    streak = noise(u * 40, 0, 40, 83) * smooth(0.1, 0.9, v) * smooth(0.4, 0.7, noise(u * 12, v, 12, 85)),
    mottle = fbm(u, v, 5, 87);
  t.h = -seam * 0.6 + grain + aggregate * 0.15 - (tie ? 0.8 : 0) + mottle * 0.3;
  const tone = tie ? 0.25 : 0.52 + mottle * 0.12 - seam * 0.1 + aggregate * 0.06 - streak * 0.14 + grain * 0.4;
  t.rgb = [tone * 245, tone * 240, tone * 228];
  t.shine = 18 + streak * 20;
}

const finishes: Record<Finish, { at: (x: number, y: number, u: number, v: number, t: Texel) => void; bump: number }> = {
  sandbag: { at: sandbag, bump: 3 },
  corrugated: { at: corrugated, bump: 6 },
  wicker: { at: wicker, bump: 4 },
  concrete: { at: concrete, bump: 3 },
};

export function revetmentMaps(style: Finish, width: number = revetmentSize.width, height: number = revetmentSize.height) {
  const diffuse = new Uint8Array(width * height * 4),
    normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length),
    heights = new Float32Array(width * height),
    { at, bump } = finishes[style],
    t: Texel = { h: 0, rgb: [0, 0, 0], shine: 0 },
    // Texel coordinates at the full 512 px, so smaller bakes (tests) match.
    scale = revetmentSize.width / width;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      // Rows run top down; the finishes count v up from the panel's foot.
      at(x * scale, y * scale, x / width, 1 - y / height, t);
      const i = y * width + x;
      heights[i] = t.h;
      for (let c = 0; c < 3; c++) diffuse[i * 4 + c] = Math.max(0, Math.min(255, Math.round(t.rgb[c])));
      diffuse[i * 4 + 3] = 255;
      const s = Math.max(0, Math.min(255, Math.round(t.shine)));
      gloss[i * 4] = gloss[i * 4 + 1] = gloss[i * 4 + 2] = s;
      gloss[i * 4 + 3] = 255;
    }
  const h = (x: number, y: number) => heights[Math.min(height - 1, Math.max(0, y)) * width + ((x + width) % width)];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const dx = (h(x - 1, y) - h(x + 1, y)) * bump,
        dy = (h(x, y - 1) - h(x, y + 1)) * bump,
        l = Math.hypot(dx, dy, 1),
        i = (y * width + x) * 4;
      normal[i] = Math.round(((dx / l) * 0.5 + 0.5) * 255);
      normal[i + 1] = Math.round(((dy / l) * 0.5 + 0.5) * 255);
      normal[i + 2] = Math.round(((1 / l) * 0.5 + 0.5) * 255);
      normal[i + 3] = 255;
    }
  return { diffuse, normal, gloss };
}
