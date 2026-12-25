// The horse, his tack and his rider as one coloured skin over the bones of
// src/cavalry/gait.ts, at three levels of detail from the same few lines.
// Everything is drawn from tubes and skins run over rings; free of the renderer.
import { horseBone, joints as J, riderBone, riderJoints as R, type HorseBone, type RiderBone } from "./gait";
import type { P3 } from "./rigid";

export type Detail = "near" | "mid" | "far";
export interface SkinnedMesh {
  positions: number[];
  normals: number[];
  /** Colour, linear; the fourth says what it is (kinds below). */
  colors: number[];
  /** Two bones, the share of the first, and how far it blows about. A rider's bones start at `riderFrom`. */
  skin: number[];
  indices: number[];
}
/** Rider bones are numbered on from here, so the shader can tell whose they are. */
export const riderFrom = 32;
/** The fourth colour: his own coat, his mane and points, a side's colour, or the colour as it stands. */
export const kinds = { coat: 1, mane: 0.75, side: 0.25, plain: 0 };

type Tone = readonly [number, number, number, number];
const linear = (hex: string) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const plain = (hex: string): Tone => [...linear(hex), kinds.plain] as unknown as Tone;
const coat = (shade = 1): Tone => [shade, shade, shade, kinds.coat];
const mane = (shade = 1): Tone => [shade, shade, shade, kinds.mane];

export interface RiderDress {
  cloth: string;
  strap: string;
  boot: string;
  hat: string;
  band: string;
  plume?: string;
  cloak: string;
  skin: string;
}
/** The Australian Light Horse: slouch hat with emu feathers, khaki, brown leather. */
export const lightHorse: RiderDress = {
  cloth: "#8a7748",
  strap: "#6a4428",
  boot: "#4e3320",
  hat: "#8d7a50",
  band: "#5b4a2e",
  plume: "#3a2f28",
  cloak: "#6f6443",
  skin: "#a8724e",
};

type Bones = readonly [number, number, number];
const horse = (a: HorseBone, b: HorseBone = a, w = 1): Bones => [horseBone(a), horseBone(b), w];
const man = (a: RiderBone, b: RiderBone = a, w = 1): Bones => [riderFrom + riderBone(a), riderFrom + riderBone(b), w];

interface Ring {
  at: P3;
  /** Half its width, and half its height above and below its middle. */
  w: number;
  up: number;
  down?: number;
  /** How far it leans back from upright, radians: 0 for a ring that faces along z. */
  tilt?: number;
  bones: Bones;
  tone?: Tone;
}

class Builder implements SkinnedMesh {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  skin: number[] = [];
  indices: number[] = [];
  private vertex(p: P3, n: P3, tone: Tone, bones: Bones, blow = 0) {
    this.positions.push(...p);
    this.normals.push(...n);
    this.colors.push(...tone);
    this.skin.push(...bones, blow);
    return this.positions.length / 3 - 1;
  }
  /** A skin over ovals, closed at both ends, running from the first toward -z or down. */
  body(rings: Ring[], sides: number, tone: Tone, shade?: (across: number, up: number) => number) {
    const first = this.positions.length / 3;
    rings.forEach((r) => {
      const c = Math.cos(r.tilt ?? 0),
        s = Math.sin(r.tilt ?? 0),
        t = r.tone ?? tone;
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2,
          x = Math.sin(a),
          y = Math.cos(a),
          h = y > 0 ? r.up : (r.down ?? r.up);
        const k1 = shade ? shade(x, y) : 1;
        this.vertex(
          [r.at[0] + x * r.w, r.at[1] + y * h * c, r.at[2] + y * h * s],
          [0, 0, 0],
          [t[0] * k1, t[1] * k1, t[2] * k1, t[3]],
          r.bones,
        );
      }
    });
    for (let j = 0; j + 1 < rings.length; j++)
      for (let k = 0; k < sides; k++) {
        const a = first + j * sides + k,
          b = first + j * sides + ((k + 1) % sides);
        this.indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
    for (const [j, turn] of [
      [0, 1],
      [rings.length - 1, -1],
    ]) {
      const r = rings[j],
        t = r.tone ?? tone,
        middle = this.vertex(r.at, [0, 0, 0], t, r.bones);
      for (let k = 0; k < sides; k++) {
        const a = first + j * sides + k,
          b = first + j * sides + ((k + 1) % sides);
        if (turn > 0) this.indices.push(middle, a, b);
        else this.indices.push(middle, b, a);
      }
    }
    this.smooth(first);
  }
  /** Normals for everything since `first`, shared across a smooth skin. */
  private smooth(first: number) {
    const P = this.positions,
      N = this.normals;
    for (let i = 0; i < this.indices.length; i += 3) {
      const [a, b, c] = [this.indices[i], this.indices[i + 1], this.indices[i + 2]];
      if (a < first) continue;
      const u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]),
        v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q * 3 + k] += n[k];
    }
    for (let q = first; q < P.length / 3; q++) {
      const l = Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) N[q * 3 + k] /= l;
    }
  }
  /** A bar through points, each with its own thickness and bones. */
  limb(points: { at: P3; r: number; bones: Bones; tone?: Tone; flat?: number }[], sides: number, tone: Tone) {
    const first = this.positions.length / 3;
    points.forEach((p, j) => {
      const from = points[Math.max(0, j - 1)].at,
        to = points[Math.min(points.length - 1, j + 1)].at,
        d = [0, 1, 2].map((k) => to[k] - from[k]),
        l = Math.hypot(...d) || 1,
        w = d.map((v) => v / l);
      // Two ways across it: one as near the horse's own side as can be.
      const side = Math.abs(w[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0],
        v = [w[1] * side[2] - w[2] * side[1], w[2] * side[0] - w[0] * side[2], w[0] * side[1] - w[1] * side[0]],
        vl = Math.hypot(...v) || 1,
        a1 = v.map((q) => q / vl),
        a2 = [a1[1] * w[2] - a1[2] * w[1], a1[2] * w[0] - a1[0] * w[2], a1[0] * w[1] - a1[1] * w[0]];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2,
          x = Math.cos(a) * p.r * (p.flat ?? 1),
          y = Math.sin(a) * p.r;
        this.vertex([0, 1, 2].map((q) => p.at[q] + a2[q] * x + a1[q] * y) as unknown as P3, [0, 0, 0], p.tone ?? tone, p.bones);
      }
    });
    for (let j = 0; j + 1 < points.length; j++)
      for (let k = 0; k < sides; k++) {
        const a = first + j * sides + k,
          b = first + j * sides + ((k + 1) % sides);
        this.indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    for (const j of [0, points.length - 1]) {
      const p = points[j],
        middle = this.vertex(p.at, [0, 0, 0], p.tone ?? tone, p.bones);
      for (let k = 0; k < sides; k++) {
        const a = first + j * sides + k,
          b = first + j * sides + ((k + 1) % sides);
        if (j) this.indices.push(middle, a, b);
        else this.indices.push(middle, b, a);
      }
    }
    this.smooth(first);
    this.outward(first, points);
  }
  // A limb's normals point away from its line, whichever way its rings ran.
  private outward(first: number, points: { at: P3 }[]) {
    const sides = (this.positions.length / 3 - first - 2) / points.length;
    let sum = 0;
    points.forEach((p, j) => {
      for (let k = 0; k < sides; k++) {
        const q = first + j * sides + k;
        for (let c = 0; c < 3; c++) sum += this.normals[q * 3 + c] * (this.positions[q * 3 + c] - p.at[c]);
      }
    });
    if (sum >= 0) return;
    for (let q = first * 3; q < this.normals.length; q++) this.normals[q] *= -1;
    for (let i = 0; i < this.indices.length; i += 3)
      if (this.indices[i] >= first) [this.indices[i + 1], this.indices[i + 2]] = [this.indices[i + 2], this.indices[i + 1]];
  }
  /** A strip of cloth or hair: pairs of points down its length, seen from both sides. */
  strip(rows: { a: P3; b: P3; n: P3; bones: Bones; blow?: number; tone?: Tone }[], tone: Tone) {
    const first = this.positions.length / 3;
    for (const r of rows) {
      this.vertex(r.a, r.n, r.tone ?? tone, r.bones, r.blow ?? 0);
      this.vertex(r.b, r.n, r.tone ?? tone, r.bones, r.blow ?? 0);
    }
    for (let j = 0; j + 1 < rows.length; j++) {
      const k = first + j * 2;
      this.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  disc(at: P3, rx: number, rz: number, dip: number, sides: number, tone: Tone, bones: Bones, turnUp = 0) {
    const middle = this.vertex(at, [0, 1, 0], tone, bones);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2,
        x = Math.sin(a),
        z = Math.cos(a),
        // The slouch hat's left side is pinned up.
        up = turnUp && x < -0.35 ? turnUp * ((-x - 0.35) / 0.65) : 0,
        rim = up ? 1 - 0.55 * (up / turnUp) : 1;
      this.vertex([at[0] + x * rx * rim, at[1] - dip + up, at[2] + z * rz], [x * 0.3, 0.95, z * 0.3], tone, bones);
      if (k) this.indices.push(middle, middle + k, middle + k + 1);
    }
  }
}

/** The horse alone, and the man with all he wears: apart, so that a loose horse or a player's own can go without him. */
export function horseMesh(detail: Detail): SkinnedMesh {
  const b = new Builder(),
    near = detail === "near",
    far = detail === "far",
    sides = near ? 14 : far ? 6 : 9;
  // Belly and flanks darker than the back, as light falls on a round body.
  const round = (_x: number, y: number) => 0.8 + 0.2 * Math.max(0, y) - 0.14 * Math.max(0, -y);
  const trunk: Ring[] = [
    { at: [0, 1.2, 0.82], w: 0.05, up: 0.06, down: 0.14, bones: horse("body") },
    { at: [0, 1.15, 0.73], w: 0.17, up: 0.18, down: 0.2, bones: horse("body") },
    { at: [0, 1.16, 0.55], w: 0.255, up: 0.265, down: 0.22, bones: horse("body") },
    { at: [0, 1.16, 0.33], w: 0.275, up: 0.29, down: 0.2, bones: horse("body") },
    { at: [0, 1.13, 0.1], w: 0.275, up: 0.255, down: 0.26, bones: horse("body") },
    { at: [0, 1.11, -0.14], w: 0.285, up: 0.265, down: 0.34, bones: horse("body") },
    { at: [0, 1.12, -0.36], w: 0.265, up: 0.33, down: 0.36, bones: horse("body") },
    { at: [0, 1.14, -0.55], w: 0.23, up: 0.3, down: 0.32, tilt: -0.15, bones: horse("body") },
    { at: [0, 1.15, -0.72], w: 0.16, up: 0.18, down: 0.2, tilt: -0.3, bones: horse("body") },
  ];
  b.body(far ? trunk.filter((_, i) => i % 2 === 0) : trunk, sides, coat(), round);
  // Neck: rings square to its line, up and forward to the poll.
  const lean = 0.72,
    neck: Ring[] = [
      { at: [0, 1.22, -0.46], w: 0.17, up: 0.24, down: 0.28, tilt: lean + 0.15, bones: horse("body", "neck", 0.8) },
      { at: [0, 1.34, -0.6], w: 0.145, up: 0.22, down: 0.24, tilt: lean + 0.1, bones: horse("body", "neck", 0.4) },
      { at: [0, 1.52, -0.74], w: 0.11, up: 0.18, down: 0.19, tilt: lean, bones: horse("neck") },
      { at: [0, 1.7, -0.88], w: 0.088, up: 0.145, down: 0.15, tilt: lean - 0.05, bones: horse("neck") },
      { at: [0, 1.85, -0.99], w: 0.08, up: 0.11, down: 0.125, tilt: lean - 0.2, bones: horse("neck", "head", 0.6) },
    ];
  b.body(far ? neck.filter((_, i) => i !== 1 && i !== 3) : neck, Math.max(5, sides - 3), coat(0.97), round);
  // Head, from the poll down the face to the muzzle.
  const face = -0.75,
    head: Ring[] = [
      { at: [0, 1.92, -0.99], w: 0.075, up: 0.06, down: 0.1, tilt: face, bones: horse("head") },
      { at: [0, 1.86, -1.09], w: 0.1, up: 0.095, down: 0.135, tilt: face, bones: horse("head") },
      { at: [0, 1.77, -1.18], w: 0.09, up: 0.09, down: 0.12, tilt: face, bones: horse("head") },
      { at: [0, 1.65, -1.29], w: 0.062, up: 0.078, down: 0.075, tilt: face, bones: horse("head") },
      { at: [0, 1.54, -1.39], w: 0.056, up: 0.066, down: 0.06, tilt: face, bones: horse("head"), tone: mane(1.6) },
      { at: [0, 1.48, -1.445], w: 0.05, up: 0.05, down: 0.05, tilt: face, bones: horse("head"), tone: mane(1.3) },
    ];
  b.body(far ? head.filter((_, i) => i !== 0 && i !== 2) : head, Math.max(5, sides - 4), coat(), round);
  if (!far)
    for (const s of [-1, 1]) {
      b.limb(
        [
          { at: [0.05 * s, 1.95, -1.03], r: 0.035, bones: horse("head"), flat: 0.7 },
          { at: [0.06 * s, 2.0, -1.042], r: 0.036, bones: horse("head"), flat: 0.7 },
          { at: [0.057 * s, 2.075, -1.06], r: 0.006, bones: horse("head") },
        ],
        4,
        coat(0.9),
      );
      if (near)
        b.limb(
          [
            { at: [0.082 * s, 1.855, -1.155], r: 0.02, bones: horse("head") },
            { at: [0.1 * s, 1.85, -1.15], r: 0.015, bones: horse("head") },
          ],
          6,
          plain("#0d0a08"),
        );
    }
  // The mane falls to his off side; the forelock between the ears.
  const crest = [
    [1.99, -1.0],
    [1.9, -0.86],
    [1.76, -0.72],
    [1.61, -0.58],
    [1.46, -0.46],
  ].filter((_, i) => !far || i % 2 === 0);
  b.strip(
    crest.map(([y, z], i) => ({
      a: [-0.012, y + 0.015, z] as P3,
      b: [0.1 + 0.025 * (i % 2), y - 0.2 + 0.03 * (i % 2), z + 0.03] as P3,
      n: [0.8, 0.6, 0] as P3,
      bones: i === 0 ? horse("neck", "head", 0.4) : i > crest.length - 2 ? horse("neck", "body", 0.6) : horse("neck"),
      blow: 1,
    })),
    mane(),
  );
  // The tail: a dock, and hair that spreads and streams.
  const tail = (r: number[], tones = mane()) =>
    b.limb(
      [
        { at: [0, 1.37, 0.72], r: r[0], bones: horse("tail") },
        { at: [0, 1.25, 0.84], r: r[1], bones: horse("tail") },
        { at: [0, 1.06, 0.92], r: r[2], bones: horse("tail", "brush", 0.5) },
        { at: [0, 0.82, 0.95], r: r[3], bones: horse("brush") },
        { at: [0, 0.6, 0.94], r: r[4], bones: horse("brush") },
      ],
      far ? 4 : 6,
      tones,
    );
  tail([0.035, 0.05, 0.075, 0.075, 0.015]);

  // The legs, thick with muscle above and all bone and sinew below.
  const legSides = near ? 8 : far ? 4 : 6,
    dark = mane(1.25),
    hoof = plain("#2a241e");
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? "l" : "r",
      at = (p: P3, x = 0, y = 0, z = 0): P3 => [(p[0] + x) * s, p[1] + y, p[2] + z];
    const thigh = `${L}hThigh` as HorseBone,
      gaskin = `${L}hGaskin` as HorseBone,
      cannon = `${L}hCannon` as HorseBone,
      foot = `${L}hHoof` as HorseBone;
    b.limb(
      [
        { at: at(J.hip, -0.02, 0.1, 0.05), r: 0.13, bones: horse("body", thigh, 0.8) },
        { at: at(J.hip, 0, -0.1, 0), r: 0.17, bones: horse(thigh, "body", 0.7), flat: 0.62 },
        { at: at(J.stifle, -0.005, 0, 0.06), r: 0.135, bones: horse(thigh, gaskin, 0.6), flat: 0.6 },
        { at: at(J.stifle, -0.01, -0.17, 0.16), r: 0.085, bones: horse(gaskin), flat: 0.7 },
        { at: at(J.hock, 0, 0.05, 0), r: 0.052, bones: horse(gaskin, cannon, 0.6) },
        { at: at(J.hock, 0, -0.05, 0), r: 0.045, bones: horse(cannon) },
        { at: at(J.hindFetlock, 0, 0.12, 0.01), r: 0.031, bones: horse(cannon), tone: dark },
        { at: at(J.hindFetlock), r: 0.04, bones: horse(cannon, foot, 0.5), tone: dark },
        { at: at(J.hindFetlock, 0, -0.09, -0.04), r: 0.034, bones: horse(foot), tone: dark },
      ].filter((_, i) => !far || ![1, 3, 5, 7].includes(i)),
      legSides,
      coat(0.9),
    );
    b.limb(
      [
        { at: at(J.hindFetlock, 0, -0.085, -0.04), r: 0.047, bones: horse(foot) },
        { at: at(J.hindFetlock, 0, -0.17, -0.065), r: 0.066, bones: horse(foot) },
      ],
      legSides,
      hoof,
    );
    const arm = `${L}fArm` as HorseBone,
      shin = `${L}fCannon` as HorseBone,
      toe = `${L}fHoof` as HorseBone;
    b.limb(
      [
        { at: at(J.elbow, -0.02, 0.17, -0.02), r: 0.12, bones: horse("body", arm, 0.85), flat: 0.6 },
        { at: at(J.elbow), r: 0.105, bones: horse(arm, "body", 0.7), flat: 0.7 },
        { at: at(J.elbow, 0, -0.18, 0), r: 0.075, bones: horse(arm), flat: 0.8 },
        { at: at(J.knee, 0, 0.05, 0), r: 0.05, bones: horse(arm, shin, 0.7) },
        { at: at(J.knee, 0, -0.04, 0), r: 0.046, bones: horse(shin) },
        { at: at(J.foreFetlock, 0, 0.13, 0), r: 0.031, bones: horse(shin), tone: dark },
        { at: at(J.foreFetlock), r: 0.039, bones: horse(shin, toe, 0.5), tone: dark },
        { at: at(J.foreFetlock, 0, -0.09, -0.045), r: 0.034, bones: horse(toe), tone: dark },
      ].filter((_, i) => !far || ![2, 4, 6].includes(i)),
      legSides,
      coat(0.92),
    );
    b.limb(
      [
        { at: at(J.foreFetlock, 0, -0.085, -0.045), r: 0.05, bones: horse(toe) },
        { at: at(J.foreFetlock, 0, -0.17, -0.07), r: 0.069, bones: horse(toe) },
      ],
      legSides,
      hoof,
    );
  }
  tack(b, detail);
  return b;
}

function tack(b: Builder, detail: Detail) {
  const near = detail === "near",
    leather = plain("#5b3a22"),
    dark = plain("#3f2917"),
    blanket = plain("#5e6148"),
    canvas = plain("#8b7d58"),
    on = horse("body");
  // Blanket and saddle, curved over his back.
  const over = (z0: number, z1: number, lift: number, drop: number, tone: Tone) => {
    const arc = near ? 8 : 4;
    for (let k = 0; k < arc; k++) {
      const edge = (i: number): [number, number, P3] => {
        const a = ((i / arc) * 2 - 1) * drop,
          x = Math.sin(a) * (0.3 + lift),
          y = 1.12 + Math.cos(a) * (0.29 + lift);
        return [x, y, [Math.sin(a), Math.cos(a), 0]];
      };
      const [x0, y0, n0] = edge(k),
        [x1, y1, n1] = edge(k + 1);
      const n: P3 = [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2, 0];
      b.strip(
        [
          { a: [x0, y0, z0], b: [x1, y1, z0], n, bones: on },
          { a: [x0, y0, z1], b: [x1, y1, z1], n, bones: on },
        ],
        tone,
      );
    }
  };
  over(-0.32, 0.36, 0.012, 1.5, blanket);
  if (detail === "far") return;
  b.body(
    [
      { at: [0, 1.52, 0.27], w: 0.12, up: 0.09, bones: on },
      { at: [0, 1.46, 0.17], w: 0.17, up: 0.08, bones: on },
      { at: [0, 1.44, 0], w: 0.14, up: 0.07, bones: on },
      { at: [0, 1.47, -0.16], w: 0.13, up: 0.07, bones: on },
      { at: [0, 1.53, -0.23], w: 0.07, up: 0.08, bones: on },
    ],
    near ? 8 : 5,
    leather,
  );
  for (const s of [-1, 1]) {
    // Flap, and the wallets and feed bag behind and before.
    b.strip(
      [
        { a: [0.2 * s, 1.41, -0.18], b: [0.2 * s, 1.41, 0.12], n: [s, 0.3, 0], bones: on },
        { a: [0.325 * s, 1.18, -0.24], b: [0.325 * s, 1.18, 0.04], n: [s, 0.1, 0], bones: on },
        { a: [0.33 * s, 0.98, -0.2], b: [0.33 * s, 0.98, -0.02], n: [s, 0, 0], bones: on },
      ],
      leather,
    );
    b.body(
      [
        { at: [0.3 * s, 1.24, 0.44], w: 0.075, up: 0.13, bones: on },
        { at: [0.3 * s, 1.24, 0.24], w: 0.075, up: 0.13, bones: on },
      ],
      6,
      canvas,
    );
    b.limb(
      [
        { at: [0.34 * s, 1.3, -0.12], r: 0.012, bones: on },
        { at: [0.4 * s, 0.76, -0.25], r: 0.014, bones: on },
      ],
      3,
      dark,
    );
    // The rein, from the bit to his hand.
    b.limb(
      [
        { at: [0.055 * s, 1.6, -1.33], r: 0.009, bones: horse("head") },
        { at: [0.12 * s, 1.62, -0.98], r: 0.009, bones: horse("head", "neck", 0.35) },
        { at: [0.1 * s, 1.66, -0.62], r: 0.009, bones: horse("neck", "body", 0.6) },
        { at: [-0.06 + 0.03 * s, 1.7, -0.3], r: 0.009, bones: on },
      ],
      3,
      dark,
    );
  }
  // A great-coat rolled behind the saddle.
  b.limb(
    [
      { at: [-0.28, 1.45, 0.42], r: 0.065, bones: on },
      { at: [0, 1.52, 0.42], r: 0.075, bones: on },
      { at: [0.28, 1.45, 0.42], r: 0.065, bones: on },
    ],
    near ? 7 : 4,
    canvas,
  );
  if (!near) return;
  // Girth, breastplate and bridle.
  const hoop = (at: P3, w: number, h: number, tilt: number, wide: number, bones: Bones) => {
    const c = Math.cos(tilt),
      s = Math.sin(tilt),
      rows = 14;
    const row = (k: number) => {
      const a = (k / rows) * Math.PI * 2,
        x = Math.sin(a),
        y = Math.cos(a),
        p: P3 = [at[0] + x * w, at[1] + y * h * c, at[2] + y * h * s];
      return {
        a: [p[0], p[1] - s * wide, p[2] - c * wide] as P3,
        b: [p[0], p[1] + s * wide, p[2] + c * wide] as P3,
        n: [x, y * c, y * s] as P3,
        bones,
      };
    };
    b.strip(
      Array.from({ length: rows + 1 }, (_, k) => row(k)),
      dark,
    );
  };
  hoop([0, 1.075, -0.16], 0.292, 0.315, 0, 0.035, on);
  hoop([0, 1.6, -1.335], 0.068, 0.085, -0.75, 0.012, horse("head"));
  hoop([0, 1.875, -1.075], 0.108, 0.125, -0.95, 0.012, horse("head"));
  for (const s of [-1, 1])
    b.limb(
      [
        { at: [0.105 * s, 1.86, -1.09], r: 0.011, bones: horse("head") },
        { at: [0.075 * s, 1.62, -1.32], r: 0.011, bones: horse("head") },
      ],
      3,
      dark,
    );
}

/** The rider: dress, cloak and sabre. */
export function riderMesh(detail: Detail, dress: RiderDress = lightHorse): SkinnedMesh {
  const b = new Builder(),
    near = detail === "near",
    far = detail === "far",
    sides = near ? 10 : far ? 5 : 7;
  const cloth = plain(dress.cloth),
    strap = plain(dress.strap),
    boot = plain(dress.boot),
    skin = plain(dress.skin),
    chest = man("chest");
  b.body(
    [
      { at: [0, 1.53, 0.02], w: 0.15, up: 0.02, bones: man("seat") },
      { at: [0, 1.6, 0.02], w: 0.175, up: 0.12, tilt: Math.PI / 2, bones: man("seat", "chest", 0.7) },
      { at: [0, 1.74, 0.02], w: 0.155, up: 0.105, tilt: Math.PI / 2, bones: chest },
      { at: [0, 1.92, 0.01], w: 0.18, up: 0.12, tilt: Math.PI / 2, bones: chest },
      { at: [0, 2.08, 0.01], w: 0.2, up: 0.105, tilt: Math.PI / 2, bones: chest },
      { at: [0, 2.17, 0.01], w: 0.11, up: 0.07, tilt: Math.PI / 2, bones: chest },
    ],
    sides,
    cloth,
  );
  // Head and hat.
  b.body(
    [
      { at: [0, 2.17, 0], w: 0.055, up: 0.06, tilt: Math.PI / 2, bones: man("face") },
      { at: [0, 2.25, -0.015], w: 0.07, up: 0.09, tilt: Math.PI / 2, bones: man("face") },
      { at: [0, 2.35, -0.01], w: 0.08, up: 0.1, tilt: Math.PI / 2, bones: man("face") },
    ],
    far ? 5 : near ? 9 : 6,
    skin,
  );
  if (near) {
    // Hair behind, and enough of a face to be somebody: brow, nose, eyes and a moustache.
    const hair = plain("#2c2018"),
      stroke = (from: P3, to: P3, r: number, end: number, tone: Tone) =>
        b.limb(
          [
            { at: from, r, bones: man("face") },
            { at: to, r: end, bones: man("face") },
          ],
          5,
          tone,
        );
    b.body(
      [
        { at: [0, 2.24, 0.03], w: 0.066, up: 0.062, tilt: Math.PI / 2, bones: man("face") },
        { at: [0, 2.3, 0.022], w: 0.083, up: 0.08, tilt: Math.PI / 2, bones: man("face") },
        { at: [0, 2.365, 0.018], w: 0.086, up: 0.084, tilt: Math.PI / 2, bones: man("face") },
      ],
      8,
      hair,
    );
    stroke([0, 2.315, -0.1], [0, 2.262, -0.122], 0.009, 0.015, skin);
    stroke([0, 2.2, -0.075], [0, 2.185, -0.066], 0.032, 0.026, skin);
    for (const s of [-1, 1]) {
      stroke([0.014 * s, 2.324, -0.106], [0.052 * s, 2.32, -0.082], 0.009, 0.007, hair);
      stroke([0.022 * s, 2.3, -0.1], [0.044 * s, 2.3, -0.088], 0.0075, 0.006, plain("#1a120d"));
      stroke([0.002 * s, 2.246, -0.114], [0.036 * s, 2.236, -0.096], 0.01, 0.005, hair);
    }
  }
  const hat = plain(dress.hat);
  b.body(
    [
      { at: [0, 2.36, 0], w: 0.092, up: 0.112, tilt: Math.PI / 2, bones: man("face"), tone: plain(dress.band) },
      { at: [0, 2.395, 0], w: 0.092, up: 0.112, tilt: Math.PI / 2, bones: man("face"), tone: plain(dress.band) },
      { at: [0, 2.42, 0], w: 0.09, up: 0.108, tilt: Math.PI / 2, bones: man("face") },
      { at: [0, 2.49, 0], w: 0.07, up: 0.09, tilt: Math.PI / 2, bones: man("face") },
    ],
    far ? 5 : near ? 10 : 6,
    hat,
  );
  b.disc([0, 2.375, 0], 0.18, 0.2, 0.015, far ? 6 : near ? 16 : 10, hat, man("face"), 0.13);
  if (dress.plume)
    b.strip(
      [
        { a: [-0.1, 2.4, -0.06], b: [-0.1, 2.4, 0.03], n: [-1, 0.3, 0], bones: man("face"), blow: 0.1 },
        { a: [-0.13, 2.52, -0.03], b: [-0.12, 2.55, 0.1], n: [-1, 0.3, 0], bones: man("face"), blow: 0.4 },
        { a: [-0.13, 2.54, 0.07], b: [-0.12, 2.5, 0.2], n: [-1, 0.3, 0], bones: man("face"), blow: 1 },
      ],
      plain(dress.plume),
    );
  for (const s of [-1, 1] as const) {
    const leg = man(s < 0 ? "lLeg" : "rLeg");
    b.limb(
      [
        { at: [0.1 * s, 1.57, 0], r: 0.1, bones: man("seat", s < 0 ? "lLeg" : "rLeg", 0.5) },
        { at: [0.26 * s, 1.42, -0.2], r: 0.088, bones: leg },
        { at: [0.33 * s, 1.27, -0.34], r: 0.07, bones: leg },
      ],
      near ? 8 : 5,
      cloth,
    );
    b.limb(
      [
        { at: [0.33 * s, 1.29, -0.34], r: 0.07, bones: leg },
        { at: [0.35 * s, 1.08, -0.24], r: 0.066, bones: leg },
        { at: [0.35 * s, 0.84, -0.17], r: 0.045, bones: leg },
        { at: [0.35 * s, 0.78, -0.19], r: 0.05, bones: leg },
        { at: [0.36 * s, 0.75, -0.33], r: 0.035, bones: leg },
      ],
      near ? 8 : far ? 4 : 5,
      boot,
    );
    const upper = man(s < 0 ? "lArm" : "rArm"),
      fore = man(s < 0 ? "lFore" : "rFore"),
      p = (q: P3): P3 => [q[0] * s, q[1], q[2]];
    b.limb(
      [
        { at: p([0.17, 2.13, 0.01]), r: 0.068, bones: man("chest", s < 0 ? "lArm" : "rArm", 0.5) },
        { at: p([0.215, 2.02, 0.01]), r: 0.062, bones: upper },
        { at: p(R.elbow), r: 0.05, bones: man(s < 0 ? "lArm" : "rArm", s < 0 ? "lFore" : "rFore", 0.5) },
        { at: p([0.23, 1.72, 0.01]), r: 0.047, bones: fore },
        { at: p([0.23, 1.62, 0.01]), r: 0.036, bones: fore },
      ],
      near ? 8 : far ? 4 : 5,
      cloth,
    );
    b.limb(
      [
        { at: p([0.23, 1.62, 0.01]), r: 0.034, bones: fore },
        { at: p([0.23, 1.57, 0]), r: 0.045, bones: fore },
        { at: p([0.23, 1.52, 0]), r: 0.03, bones: fore },
      ],
      near ? 7 : 4,
      skin,
    );
  }
  // The bandolier across him.
  if (!far) {
    const rows = near ? 9 : 5;
    b.strip(
      Array.from({ length: rows }, (_, i) => {
        const t = i / (rows - 1),
          a = -0.95 + t * 1.75,
          x = Math.sin(a) * 0.185,
          y = 2.13 - t * 0.44,
          z = 0.01 - Math.cos(a) * 0.132;
        return { a: [x, y + 0.03, z] as P3, b: [x, y - 0.035, z] as P3, n: [Math.sin(a), 0.1, -Math.cos(a)] as P3, bones: chest };
      }),
      strap,
    );
  }
  // His cloak, wide at the hem, with his side's colour sewn between the shoulders.
  const cape = plain(dress.cloak),
    across = near ? 6 : far ? 2 : 3,
    rows: [number, number, number, Bones][] = [
      [2.16, 0.11, 0.11, chest],
      [2.05, 0.2, 0.15, man("cape", "chest", 0.7)],
      [1.86, 0.25, 0.18, man("cape", "hem", 0.7)],
      [1.66, 0.3, 0.19, man("hem")],
      [1.45, 0.34, 0.2, man("hem")],
    ];
  for (let k = 0; k < across; k++) {
    const u0 = (k / across) * 2 - 1,
      u1 = ((k + 1) / across) * 2 - 1,
      fold = (u: number, i: number) => (near ? Math.cos(u * 9) * 0.012 * i : 0) - 0.05 * u * u;
    b.strip(
      rows.map(([y, w, z, bones], i) => ({
        a: [u0 * w, y, z + fold(u0, i)] as P3,
        b: [u1 * w, y, z + fold(u1, i)] as P3,
        n: [(u0 + u1) * 0.35, 0.15, 0.9] as P3,
        bones,
        blow: i * 0.3,
        tone: near && k % 2 ? ([cape[0] * 0.82, cape[1] * 0.82, cape[2] * 0.82, cape[3]] as const) : cape,
      })),
      cape,
    );
  }
  const patch = far ? 0.13 : 0.085;
  b.strip(
    [2.02, 2.02 - patch * 2].map((y, i) => ({
      a: [-patch, y, 0.162 + i * 0.02] as P3,
      b: [patch, y, 0.162 + i * 0.02] as P3,
      n: [0, 0.2, 1] as P3,
      bones: man("cape", "chest", i ? 0.85 : 0.75),
    })),
    [1, 1, 1, kinds.side],
  );
  sabre(b, detail);
  return b;
}
function sabre(b: Builder, detail: Detail) {
  const steel = plain("#c3c6c4"),
    dark = plain("#3a3230"),
    on = man("blade"),
    [x, y, z] = R.hand;
  if (detail === "far") {
    b.limb(
      [
        { at: [x, y - 0.03, z], r: 0.02, bones: on },
        { at: [x, y - 0.95, z], r: 0.008, bones: on },
      ],
      3,
      steel,
    );
    return;
  }
  // The 1908 pattern's straight thrusting blade behind its bowl.
  b.limb(
    [
      { at: [x, y + 0.08, z], r: 0.018, bones: on },
      { at: [x, y - 0.07, z], r: 0.016, bones: on },
    ],
    5,
    dark,
  );
  b.limb(
    [
      { at: [x, y - 0.055, z], r: 0.035, bones: on },
      { at: [x, y - 0.085, z], r: 0.06, bones: on },
      { at: [x, y - 0.1, z], r: 0.02, bones: on },
    ],
    detail === "near" ? 9 : 5,
    plain("#8d8d86"),
  );
  b.limb(
    [
      { at: [x, y - 0.09, z], r: 0.015, bones: on, flat: 0.35 },
      { at: [x, y - 0.8, z], r: 0.011, bones: on, flat: 0.35 },
      { at: [x, y - 0.97, z], r: 0.002, bones: on },
    ],
    4,
    steel,
  );
}
