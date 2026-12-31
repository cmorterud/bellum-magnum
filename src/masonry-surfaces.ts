// The faces of walls, a 1.6 m tile each: brick in Flemish bond, coursed stone,
// and concrete poured against boards. Each is a relief first; the colour, and
// the shade src/architecture-surfaces.ts lays in its hollows, follow from it.
// Nothing here is large or strange enough to be known again a tile further on.
import { lookNoise } from "./battlefield-look";
import { pieceTable } from "./engine/render/broken-pieces";

type RGB = [number, number, number];
export interface WallTexel {
  /** In centimetres or so. */
  h: number;
  rgb: RGB;
  shine: number;
}
const fract = (n: number) => n - Math.floor(n);
const wrap = (n: number, p: number) => ((n % p) + p) % p;
const own = (x: number, y: number, k = 0) => fract(Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const noise = (u: number, v: number, n: number, seed = 0) => lookNoise(u * n + seed, v * n + seed * 3, n);
/** The same drawn out, `down` cells to `n` across. */
const streaks = (u: number, v: number, n: number, down: number, seed: number) => lookNoise(u * n + seed, v * down + seed, n, down);
/** Round pocks, 1 at the middle: in so great a share of `n` cells a side, none of them alike. */
function pocks(u: number, v: number, n: number, share: number, seed: number) {
  const x = u * n,
    y = v * n,
    cx = Math.floor(x),
    cy = Math.floor(y),
    kx = wrap(cx, n),
    ky = wrap(cy, n);
  if (own(kx, ky, seed) > share) return 0;
  const big = 0.12 + own(kx, ky, seed + 1) ** 2 * 0.3,
    dx = x - cx - 0.5 - (own(kx, ky, seed + 2) - 0.5) * (1 - big * 2),
    dy = y - cy - 0.5 - (own(kx, ky, seed + 3) - 0.5) * (1 - big * 2);
  return smooth(1, 0.55, Math.hypot(dx, dy * (0.8 + own(kx, ky, seed + 4) * 0.6)) / big);
}
/** Metres a side. */
const tile = 1.6;

// Fired clay from salmon to dull clinker. Kept close, so that a wall reads as one
// colour with life in it and not as a patchwork.
const clays: RGB[] = [
  [0.75, 0.62, 0.54],
  [0.68, 0.55, 0.48],
  [0.78, 0.67, 0.58],
  [0.62, 0.51, 0.47],
  [0.55, 0.46, 0.43],
  [0.72, 0.59, 0.5],
];

export function brickTexel(u: number, v: number): WallTexel {
  const rows = 20,
    pairs = 5,
    fine = noise(u, v, 128),
    grit = noise(u, v, 256, 3),
    wander = noise(u, v, 40, 7) - 0.5,
    row = wrap(Math.floor(v * rows), rows),
    by = fract(v * rows),
    along = u * pairs + (row % 2 ? 0.5 : 0),
    pair = wrap(Math.floor(along), pairs),
    at = fract(along),
    // A long one and an end one in turn, the end over the middle of the long.
    header = at > 0.667,
    bx = header ? (at - 0.667) / 0.333 : at / 0.667,
    long = (tile / pairs) * (header ? 0.333 : 0.667),
    k = pair * 2 + (header ? 1 : 0),
    mine = (n: number) => own(k + 3, row + 1, n);
  // From its edge, in centimetres; its corners are knocked off here and there.
  const ex = Math.min(bx, 1 - bx) * long * 100,
    ey = Math.min(by, 1 - by) * (tile / rows) * 100,
    corner = ex + ey,
    edge = Math.min(ex, ey, corner * 0.75 - (mine(1) > 0.6 ? 0.9 : 0.1)) + wander * 0.75 + (fine - 0.5) * 0.3,
    face = smooth(0.32, 0.85, edge);
  // Rain has taken the lime out of some joints and left it smeared over others.
  const washed = smooth(0.4, 0.7, noise(u, v, 9, 2)),
    smeared = smooth(0.66, 0.82, noise(u, v, 22, 5)) * smooth(1.8, 0.7, edge) * (1 - washed);
  // One in a dozen has lost its skin to the frost.
  const flaked = mine(2) < 0.09 ? smooth(0.42, 0.52, noise(u, v, 24, 9)) * smooth(0.8, 1.6, edge) : 0,
    tilt = (mine(3) - 0.5) * (bx - 0.5) * 0.5 + (mine(4) - 0.5) * (by - 0.5) * 0.5,
    pit = pocks(u, v, 74, 0.16, 20);
  const brick =
      1.1 + mine(5) * 0.35 + tilt + (fine - 0.5) * 0.16 + (noise(u, v, 30, 6) - 0.5) * 0.22 - pit * 0.22 - flaked * (0.5 + fine * 0.35),
    joint = 0.5 - washed * 0.55 + (grit - 0.5) * 0.3 + (noise(u, v, 60, 8) - 0.5) * 0.3;
  const h = joint + (brick - joint) * face + smeared * 0.16;
  // Ends that lay nearest the fire are blue-black.
  const clay = clays[Math.floor(mine(6) * clays.length)],
    burnt = header && mine(7) < 0.3 ? 0.4 : 0,
    streak = streaks(u, v, 64, 32, 1) - 0.5;
  let rgb = clay.map((c) => c * (0.9 + mine(8) * 0.2 + (fine - 0.5) * 0.2 + (grit - 0.5) * 0.12 + streak * 0.08 - pit * 0.18)) as RGB;
  rgb = mix(rgb, [0.4, 0.38, 0.41], burnt);
  rgb = mix(rgb, [0.86, 0.66, 0.53], flaked * 0.6);
  const lime = 0.64 + (grit - 0.5) * 0.24 - washed * 0.12;
  rgb = mix([lime, lime * 0.965, lime * 0.88], rgb, Math.max(0, face - smeared * 0.7));
  const salts = smooth(0.6, 0.82, noise(u, v, 6, 4)) * (0.4 + grit * 0.6) * 0.24;
  return { h, rgb: mix(rgb, [0.86, 0.85, 0.81], salts), shine: 10 + burnt * 40 };
}

// Courses of a height each, the tile's whole height in all.
const courses = (() => {
  const high = [0.2, 0.14, 0.24, 0.17, 0.25],
    from: number[] = [];
  high.reduce((sum, h) => (from.push(sum), sum + h), 0);
  return { high, from };
})();
export function stoneTexel(u: number, v: number): WallTexel {
  const fine = noise(u, v, 128),
    grit = noise(u, v, 256, 3),
    slow = noise(u, v, 12, 1) - 0.5,
    middle = noise(u, v, 40, 7) - 0.5,
    y = fract(v + slow * 0.01 + 1);
  let row = courses.from.length - 1;
  while (row > 0 && courses.from[row] > y) row--;
  const tall = courses.high[row] * tile,
    by = (y - courses.from[row]) / courses.high[row],
    count = 3 + Math.floor(own(row, 3) * 3),
    // Stones of a length each.
    along = u * count + own(row, 9) + slow * 0.05,
    place = Math.floor(along),
    split = (n: number) => (own(wrap(n, count) + 11, row) - 0.5) * 0.4,
    here = along - place,
    left = here < 0.5 + split(place),
    stone = wrap(left ? place - 1 : place, count),
    start = (left ? place - 1 : place) + 0.5 + split(left ? place - 1 : place),
    end = (left ? place : place + 1) + 0.5 + split(left ? place : place + 1),
    bx = (along - start) / (end - start),
    long = ((end - start) / count) * tile,
    mine = (n: number) => own(stone + 17, row + 2, n);
  const ex = Math.min(bx, 1 - bx) * long * 100,
    ey = Math.min(by, 1 - by) * tall * 100,
    // Its corners are rounded off, some more than others.
    r = 1.6 + mine(1) * 3,
    dx = Math.max(0, r - ex),
    dy = Math.max(0, r - ey),
    edge = r - Math.hypot(dx, dy) + middle * 1.1 + (fine - 0.5) * 0.7 + (noise(u, v, 72, 2) - 0.5) * 0.7,
    face = smooth(0.35, 1.5, edge);
  // Worked with a pick on some, left as it split on others.
  const lean = mine(2) * 1.2 - 0.6,
    pick = Math.abs(fract((bx * long * 60 + by * tall * 60 * lean + slow * 1.5) * 0.9) - 0.5) * 2,
    worked = mine(3) > 0.45 ? 1 : 0,
    bossed = Math.min(1, ex / 7) * Math.min(1, ey / 6),
    facet = (mine(4) - 0.5) * (bx - 0.5) * 1.6 + (mine(5) - 0.5) * (by - 0.5) * 1.6,
    pit = pocks(u, v, 52, 0.14, 30),
    seam = smooth(0.05, 0, Math.abs(noise(u, v, 11, 6) - 0.5)) * (mine(6) > 0.8 ? 1 : 0);
  const block =
      1.7 +
      mine(7) * 0.7 +
      facet +
      worked * (pick - 0.5) * 0.26 * smooth(0.3, 0.6, noise(u, v, 18, 9)) +
      (1 - worked) * (bossed * 0.9 + (noise(u, v, 22, 4) - 0.5) * 1.8 + (noise(u, v, 46, 4) - 0.5) * 0.9) +
      (fine - 0.5) * 0.3 -
      pit * 0.4 -
      seam * 0.35,
    joint = 0.55 + (grit - 0.5) * 0.4 + (noise(u, v, 50, 8) - 0.5) * 0.5 - smooth(0.5, 0.75, noise(u, v, 8, 2)) * 0.8;
  const tone = 0.69 + (mine(8) - 0.5) * 0.07 + (fine - 0.5) * 0.14 + (grit - 0.5) * 0.12 + slow * 0.12 - pit * 0.1 - seam * 0.08,
    warm = (mine(9) - 0.4) * 0.025;
  let rgb: RGB = [tone * (1 + warm), tone * 0.97, tone * (0.91 - warm)];
  const lichen = smooth(0.7, 0.8, noise(u, v, 26, 5) * 0.75 + noise(u, v, 7, 3) * 0.32) * face;
  rgb = mix(rgb, [0.74, 0.73, 0.6], lichen * 0.3);
  const lime = 0.56 + (grit - 0.5) * 0.24;
  return { h: joint + (block - joint) * face, rgb: mix([lime, lime * 0.96, lime * 0.87], rgb, face), shine: 13 };
}

/** The dressed stone of a fort: cut truer, greyer and darker. */
export function fortStoneTexel(u: number, v: number): WallTexel {
  const { h, rgb, shine } = stoneTexel(u, v),
    grey = (rgb[0] + rgb[1] + rgb[2]) / 3;
  return { h, rgb: mix(rgb.map((c) => c * 0.88) as RGB, [grey * 0.88, grey * 0.865, grey * 0.835], 0.6), shine };
}

const pebbles = pieceTable(46, 5, 1);
const pebbleTone = pebbles.own(1),
  pebbleHigh = pebbles.own(2);
export function concreteTexel(u: number, v: number): WallTexel {
  const fine = noise(u, v, 128),
    grit = noise(u, v, 256, 3),
    slow = noise(u, v, 8, 1),
    boards = 9,
    row = wrap(Math.floor(v * boards), boards),
    by = fract(v * boards),
    // Each board ends somewhere, and the next begins.
    seat = fract(u + own(row, 4) + 1),
    board = row * 2 + (seat > 0.5 + own(row, 6) * 0.3 ? 1 : 0),
    butt = Math.min(Math.abs(seat - (0.5 + own(row, 6) * 0.3)), seat, 1 - seat) * tile * 100,
    joint = Math.min(by, 1 - by) * (tile / boards) * 100 + (noise(u, v, 30, 2) - 0.5) * 0.5,
    mine = (n: number) => own(board + 5, 7, n);
  // The boards' own grain is cast in it: lines that part round a knot.
  const knotX = fract(seat * 2 + mine(1)) - 0.5,
    knotY = by - 0.3 - mine(2) * 0.4,
    knot = mine(3) > 0.45 ? Math.exp(-(knotX * knotX * 160 + knotY * knotY * 26)) : 0,
    line = by * 9 + (noise(u, v, 6, 3) - 0.5) * 2.4 + knot * 3,
    // Sampled long across and short down, as grain runs.
    grain = Math.abs(fract(line) - 0.5) * 2 * 0.7 + lookNoise(u * 12, v * 190, 12, 190) * 0.3;
  // Where the skin has come off, the gravel shows.
  const bare = smooth(0.84, 0.88, noise(u, v, 11, 5) * 0.7 + noise(u, v, 34, 6) * 0.3),
    piece = pebbles.at(u + (fine - 0.5) * 0.006, v + (grit - 0.5) * 0.006),
    round = smooth(0.05, 0.4, piece.edge),
    stone = pebbleHigh[piece.id];
  const bubble = Math.max(pocks(u, v, 46, 0.12, 40), pocks(u, v, 23, 0.02, 50)) * (1 - bare),
    // Grout pressed out between two boards stands as a fin, broken off in places.
    fin = smooth(0.42, 0.12, Math.min(joint, butt * 1.2)) * (0.25 + 0.75 * smooth(0.35, 0.6, noise(u, v, 16, 8)));
  const skin = 1.4 + mine(4) * 0.5 + (by - 0.5) * (mine(5) - 0.5) * 0.5 + grain * 0.26 + fin * 0.5 - bubble * 0.7 + (fine - 0.5) * 0.12,
    core = 0.35 + round * (0.25 + stone * 0.75) + (grit - 0.5) * 0.2;
  const h = skin + (core - skin) * bare;
  // Water has run down it and left lime and soot.
  const run = streaks(u, v, 32, 4, 5) * 0.6 + streaks(u, v, 64, 16, 2) * 0.4,
    wet = smooth(0.52, 0.74, run) * smooth(0.25, 0.7, slow),
    lime = smooth(0.66, 0.8, streaks(u, v, 24, 3, 8)) * 0.5;
  let tone =
    0.725 + (mine(6) - 0.5) * 0.09 + (fine - 0.5) * 0.09 + (grit - 0.5) * 0.08 + (slow - 0.5) * 0.12 + (grain - 0.5) * 0.09 - bubble * 0.2;
  tone += (0.52 + pebbleTone[piece.id] * 0.32 * round - tone) * bare * 0.85;
  tone *= 1 - wet * 0.11;
  const rust = pebbleTone[piece.id] * bare * round * 0.06;
  return {
    h,
    rgb: mix([tone * (1 + rust), tone * 0.976, tone * (0.94 - rust)], [0.9, 0.89, 0.85], lime * 0.35),
    shine: 12 + wet * 26,
  };
}
