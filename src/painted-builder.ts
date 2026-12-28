// Flat-shaded, vertex-coloured models built from boxes, prisms and poles: the
// Training Grounds' camp, the goods yard, wagons and carts, all drawn with the
// renderer's one painted material.
import { phaseOf } from "./wind";

export type P3 = [number, number, number];
export type Linear = [number, number, number];
export type CampMesh = { positions: number[]; normals: number[]; colors: number[]; indices: number[]; sway?: number[] };

export const linear = (hex: string): Linear => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as Linear;
export const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// Flat-shaded pieces. Every face is wound to point away from its piece's
// centre, so no primitive has to get its corner order right by hand.
export class Builder {
  readonly mesh: CampMesh;
  // Foliage: how far up its crown a vertex sits (0 at the foot, 1 at the top).
  private swayFoot = 0;
  private swayHeight = 1;
  constructor(swaying = false) {
    this.mesh = { positions: [], normals: [], colors: [], indices: [], ...(swaying ? { sway: [] } : {}) };
  }
  swayFrom(foot: number, height: number) {
    this.swayFoot = foot;
    this.swayHeight = Math.max(0.1, height);
  }
  face(points: P3[], color: Linear, centre: P3) {
    const m = this.mesh,
      [a, b, c] = points;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(n[0], n[1], n[2]);
    if (length < 1e-9) return;
    n = n.map((k) => k / length);
    const mid = points.reduce((s, p) => [s[0] + p[0] / points.length, s[1] + p[1] / points.length, s[2] + p[2] / points.length], [0, 0, 0]);
    const out = (mid[0] - centre[0]) * n[0] + (mid[1] - centre[1]) * n[1] + (mid[2] - centre[2]) * n[2];
    const ordered = out < 0 ? [...points].reverse() : points;
    if (out < 0) n = n.map((k) => -k);
    // Undersides sit in shade; tops catch a little more of the sky.
    const shade = n[1] < -0.3 ? 0.6 : 0.92 + 0.08 * Math.max(0, n[1]);
    const first = m.positions.length / 3;
    for (const p of ordered) {
      m.positions.push(p[0], p[1], p[2]);
      m.normals.push(n[0], n[1], n[2]);
      m.colors.push(color[0] * shade, color[1] * shade, color[2] * shade, 1);
      if (m.sway) {
        const up = Math.max(0, Math.min(1, (p[1] - this.swayFoot) / this.swayHeight));
        m.sway.push(up * up, 0.08 * up, phaseOf(p[0], p[1], p[2]), 0);
      }
    }
    for (let i = 1; i + 1 < ordered.length; i++) m.indices.push(first, first + i, first + i + 1);
  }
  // A box standing on (x, y, z), turned by yaw (radians, about y) and leaned
  // by lean (radians, about its own x axis at its foot).
  box(x: number, y: number, z: number, w: number, h: number, d: number, hex: string, yaw = 0, lean = 0) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cl = Math.cos(lean),
      sl = Math.sin(lean),
      color = linear(hex);
    const at = (lx: number, ly: number, lz: number): P3 => {
      const ty = ly * cl - lz * sl,
        tz = ly * sl + lz * cl;
      return [x + lx * cy + tz * sy, y + ty, z - lx * sy + tz * cy];
    };
    const c = at(0, h / 2, 0),
      hw = w / 2,
      hd = d / 2;
    const k = [
      at(-hw, 0, -hd),
      at(hw, 0, -hd),
      at(hw, 0, hd),
      at(-hw, 0, hd),
      at(-hw, h, -hd),
      at(hw, h, -hd),
      at(hw, h, hd),
      at(-hw, h, hd),
    ];
    for (const f of [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ])
      this.face(
        f.map((i) => k[i]),
        color,
        c,
      );
  }
  // A ridged roof (or tent) along its local x: gable ends and two slopes.
  prism(x: number, y: number, z: number, length: number, width: number, height: number, hex: string, yaw = 0, ends = hex) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    const at = (lx: number, ly: number, lz: number): P3 => [x + lx * cy + lz * sy, y + ly, z - lx * sy + lz * cy];
    const hl = length / 2,
      hw = width / 2,
      c = at(0, height / 3, 0),
      color = linear(hex),
      end = linear(ends);
    for (const s of [-1, 1]) {
      this.face([at(-hl, 0, s * hw), at(hl, 0, s * hw), at(hl, height, 0), at(-hl, height, 0)], color, c);
      this.face([at(s * hl, 0, -hw), at(s * hl, 0, hw), at(s * hl, height, 0)], end, c);
    }
  }
  // A frustum about an axis from `foot` along unit `axis`: a pole, a tent
  // cone (top radius 0), a wheel (short and on its side), a bucket.
  frustum(foot: P3, axis: P3, r0: number, r1: number, length: number, sides: number, hex: string, caps = true) {
    const color = linear(hex);
    const up = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const e1 = norm(cross(axis, up as P3)),
      e2 = cross(e1, axis);
    const ring = (r: number, t: number) =>
      Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2,
          ca = Math.cos(a) * r,
          sa = Math.sin(a) * r;
        return [
          foot[0] + axis[0] * t + e1[0] * ca + e2[0] * sa,
          foot[1] + axis[1] * t + e1[1] * ca + e2[1] * sa,
          foot[2] + axis[2] * t + e1[2] * ca + e2[2] * sa,
        ] as P3;
      });
    const bottom = ring(r0, 0),
      top = ring(r1, length);
    const c: P3 = [foot[0] + (axis[0] * length) / 2, foot[1] + (axis[1] * length) / 2, foot[2] + (axis[2] * length) / 2];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (r1 > 1e-4) this.face([bottom[i], bottom[j], top[j], top[i]], color, c);
      else this.face([bottom[i], bottom[j], top[0]], color, c);
    }
    if (caps) {
      this.face(bottom, color, c);
      if (r1 > 1e-4) this.face(top, color, c);
    }
  }
  pole(x: number, y: number, z: number, r: number, h: number, hex: string, sides = 6, top = r) {
    this.frustum([x, y, z], [0, 1, 0], r, top, h, sides, hex);
  }
  // A Nissen hut's half-round shell along its local x, with timber ends.
  vault(x: number, y: number, z: number, length: number, radius: number, yaw: number, iron: string, ends: string) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      steps = 9,
      hl = length / 2;
    const at = (lx: number, ly: number, lz: number): P3 => [x + lx * cy + lz * sy, y + ly, z - lx * sy + lz * cy];
    const c = at(0, 0, 0),
      arc = (i: number) => {
        const a = (i / steps) * Math.PI;
        return [Math.cos(a) * radius, Math.sin(a) * radius];
      };
    for (let i = 0; i < steps; i++) {
      const [z0, y0] = arc(i),
        [z1, y1] = arc(i + 1);
      // Corrugations read as alternating bands of light.
      const band = linear(iron).map((k) => k * (i % 2 ? 0.9 : 1.04)) as Linear;
      this.face([at(-hl, y0, z0), at(hl, y0, z0), at(hl, y1, z1), at(-hl, y1, z1)], band, c);
    }
    for (const s of [-1, 1]) {
      const fan: P3[] = [];
      for (let i = 0; i <= steps; i++) {
        const [zz, yy] = arc(i);
        fan.push(at(s * (hl - 0.05), yy, zz));
      }
      this.face(fan, linear(ends), c);
    }
  }
  // A rounded blob of leaves (or a horse's barrel): a coarse ellipsoid.
  blob(x: number, y: number, z: number, w: number, h: number, d: number, hex: string, seed = 0) {
    const lat = 4,
      lon = 7,
      color = linear(hex),
      c: P3 = [x, y, z];
    const point = (i: number, j: number): P3 => {
      const t = (i / lat) * Math.PI,
        p = (j / lon) * Math.PI * 2 + seed;
      const wobble = i === 0 || i === lat ? 1 : 0.88 + 0.24 * hash(seed * 31 + i * 7 + j);
      return [
        x + ((Math.sin(t) * Math.cos(p) * w) / 2) * wobble,
        y + (Math.cos(t) * h) / 2,
        z + ((Math.sin(t) * Math.sin(p) * d) / 2) * wobble,
      ];
    };
    for (let i = 0; i < lat; i++)
      for (let j = 0; j < lon; j++) {
        const a = point(i, j),
          b = point(i, j + 1),
          e = point(i + 1, j + 1),
          f = point(i + 1, j);
        const tint = color.map((k) => k * (0.92 + 0.16 * hash(seed + i * 13 + j * 3))) as Linear;
        if (i === 0) this.face([a, f, e], tint, c);
        else if (i === lat - 1) this.face([a, b, f], tint, c);
        else this.face([a, b, e, f], tint, c);
      }
  }
  // A flat quad lying on the ground (or just above it).
  patch(corners: [number, number][], y: number, hex: string) {
    this.face(
      corners.map(([px, pz]) => [px, y, pz] as P3),
      linear(hex),
      [corners[0][0], y - 1, corners[0][1]],
    );
  }
}
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: P3): P3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
