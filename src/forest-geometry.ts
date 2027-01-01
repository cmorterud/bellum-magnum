// Shared, normalized meshes: four variants per shape, rather than a mesh or
// animated foliage system per tree; crowns are src/foliage.ts. All randomness is authoring-only.
import { fernMesh } from "./undergrowth";

export type ForestShape = "trunk" | "snag" | "spar" | "limbs" | "deadLimbs" | "fern" | "branch" | "root" | "litter" | "grass";
export interface ForestGeometry {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  /** Bark only: what each vertex's colour is times the bark's own (dark crevices and roots, pale torn heartwood). */
  colors?: number[];
  /** Fewer triangles of the same corners, for the shadow (src/engine/render/coarse-casters.ts). */
  shadow?: number[];
}
type Point = [number, number, number];
const sample = (seed: number, i: number) => {
  const n = Math.sin(seed * 91.7 + i * 127.1) * 43758.5453;
  return n - Math.floor(n);
};
export const forestVariant = (id: string) => [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

// Trunks spread into roots at the ground, so that they grow out of it: a few
// ridges running down and outward, and a skirt under the surface for a slope.
const roots = 4;
const rootFlare = (y: number, around: number, seed: number) => {
  const ridge = Math.max(0, Math.cos(around * roots + seed)) ** 1.5;
  return Math.exp(-Math.max(0, y) / 0.022) * (0.16 + ridge * 0.62) + Math.exp(-Math.max(0, y) / 0.09) * ridge * 0.1;
};
// Rows up a trunk, close together where the roots leave it.
const trunkRows = [-0.05, 0, 0.012, 0.034, 0.08, 0.2, 0.4, 0.6, 0.8, 1];
export const barkShade = (y: number, around: number, seed: number): Point => {
  // Damp and moss at the foot, more on one side; clean bark above.
  const damp = Math.exp(-Math.max(0, y) / 0.06) * (0.55 + 0.45 * Math.cos(around + seed)),
    crease = 0.94 + 0.06 * Math.cos(around * 5 + seed);
  return [(1 - damp * 0.3) * crease, (1 - damp * 0.05) * crease, (1 - damp * 0.34) * crease];
};
/** Drawn in the bark surface. */
export const barkShapes: ReadonlySet<string> = new Set<ForestShape>(["trunk", "snag", "spar", "limbs", "deadLimbs", "branch", "root"]);
export const heartwood: Point = [3.1, 3, 2.7];

/** `plain` limbs, for Low quality: without the twigs, and four sides to a limb in place of seven. */
export function forestGeometry(shape: ForestShape, variant = 0, plain = false): ForestGeometry {
  const seed = (variant % 4) + 17,
    positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    shadow: number[] = [];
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
    // Round, not faceted, so that its sides share their corners: a wood's limbs were most of what its map held in memory.
    const start = positions.length / 3,
      far = start + sides + 1;
    for (const [p, r, v] of [
      [a, r0, 0],
      [b, r1, 1],
    ] as const)
      for (let i = 0; i <= sides; i++) {
        positions.push(...ring(p, r, i));
        normals.push(...ring([0, 0, 0], 1, i));
        uvs.push((i / sides) * 2, v);
      }
    for (let i = 0; i < sides; i++) indices.push(start + i, far + i, start + i + 1, start + i + 1, far + i, far + i + 1);
    for (let i = 1; i < sides - 1; i++) indices.push(far, far + i + 1, far + i);
    // Four sides or three cast as good a shadow.
    (sides > 5 ? [0, 2, 4, 5] : sides > 3 ? [0, 2, 3] : [0, 1, 2]).forEach((i, k, kept) => {
      const next = kept[(k + 1) % kept.length];
      shadow.push(start + i, far + i, start + next, start + next, far + i, far + next);
    });
  };
  // Every other side of a trunk, between a few of its rows, closed at the top.
  const castTrunk = (rows: number[], sides = 12) => {
    const at = (row: number, i: number) => row * (sides + 1) + i,
      top = rows[rows.length - 1];
    for (let j = 0; j < rows.length - 1; j++)
      for (let i = 0; i < sides; i += 2) {
        const p = at(rows[j], i),
          q = at(rows[j], i + 2),
          above = at(rows[j + 1], i),
          next = at(rows[j + 1], i + 2);
        shadow.push(p, above, q, q, above, next);
      }
    for (let i = 2; i < sides - 2; i += 2) shadow.push(at(top, 0), at(top, i + 2), at(top, i));
  };
  if (shape === "trunk") {
    const sides = 12,
      rows = trunkRows.length,
      start = positions.length / 3;
    for (const [j, y] of trunkRows.entries())
      for (let i = 0; i <= sides; i++) {
        const t = Math.max(0, y),
          a = (i / sides) * Math.PI * 2;
        const radius = (0.5 * (1 - t) ** 0.7 + 0.075 * t) * (1 + 0.045 * Math.sin(a * 5 + seed)) + 0.5 * rootFlare(y, a, seed);
        const x = Math.sin(t * 2.2 + seed) * t * 0.045,
          z = Math.cos(t * 2.7 + seed) * t * 0.04;
        positions.push(x + Math.cos(a) * radius, y + (j === rows - 1 ? (sample(seed, i % 12) - 0.5) * 0.035 : 0), z + Math.sin(a) * radius);
        const lift = 0.38 + 0.9 * Math.exp(-t / 0.02),
          n = Math.hypot(1, lift);
        normals.push(Math.cos(a) / n, lift / n, Math.sin(a) / n);
        uvs.push(i / sides, y * 3);
        colors.push(...barkShade(y, a, seed), 1);
        if (j < rows - 1 && i < sides) {
          const k = start + j * (sides + 1) + i;
          indices.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2);
        }
      }
    const top = (i: number) =>
      positions.slice((start + (rows - 1) * (sides + 1) + i) * 3, (start + (rows - 1) * (sides + 1) + i) * 3 + 3) as Point;
    for (let i = 1; i < sides - 1; i++) tri(top(0), top(i + 1), top(i));
    castTrunk([0, 2, 4, 6, 9]);
  } else if (shape === "spar") {
    // What a barrage leaves of a tall tree: a bare trunk broken off high up,
    // the break torn into long pale splinters, and strips of bark flayed
    // from the wood below it.
    const sides = 12,
      body = [...trunkRows.slice(0, -2), 0.74, 0.84],
      rows = body.length + 1,
      flayed = seed % sides;
    const reach = (i: number) => 0.87 + sample(seed, (i % sides) + 50) ** 2 * 0.1 + (i % sides === flayed ? 0.07 : 0);
    const bare = (i: number, y: number) => {
      const off = Math.min(Math.abs((i % sides) - flayed), sides - Math.abs((i % sides) - flayed));
      return y > 0.84 || (off < 2 && y > 0.55 + sample(seed, 40) * 0.2) || (off === 6 && y > 0.7);
    };
    for (let j = 0; j < rows; j++)
      for (let i = 0; i <= sides; i++) {
        const torn = j === rows - 1,
          y = torn ? reach(i) : body[j],
          t = Math.max(0, y),
          a = (i / sides) * Math.PI * 2,
          girth = 0.5 - 0.27 * t ** 0.8,
          radius =
            girth * (1 + 0.05 * Math.sin(a * 5 + seed)) * (torn ? 0.62 + sample(seed, (i % sides) + 70) * 0.35 : 1) +
            0.5 * rootFlare(y, a, seed);
        positions.push(Math.cos(a) * radius, y, Math.sin(a) * radius);
        const lift = 0.14 + 0.9 * Math.exp(-t / 0.02),
          n = Math.hypot(1, lift);
        normals.push(Math.cos(a) / n, lift / n, Math.sin(a) / n);
        uvs.push(i / sides, y * 3);
        // Weathered grey under the bark, fresh wood only at the splinters' tips.
        const wood = heartwood.map((v) => v * (torn ? 0.85 : 0.55)) as Point;
        colors.push(...(bare(i, y) ? wood : barkShade(y, a, seed)), 1);
        if (j < rows - 1 && i < sides) {
          const k = j * (sides + 1) + i;
          indices.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2);
        }
      }
    // The hollow behind the splinters, down to the broken heart.
    const rim = (i: number) => positions.slice(((rows - 1) * (sides + 1) + i) * 3, ((rows - 1) * (sides + 1) + i) * 3 + 3) as Point,
      core: Point = [0, 0.85, 0];
    for (let i = 0; i < sides; i++) tri(rim(i), core, rim(i + 1), true);
    castTrunk([0, 2, 4, 6, 9, 10]);
    while (colors.length < (positions.length / 3) * 4) colors.push(...heartwood, 1);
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
          (j === 0 ? 1.3 + 0.35 * Math.max(0, Math.cos(a * roots + seed)) : 1) *
          (1 + 0.05 * Math.sin(a * 5 + seed)) *
          (j === rows - 1 ? 0.82 + sample(seed, i + 70) * 0.3 : 1);
        const top = j === rows - 1 ? rim(i % sides) : j ? t * 0.84 : -0.04;
        positions.push(Math.cos(a) * radius, j === rows - 1 ? top : top, Math.sin(a) * radius);
        const n = Math.hypot(1, 0.18);
        normals.push(Math.cos(a) / n, 0.18 / n, Math.sin(a) / n);
        uvs.push(i / sides, top * 3);
        colors.push(...barkShade(t * 0.5, a, seed), 1);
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
    castTrunk([0, 1, 3, 5]);
    while (colors.length < (positions.length / 3) * 4) colors.push(...heartwood.map((v) => v * 0.8), 1);
  } else if (shape === "limbs" || shape === "deadLimbs") {
    const count = shape === "deadLimbs" ? 9 : 12;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399 + seed,
        y = 0.35 + (i / count) * 0.5,
        reach = 0.08 + sample(seed, i) * 0.095;
      const a: Point = [0, y, 0],
        b: Point = [Math.cos(angle) * reach * 0.55, y + 0.015, Math.sin(angle) * reach * 0.55];
      const c: Point = [Math.cos(angle) * reach, y + 0.035 + (sample(seed, i + 30) - 0.5) * 0.08, Math.sin(angle) * reach];
      tube(a, b, 0.012 * (1 - y * 0.5), 0.006, plain ? 4 : 7);
      tube(b, c, 0.006, 0.0018, plain ? 3 : 5);
      if (i % 2 === 0 && !plain)
        tube(b, [c[0] + Math.cos(angle + 0.8) * 0.04, c[1] + 0.035, c[2] + Math.sin(angle + 0.8) * 0.04], 0.004, 0.001, 5);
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
    // The scatter ring's bracken, with both faces, brought to a unit plant.
    const plant = fernMesh(seed, 8);
    const at = (i: number) => plant.positions.slice(i * 3, i * 3 + 3) as Point;
    for (let i = 0; i < plant.indices.length; i += 3) tri(at(plant.indices[i]), at(plant.indices[i + 1]), at(plant.indices[i + 2]), true);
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
  if (barkShapes.has(shape)) while (colors.length < (positions.length / 3) * 4) colors.push(1, 1, 1, 1);
  return { positions, normals, uvs, indices, ...(colors.length ? { colors } : {}), ...(shadow.length ? { shadow } : {}) };
}
