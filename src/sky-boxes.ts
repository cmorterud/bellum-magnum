import type { V3 } from "./engine/vec";

// A box in a model's own space (nose toward -z, up +y): centre, size,
// colour, and which part it is (propellers spin).
export type Part = { c: [number, number, number]; s: [number, number, number]; color: string; part?: "prop" };

const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];

// Box corners and faces: 6 faces x 4 corners.
const faces: [number[], number[], number[]][] = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [-1, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 0],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ],
];

// Writes boxes, transformed, into flat arrays: the pure half, testable without a GPU.
export class BoxWriter {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Uint8Array;
  readonly indices: Uint16Array;
  count = 0;
  private colorCache = new Map<string, [number, number, number]>();
  constructor(readonly capacity: number) {
    if (capacity * 24 > 65535) throw Error("Too many boxes");
    this.positions = new Float32Array(capacity * 72);
    this.normals = new Float32Array(capacity * 72);
    this.colors = new Uint8Array(capacity * 96);
    this.indices = new Uint16Array(capacity * 36);
    for (let b = 0; b < capacity; b++)
      for (let f = 0; f < 6; f++) {
        const v = b * 24 + f * 4;
        this.indices.set([v, v + 1, v + 2, v, v + 2, v + 3], b * 36 + f * 6);
      }
  }
  begin() {
    this.count = 0;
  }
  // Basis: right (r), up (u) and back (k, = -nose) in world space, origin o, scale.
  model(parts: readonly Part[], o: V3, basis: number[], scale: number, prop = 0) {
    for (const p of parts) {
      if (this.count >= this.capacity) return;
      const cx = p.c[0] * scale,
        cy = p.c[1] * scale,
        cz = p.c[2] * scale,
        sx = p.s[0] * scale,
        sy = p.s[1] * scale,
        sz = p.s[2] * scale;
      // Local axes of the box itself (identity unless a prop turns).
      let ax = [1, 0, 0],
        ay = [0, 1, 0];
      const az = [0, 0, 1];
      if (p.part === "prop") {
        const c = Math.cos(prop),
          s = Math.sin(prop);
        ax = [c, s, 0];
        ay = [-s, c, 0];
      }
      this.box(cx, cy, cz, sx, sy, sz, ax, ay, az, o, basis, this.tint(p.color));
    }
  }
  private tint(hex: string) {
    let c = this.colorCache.get(hex);
    if (!c) this.colorCache.set(hex, (c = linear(hex)));
    return c;
  }
  private box(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    ax: number[],
    ay: number[],
    az: number[],
    o: V3,
    B: number[],
    tint: number[],
  ) {
    const b = this.count++,
      P = this.positions,
      N = this.normals,
      C = this.colors;
    const R = Math.round(tint[0] * 255),
      G = Math.round(tint[1] * 255),
      Bl = Math.round(tint[2] * 255);
    // Local box axis -> model space -> world.
    const toWorld = (x: number, y: number, z: number, out: number[], at: number, add: boolean) => {
      const mx = (add ? cx : 0) + ax[0] * x + ay[0] * y + az[0] * z;
      const my = (add ? cy : 0) + ax[1] * x + ay[1] * y + az[1] * z;
      const mz = (add ? cz : 0) + ax[2] * x + ay[2] * y + az[2] * z;
      out[at] = (add ? o.x : 0) + B[0] * mx + B[3] * my + B[6] * mz;
      out[at + 1] = (add ? o.y : 0) + B[1] * mx + B[4] * my + B[7] * mz;
      out[at + 2] = (add ? o.z : 0) + B[2] * mx + B[5] * my + B[8] * mz;
    };
    const tmp = [0, 0, 0];
    for (let f = 0; f < 6; f++) {
      const [n, u, v] = faces[f];
      toWorld(n[0], n[1], n[2], tmp, 0, false);
      const shade = n[1] < 0 ? 0.7 : 1;
      for (let k = 0; k < 4; k++) {
        const p = k === 0 || k === 3 ? -1 : 1,
          q = k < 2 ? -1 : 1,
          i = (b * 24 + f * 4 + k) * 3;
        toWorld(
          ((n[0] + u[0] * p + v[0] * q) * sx) / 2,
          ((n[1] + u[1] * p + v[1] * q) * sy) / 2,
          ((n[2] + u[2] * p + v[2] * q) * sz) / 2,
          P as unknown as number[],
          i,
          true,
        );
        N[i] = tmp[0];
        N[i + 1] = tmp[1];
        N[i + 2] = tmp[2];
        const c = (b * 24 + f * 4 + k) * 4;
        C[c] = R * shade;
        C[c + 1] = G * shade;
        C[c + 2] = Bl * shade;
        C[c + 3] = 255;
      }
    }
  }
}

// Heading (yaw, nose toward (sin yaw, 0, -cos yaw)), nose pitch up and bank
// to the right, as world right/up/back columns.
export function basisFor(yaw: number, pitch: number, roll: number): number[] {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  const f = [sy * cp, sp, -cy * cp];
  const r0 = [cy, 0, sy];
  const u0 = [r0[1] * f[2] - r0[2] * f[1], r0[2] * f[0] - r0[0] * f[2], r0[0] * f[1] - r0[1] * f[0]];
  // Bank right: right dips, up leans right.
  const r = [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, r0[2] * cr - u0[2] * sr];
  const u = [u0[0] * cr + r0[0] * sr, u0[1] * cr + r0[1] * sr, u0[2] * cr + r0[2] * sr];
  return [r[0], r[1], r[2], u[0], u[1], u[2], -f[0], -f[1], -f[2]];
}
