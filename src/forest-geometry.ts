// Shared, normalized meshes: four variants per shape, rather than a mesh or
// animated foliage system per tree. All randomness is authoring-only.
export type ForestShape = "trunk" | "snag" | "limbs" | "deadLimbs" | "pine" | "crown" | "fern" | "branch" | "root" | "litter" | "grass";
export interface ForestGeometry {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}
type Point = [number, number, number];
const sample = (seed: number, i: number) => {
  const n = Math.sin(seed * 91.7 + i * 127.1) * 43758.5453;
  return n - Math.floor(n);
};
export const forestVariant = (id: string) => [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

export function forestGeometry(shape: ForestShape, variant = 0): ForestGeometry {
  const seed = (variant % 4) + 17,
    positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const tri = (a: Point, b: Point, c: Point, double = false) => {
    const x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const n = Math.hypot(x, y, z);
    if (n < 1e-10) return;
    const start = positions.length / 3;
    positions.push(...a, ...b, ...c);
    normals.push(x / n, y / n, z / n, x / n, y / n, z / n, x / n, y / n, z / n);
    uvs.push(0, 0, 1, 0, 0.5, 1);
    indices.push(start, start + 1, start + 2);
    if (double) tri(c, b, a);
  };
  const tube = (a: Point, b: Point, r0: number, r1: number, sides = 7) => {
    const axis = b.map((v, i) => v - a[i]),
      length = Math.hypot(...axis);
    const u = Math.abs(axis[1] / length) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const right = cross(axis, u),
      rl = Math.hypot(...right);
    right.forEach((v, i) => (right[i] = v / rl));
    const forward = cross(right, axis);
    const fl = Math.hypot(...forward);
    forward.forEach((v, i) => (forward[i] = v / fl));
    const ring = (p: Point, r: number, i: number): Point =>
      p.map((v, k) => v + r * (right[k] * Math.cos((i / sides) * Math.PI * 2) + forward[k] * Math.sin((i / sides) * Math.PI * 2))) as Point;
    for (let i = 0; i < sides; i++) {
      const p = ring(a, r0, i),
        q = ring(a, r0, i + 1),
        r = ring(b, r1, i),
        s = ring(b, r1, i + 1);
      tri(p, r, q);
      tri(q, r, s);
    }
    for (let i = 1; i < sides - 1; i++) {
      tri(ring(b, r1, 0), ring(b, r1, i + 1), ring(b, r1, i));
    }
  };
  if (shape === "trunk") {
    const sides = 12,
      rows = 9,
      start = positions.length / 3;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i <= sides; i++) {
        const t = j / (rows - 1),
          a = (i / sides) * Math.PI * 2;
        const radius = (0.5 * (1 - t) ** 0.7 + 0.075 * t) * (j === 0 ? 1.15 : 1) * (1 + 0.045 * Math.sin(a * 5 + seed));
        const x = Math.sin(t * 2.2 + seed) * t * 0.045,
          z = Math.cos(t * 2.7 + seed) * t * 0.04;
        positions.push(x + Math.cos(a) * radius, t + (j === rows - 1 ? (sample(seed, i % 12) - 0.5) * 0.035 : 0), z + Math.sin(a) * radius);
        const n = Math.hypot(1, 0.38);
        normals.push(Math.cos(a) / n, 0.38 / n, Math.sin(a) / n);
        uvs.push(i / sides, (j / (rows - 1)) * 3);
        if (j < rows - 1 && i < sides) {
          const k = start + j * (sides + 1) + i;
          indices.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2);
        }
      }
    const top = (i: number) =>
      positions.slice((start + (rows - 1) * (sides + 1) + i) * 3, (start + (rows - 1) * (sides + 1) + i) * 3 + 3) as Point;
    for (let i = 1; i < sides - 1; i++) tri(top(0), top(i + 1), top(i));
  } else if (shape === "snag") {
    // A shell-snapped trunk (visual upgrades idea 5): a gentle taper to a
    // broken top, the rim torn into splinters of uneven height, one or two
    // long slivers standing proud, and a split down one side.
    const sides = 12,
      rows = 6,
      start = positions.length / 3;
    const rim = (i: number) => {
      const r = sample(seed, i + 50);
      return 0.9 + r * 0.08 + (r > 0.8 ? 0.06 : 0) + (i % sides === seed % sides ? 0.12 : 0);
    };
    for (let j = 0; j < rows; j++)
      for (let i = 0; i <= sides; i++) {
        const t = j / (rows - 1),
          a = (i / sides) * Math.PI * 2;
        const radius =
          (0.5 - 0.17 * t) *
          (j === 0 ? 1.15 : 1) *
          (1 + 0.05 * Math.sin(a * 5 + seed)) *
          (j === rows - 1 ? 0.82 + sample(seed, i + 70) * 0.3 : 1);
        const top = j === rows - 1 ? rim(i % sides) : t * 0.84;
        positions.push(Math.cos(a) * radius, j === rows - 1 ? top : top, Math.sin(a) * radius);
        const n = Math.hypot(1, 0.18);
        normals.push(Math.cos(a) / n, 0.18 / n, Math.sin(a) / n);
        uvs.push(i / sides, top * 3);
        if (j < rows - 1 && i < sides) {
          const k = start + j * (sides + 1) + i;
          indices.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2);
        }
      }
    // The broken heartwood: a low, ragged cone inside the rim.
    const ring = (i: number) =>
      positions.slice((start + (rows - 1) * (sides + 1) + i) * 3, (start + (rows - 1) * (sides + 1) + i) * 3 + 3) as Point;
    const core: Point = [(sample(seed, 90) - 0.5) * 0.1, 0.9 + sample(seed, 91) * 0.08, (sample(seed, 92) - 0.5) * 0.1];
    for (let i = 0; i < sides; i++) {
      const p = ring(i),
        q = ring(i + 1);
      const ip: Point = [p[0] * 0.7, 0.84, p[2] * 0.7],
        iq: Point = [q[0] * 0.7, 0.84, q[2] * 0.7];
      tri(p, ip, q, true);
      tri(q, ip, iq, true);
      tri(ip, core, iq, true);
    }
  } else if (shape === "limbs" || shape === "deadLimbs") {
    const count = shape === "deadLimbs" ? 9 : 12;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399 + seed,
        y = 0.35 + (i / count) * 0.5,
        reach = 0.08 + sample(seed, i) * 0.095;
      const a: Point = [0, y, 0],
        b: Point = [Math.cos(angle) * reach * 0.55, y + 0.015, Math.sin(angle) * reach * 0.55];
      const c: Point = [Math.cos(angle) * reach, y + 0.035 + (sample(seed, i + 30) - 0.5) * 0.08, Math.sin(angle) * reach];
      tube(a, b, 0.012 * (1 - y * 0.5), 0.006);
      tube(b, c, 0.006, 0.0018, 5);
      if (i % 2 === 0) tube(b, [c[0] + Math.cos(angle + 0.8) * 0.04, c[1] + 0.035, c[2] + Math.sin(angle + 0.8) * 0.04], 0.004, 0.001, 5);
    }
  } else if (shape === "pine") {
    // Individual ragged needle sprays break the silhouette and leave small
    // windows between branch whorls; no solid stacked cones.
    for (let row = 0; row < 7; row++) {
      const y = 0.44 + row * 0.082 + (sample(seed, row) - 0.5) * 0.025,
        radius = 0.225 * (1 - row / 8);
      for (let i = 0; i < 11; i++) {
        if (sample(seed, row * 23 + i) < 0.13) continue;
        const angle = (i / 11) * Math.PI * 2 + row * 0.71;
        const r = radius * (0.72 + sample(seed, row * 31 + i) * 0.38);
        const center: Point = [Math.cos(angle) * r * 0.5, y + 0.025, Math.sin(angle) * r * 0.5];
        const left: Point = [Math.cos(angle - 0.32) * r * 0.76, y - 0.025, Math.sin(angle - 0.32) * r * 0.76];
        const tip: Point = [Math.cos(angle) * r, y - 0.015, Math.sin(angle) * r];
        const right: Point = [Math.cos(angle + 0.32) * r * 0.76, y - 0.03, Math.sin(angle + 0.32) * r * 0.76];
        const base: Point = [0, y + 0.065, 0];
        tri(base, left, center, true);
        tri(left, tip, center, true);
        tri(tip, right, center, true);
        tri(right, base, center, true);
      }
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      tri(
        [0, 1.025, 0],
        [Math.cos(a) * 0.055, 0.91, Math.sin(a) * 0.055],
        [Math.cos(a + 1.25) * 0.055, 0.91, Math.sin(a + 1.25) * 0.055],
        true,
      );
    }
  } else if (shape === "crown") {
    for (let lobe = 0; lobe < 6; lobe++) {
      const angle = lobe * 2.399 + seed,
        cy = [0.61, 0.72, 0.83, 0.66, 0.91, 0.78][lobe];
      const cx = Math.cos(angle) * 0.105,
        cz = Math.sin(angle) * 0.105;
      const point = (row: number, col: number): Point => {
        const a = (col / 9) * Math.PI * 2,
          p = (row / 5) * Math.PI,
          r = 0.085 + sample(seed, lobe * 7) * 0.035;
        const ragged = 1 + 0.18 * Math.sin(a * 3 + lobe) + 0.12 * Math.cos(p * 5 + seed + a * 2);
        return [cx + Math.sin(p) * Math.cos(a) * r * ragged, cy + Math.cos(p) * r * 1.1, cz + Math.sin(p) * Math.sin(a) * r * ragged];
      };
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 9; col++) {
          tri(point(row, col), point(row, col + 1), point(row + 1, col));
          tri(point(row, col + 1), point(row + 1, col + 1), point(row + 1, col));
        }
    }
  } else if (shape === "grass") {
    for (let blade = 0; blade < 7; blade++) {
      const a = blade * 2.399 + seed,
        x = (sample(seed, blade) - 0.5) * 0.55,
        z = (sample(seed, blade + 10) - 0.5) * 0.55;
      const height = 0.55 + sample(seed, blade + 20) * 0.45,
        width = 0.025 + sample(seed, blade + 30) * 0.025;
      let left: Point = [x - Math.cos(a) * width, 0, z - Math.sin(a) * width],
        right: Point = [x + Math.cos(a) * width, 0, z + Math.sin(a) * width];
      for (let row = 1; row <= 3; row++) {
        const t = row / 3,
          bend = t * t * 0.22,
          half = width * (1 - t * 0.9);
        const l: Point = [x + bend - Math.cos(a) * half, height * t, z - Math.sin(a) * half],
          r: Point = [x + bend + Math.cos(a) * half, height * t, z + Math.sin(a) * half];
        tri(left, right, l, true);
        tri(right, r, l, true);
        left = l;
        right = r;
      }
    }
  } else if (shape === "fern") {
    for (let stem = 0; stem < 6; stem++) {
      const angle = stem * 2.399 + seed,
        reach = 0.35 + sample(seed, stem) * 0.15;
      let previous: Point = [0, 0.015, 0];
      for (let i = 1; i <= 7; i++) {
        const t = i / 8,
          x = Math.cos(angle) * reach * t,
          z = Math.sin(angle) * reach * t,
          y = Math.sin(t * Math.PI * 0.8) * (0.55 + sample(seed, stem + 10) * 0.3);
        tube(previous, [x, y, z], 0.007, 0.004, 4);
        previous = [x, y, z];
        const width = 0.14 * Math.sin(t * Math.PI);
        for (const side of [-1, 1])
          tri(
            [x, y, z],
            [x + Math.cos(angle + side * 1.1) * width, y - 0.025, z + Math.sin(angle + side * 1.1) * width],
            [x - Math.cos(angle) * 0.06, y - 0.045, z - Math.sin(angle) * 0.06],
            true,
          );
      }
    }
  } else if (shape === "branch" || shape === "root") {
    const a: Point = [-0.5, 0.035, 0],
      b: Point = [-0.06, shape === "root" ? 0.13 : 0.075, 0.03],
      c: Point = [0.5, 0.025, -0.04];
    tube(a, b, shape === "root" ? 0.085 : 0.035, 0.035);
    tube(b, c, 0.035, 0.009);
    tube(b, [0.28, 0.04, 0.26], 0.027, 0.004, 5);
  } else {
    for (let i = 0; i < 24; i++) {
      const x = (sample(seed, i) - 0.5) * 0.9,
        z = (sample(seed, i + 40) - 0.5) * 0.9,
        a = sample(seed, i + 70) * Math.PI * 2;
      const p: Point = [x, 0.008, z],
        q: Point = [x + Math.cos(a) * 0.14, 0.018, z + Math.sin(a) * 0.14];
      const center: Point = [(p[0] + q[0]) / 2, 0.035, (p[2] + q[2]) / 2];
      const left: Point = [center[0] + Math.cos(a + 1.57) * 0.04, 0.01, center[2] + Math.sin(a + 1.57) * 0.04];
      const right: Point = [center[0] - Math.cos(a + 1.57) * 0.04, 0.01, center[2] - Math.sin(a + 1.57) * 0.04];
      tri(p, left, center, true);
      tri(left, q, center, true);
      tri(q, right, center, true);
      tri(right, p, center, true);
    }
  }
  return { positions, normals, uvs, indices };
}
