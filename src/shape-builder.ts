// The builder behind every hand-modelled set piece: turned bodies, beams,
// panels and cut-out walls gathered into one mesh per surface. Used by the
// landmark pieces (src/landmark-shapes.ts), the siege guns and the skylines.
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { scatterHash } from "./ground-scatter";

export type V = [number, number, number];
const linear = (hex: string, shade = 1) => [1, 3, 5].map((i) => Math.min(1, (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * shade));
const tile = 1.6;

/** A stretch of wall between two heights. */
export type Band = [low: number, high: number];

export class Shape {
  private sheets = new Map<ArchitectureSurface, ArchitectureMesh>();
  sheet(surface: ArchitectureSurface) {
    let m = this.sheets.get(surface);
    if (!m) this.sheets.set(surface, (m = { surface, positions: [], normals: [], uvs: [], colors: [], indices: [] }));
    return m;
  }
  meshes() {
    return [...this.sheets.values()];
  }
  // Everything drawn while `inside` runs is turned by `turn` radians, about z
  // (y toward -x) or about x (y toward z), and moved to `at`.
  posed(at: V, turn: number, inside: () => void, axis: "x" | "z" = "z") {
    const was = this.pose,
      c = Math.cos(turn),
      s = Math.sin(turn);
    this.pose = (p, place) => {
      const q: V = axis === "z" ? [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]] : [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
      const moved: V = place ? [q[0] + at[0], q[1] + at[1], q[2] + at[2]] : q;
      return was ? was(moved, place) : moved;
    };
    inside();
    this.pose = was;
  }
  private pose?: (p: V, place: boolean) => V;
  private vertex(m: ArchitectureMesh, p: V, n: V, u: number, v: number, c: number[]) {
    if (this.pose) {
      p = this.pose(p, true);
      n = this.pose(n, false);
    }
    m.positions.push(...p);
    m.normals.push(...n);
    m.uvs.push(u, v);
    m.colors.push(c[0], c[1], c[2], 1);
    return m.positions.length / 3 - 1;
  }
  // A turned body: rings of (height, half width), `square` 2 for round up to
  // about 6 for a square with softened corners. Smooth round, flat-lit up.
  lathe(
    surface: ArchitectureSurface,
    tint: string,
    rings: [y: number, half: number, square?: number, shade?: number][],
    sides = 16,
    closed = true,
  ) {
    const m = this.sheet(surface),
      girth = (Math.max(...rings.map((r) => r[1])) * Math.PI * 2) / tile;
    const at = (half: number, square: number, a: number): [number, number] => {
      const c = Math.cos(a),
        s = Math.sin(a),
        r = half / (Math.abs(c) ** square + Math.abs(s) ** square) ** (1 / square);
      return [c * r, s * r];
    };
    for (let i = 0; i + 1 < rings.length; i++) {
      const [y0, h0, q0 = 2, s0 = 1] = rings[i],
        [y1, h1, q1 = 2, s1 = 1] = rings[i + 1],
        rise = Math.hypot(y1 - y0, h1 - h0) || 1,
        out = (y1 - y0) / rise,
        up = (h0 - h1) / rise,
        row = m.positions.length / 3;
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2 + Math.PI / 4,
          n: V = [Math.cos(a) * out, up, Math.sin(a) * out],
          soot = 0.94 + scatterHash(s % sides, 3, i, 0) * 0.1;
        const [x0, z0] = at(h0, q0, a),
          [x1, z1] = at(h1, q1, a);
        this.vertex(m, [x0, y0, z0], n, (-s / sides) * girth, y0 / tile, linear(tint, s0 * soot));
        this.vertex(m, [x1, y1, z1], n, (-s / sides) * girth, y1 / tile + (y0 === y1 ? 0.2 : 0), linear(tint, s1 * soot));
      }
      for (let s = 0; s < sides; s++) {
        const k = row + s * 2;
        m.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    if (!closed) return;
    const [y, half, square = 2, shade = 1] = rings[rings.length - 1],
      centre = this.vertex(m, [0, y, 0], [0, 1, 0], 0, 0, linear(tint, shade));
    for (let s = 0; s <= sides; s++) {
      const [x, z] = at(half, square, (s / sides) * Math.PI * 2 + Math.PI / 4);
      this.vertex(m, [x, y, z], [0, 1, 0], x / tile, z / tile, linear(tint, shade));
      if (s) m.indices.push(centre, centre + s + 1, centre + s);
    }
  }
  // A modelled surface: rings of as many points each, one above the other and
  // running from +x toward +z, lit smoothly, with how light each point is.
  skin(surface: ArchitectureSurface, tint: string, rows: V[][], shades: number[][]) {
    const m = this.sheet(surface),
      sides = rows[0].length,
      first = m.positions.length / 3,
      sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    rows.forEach((row, i) => {
      const under = rows[Math.max(0, i - 1)],
        over = rows[Math.min(rows.length - 1, i + 1)];
      for (let j = 0; j <= sides; j++) {
        const p = row[j % sides],
          u = sub(over[j % sides], under[j % sides]),
          // A ring drawn to a point has no way round; its neighbour's serves.
          ring = Math.hypot(...sub(row[0], row[sides >> 1])) > 0.03 ? row : i ? under : over,
          v = sub(ring[(j + 1) % sides], ring[(j + sides - 1) % sides]),
          n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
          l = Math.hypot(...n) || 1;
        this.vertex(m, p, [n[0] / l, n[1] / l, n[2] / l], (j / sides) * 2, p[1] / tile, linear(tint, shades[i][j % sides]));
      }
    });
    for (let i = 0; i + 1 < rows.length; i++)
      for (let j = 0; j < sides; j++) {
        const k = first + i * (sides + 1) + j;
        m.indices.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2);
      }
  }
  // A beam between two points, square in section.
  beam(surface: ArchitectureSurface, tint: string, a: V, b: V, w: number, t = w, side: V = [1, 0, 0]) {
    const m = this.sheet(surface),
      axis: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      length = Math.hypot(...axis) || 1,
      d = axis.map((v) => v / length) as V,
      dot = side[0] * d[0] + side[1] * d[1] + side[2] * d[2];
    let u = side.map((v, i) => v - d[i] * dot) as V;
    const ul = Math.hypot(...u) || 1;
    u = u.map((v) => v / ul) as V;
    const v: V = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]],
      c = linear(tint);
    const corner = (p: V, i: number, j: number): V => [0, 1, 2].map((k) => p[k] + (u[k] * i * w) / 2 + (v[k] * j * t) / 2) as V;
    const face = (p: [V, V, V, V], n: V, across: number) => {
      const k = this.vertex(m, p[0], n, 0, 0, c);
      this.vertex(m, p[1], n, across / tile, 0, c);
      this.vertex(m, p[2], n, across / tile, length / tile, c);
      this.vertex(m, p[3], n, 0, length / tile, c);
      m.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const neg = (n: V) => n.map((q) => -q) as V;
    face([corner(a, 1, -1), corner(a, 1, 1), corner(b, 1, 1), corner(b, 1, -1)], u, t);
    face([corner(a, -1, 1), corner(a, -1, -1), corner(b, -1, -1), corner(b, -1, 1)], neg(u), t);
    face([corner(a, 1, 1), corner(a, -1, 1), corner(b, -1, 1), corner(b, 1, 1)], v, w);
    face([corner(a, -1, -1), corner(a, 1, -1), corner(b, 1, -1), corner(b, -1, -1)], neg(v), w);
    face([corner(b, 1, -1), corner(b, 1, 1), corner(b, -1, 1), corner(b, -1, -1)], d, t);
    face([corner(a, -1, -1), corner(a, -1, 1), corner(a, 1, 1), corner(a, 1, -1)], neg(d), t);
  }
  // A flat panel seen from both sides.
  sheetPanel(surface: ArchitectureSurface, tint: string, p: [V, V, V, V], n: V) {
    const m = this.sheet(surface),
      c = linear(tint);
    for (const s of [1, -1]) {
      const k = m.positions.length / 3;
      for (const q of p) this.vertex(m, q, n.map((v) => v * s) as V, (q[0] + q[2]) / tile, q[1] / tile, c);
      m.indices.push(...(s > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
    }
  }
  // A wall `thick` through, running from `from` to `to` across it and cut to
  // an outline: `bands(u)` gives the solid stretches of its height at u, so a
  // window is the gap between two of them. Every u gives as many bands (one
  // of no height where there is none). `alongZ` runs it down z instead of x.
  slab(
    surface: ArchitectureSurface,
    tint: string,
    [from, to]: [number, number],
    slices: number,
    thick: number,
    bands: (u: number) => Band[],
    { alongZ = false, off = 0, shade = 1 }: { alongZ?: boolean; off?: number; shade?: number } = {},
  ) {
    const m = this.sheet(surface),
      c = linear(tint, shade),
      reveal = linear(tint, shade * 0.72),
      half = thick / 2;
    // The wall's own frame: u along it, v up, w through it. Turning x onto z
    // mirrors the winding, so w is turned over with it.
    const at = (u: number, y: number, w: number): V => (alongZ ? [off - w, y, u] : [u, y, off + w]);
    const way = (u: number, y: number, w: number): V => (alongZ ? [-w, y, u] : [u, y, w]);
    const quad = (p: V[], n: V, uv: [number, number][], col: number[]) => {
      const k = m.positions.length / 3;
      p.forEach((q, i) => this.vertex(m, q, n, uv[i][0] / tile, uv[i][1] / tile, col));
      m.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    for (let i = 0; i < slices; i++) {
      const a = from + ((to - from) * i) / slices,
        b = from + ((to - from) * (i + 1)) / slices;
      // Read a hair inside each slice, so a jamb stands sharp.
      const left = bands(a + 1e-4),
        right = bands(b - 1e-4);
      left.forEach(([l0, l1], j) => {
        const [r0, r1] = right[j];
        if (l1 - l0 < 0.01 && r1 - r0 < 0.01) return;
        for (const s of [1, -1] as const) {
          const p = [at(a, l0, s * half), at(b, r0, s * half), at(b, r1, s * half), at(a, l1, s * half)],
            uv: [number, number][] = [
              [a, l0],
              [b, r0],
              [b, r1],
              [a, l1],
            ];
          quad(s > 0 ? p : [p[1], p[0], p[3], p[2]], way(0, 0, s), s > 0 ? uv : [uv[1], uv[0], uv[3], uv[2]], c);
        }
        const width = b - a;
        for (const [y0, y1, s] of [
          [l1, r1, 1],
          [l0, r0, -1],
        ] as const) {
          const l = Math.hypot(width, y1 - y0),
            n = way((-s * (y1 - y0)) / l, (s * width) / l, 0),
            p = [at(a, y0, half), at(b, y1, half), at(b, y1, -half), at(a, y0, -half)],
            uv: [number, number][] = [
              [a, 0],
              [b, 0],
              [b, thick],
              [a, thick],
            ];
          quad(s > 0 ? p : [p[3], p[2], p[1], p[0]], n, uv, s > 0 ? c : reveal);
        }
        // Close the ends, and any step to the next slice.
        const before = i ? bands(a - 1e-4)[j] : ([0, 0] as Band),
          after = i + 1 < slices ? bands(b + 1e-4)[j] : ([0, 0] as Band);
        if (Math.abs(before[0] - l0) + Math.abs(before[1] - l1) > 0.02)
          quad(
            [at(a, l0, -half), at(a, l0, half), at(a, l1, half), at(a, l1, -half)],
            way(-1, 0, 0),
            [
              [0, l0],
              [thick, l0],
              [thick, l1],
              [0, l1],
            ],
            reveal,
          );
        if (Math.abs(after[0] - r0) + Math.abs(after[1] - r1) > 0.02)
          quad(
            [at(b, r0, half), at(b, r0, -half), at(b, r1, -half), at(b, r1, half)],
            way(1, 0, 0),
            [
              [0, r0],
              [thick, r0],
              [thick, r1],
              [0, r1],
            ],
            reveal,
          );
      });
    }
  }
  // An upright block, seen from all sides but below.
  block(surface: ArchitectureSurface, tint: string, [x, y, z]: V, [w, h, d]: V, shade = 1) {
    this.slab(surface, tint, [x - w / 2, x + w / 2], 1, d, () => [[y, y + h]], { off: z, shade });
  }
}

/** How high a pointed arch stands at u, across a gap `half` wide each side of 0 that springs at `spring`. */
export function pointedArch(u: number, half: number, spring: number) {
  const reach = half * 2,
    a = Math.abs(u) + reach - half;
  return a >= reach ? spring : spring + Math.sqrt(reach * reach - a * a);
}
