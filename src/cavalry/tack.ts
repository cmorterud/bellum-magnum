// What the horse wears: the Light Horse's saddle and all that was strapped to
// it, his bridle, breastplate and reins. Free of the renderer.
import { modelSurfaceFor, type ModelSurface } from "../model-surfaces";
import { still, type P3 } from "./rigid";
import { horse, plain, type Bones, type Detail, type Part, type SkinBuilder, type Tone } from "./skin-builder";

const leather = "#6b4327",
  darkLeather = "#452c1a",
  canvas = "#8b7d58",
  steel = "#7c7d76";
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: P3): P3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

export function tack(b: SkinBuilder, detail: Detail) {
  const near = detail === "near",
    on = horse("body"),
    head = horse("head");
  const part = (
    name: string,
    at: P3,
    size: P3,
    tint: string,
    shape: Part["shape"],
    rotation: P3 = [0, 0, 0],
    surface: ModelSurface = modelSurfaceFor(name),
    bones: Bones = on,
  ) => b.part({ name, at, size, tint, shape, rotation }, near ? (Math.max(...size) < 0.09 ? 8 : 12) : 6, surface, bones, still);
  // Blanket and saddle, curved over his back.
  const over = (z0: number, z1: number, rise: number, drop: number, tone: Tone, edge?: Tone) => {
    const arc = near ? 16 : 4,
      long = near ? 6 : 1;
    const point = (i: number, j: number) => {
      const a = ((i / arc) * 2 - 1) * drop,
        z = z0 + ((z1 - z0) * j) / long,
        // It lies in soft folds, and its hem hangs a little free.
        fold = near ? 0.005 * Math.sin(z * 31 + a * 4) + 0.008 * Math.max(0, Math.abs(a) - 1.1) : 0;
      return {
        p: [Math.sin(a) * (0.3 + rise + fold), 1.12 + Math.cos(a) * (0.29 + rise + fold), z] as P3,
        n: [Math.sin(a), Math.cos(a), 0] as P3,
      };
    };
    for (let i = 0; i < arc; i++)
      b.strip(
        Array.from({ length: long + 1 }, (_, j) => {
          const [l, r] = [point(i, j), point(i + 1, j)];
          return {
            a: l.p,
            b: r.p,
            n: unit([l.n[0] + r.n[0], l.n[1] + r.n[1], 0]),
            bones: on,
            tone: edge && (i === 0 || i === arc - 1) ? edge : tone,
          };
        }),
        tone,
      );
  };
  b.surface = "cloth";
  over(-0.34, 0.4, 0.014, 1.5, plain("#5e6148"), near ? plain("#474a36") : undefined);
  if (near) over(-0.3, 0.35, 0.026, 1.2, plain("#7a6c4c"));
  if (detail === "far") return;
  b.surface = "leather";
  // The seat: high behind, dipped in the middle, with a pommel arch before.
  b.body(
    [
      { at: [0, 1.52, 0.29], w: 0.09, up: 0.05, bones: on },
      { at: [0, 1.52, 0.26], w: 0.14, up: 0.095, down: 0.08, bones: on },
      { at: [0, 1.47, 0.15], w: 0.165, up: 0.075, bones: on },
      { at: [0, 1.44, 0], w: 0.13, up: 0.068, bones: on },
      { at: [0, 1.46, -0.14], w: 0.105, up: 0.075, bones: on },
      { at: [0, 1.51, -0.22], w: 0.075, up: 0.09, bones: on },
      { at: [0, 1.52, -0.26], w: 0.04, up: 0.06, bones: on },
    ],
    near ? 20 : 6,
    plain(leather),
    undefined,
    near ? 4 : 1,
  );
  /** A flat strap through points, lying on whatever `out` points away from. */
  const strap = (points: P3[], wide: number, tone: Tone, bones: Bones | Bones[], out: (p: P3, i: number) => P3) =>
    b.strip(
      points.map((p, i) => {
        const [q, r] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]],
          n = unit(out(p, i)),
          s = unit(cross(n, [r[0] - q[0], r[1] - q[1], r[2] - q[2]]));
        return {
          a: [p[0] - s[0] * wide, p[1] - s[1] * wide, p[2] - s[2] * wide] as P3,
          b: [p[0] + s[0] * wide, p[1] + s[1] * wide, p[2] + s[2] * wide] as P3,
          n,
          bones: Array.isArray(bones[0]) ? (bones as Bones[])[i] : (bones as Bones),
        };
      }),
      tone,
    );
  for (const s of [-1, 1] as const) {
    // Flap, stirrup leather and iron.
    const flap: [number, number, number, number][] = [
      [0.13, 1.5, -0.17, 0.14],
      [0.25, 1.39, -0.21, 0.13],
      [0.318, 1.24, -0.26, 0.09],
      [0.334, 1.06, -0.27, 0.04],
      [0.334, 0.94, -0.22, -0.03],
    ];
    b.surface = "leather";
    b.strip(
      flap.map(([x, y, z0, z1]) => ({ a: [x * s, y, z0] as P3, b: [x * s, y, z1] as P3, n: unit([s, 0.25, 0]), bones: on })),
      plain(leather, 0.92),
    );
    strap(
      [
        [0.3 * s, 1.36, -0.08],
        [0.352 * s, 1.18, -0.13],
        [0.385 * s, 0.98, -0.2],
        [0.4 * s, 0.86, -0.245],
      ],
      0.014,
      plain(darkLeather),
      on,
      () => [s, 0.1, 0],
    );
    if (near) {
      b.surface = "steel";
      // An iron hoop round the boot, and its tread.
      const iron = 10;
      b.limb(
        Array.from({ length: iron + 1 }, (_, i) => {
          const a = -0.9 + (i / iron) * (Math.PI + 1.8);
          return { at: [(0.385 + 0.062 * Math.cos(a)) * s, 0.8 + 0.068 * Math.sin(a), -0.285] as P3, r: 0.0065, bones: on };
        }),
        6,
        plain(steel),
      );
      part("tread", [0.385 * s, 0.745, -0.285], [0.1, 0.014, 0.05], steel, "pouch", [0, 0, 0], "steel");
      part("saddle stud", [0.2 * s, 1.475, -0.16], [0.02, 0.02, 0.02], "#9a8c55", "soft", [0, 0, 0], "metal");
      part("knee roll", [0.318 * s, 1.18, -0.235], [0.035, 0.3, 0.05], leather, "limb", [8, 0, s * -10], "leather");
    }
    // Wallets before, saddle bag and bottle behind.
    part("wallet pouch", [0.2 * s, 1.42, -0.36], [0.11, 0.2, 0.16], canvas, "pouch", [0, 0, s * 32], "webbing");
    part("saddle bag", [0.315 * s, 1.2, 0.37], [0.12, 0.27, 0.25], canvas, "pouch", [0, 0, s * 5], "webbing");
    if (near) {
      part("wallet flap", [0.216 * s, 1.452, -0.36], [0.12, 0.11, 0.17], darkLeather, "pouch", [0, 0, s * 32], "leather");
      part("saddle bag flap", [0.323 * s, 1.27, 0.37], [0.122, 0.14, 0.262], "#7c6f4d", "pouch", [0, 0, s * 5], "webbing");
      for (const z of [0.3, 0.44]) {
        part("saddle bag strap", [0.327 * s, 1.21, z], [0.122, 0.25, 0.018], darkLeather, "pouch", [0, 0, s * 5], "leather");
        part("buckle", [0.391 * s, 1.17, z], [0.01, 0.026, 0.028], "#8b8052", "pouch", [0, 0, s * 5]);
      }
    }
  }
  part("water bottle", [-0.395, 1.2, 0.2], [0.1, 0.17, 0.15], "#6c6650", "limb", [0, 0, 6], "cloth");
  // His carbine in its bucket on the off side, butt up and to hand.
  part("rifle bucket", [0.36, 1.02, 0.2], [0.075, 0.42, 0.12], darkLeather, "limb", [-14, 0, -4], "leather");
  part("rifle stock", [0.35, 1.36, 0.115], [0.05, 0.36, 0.1], "#6b452a", "limb", [-14, 0, -4], "walnut");
  if (near) {
    part("butt plate", [0.342, 1.535, 0.07], [0.052, 0.014, 0.112], "#6f716c", "pouch", [-14, 0, -4], "metal");
    part("rifle receiver", [0.355, 1.22, 0.15], [0.045, 0.14, 0.05], "#4a4d4d", "limb", [-14, 0, -4], "steel");
    part("bottle strap", [-0.4, 1.2, 0.2], [0.102, 0.18, 0.02], darkLeather, "pouch", [0, 0, 6], "leather");
    part("bottle cork", [-0.385, 1.295, 0.2], [0.03, 0.035, 0.03], "#8a7350", "limb", [0, 0, 6], "walnut");
  }
  // A great-coat rolled behind the saddle, and the feed bag's roll before it.
  b.surface = "cloth";
  const roll = (z: number, r: number, wide: number, tint: string, y: number) => {
    b.limb(
      [
        { at: [-wide - 0.012, y - 0.105, z], r: r * 0.8, bones: on },
        { at: [-wide, y - 0.09, z], r: r * 0.95, bones: on },
        { at: [-wide * 0.5, y - 0.02, z], r, bones: on },
        { at: [0, y, z], r: r * 1.04, bones: on },
        { at: [wide * 0.5, y - 0.02, z], r, bones: on },
        { at: [wide, y - 0.09, z], r: r * 0.95, bones: on },
        { at: [wide + 0.012, y - 0.105, z], r: r * 0.8, bones: on },
      ],
      near ? 14 : 5,
      plain(tint),
      near ? 2 : 1,
    );
    if (near)
      for (const [x, dy] of [
        [-0.17, 0.035],
        [0, 0],
        [0.17, 0.035],
      ])
        part("roll strap", [x, y - dy, z], [r * 2.2, 0.02, r * 2.2], darkLeather, "disc", [0, 0, 90 - x * 130], "leather");
  };
  roll(0.42, 0.072, 0.27, "#79704e", 1.53);
  // The rein, from the bit to his hand.
  for (const s of [-1, 1]) {
    b.surface = "leather";
    strap(
      [
        [0.066 * s, 1.58, -1.34],
        [0.1 * s, 1.55, -1.16],
        [0.13 * s, 1.58, -0.95],
        [0.13 * s, 1.63, -0.72],
        [0.06 * s - 0.03, 1.69, -0.56],
        [-0.11 + 0.012 * s, 1.72, -0.42],
      ],
      near ? 0.0095 : 0.012,
      plain(darkLeather),
      [head, head, horse("head", "neck", 0.35), horse("neck"), horse("neck", "body", 0.5), on],
      () => [s, 0.35, 0],
    );
  }
  if (!near) return;

  // Girth, breastplate and bridle: hoops that lie on him.
  const hoop = (at: P3, w: number, h: number, tilt: number, wide: number, bones: Bones, tone: Tone, from = 0, to = Math.PI * 2) => {
    const c = Math.cos(tilt),
      s = Math.sin(tilt),
      rows = 24;
    b.strip(
      Array.from({ length: rows + 1 }, (_, k) => {
        const a = from + ((to - from) * k) / rows,
          x = Math.sin(a),
          y = Math.cos(a),
          p: P3 = [at[0] + x * w, at[1] + y * h * c, at[2] + y * h * s];
        return {
          a: [p[0], p[1] - s * wide, p[2] - c * wide] as P3,
          b: [p[0], p[1] + s * wide, p[2] + c * wide] as P3,
          n: [x, y * c, y * s] as P3,
          bones,
        };
      }),
      tone,
    );
  };
  const dark = plain(darkLeather),
    brown = plain(leather);
  b.surface = "webbing";
  hoop([0, 1.105, -0.15], 0.293, 0.35, 0, 0.045, on, plain("#83754f"));
  b.surface = "leather";
  hoop([0, 1.13, -0.6], 0.232, 0.31, -0.35, 0.017, on, brown, Math.PI * 0.42, Math.PI * 1.58);
  hoop([0, 1.625, -1.315], 0.066, 0.082, -0.75, 0.012, head, brown);
  hoop([0, 1.875, -1.065], 0.092, 0.104, -0.75, 0.011, head, brown, -Math.PI * 0.42, Math.PI * 0.42);
  hoop([0, 1.875, -1.03], 0.094, 0.145, 0.12, 0.008, head, dark);
  for (const s of [-1, 1]) {
    b.surface = "leather";
    strap(
      [
        [0.05 * s, 1.985, -1.0],
        [0.084 * s, 1.93, -1.03],
        [0.106 * s, 1.83, -1.1],
        [0.096 * s, 1.74, -1.19],
        [0.076 * s, 1.63, -1.29],
        [0.066 * s, 1.59, -1.34],
      ],
      0.011,
      brown,
      head,
      () => [s, 0.15, 0],
    );
    // The bit's ring, its cheek and the buckles.
    b.surface = "steel";
    b.limb(
      Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return { at: [0.067 * s, 1.565 + 0.024 * Math.sin(a), -1.345 + 0.024 * Math.cos(a)] as P3, r: 0.0042, bones: head };
      }),
      5,
      plain(steel),
    );
    b.limb(
      [
        { at: [0.068 * s, 1.6, -1.335], r: 0.005, bones: head },
        { at: [0.069 * s, 1.5, -1.36], r: 0.0045, bones: head },
      ],
      5,
      plain(steel),
    );
    part("buckle", [0.108 * s, 1.825, -1.105], [0.008, 0.03, 0.026], "#9a8c55", "pouch", [35, 0, 0], "metal", head);
    part("browband boss", [0.092 * s, 1.893, -1.081], [0.012, 0.03, 0.03], "#9a8c55", "soft", [0, 0, 0], "metal", head);
  }
  // The head rope, knotted round his neck.
  b.surface = "webbing";
  hoop([0, 1.6, -0.8], 0.098, 0.172, 0.7, 0.011, horse("neck"), plain("#a08f66"));
}
