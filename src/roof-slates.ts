// A roof as it was laid: slates in courses that lap one another, uneven along
// the eaves and the gable, ridge tiles over the top and a board under the
// verge. Where a shell caught it the slates are gone and the battens show.
// Drawing only: the piece that stops a bullet is still its box.
import type { Box } from "./map";
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { scatterHash } from "./ground-scatter";
import { rgb, shaded, tile, WallFaces, type P3, type RGB } from "./wall-faces";

/** Up the slope from one course to the next: two rows of the slate sheet. */
const course = 0.32;
const lap = 0.034;

interface RoofLook {
  wood: string;
  roof: string;
  roofSurface: ArchitectureSurface;
}

/** Whether a roof piece is a whole slope with its own gable ends, or one bay of a kit roof. */
const wholeSlope = (b: Box) => /-roof-[we]$/.test(b.id ?? "");

export function laySlates(b: Box, look: RoofLook, sheet: (surface: ArchitectureSurface) => ArchitectureMesh, stage: number) {
  const a = b.architecture!,
    pitch = a.roofPitch ?? 0,
    // The side of the box the water runs off.
    low = pitch > 0 ? -1 : 1,
    whole = wholeSlope(b),
    seed = [...(b.id ?? "")].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7),
    chance = (i: number, k: number) => scatterHash(seed, i, k, 71),
    slates = new WallFaces(sheet(look.roofSurface), true),
    colour = rgb(look.roof),
    // Rows that meet in one plane would flicker where they lap.
    top = b.h / 2 + 0.004 + chance(0, 1) * 0.006,
    rows = Math.max(1, Math.round(b.w / course)),
    step = b.w / rows,
    // Metres up the slope from the eaves, height over the deck, metres along.
    at = (s: number, y: number, z: number): P3 => [low * (b.w / 2 - s), top + y, z],
    uv = (p: P3): [number, number] => [(p[2] + b.d / 2) / tile, (b.w / 2 - low * p[0]) / tile];

  // One run of slates in a course, from z0 to z1, its lower edge `out` past its line.
  const run = (row: number, z0: number, z1: number, out: number, c: RGB) => {
    const s0 = row * step - out,
      s1 = (row + 1) * step,
      a0 = at(s0, lap, z0),
      a1 = at(s0, lap, z1),
      b0 = at(s1, 0.002, z0),
      b1 = at(s1, 0.002, z1);
    slates.face([a0, a1, b1, b0], [0, 1, 0], c, uv);
    slates.face([at(s0, 0, z0), at(s0, 0, z1), a1, a0], [low, 0, 0], shaded(c, 0.62), uv);
    slates.face([at(s0, 0, z0), a0, b0], [0, 0, -1], shaded(c, 0.7), uv);
    slates.face([at(s0, 0, z1), a1, b1], [0, 0, 1], shaded(c, 0.7), uv);
  };

  const holes = stage ? strippedPatch(b, stage, seed) : undefined;
  const battens = holes && new WallFaces(sheet("wood"), true);
  for (let row = 0; row < rows; row++) {
    const verge = (k: number) => b.d / 2 + (whole ? 0.03 + chance(row, k) * 0.05 : 0),
      gaps: [number, number][] = [];
    const hole = holes?.((row + 0.5) * step, row);
    if (hole) gaps.push(hole);
    // A slate or two has slipped off any old roof.
    else if (whole && row && chance(row, 5) < 0.14) {
      const z = (chance(row, 6) - 0.5) * (b.d - 1);
      gaps.push([z, z + 0.2]);
    }
    const c = shaded(colour, 0.93 + chance(row, 4) * 0.14);
    let from = -verge(2);
    for (const [g0, g1] of [...gaps, [verge(3), Infinity] as [number, number]]) {
      const to = Math.min(g0, verge(3));
      if (row || (!whole && a.eave !== low)) {
        if (to - from > 0.03) run(row, from, to, 0, c);
      }
      // Along the eaves every few slates hang by their own length.
      else
        for (let z = from, i = 0; z < to - 0.03; i++) {
          const next = Math.min(to, z + 0.24 + chance(i, 7) * 0.5);
          run(row, z, to - next < 0.1 ? to : next, 0.03 + chance(i, 8) * 0.05, shaded(c, 0.94 + chance(i, 9) * 0.12));
          z = to - next < 0.1 ? to : next;
        }
      from = Math.max(from, g1);
    }
    if (battens && hole) {
      const [z0, z1] = [Math.max(hole[0], -b.d / 2), Math.min(hole[1], b.d / 2)],
        s = row * step + 0.05;
      if (z1 - z0 < 0.1) continue;
      battens.face([at(s, 0.026, z0), at(s, 0.026, z1), at(s + 0.05, 0.026, z1), at(s + 0.05, 0.026, z0)], [0, 1, 0], rgb("#b3946a"), uv);
      battens.face([at(s, 0, z0), at(s, 0, z1), at(s, 0.026, z1), at(s, 0.026, z0)], [low, 0, 0], rgb("#6f5a40"), uv);
    }
  }
  if (whole) bargeboards(b, look.wood, sheet);
  if (a.ridge !== undefined) ridgeTiles(b, pitch, low, chance, sheet);
}

// The slates a shell took: for each course, from where to where along the roof.
function strippedPatch(b: Box, stage: number, seed: number) {
  const across = Math.min(b.d * 0.42, stage > 1 ? 2.4 : 1.4),
    up = b.w * (stage > 1 ? 0.46 : 0.32),
    s = b.w * (0.4 + scatterHash(seed, 1, 2, 72) * 0.2),
    z = (scatterHash(seed, 3, 4, 72) - 0.5) * Math.max(0, b.d - 2 * across);
  return (along: number, row: number): [number, number] | undefined => {
    const t = (along - s) / up;
    if (Math.abs(t) >= 1) return;
    const half = across * Math.sqrt(1 - t * t),
      // Broken to whole slates, each course its own way.
      ragged = (k: number) => half * (0.72 + scatterHash(seed, row, k, 73) * 0.5);
    return [z - ragged(1), z + ragged(2)];
  };
}

// A painted board closes each gable under the slates.
function bargeboards(b: Box, wood: string, sheet: (surface: ArchitectureSurface) => ArchitectureMesh) {
  const faces = new WallFaces(sheet("wood"), true),
    c = shaded(rgb(wood), 1.15),
    y0 = -b.h / 2 - 0.03,
    y1 = b.h / 2,
    uv = (p: P3): [number, number] => [(p[1] + p[2]) / tile, p[0] / tile];
  for (const side of [-1, 1]) {
    const z = side * (b.d / 2 + 0.028),
      back = side * (b.d / 2 - 0.02);
    faces.face(
      [
        [-b.w / 2, y0, z],
        [b.w / 2, y0, z],
        [b.w / 2, y1, z],
        [-b.w / 2, y1, z],
      ],
      [0, 0, side],
      c,
      uv,
    );
    faces.face(
      [
        [-b.w / 2, y0, back],
        [b.w / 2, y0, back],
        [b.w / 2, y0, z],
        [-b.w / 2, y0, z],
      ],
      [0, -1, 0],
      shaded(c, 0.7),
      uv,
    );
  }
}

// Fired-clay ridge tiles, each lipped over the next, standing upright however
// steeply the slope they are drawn with leans.
function ridgeTiles(
  b: Box,
  pitch: number,
  low: number,
  chance: (i: number, k: number) => number,
  sheet: (surface: ArchitectureSurface) => ArchitectureMesh,
) {
  const faces = new WallFaces(sheet("plaster"), true),
    ridge = b.architecture!.ridge!,
    cx = Math.abs(ridge) > 0.01 ? (-low * b.w) / 2 : 0,
    cy = b.h / 2 + 0.02,
    cos = Math.cos(pitch),
    sin = Math.sin(pitch),
    fall = Math.abs(Math.tan(pitch)),
    turned = (x: number, y: number): [number, number] => [x * cos + y * sin, -x * sin + y * cos],
    // Across the ridge: down to the slates on each side.
    section: [number, number][] = [
      [-0.2, 0.03 - 0.2 * fall],
      [-0.1, 0.075],
      [0, 0.115],
      [0.1, 0.075],
      [0.2, 0.03 - 0.2 * fall],
    ],
    count = Math.max(1, Math.round(b.d / 0.45)),
    long = b.d / count;
  for (let i = 0; i < count; i++) {
    if (chance(i, 11) < 0.03) continue;
    const z = -b.d / 2 + i * long,
      c = shaded(rgb("#94604a"), 0.86 + chance(i, 12) * 0.26),
      point = (k: number, end: number): P3 => {
        const lip = end ? 0.88 : 1,
          [x, y] = turned(section[k][0] * lip, section[k][1] - (end ? 0.014 : 0));
        return [cx + x, cy + y, z + end * long];
      };
    for (let k = 0; k < 4; k++) {
      const [dx, dy] = [section[k + 1][0] - section[k][0], section[k + 1][1] - section[k][1]],
        l = Math.hypot(dx, dy),
        [nx, ny] = turned(-dy / l, dx / l);
      faces.face([point(k, 0), point(k + 1, 0), point(k + 1, 1), point(k, 1)], [nx, ny, 0], c, (p) => [p[2] / tile, (k + p[0]) / tile]);
    }
    // The lip seen end on.
    faces.face(
      [0, 1, 2, 3, 4].map((k) => point(k, 0)),
      [0, 0, -1],
      shaded(c, 0.6),
      (p) => [p[0] / tile, p[1] / tile],
    );
    if (i === count - 1)
      faces.face(
        [0, 1, 2, 3, 4].map((k) => point(k, 1)),
        [0, 0, 1],
        shaded(c, 0.6),
        (p) => [p[0] / tile, p[1] / tile],
      );
  }
}
