// Faces laid on a wall, wherever it runs: everything that is drawn by hand on
// the walls of a house (src/broken-masonry.ts, src/town-fronts.ts) is placed
// along the wall, up it and through it, and turned to the world here.
import { fineFace } from "./engine/render/fine-faces";
import type { ArchitectureMesh } from "./architecture-geometry";

export type P3 = [number, number, number];
export type RGB = [number, number, number];
/** Square metres under which a face laid on a wall casts no shadow of its own. */
export const fineArea = 0.06;
/** Metres one architectural tile covers. */
export const tile = 1.6;
export const flat01 = (n: number) => Math.max(0, Math.min(1, n));
export const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
export const shaded = (c: RGB, k: number) => c.map((v) => flat01(v * k)) as RGB;

// A town is hundreds of thousands of these faces, built while the map loads, so
// a face makes no arrays of its own.
const world: P3[] = [];
function areaOf(count: number) {
  const [x, y, z] = world[0];
  let area = 0;
  for (let i = 1; i + 1 < count; i++) {
    const a = world[i],
      b = world[i + 1],
      ax = a[0] - x,
      ay = a[1] - y,
      az = a[2] - z,
      bx = b[0] - x,
      by = b[1] - y,
      bz = b[2] - z,
      nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx;
    area += Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
  }
  return area;
}

/** Gathers faces for one wall. Points are along it, up, and through it. */
export class WallFaces {
  constructor(
    private readonly mesh: ArchitectureMesh,
    private readonly alongX: boolean,
  ) {}
  /** A flat face with its corners in order either way round; `n` says which side is out. */
  face(points: P3[], n: P3, color: RGB | RGB[], uv: (p: P3) => [number, number]) {
    const { positions, normals, uvs, colors, indices } = this.mesh,
      k = positions.length / 3,
      count = points.length,
      // Along the wall is x or z; the other axis runs through it.
      along = this.alongX ? 0 : 2,
      through = 2 - along,
      ox = n[along],
      oy = n[1],
      oz = n[through];
    for (let i = 0; i < count; i++) {
      const p = points[i],
        w = (world[i] ??= [0, 0, 0]);
      w[0] = p[along];
      w[1] = p[1];
      w[2] = p[through];
    }
    const [w0, w1, w2] = world,
      ax = w1[0] - w0[0],
      ay = w1[1] - w0[1],
      az = w1[2] - w0[2],
      bx = w2[0] - w0[0],
      by = w2[1] - w0[1],
      bz = w2[2] - w0[2],
      front = (ay * bz - az * by) * ox + (az * bx - ax * bz) * oy + (ax * by - ay * bx) * oz > 0,
      alpha = areaOf(count) < fineArea ? fineFace : 1,
      each = typeof color[0] !== "number";
    for (let i = 0; i < count; i++) {
      const w = world[i],
        c = each ? (color as RGB[])[i] : (color as RGB),
        t = uv(points[i]);
      positions.push(w[0], w[1], w[2]);
      normals.push(ox, oy, oz);
      uvs.push(t[0], t[1]);
      colors.push(c[0], c[1], c[2], alpha);
    }
    for (let i = 1; i + 1 < count; i++) indices.push(k, front ? k + i : k + i + 1, front ? k + i + 1 : k + i);
  }
  /** Upright brickwork without its underside, bonded with the wall it stands on. */
  block(u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, side: RGB, top: RGB, lift: P3) {
    const across = (p: P3): [number, number] => [(p[0] + lift[0]) / tile, (p[1] + lift[1]) / tile],
      through = (p: P3): [number, number] => [(p[2] + lift[2]) / tile, (p[1] + lift[1]) / tile],
      over = (p: P3): [number, number] => [(p[0] + lift[0]) / tile, (p[2] + lift[2]) / tile];
    for (const [v, n] of [
      [v0, -1],
      [v1, 1],
    ])
      this.face(
        [
          [u0, y0, v],
          [u1, y0, v],
          [u1, y1, v],
          [u0, y1, v],
        ],
        [0, 0, n],
        side,
        across,
      );
    for (const [u, n] of [
      [u0, -1],
      [u1, 1],
    ])
      this.face(
        [
          [u, y0, v0],
          [u, y0, v1],
          [u, y1, v1],
          [u, y1, v0],
        ],
        [n, 0, 0],
        shaded(side, 0.9),
        through,
      );
    this.face(
      [
        [u0, y1, v0],
        [u1, y1, v0],
        [u1, y1, v1],
        [u0, y1, v1],
      ],
      [0, 1, 0],
      top,
      over,
    );
  }
  /** A loose piece lying anyhow. */
  loose(at: P3, size: P3, turn: number, pitch: number, color: RGB) {
    const ct = Math.cos(turn),
      st = Math.sin(turn),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      x: P3 = [ct * cp, sp, st * cp],
      y: P3 = [-ct * sp, cp, -st * sp],
      z: P3 = [-st, 0, ct],
      axes = [x, y, z];
    for (let k = 0; k < 3; k++)
      for (const s of [-1, 1]) {
        // The underside is never seen.
        if (k === 1 && s < 0) continue;
        const i = (k + 1) % 3,
          j = (k + 2) % 3,
          corner = (a: number, b: number): P3 =>
            [0, 1, 2].map(
              (q) => at[q] + (axes[k][q] * s * size[k]) / 2 + (axes[i][q] * a * size[i]) / 2 + (axes[j][q] * b * size[j]) / 2,
            ) as P3,
          points = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
          places: [number, number][] = [
            [0, 0],
            [size[i] / tile, 0],
            [size[i] / tile, size[j] / tile],
            [0, size[j] / tile],
          ];
        this.face(points, axes[k].map((q) => q * s) as P3, shaded(color, k === 1 ? 1.1 : 0.88), (p) => places[points.indexOf(p)]);
      }
  }
}
