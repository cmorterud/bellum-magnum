// The earth heaped over a shelter or a powder magazine dug into the ground:
// steep sides, a flat back, turf gone ragged on top and raw soil where it has
// slipped. It fills its box, so that nobody is stopped by air beside it, and a
// high one shows the magazine's iron doors in the side toward its front.
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { concreteMesh } from "./poured-concrete";
import { scatterHash } from "./ground-scatter";
import type { Box } from "./map";
import { flat01, rgb, type P3, type RGB } from "./wall-faces";

/** Pieces drawn so: the landmarks at Verdun whose name ends in it. */
export const isEarthRoof = (b: Pick<Box, "kind" | "id">) => b.kind === "rubble" && !!b.id?.endsWith("-earth");

const linear = (hex: string) => rgb(hex).map((c) => c ** 2.2) as RGB,
  soil = linear("#6f5f45"),
  raw = linear("#574833"),
  turf = linear("#67713f"),
  dry = linear("#83804f"),
  steel = linear("#8b9388"),
  dark = linear("#3a3d34"),
  rust = linear("#8d5f40");
const mix = (a: RGB, b: RGB, t: number, k = 1) => a.map((v, i) => flat01((v + (b[i] - v) * t) * k)) as RGB;
// How far in from the box each ring of the bank stands, in metres, and how high, as a share of it.
const rings: [inset: number, high: number][] = [
  [0, -0.04],
  [0.04, 0.3],
  [0.12, 0.62],
  [0.24, 0.84],
  [0.5, 0.96],
  [1.15, 1],
];

const empty = (surface: ArchitectureSurface): ArchitectureMesh => ({
  surface,
  positions: [],
  normals: [],
  uvs: [],
  colors: [],
  indices: [],
});
function corner(m: ArchitectureMesh, p: P3, n: P3, uv: [number, number], c: RGB) {
  m.positions.push(...p);
  m.normals.push(...n);
  m.uvs.push(...uv);
  m.colors.push(...c, 1);
  return m.positions.length / 3 - 1;
}

/** The point of the box's outline `t` of the way round, its corners cut round by `r`, and the way out from there. */
function outline(w: number, d: number, r: number, t: number): { at: [number, number]; out: [number, number] } {
  const a = t * Math.PI * 2,
    c = Math.cos(a),
    s = Math.sin(a),
    // Straight out from the middle to the box, so that a corner gets its points.
    k = 1 / Math.max(Math.abs(c) / (w / 2), Math.abs(s) / (d / 2)),
    x = c * k,
    z = s * k,
    ix = Math.max(-w / 2 + r, Math.min(w / 2 - r, x)),
    iz = Math.max(-d / 2 + r, Math.min(d / 2 - r, z)),
    l = Math.hypot(x - ix, z - iz) || 1,
    out: [number, number] = [(x - ix) / l, (z - iz) / l];
  return { at: [ix + out[0] * r, iz + out[1] * r], out };
}

export function earthRoof(b: Pick<Box, "id" | "w" | "d">, h: number): ArchitectureMesh[] {
  const seed = [...(b.id ?? "")].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 13),
    chance = (i: number, k: number, salt: number) => scatterHash(seed, i, k, salt),
    earth = empty("plaster"),
    sides = Math.max(20, Math.round((b.w + b.d) * 2.2)),
    // A low one is as steep for its height.
    lean = Math.min(1, h / 2.2);
  const rows = rings.map(([inset, high], r) =>
    Array.from({ length: sides }, (_, i) => {
      // Slumped here and there, never out of the box.
      const slump = r ? chance(i, r, 1) * 0.13 * lean : 0,
        { at, out } = outline(b.w, b.d, 0.4 * lean, i / sides),
        by = inset * lean + slump;
      return [at[0] - out[0] * by, h * high - (r > 2 ? chance(i, r, 2) * 0.08 * lean : 0), at[1] - out[1] * by] as P3;
    }),
  );
  const normals = rows.map((row, r) =>
    row.map((p, i): P3 => {
      const along = row[(i + 1) % sides].map((v, k) => v - row[(i + sides - 1) % sides][k]),
        up = rows[Math.min(rows.length - 1, r + 1)][i].map((v, k) => v - rows[Math.max(0, r - 1)][i][k]),
        n = [along[1] * up[2] - along[2] * up[1], along[2] * up[0] - along[0] * up[2], along[0] * up[1] - along[1] * up[0]].map((v) => -v),
        l = Math.hypot(...n) || 1;
      return p && ([n[0] / l, n[1] / l, n[2] / l] as P3);
    }),
  );
  const coat = (r: number, i: number): RGB => {
    const slip = chance(Math.floor(i / 3), 0, 3) < 0.3,
      green = [0, 0.1, 0.35, 0.8, 1, 1][r] * (slip && r < 4 ? 0.15 : 1),
      bare = mix(raw, soil, chance(i, r, 4));
    return mix(bare, mix(turf, dry, chance(i, r, 5) * 0.7), green, r ? 0.85 + chance(i, r, 6) * 0.3 : 0.6);
  };
  // The picture lies over the bank as a cloth would, so that it is never drawn out down a side.
  const spread = (r: number, i: number): [number, number] => {
    const top = rows[rows.length - 1][i],
      { out } = outline(b.w, b.d, 0.4 * lean, i / sides);
    let down = 0;
    for (let k = r; k + 1 < rows.length; k++) down += Math.hypot(...rows[k][i].map((v, n) => v - rows[k + 1][i][n]));
    return [(top[0] + out[0] * down) / 2.6, (top[2] + out[1] * down) / 2.6];
  };
  const at = rows.map((row, r) => row.map((p, i) => corner(earth, p, normals[r][i], spread(r, i), coat(r, i))));
  for (let r = 0; r + 1 < rows.length; r++)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      earth.indices.push(at[r][i], at[r + 1][i], at[r + 1][j], at[r][i], at[r + 1][j], at[r][j]);
    }
  const middle = corner(earth, [0, h, 0], [0, 1, 0], [0, 0], mix(turf, dry, 0.4));
  at.at(-1)!.forEach((k, i, last) => earth.indices.push(k, middle, last[(i + 1) % sides]));
  const out = [earth];
  if (h > 1.8) out.push(...doorway(b.d, h));
  return out;
}

/** Where long grass stands on the back of one, from its middle and its foot. */
export function roofGrass(b: Pick<Box, "id" | "w" | "d">, h: number) {
  const seed = (b.id ?? "").length * 97;
  return Array.from({ length: Math.round(b.w * b.d * 0.9) }, (_, i) => {
    const size = 0.28 + scatterHash(seed, i, 0, 3) * 0.22;
    return {
      x: (scatterHash(seed, i, 0, 1) - 0.5) * (b.w - 1.5),
      y: h * 0.96,
      z: (scatterHash(seed, i, 0, 2) - 0.5) * (b.d - 1.5),
      size,
      tall: size * 0.75,
      variant: i % 4,
    };
  });
}

/** The way in, behind the gap in the concrete front: a poured frame and two iron doors, shut. */
function doorway(d: number, h: number): ArchitectureMesh[] {
  const frame = empty("fort-concrete"),
    iron = empty("iron"),
    // It stands out from the earth, in the space behind the front.
    face = -d / 2 - 0.3,
    poured = (x: number, y: number, w: number, high: number) => {
      const piece = concreteMesh(w, high, 0.5, Math.round(x * 10) + 5, { tint: "#aeaa9c", raised: y > 0 }),
        first = frame.positions.length / 3;
      piece.positions.forEach((v, i) => frame.positions.push(v + [x, y, face + 0.25][i % 3]));
      frame.normals.push(...piece.normals);
      frame.uvs.push(...piece.uvs);
      frame.colors.push(...piece.colors);
      for (const i of piece.indices) frame.indices.push(first + i);
    };
  const wide = 1.5,
    high = Math.min(2.05, h - 0.4);
  for (const side of [-1, 1]) poured(side * (wide / 2 + 0.17), 0, 0.34, high);
  poured(0, high, wide + 0.68, 0.36);
  const slab = (x0: number, x1: number, y0: number, y1: number, z: number, thick: number, c: RGB) => {
    const faces: [P3[], P3][] = [
      [
        [
          [x1, y0, z],
          [x0, y0, z],
          [x0, y1, z],
          [x1, y1, z],
        ],
        [0, 0, -1],
      ],
      [
        [
          [x0, y1, z],
          [x0, y1, z + thick],
          [x1, y1, z + thick],
          [x1, y1, z],
        ],
        [0, 1, 0],
      ],
      [
        [
          [x0, y0, z + thick],
          [x0, y1, z + thick],
          [x0, y1, z],
          [x0, y0, z],
        ],
        [-1, 0, 0],
      ],
      [
        [
          [x1, y0, z],
          [x1, y1, z],
          [x1, y1, z + thick],
          [x1, y0, z + thick],
        ],
        [1, 0, 0],
      ],
    ];
    for (const [p, n] of faces) {
      const k = p.map((q) => corner(iron, q, n, [(q[0] + q[2]) / 2, q[1] / 2], mix(c, rust, flat01(0.5 - q[1]) * 0.7)));
      const [a, b2, c2] = p,
        u = b2.map((v, i) => v - a[i]),
        w = c2.map((v, i) => v - a[i]),
        front = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] > 0;
      iron.indices.push(...(front ? [k[0], k[1], k[2], k[0], k[2], k[3]] : [k[0], k[2], k[1], k[0], k[3], k[2]]));
    }
  };
  const z = face + 0.18;
  slab(-wide / 2, wide / 2, 0, high, z + 0.03, 0.02, dark);
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -wide / 2 + 0.03 : 0.02,
      x1 = side < 0 ? -0.02 : wide / 2 - 0.03;
    slab(x0, x1, 0.04, high - 0.03, z, 0.03, steel);
    for (const y of [0.3, high / 2, high - 0.35]) slab(x0, x1, y, y + 0.09, z - 0.025, 0.025, mix(steel, dark, 0.45));
  }
  slab(-0.2, 0.2, high / 2 + 0.16, high / 2 + 0.22, z - 0.05, 0.05, dark);
  return [frame, iron];
}
