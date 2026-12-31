// Solid shapes in code: a list of coloured triangles with normals, built up a
// piece at a time and handed to the GPU as one mesh. Free of the renderer.
export type P3 = readonly [number, number, number];
export type Tint = readonly [number, number, number];

const cache = new Map<string, Tint>();
/** "#rrggbb" as the renderer's linear colour. */
export function tint(hex: string, shade = 1): Tint {
  let c = cache.get(hex);
  if (!c) cache.set(hex, (c = [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as unknown as Tint));
  return shade === 1 ? c : [c[0] * shade, c[1] * shade, c[2] * shade];
}
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** What is handed to the GPU: a Shape, or a part of a model made in Blender (src/glb-read.ts). */
export interface Solid {
  positions: number[] | Float32Array;
  normals: number[] | Float32Array;
  colors: number[] | Float32Array;
  indices: number[] | Uint16Array;
}

/** Several drawn as one: each moved to where it goes, and turned to face aft if `aft`. */
export function joined(parts: readonly { of: Solid; at?: { x: number; y: number; z: number }; aft?: boolean }[]): Solid {
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (const { of, at = { x: 0, y: 0, z: 0 }, aft } of parts) {
    const first = positions.length / 3,
      way = aft ? -1 : 1;
    for (let i = 0; i < of.positions.length; i += 3) {
      positions.push(at.x + of.positions[i] * way, at.y + of.positions[i + 1], at.z + of.positions[i + 2] * way);
      normals.push(of.normals[i] * way, of.normals[i + 1], of.normals[i + 2] * way);
    }
    for (const c of of.colors) colors.push(c);
    for (const i of of.indices) indices.push(first + i);
  }
  return { positions, normals, colors, indices };
}

export class Shape implements Solid {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  indices: number[] = [];
  // Where the next pieces go: turned about the upright, then moved.
  private turn = { c: 1, s: 0, x: 0, y: 0, z: 0, k: 1 };
  /** Puts what `draw` adds at a place, turned by `yaw` and scaled. */
  at(x: number, y: number, z: number, yaw: number, draw: () => void, k = 1) {
    const was = this.turn;
    this.turn = { c: Math.cos(yaw), s: Math.sin(yaw), x, y, z, k };
    draw();
    this.turn = was;
  }
  vertex(p: P3, n: P3, c: Tint) {
    const t = this.turn;
    this.positions.push(t.x + (p[0] * t.c - p[2] * t.s) * t.k, t.y + p[1] * t.k, t.z + (p[0] * t.s + p[2] * t.c) * t.k);
    this.normals.push(n[0] * t.c - n[2] * t.s, n[1], n[0] * t.s + n[2] * t.c);
    this.colors.push(c[0], c[1], c[2], 1);
    return this.positions.length / 3 - 1;
  }
  tri(a: P3, b: P3, c: P3, color: Tint, n = unit(cross(sub(b, a), sub(c, a)))) {
    const i = this.vertex(a, n, color);
    this.vertex(b, n, color);
    this.vertex(c, n, color);
    this.indices.push(i, i + 1, i + 2);
  }
  /** Four corners, seen from the side they go round anticlockwise. */
  quad(a: P3, b: P3, c: P3, d: P3, color: Tint, n = unit(cross(sub(c, a), sub(d, b)))) {
    const i = this.vertex(a, n, color);
    this.vertex(b, n, color);
    this.vertex(c, n, color);
    this.vertex(d, n, color);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Tint, top = color) {
    const a = w / 2,
      b = h / 2,
      c = d / 2;
    const v = (i: number, j: number, k: number): P3 => [x + a * i, y + b * j, z + c * k];
    this.quad(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1), top);
    this.quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1), color);
    this.quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1), color);
    this.quad(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), color);
    this.quad(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), color);
    this.quad(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1), color);
  }
  /** A round bar from one place to another, thick `r` at its start and `r2` at its end. */
  tube(a: P3, b: P3, r: number, color: Tint, sides = 6, r2 = r, capped = false) {
    const w = unit(sub(b, a)),
      u = unit(cross(Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], w)),
      v = cross(w, u);
    const first = this.positions.length / 3;
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI * 2,
        n: P3 = [u[0] * Math.cos(t) + v[0] * Math.sin(t), u[1] * Math.cos(t) + v[1] * Math.sin(t), u[2] * Math.cos(t) + v[2] * Math.sin(t)];
      this.vertex([a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r], n, color);
      this.vertex([b[0] + n[0] * r2, b[1] + n[1] * r2, b[2] + n[2] * r2], n, color);
    }
    for (let i = 0; i < sides; i++) {
      const k = first + i * 2;
      this.indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    if (capped) {
      this.disc(a, [-w[0], -w[1], -w[2]], r, color, sides);
      this.disc(b, w, r2, color, sides);
    }
  }
  disc(at: P3, facing: P3, r: number, color: Tint, sides = 16) {
    const w = unit(facing),
      u = unit(cross(Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], w)),
      v = cross(w, u);
    const middle = this.vertex(at, w, color);
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI * 2;
      this.vertex(
        [
          at[0] + (u[0] * Math.cos(t) + v[0] * Math.sin(t)) * r,
          at[1] + (u[1] * Math.cos(t) + v[1] * Math.sin(t)) * r,
          at[2] + (u[2] * Math.cos(t) + v[2] * Math.sin(t)) * r,
        ],
        w,
        color,
      );
      if (i) this.indices.push(middle, middle + i, middle + i + 1);
    }
  }
  /**
   * A skin over rings of points, each ring going the same way round (clockwise
   * seen from the front, that is from smaller z). `color` may differ from place to place.
   */
  loft(rings: readonly (readonly P3[])[], color: Tint | ((ring: number, k: number) => Tint), closed = true) {
    const first = this.positions.length / 3,
      n = rings[0].length;
    rings.forEach((ring, j) => {
      const c: P3 = [0, 1, 2].map((i) => ring.reduce((s, p) => s + p[i], 0) / n) as unknown as P3;
      for (let k = 0; k <= (closed ? n : n - 1); k++) {
        const p = ring[k % n];
        this.vertex(p, unit(sub(p, [c[0], c[1], p[2]])), typeof color === "function" ? color(j, k % n) : color);
      }
    });
    const across = closed ? n + 1 : n;
    for (let j = 0; j + 1 < rings.length; j++)
      for (let k = 0; k + 1 < across; k++) {
        const a = first + j * across + k;
        this.indices.push(a, a + across, a + 1, a + 1, a + across, a + across + 1);
      }
  }
  /** A round body, squashed as wanted, of `rows` by `sides` facets. */
  ball(at: P3, rx: number, ry: number, rz: number, color: Tint | ((up: number) => Tint), sides = 10, rows = 7) {
    const first = this.positions.length / 3;
    for (let j = 0; j <= rows; j++) {
      const e = (j / rows) * Math.PI;
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * Math.PI * 2,
          n: P3 = [Math.sin(e) * Math.cos(t), Math.cos(e), Math.sin(e) * Math.sin(t)];
        this.vertex(
          [at[0] + n[0] * rx, at[1] + n[1] * ry, at[2] + n[2] * rz],
          unit([n[0] / rx, n[1] / ry, n[2] / rz]),
          typeof color === "function" ? color(n[1]) : color,
        );
      }
    }
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < sides; k++) {
        const a = first + j * (sides + 1) + k,
          b = a + sides + 1;
        this.indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
}
