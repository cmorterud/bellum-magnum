// What horses, tack and riders are made with: skins run over rings, bars,
// strips of cloth and hair, and the regular soldiers' own parts, each vertex
// tied to the bones of src/cavalry/gait.ts and laid out on the soldiers'
// surface atlas (src/model-surfaces.ts). Free of the renderer.
import { characterGeometry, type CharacterShape } from "../character-geometry";
import { modelUV, type ModelSurface } from "../model-surfaces";
import { place, type P3, type Rigid } from "./rigid";
import { horseBone, riderBone, type HorseBone, type RiderBone } from "./gait";

export type Detail = "near" | "mid" | "far";
export interface SkinnedMesh {
  positions: number[];
  normals: number[];
  uvs: number[];
  /** Colour, linear; the fourth says what it is (kinds below). */
  colors: number[];
  /** Two bones, the share of the first, and how far it blows about. A rider's bones start at `riderFrom`. */
  skin: number[];
  indices: number[];
}
/** Rider bones are numbered on from here, so the shader can tell whose they are. */
export const riderFrom = 32;
/** The fourth colour: his own coat, his mane and points, a white marking that some have, a side's colour, or the colour as it stands. */
export const kinds = { coat: 1, mane: 0.75, marking: 0.5, side: 0.25, plain: 0 };

export type Tone = readonly [number, number, number, number];
const linear = (hex: string) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
export const plain = (hex: string, shade = 1): Tone => [...linear(hex).map((v) => v * shade), kinds.plain] as unknown as Tone;
export const coat = (shade = 1): Tone => [shade, shade, shade, kinds.coat];
export const mane = (shade = 1): Tone => [shade, shade, shade, kinds.mane];

export type Bones = readonly [number, number, number];
export const horse = (a: HorseBone, b: HorseBone = a, w = 1): Bones => [horseBone(a), horseBone(b), w];
export const man = (a: RiderBone, b: RiderBone = a, w = 1): Bones => [riderFrom + riderBone(a), riderFrom + riderBone(b), w];

export interface Ring {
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
export interface Knot {
  at: P3;
  r: number;
  bones: Bones;
  tone?: Tone;
  flat?: number;
}
/** Flesh that stands out (or, below 0, sinks in) by `h` metres round a point, on both sides of him. */
export interface Swell {
  at: P3;
  r: number | P3;
  h: number;
}
/** A soldier's part, placed in the frame it is handed over with. */
export interface Part {
  name?: string;
  at: readonly [number, number, number];
  size: readonly [number, number, number];
  tint: string;
  shape: CharacterShape;
  rotation?: readonly [number, number, number];
}

// ---- Rings between rings --------------------------------------------------------------

const spline = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function blend(a: Bones, b: Bones, t: number): Bones {
  const share = new Map<number, number>();
  for (const [bones, k] of [
    [a, 1 - t],
    [b, t],
  ] as const) {
    share.set(bones[0], (share.get(bones[0]) ?? 0) + bones[2] * k);
    share.set(bones[1], (share.get(bones[1]) ?? 0) + (1 - bones[2]) * k);
  }
  const [first, second = first] = [...share].sort((x, y) => y[1] - x[1]);
  return [first[0], second[0], first === second ? 1 : first[1] / (first[1] + second[1])];
}
const tones = (a: Tone, b: Tone, t: number): Tone =>
  a[3] === b[3] ? (a.map((v, i) => v + (b[i] - v) * t) as unknown as Tone) : t < 0.5 ? a : b;
/** `n` steps between each two of them, on a smooth line through all. */
function between<T extends { bones: Bones; tone?: Tone }>(
  all: T[],
  n: number,
  base: Tone,
  read: (v: T) => number[],
  write: (v: number[]) => object,
): T[] {
  if (n < 2) return all;
  const out: T[] = [];
  const nums = all.map(read);
  for (let i = 0; i + 1 < all.length; i++)
    for (let k = 0; k < n; k++) {
      const t = k / n,
        [a, b, c, d] = [nums[Math.max(0, i - 1)], nums[i], nums[i + 1], nums[Math.min(nums.length - 1, i + 2)]];
      out.push({
        ...write(b.map((_, q) => spline(a[q], b[q], c[q], d[q], t))),
        bones: blend(all[i].bones, all[i + 1].bones, t),
        tone: tones(all[i].tone ?? base, all[i + 1].tone ?? base, t),
      } as T);
    }
  out.push(all[all.length - 1]);
  return out;
}
const fineRings = (rings: Ring[], n: number, tone: Tone) =>
  between(
    rings,
    n,
    tone,
    (r) => [...r.at, r.w, r.up, r.down ?? r.up, r.tilt ?? 0],
    ([x, y, z, w, up, down, tilt]) => ({
      at: [x, y, z],
      w: Math.max(0.002, w),
      up: Math.max(0.002, up),
      down: Math.max(0.002, down),
      tilt,
    }),
  );
const fineKnots = (knots: Knot[], n: number, tone: Tone) =>
  between(
    knots,
    n,
    tone,
    (p) => [...p.at, p.r, p.flat ?? 1],
    ([x, y, z, r, flat]) => ({ at: [x, y, z], r: Math.max(0.002, r), flat }),
  );

/** A frame whose up runs from `from` to `to`, its front as near `front` as can be. */
export function along(from: P3, to: P3, front: P3 = [0, 0, -1]): Rigid {
  const unit = (v: number[]) => {
    const l = Math.hypot(...v) || 1;
    return v.map((q) => q / l);
  };
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const y = unit([0, 1, 2].map((k) => to[k] - from[k])),
    x = unit(cross(y, [-front[0], -front[1], -front[2]])),
    z = cross(x, y);
  return [x[0], y[0], z[0], from[0], x[1], y[1], z[1], from[1], x[2], y[2], z[2], from[2]];
}
/** Turned as the engine turns a part: about x, then y, then z, in degrees. */
function turned([a, b, c]: readonly [number, number, number]): Rigid {
  const [x, y, z] = [a, b, c].map((v) => (v * Math.PI) / 180),
    [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [
    cz * cy,
    cz * sy * sx - sz * cx,
    cz * sy * cx + sz * sx,
    0,
    sz * cy,
    sz * sy * sx + cz * cx,
    sz * sy * cx - cz * sx,
    0,
    -sy,
    cy * sx,
    cy * cx,
    0,
  ];
}

export class SkinBuilder implements SkinnedMesh {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  skin: number[] = [];
  indices: number[] = [];
  /** The tile of the atlas that what comes next is cut from. */
  surface: ModelSurface = "solid";
  /** Where the next vertex will be numbered. */
  get next() {
    return this.positions.length / 3;
  }
  vertex(p: P3, n: P3, tone: Tone, bones: Bones, blow = 0, u = 0.5, v = 0.5) {
    this.positions.push(...p);
    this.normals.push(...n);
    this.colors.push(...tone);
    this.skin.push(...bones, blow);
    this.uvs.push(...modelUV(u, v, this.surface));
    return this.next - 1;
  }
  /** A skin over ovals, closed at both ends, running from the first toward -z or down; `steps` rings are drawn for each given. */
  body(given: Ring[], sides: number, tone: Tone, shade?: (across: number, up: number) => number, steps = 1) {
    const first = this.next,
      rings = fineRings(given, steps, tone);
    rings.forEach((r, j) => {
      const c = Math.cos(r.tilt ?? 0),
        s = Math.sin(r.tilt ?? 0),
        t = r.tone ?? tone;
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2,
          x = Math.sin(a),
          y = Math.cos(a),
          h = y > 0 ? r.up : (r.down ?? r.up),
          k1 = shade ? shade(x, y) : 1;
        this.vertex(
          [r.at[0] + x * r.w, r.at[1] + y * h * c, r.at[2] + y * h * s],
          [0, 0, 0],
          [t[0] * k1, t[1] * k1, t[2] * k1, t[3]],
          r.bones,
          0,
          // There and back, so that no seam shows.
          Math.abs((2 * k) / sides - 1),
          j / (rings.length - 1),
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
        middle = this.vertex(r.at, [0, 0, 0], r.tone ?? tone, r.bones);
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
    for (let q = first * 3; q < N.length; q++) N[q] = 0;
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
  /** Muscle and bone under the skin made since `first`: hollows darken, as they hold less light. */
  sculpt(first: number, swells: Swell[]) {
    const P = this.positions,
      N = this.normals;
    for (let q = first; q < this.next; q++) {
      const x = Math.abs(P[q * 3]),
        y = P[q * 3 + 1],
        z = P[q * 3 + 2];
      let h = 0;
      for (const s of swells) {
        const [rx, ry, rz] = typeof s.r === "number" ? [s.r, s.r, s.r] : s.r;
        h += s.h * Math.exp(-(((x - s.at[0]) / rx) ** 2) - ((y - s.at[1]) / ry) ** 2 - ((z - s.at[2]) / rz) ** 2);
      }
      for (let k = 0; k < 3; k++) {
        P[q * 3 + k] += N[q * 3 + k] * h;
        this.colors[q * 4 + k] *= Math.max(0.55, Math.min(1.12, 1 + h * (h < 0 ? 22 : 4)));
      }
    }
    this.smooth(first);
  }
  /** Where one skin runs into another, both turn to the light alike within `reach` metres, so that no seam shows. */
  weld(a: readonly [number, number], b: readonly [number, number], reach: number) {
    const P = this.positions,
      N = this.normals,
      was = N.slice();
    for (const [[from, to], [first, last]] of [
      [a, b],
      [b, a],
    ])
      for (let q = from; q < to; q++) {
        let near = reach * reach,
          other = -1;
        for (let r = first; r < last; r++) {
          const d = (P[q * 3] - P[r * 3]) ** 2 + (P[q * 3 + 1] - P[r * 3 + 1]) ** 2 + (P[q * 3 + 2] - P[r * 3 + 2]) ** 2;
          if (d < near) {
            near = d;
            other = r;
          }
        }
        if (other < 0) continue;
        const share = 0.5 * (1 - Math.sqrt(near) / reach),
          n = [0, 1, 2].map((k) => was[q * 3 + k] * (1 - share) + was[other * 3 + k] * share),
          l = Math.hypot(...n) || 1;
        for (let k = 0; k < 3; k++) N[q * 3 + k] = n[k] / l;
      }
  }
  /** A bar through points, each with its own thickness and bones; `steps` as for `body`. */
  limb(given: Knot[], sides: number, tone: Tone, steps = 1) {
    const first = this.next,
      points = fineKnots(given, steps, tone);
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
        this.vertex(
          [0, 1, 2].map((q) => p.at[q] + a2[q] * x + a1[q] * y) as unknown as P3,
          [0, 0, 0],
          p.tone ?? tone,
          p.bones,
          0,
          Math.abs((2 * k) / sides - 1),
          j / (points.length - 1),
        );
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
    this.outward(first, points, sides);
  }
  // A limb's normals point away from its line, whichever way its rings ran.
  private outward(first: number, points: { at: P3 }[], sides: number) {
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
    const first = this.next;
    rows.forEach((r, j) => {
      const v = 1 - j / (rows.length - 1);
      this.vertex(r.a, r.n, r.tone ?? tone, r.bones, r.blow ?? 0, 0, v);
      this.vertex(r.b, r.n, r.tone ?? tone, r.bones, r.blow ?? 0, 1, v);
    });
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
  /** A shape made elsewhere, moved by `frame`: a soldier's part, a hand, a cloak. */
  add(
    mesh: { positions: number[]; normals: number[]; indices: number[]; uvs?: number[] },
    move: (p: P3) => P3,
    turn: (n: P3) => P3,
    tone: (i: number, p: P3, n: P3) => Tone,
    bones: Bones | ((p: P3) => Bones),
    blow: (i: number) => number = () => 0,
  ) {
    const first = this.next;
    for (let i = 0; i * 3 < mesh.positions.length; i++) {
      const read = (from: number[]) => [from[i * 3], from[i * 3 + 1], from[i * 3 + 2]] as unknown as P3,
        p = move(read(mesh.positions)),
        n = turn(read(mesh.normals)),
        l = Math.hypot(...n) || 1,
        unit: P3 = [n[0] / l, n[1] / l, n[2] / l];
      this.positions.push(...p);
      this.normals.push(...unit);
      this.colors.push(...tone(i, p, unit));
      this.skin.push(...(typeof bones === "function" ? bones(p) : bones), blow(i));
      if (mesh.uvs) this.uvs.push(mesh.uvs[i * 2], mesh.uvs[i * 2 + 1]);
      else this.uvs.push(...modelUV(0.5, 0.5, this.surface));
    }
    for (const i of mesh.indices) this.indices.push(i + first);
    return first;
  }
  /** One of the regular soldiers' parts, `sides` round, in `frame`; `light` is how much of it reaches a point. */
  part(
    p: Part,
    sides: number,
    surface: ModelSurface,
    bones: Bones | ((p: P3) => Bones),
    frame: Rigid,
    light: (p: P3, n: P3) => number = () => 1,
    hair?: string,
  ) {
    const shape = characterGeometry(p.shape, sides),
      spin = turned(p.rotation ?? [0, 0, 0]),
      at = partFrame(p, frame),
      tint = linear(p.tint),
      hairs = hair ? linear(hair) : tint,
      turn = (n: P3): P3 => {
        const q = place(spin, [n[0] / p.size[0], n[1] / p.size[1], n[2] / p.size[2]]);
        return [
          frame[0] * q[0] + frame[1] * q[1] + frame[2] * q[2],
          frame[4] * q[0] + frame[5] * q[1] + frame[6] * q[2],
          frame[8] * q[0] + frame[9] * q[1] + frame[10] * q[2],
        ];
      };
    return this.add(
      { ...shape, uvs: shape.uvs.flatMap((_, i, a) => (i % 2 ? [] : modelUV(a[i], a[i + 1], surface))) },
      (q) => place(at, q),
      turn,
      (i, q, n) => {
        const k = (shape.shade?.[i] ?? 1) * light(q, n),
          h = shape.hair?.[i] ?? 0;
        return [0, 1, 2].map((c) => (tint[c] + (hairs[c] - tint[c]) * h) * k).concat(kinds.plain) as unknown as Tone;
      },
      bones,
    );
  }
}
/** Where a part's unit box lies: its place in `frame`, turned and stretched. */
export function partFrame(p: Part, frame: Rigid): Rigid {
  const spin = turned(p.rotation ?? [0, 0, 0]),
    out: number[] = [];
  for (let r = 0; r < 3; r++) {
    const f = frame.slice(r * 4, r * 4 + 4);
    for (let c = 0; c < 3; c++) out.push((f[0] * spin[c] + f[1] * spin[4 + c] + f[2] * spin[8 + c]) * p.size[c]);
    out.push(f[0] * p.at[0] + f[1] * p.at[1] + f[2] * p.at[2] + f[3]);
  }
  return out;
}
/** The same as the engine keeps it, for `kitOccluders`. */
export const columns = (m: Rigid) => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, m[3], m[7], m[11], 1];
