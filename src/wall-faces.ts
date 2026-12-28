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

function areaOf(w: P3[]) {
  let area = 0;
  for (let i = 1; i + 1 < w.length; i++) {
    const [ax, ay, az] = w[i].map((v, k) => v - w[0][k]),
      [bx, by, bz] = w[i + 1].map((v, k) => v - w[0][k]);
    area += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
  }
  return area;
}

/** Gathers faces for one wall. Points are along it, up, and through it. */
export class WallFaces {
  constructor(
    private readonly mesh: ArchitectureMesh,
    private readonly alongX: boolean,
  ) {}
  private world(p: P3): P3 {
    return this.alongX ? p : [p[2], p[1], p[0]];
  }
  /** A flat face with its corners in order either way round; `n` says which side is out. */
  face(points: P3[], n: P3, color: RGB | RGB[], uv: (p: P3) => [number, number]) {
    const m = this.mesh,
      k = m.positions.length / 3,
      w = points.map((p) => this.world(p)),
      out = this.world(n),
      a = w[1].map((v, i) => v - w[0][i]),
      b = w[2].map((v, i) => v - w[0][i]),
      cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      alpha = areaOf(w) < fineArea ? fineFace : 1,
      front = cross[0] * out[0] + cross[1] * out[1] + cross[2] * out[2] > 0;
    w.forEach((p, i) => {
      const c = Array.isArray(color[0]) ? (color as RGB[])[i] : (color as RGB);
      m.positions.push(...p);
      m.normals.push(...out);
      m.uvs.push(...uv(points[i]));
      m.colors.push(c[0], c[1], c[2], alpha);
    });
    for (let i = 1; i + 1 < points.length; i++) m.indices.push(k, front ? k + i : k + i + 1, front ? k + i + 1 : k + i);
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
