// Notre-Dame de Brebières, the gilded Virgin of Albert, as the shell of
// January 1915 left her: knocked over from the foot, face down over the street,
// the Child still held up at arm's length. She is modelled standing, once, and
// leaned from her pedestal or laid in the rubble by src/set-piece-shapes.ts.
import type { Shape, V } from "./shape-builder";

const gilt = "#d9a136",
  // Half as big again as life, for a figure looked at from across the field.
  size = 1.32;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** The value at `y` of a line through [y, value] points. */
function along(points: number[][], y: number, k = 1) {
  let i = 1;
  while (i < points.length - 1 && points[i][0] < y) i++;
  const [a, b] = [points[i - 1], points[i]],
    t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0])));
  return lerp(a[k], b[k], t * t * (3 - 2 * t));
}
// Rain and four winters: the leaf worn thin in long streaks down her.
const worn = (a: number, y: number) => 0.9 + 0.1 * Math.sin(a * 5 + Math.sin(y * 2.3) * 1.4) * Math.sin(y * 3.1 + a);

// Rings from y0 to y1, `outline` giving how far out she goes at an angle, and
// `dim` how much of the light gets there.
function body(
  s: Shape,
  y0: number,
  y1: number,
  rings: number,
  sides: number,
  at: (a: number, y: number) => [x: number, z: number, dim: number],
) {
  const rows: V[][] = [],
    shades: number[][] = [];
  for (let i = 0; i <= rings; i++) {
    const y = lerp(y0, y1, i / rings),
      row: V[] = [],
      shade: number[] = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2,
        [x, z, dim] = at(a, y);
      row.push([x * size, y * size, z * size]);
      shade.push(dim * worn(a, y));
    }
    rows.push(row);
    shades.push(shade);
  }
  s.skin("limewash", gilt, rows, shades);
}
/** A rounded limb through its points, each [x, y, z, half width]. */
function limb(s: Shape, points: number[][], sides = 8, dim = 1) {
  const rows: V[][] = [];
  let u = [1, 0, 0];
  points.forEach((p, i) => {
    const q = points[Math.min(points.length - 1, i + 1)],
      o = points[Math.max(0, i - 1)],
      d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]],
      l = Math.hypot(...d),
      // Across the limb, carried on from the ring before so that it never twists.
      off = (u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) / l / l,
      flat = u.map((n, k) => n - d[k] * off),
      reach = Math.hypot(...flat);
    u = flat.map((n) => n / reach);
    const v = [(d[1] * u[2] - d[2] * u[1]) / l, (d[2] * u[0] - d[0] * u[2]) / l, (d[0] * u[1] - d[1] * u[0]) / l];
    rows.push(
      Array.from({ length: sides }, (_, j) => {
        const a = (j / sides) * Math.PI * 2;
        return [0, 1, 2].map((k) => (p[k] + (u[k] * Math.cos(a) - v[k] * Math.sin(a)) * p[3]) * size) as V;
      }),
    );
  });
  s.skin(
    "limewash",
    gilt,
    rows,
    rows.map((r) => r.map(() => dim)),
  );
}

// Her gown: [height, half width across, half depth, how deep it is folded].
const gown = [
  [0, 0.6, 0.56, 0.3],
  [0.12, 0.64, 0.6, 0.3],
  [0.7, 0.55, 0.5, 0.26],
  [1.5, 0.44, 0.38, 0.18],
  [2.05, 0.33, 0.27, 0.09],
  [2.3, 0.34, 0.26, 0.05],
  [2.62, 0.42, 0.29, 0.05],
  [2.85, 0.4, 0.25, 0.03],
  [2.98, 0.24, 0.18, 0.02],
  [3.08, 0.12, 0.12, 0],
  [3.2, 0.11, 0.115, 0],
];
// Her head under its veil, tipped back to look up at him.
const veil = [
  [3.1, 0.13, 0.13],
  [3.2, 0.19, 0.2],
  [3.36, 0.21, 0.23],
  [3.52, 0.19, 0.21],
  [3.63, 0.12, 0.14],
  [3.68, 0.005, 0.005],
];

/** She stands at the origin and faces +x, the Child over her head. */
export function gildedVirgin(s: Shape) {
  const robe = (a: number, y: number): [number, number, number] => {
    // Folds that wander as they climb and gather at the girdle; few and deep at the hem.
    const drift = Math.sin(y * 1.3) * 0.35,
      wave = 0.62 * Math.sin(a * 7 + drift * 3) + 0.38 * Math.sin(a * 11 - y * 0.9 + 1.7),
      fold = along(gown, y, 3) * wave * 0.5,
      // The end of her mantle, hanging from the left arm across her knees.
      edge = Math.abs(a - 0.7 - y * 0.28),
      mantle = y > 0.5 && y < 2.2 && edge < 0.42 ? 0.05 * (1 - (edge / 0.42) ** 2) : 0,
      girdle = Math.abs(y - 2.1) < 0.06 ? 0.02 : 0,
      out = 1 + fold + mantle * 2 + girdle;
    return [
      Math.cos(a) * along(gown, y, 2) * out,
      Math.sin(a) * along(gown, y, 1) * out,
      (y < 0.08 ? 0.6 : 1) * (0.82 + Math.max(-0.3, Math.min(0.24, fold * 2.6))),
    ];
  };
  body(s, 0, 3.2, 30, 40, robe);
  // The hem is closed below: she is seen from underneath more than from anywhere.
  s.skin(
    "limewash",
    gilt,
    [0.02, 1].map((k) =>
      Array.from({ length: 40 }, (_, j) => {
        const [x, z] = robe((j / 40) * Math.PI * 2, 0);
        return [x * k * size, 0, z * k * size] as V;
      }),
    ),
    [0.02, 1].map(() => Array.from({ length: 40 }, () => 0.4)),
  );
  body(s, 3.1, 3.68, 12, 20, (a, y) => {
    const face = Math.max(0, Math.cos(a)),
      // Nose and brow, the cheeks set back inside the veil's edge.
      brow = face > 0.55 && y < 3.54 ? -0.03 + 0.05 * Math.max(0, face - 0.94) * 16 * Math.max(0, 1 - Math.abs(y - 3.36) / 0.09) : 0,
      edge = face > 0.4 && face < 0.6 && y < 3.56;
    return [Math.cos(a) * (along(veil, y, 2) + brow), Math.sin(a) * along(veil, y, 1), edge ? 0.7 : 0.96];
  });
  // The veil's tail, down her back.
  limb(
    s,
    [
      [-0.16, 3.42, 0, 0.13],
      [-0.26, 3.1, 0, 0.17],
      [-0.3, 2.7, 0, 0.18],
      [-0.31, 2.2, 0, 0.13],
      [-0.3, 1.95, 0, 0.03],
    ],
    8,
    0.9,
  );
  for (const side of [-1, 1]) {
    // A wide sleeve fallen back to the elbow, a bare forearm, and her hand at his side.
    limb(s, [
      [0, 2.68, side * 0.3, 0.13],
      [0.06, 2.84, side * 0.45, 0.14],
      [0.12, 3.14, side * 0.53, 0.135],
      [0.14, 3.4, side * 0.52, 0.155],
      [0.14, 3.52, side * 0.5, 0.075],
    ]);
    limb(s, [
      [0.13, 3.3, side * 0.52, 0.075],
      [0.13, 3.62, side * 0.46, 0.072],
      [0.11, 3.92, side * 0.32, 0.052],
      [0.1, 4.06, side * 0.24, 0.06],
      [0.09, 4.2, side * 0.17, 0.045],
      [0.09, 4.24, side * 0.15, 0.005],
    ]);
  }
  child(s);
}

// The Child, upright on her hands in his shift, with his arms flung wide.
function child(s: Shape) {
  const shift = [
    [4.0, 0.17, 0.14],
    [4.1, 0.19, 0.16],
    [4.4, 0.15, 0.12],
    [4.62, 0.17, 0.11],
    [4.72, 0.13, 0.09],
    [4.78, 0.06, 0.06],
    [4.82, 0.055, 0.06],
  ];
  body(s, 4.0, 4.82, 10, 18, (a, y) => {
    const fold = 1 + 0.09 * Math.sin(a * 6 + y * 3) * Math.max(0, 4.5 - y) * 2;
    return [0.08 + Math.cos(a) * along(shift, y, 2) * fold, Math.sin(a) * along(shift, y, 1) * fold, 0.84 + (fold - 1) * 2];
  });
  limb(
    s,
    [
      [0.09, 4.78, 0, 0.05],
      [0.09, 4.82, 0, 0.1],
      [0.09, 4.92, 0, 0.125],
      [0.085, 5.02, 0, 0.1],
      [0.085, 5.06, 0, 0.005],
    ],
    12,
  );
  for (const side of [-1, 1]) {
    limb(s, [
      [0.08, 4.63, side * 0.1, 0.07],
      [0.09, 4.66, side * 0.26, 0.062],
      [0.1, 4.71, side * 0.46, 0.048],
      [0.1, 4.76, side * 0.62, 0.036],
      [0.1, 4.78, side * 0.7, 0.045],
      [0.1, 4.8, side * 0.78, 0.005],
    ]);
    limb(s, [
      [0.08, 4.12, side * 0.08, 0.07],
      [0.09, 3.9, side * 0.09, 0.052],
      [0.1, 3.76, side * 0.1, 0.04],
      [0.16, 3.73, side * 0.11, 0.035],
      [0.19, 3.73, side * 0.11, 0.005],
    ]);
  }
}
