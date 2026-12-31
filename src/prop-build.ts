// Puts parts of a Blender model (src/prop-parts.ts) together into one mesh:
// the bags of a wall (src/bag-walls.ts), the boards of a trench (src/trench-walls.ts).
import type { ArchitectureMesh } from "./architecture-geometry";
import { fineFace } from "./engine/render/fine-faces";
import type { PropPart } from "./prop-parts";

/** `far`: fewer triangles between the same corners, for when it is seen from far off (src/engine/render/far-shapes.ts). */
export type PropMesh = Omit<ArchitectureMesh, "surface"> & { far: number[] };
/** A turn, as the three rows of its matrix. */
export type Turn = readonly [number, number, number, number, number, number, number, number, number];

/** Rolled about its length (x), then tipped along it (z), then turned about the vertical: in radians. */
export function turned(yaw: number, tip = 0, roll = 0): Turn {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    ct = Math.cos(tip),
    st = Math.sin(tip),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  return [
    cy * ct,
    -cy * st * cr + sy * sr,
    cy * st * sr + sy * cr,
    st,
    ct * cr,
    -ct * sr,
    -sy * ct,
    sy * st * cr + cy * sr,
    -sy * st * sr + cy * cr,
  ];
}

/** Where a part goes: stretched, turned about its own middle, then moved, all in metres. */
export interface Lay {
  at: readonly [number, number, number];
  turn?: Turn;
  scale?: readonly [number, number, number];
  tint: readonly number[];
  /** Another place on the picture. */
  shift?: readonly [number, number];
  /** How often the picture is repeated up it. */
  repeat?: number;
  /** How far along x it may reach either way, from its own middle: beyond that it is cut off. */
  from?: number;
  to?: number;
  /** Too fine for a shadow of its own. */
  fine?: boolean;
}

const asItIs: Turn = [1, 0, 0, 0, 1, 0, 0, 0, 1],
  ones = [1, 1, 1] as const;

export const emptyProp = (): PropMesh => ({ positions: [], normals: [], uvs: [], colors: [], indices: [], far: [] });

export function layPart(out: PropMesh, part: PropPart | undefined, { at, turn: m = asItIs, scale: [sx, sy, sz] = ones, ...how }: Lay) {
  if (!part) return;
  const first = out.positions.length / 3,
    { positions: p, normals: n, uvs, colors, indices } = part,
    { tint, from = -Infinity, to = Infinity } = how,
    [du, dv] = how.shift ?? [0, 0],
    { repeat = 1 } = how,
    alpha = how.fine ? fineFace : 1;
  for (let i = 0; i < p.length; i += 3) {
    const x = Math.max(from, Math.min(to, p[i] * sx)),
      y = p[i + 1] * sy,
      z = p[i + 2] * sz,
      nx = n[i] / sx,
      ny = n[i + 1] / sy,
      nz = n[i + 2] / sz,
      l = Math.hypot(nx, ny, nz) || 1,
      v = i / 3,
      shade = colors[v * 4];
    out.positions.push(
      m[0] * x + m[1] * y + m[2] * z + at[0],
      m[3] * x + m[4] * y + m[5] * z + at[1],
      m[6] * x + m[7] * y + m[8] * z + at[2],
    );
    out.normals.push(
      (m[0] * nx + m[1] * ny + m[2] * nz) / l,
      (m[3] * nx + m[4] * ny + m[5] * nz) / l,
      (m[6] * nx + m[7] * ny + m[8] * nz) / l,
    );
    out.uvs.push(uvs[v * 2] + du, uvs[v * 2 + 1] * repeat + dv);
    out.colors.push(shade * tint[0], shade * tint[1], shade * tint[2], alpha);
  }
  // What lies beyond an end is flat against it now, and never seen.
  const cut = (i: number) => p[i * 3] * sx >= to || p[i * 3] * sx <= from;
  for (const [triangles, list] of [
    [indices, out.indices],
    [part.far, out.far],
  ] as const)
    for (let i = 0; i < triangles.length; i += 3)
      if (!(cut(triangles[i]) && cut(triangles[i + 1]) && cut(triangles[i + 2])))
        list.push(triangles[i] + first, triangles[i + 1] + first, triangles[i + 2] + first);
}

/** A colour of the page as light, for a mesh's corners. */
export const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
export const shaded = (tint: readonly number[], shade: number) => tint.map((c) => c * shade);

/** The plain dark block that stands behind the parts of a hollow thing: it shows in the gaps, and casts the shadow for them all. */
export function layBlock(out: PropMesh, x: number, z: number, top: number, gap: readonly number[], lid = gap) {
  const side = (corners: number[][], n: number[], c: readonly number[] = gap) => {
    const first = out.positions.length / 3;
    for (const at of corners) {
      out.positions.push(...at);
      out.normals.push(...n);
      // A plain patch of the picture. It has to run both ways, or the light has no slope to go by and turns black.
      out.uvs.push(0.25 + (n[0] ? at[2] : at[0]) * 0.06, 0.25 + (n[1] ? at[2] : at[1]) * 0.06);
      out.colors.push(c[0], c[1], c[2], 1);
    }
    for (const list of [out.indices, out.far]) list.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  side(
    [
      [-x, 0, z],
      [x, 0, z],
      [x, top, z],
      [-x, top, z],
    ],
    [0, 0, 1],
  );
  side(
    [
      [x, 0, -z],
      [-x, 0, -z],
      [-x, top, -z],
      [x, top, -z],
    ],
    [0, 0, -1],
  );
  side(
    [
      [x, 0, z],
      [x, 0, -z],
      [x, top, -z],
      [x, top, z],
    ],
    [1, 0, 0],
  );
  side(
    [
      [-x, 0, -z],
      [-x, 0, z],
      [-x, top, z],
      [-x, top, -z],
    ],
    [-1, 0, 0],
  );
  side(
    [
      [-x, top, z],
      [x, top, z],
      [x, top, -z],
      [-x, top, -z],
    ],
    [0, 1, 0],
    lid,
  );
}
