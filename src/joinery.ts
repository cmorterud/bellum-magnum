// Carpentry for places built of planks, posts and painted cloth: puts boards,
// beams, poles, sheets and lettering into one mesh per surface, in world
// coordinates, with the grain of the wood along each piece. The Training
// Grounds' shoot house and camp are made with it (src/shoot-house-look.ts,
// src/camp-buildings.ts); architectureMaterial draws the sheets.
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { letteringStrokes, letteringWidth } from "./sign-letters";

export type P3 = [number, number, number];
type Axes = readonly [P3, P3, P3];

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Repeats of a surface's picture to the metre, as the houses have it. */
const perMetre = 0.625;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/** A steady number from 0 to 1 for anything countable. */
export const grainOf = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

export class Joinery {
  private sheets = new Map<ArchitectureSurface, ArchitectureMesh>();
  private laid = 0;

  /** The meshes, one to a surface. */
  meshes() {
    return [...this.sheets.values()];
  }
  private sheet(surface: ArchitectureSurface) {
    let s = this.sheets.get(surface);
    if (!s) this.sheets.set(surface, (s = { surface, positions: [], normals: [], uvs: [], colors: [], indices: [] }));
    return s;
  }
  /** One flat face, its corners in order either way round; it looks away from `inside`. `along` is where the grain runs. */
  face(surface: ArchitectureSurface, corners: P3[], tint: string, inside: P3, along?: P3, shade = 1) {
    const s = this.sheet(surface),
      start = s.positions.length / 3;
    let n = unit(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])));
    const out = sub(corners[0], inside);
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) {
      corners = [...corners].reverse();
      n = [-n[0], -n[1], -n[2]];
    }
    // Cloth and masonry stay upright; a board's picture runs along it, and starts somewhere of its own.
    const v = unit(along ?? (Math.abs(n[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])),
      u = unit(cross(v, n)),
      shift = along ? grainOf(this.laid) * 7 : 0;
    const c = rgb(tint).map((k) => Math.min(1, k ** 1.6 * shade));
    for (const p of corners) {
      s.positions.push(...p);
      s.normals.push(...n);
      s.colors.push(c[0], c[1], c[2], 1);
      s.uvs.push(
        (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) * perMetre + shift,
        (p[0] * v[0] + p[1] * v[1] + p[2] * v[2]) * perMetre + shift * 1.7,
      );
    }
    for (let i = 1; i + 1 < corners.length; i++) s.indices.push(start, start + i, start + i + 1);
  }
  /** A squared block about its middle, `size` along each of its own axes. */
  private block(surface: ArchitectureSurface, at: P3, size: P3, axes: Axes, tint: string) {
    this.laid++;
    const long = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2,
      wooden = surface === "wood" || surface === "floorboards",
      point = (a: number, b: number, c: number): P3 =>
        [0, 1, 2].map((k) => at[k] + (axes[0][k] * a * size[0] + axes[1][k] * b * size[1] + axes[2][k] * c * size[2]) / 2) as P3;
    for (const axis of [0, 1, 2])
      for (const s of [-1, 1]) {
        const [i, j] = [0, 1, 2].filter((k) => k !== axis),
          corner = (p: number, q: number) => {
            const k = [0, 0, 0];
            k[axis] = s;
            k[i] = p;
            k[j] = q;
            return point(k[0], k[1], k[2]);
          };
        this.face(
          surface,
          [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
          tint,
          at,
          wooden ? axes[long === axis ? i : long] : undefined,
        );
      }
  }
  /** A box standing on `y`, turned about the upright. */
  box(surface: ArchitectureSurface, x: number, y: number, z: number, w: number, h: number, d: number, tint: string, yaw = 0) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    this.block(
      surface,
      [x, y + h / 2, z],
      [w, h, d],
      [
        [c, 0, -s],
        [0, 1, 0],
        [s, 0, c],
      ],
      tint,
    );
  }
  /** A squared timber from one point to another. `wide` lies flat, `deep` stands. */
  beam(surface: ArchitectureSurface, a: P3, b: P3, wide: number, deep: number, tint: string) {
    const along = unit(sub(b, a)),
      flat = unit(Math.abs(along[1]) > 0.95 ? [1, 0, 0] : cross([0, 1, 0], along)),
      stand = cross(along, flat);
    this.block(
      surface,
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [Math.hypot(...sub(b, a)), deep, wide],
      [along, stand, flat],
      tint,
    );
  }
  /** A round pole, a rope, a drum: from one point to another, `r1` at the far end. */
  round(surface: ArchitectureSurface, a: P3, b: P3, r0: number, tint: string, r1 = r0, sides = 7, caps = true) {
    this.laid++;
    const along = unit(sub(b, a)),
      e1 = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
      e2 = cross(along, e1),
      middle: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const ring = (at: P3, r: number) =>
      Array.from({ length: sides }, (_, i): P3 => {
        const t = (i / sides) * Math.PI * 2,
          p = Math.cos(t) * r,
          q = Math.sin(t) * r;
        return [at[0] + e1[0] * p + e2[0] * q, at[1] + e1[1] * p + e2[1] * q, at[2] + e1[2] * p + e2[2] * q];
      });
    const foot = ring(a, r0),
      head = ring(b, Math.max(r1, 1e-3));
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.face(surface, [foot[i], foot[j], head[j], head[i]], tint, middle, along);
    }
    if (!caps) return;
    this.face(surface, foot, tint, middle);
    if (r1 > 0.01) this.face(surface, head, tint, middle);
  }
  /** A flat shape seen from both sides: cloth, a painted cut-out, a sheet of iron. */
  sheetOf(surface: ArchitectureSurface, corners: P3[], tint: string, along?: P3) {
    const n = unit(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])));
    for (const s of [-1, 1])
      this.face(surface, corners, tint, [corners[0][0] + n[0] * s, corners[0][1] + n[1] * s, corners[0][2] + n[2] * s], along);
  }
  /** A flat shape sawn out of a board and painted on its -z side, in the plane z = `z`. Its corners must bulge outward all round. */
  sawn(corners: readonly (readonly [number, number])[], z: number, thick: number, tint: string) {
    const front = corners.map(([x, y]): P3 => [x, y, z - thick / 2]),
      back = corners.map(([x, y]): P3 => [x, y, z + thick / 2]),
      middle: P3 = [corners.reduce((t, c) => t + c[0], 0) / corners.length, corners.reduce((t, c) => t + c[1], 0) / corners.length, z];
    this.face("plaster", front, tint, middle);
    this.face("wood", back, "#a88a5f", middle, [0, 1, 0]);
    for (let i = 0; i < corners.length; i++) {
      const j = (i + 1) % corners.length;
      this.face("wood", [front[i], front[j], back[j], back[i]], "#8f7350", middle, [0, 0, 1]);
    }
  }
  /** Boards laid side by side to fill a rectangle on the flat: a deck, a table. They run along x or z. */
  deck(
    surface: ArchitectureSurface,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
    thick: number,
    tints: readonly string[],
    along: "x" | "z",
    board = 0.2,
  ) {
    const across = along === "x" ? z1 - z0 : x1 - x0,
      n = Math.max(1, Math.round(across / board)),
      wide = across / n;
    for (let i = 0; i < n; i++) {
      const k = this.laid,
        at = (along === "x" ? z0 : x0) + (i + 0.5) * wide,
        tint = tints[Math.floor(grainOf(k * 3.1) * tints.length)],
        drop = grainOf(k + 0.5) * 0.008;
      if (along === "x") this.box(surface, (x0 + x1) / 2, y - drop, at, x1 - x0 - 0.01, thick, wide - 0.012, tint);
      else this.box(surface, at, y - drop, (z0 + z1) / 2, wide - 0.012, thick, z1 - z0 - 0.01, tint);
    }
  }
  /**
   * Painted capitals with their middle at `at`. They face along `yaw` (0 looks
   * to +z, as a man reading them looks to -z).
   */
  letters(text: string, at: P3, yaw: number, high: number, width: number, tint: string) {
    const wide = letteringWidth(text),
      size = Math.min(high, width / wide),
      right: P3 = [Math.cos(yaw), 0, -Math.sin(yaw)],
      out: P3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    for (const stroke of letteringStrokes(text))
      this.face(
        "plaster",
        stroke.map(([a, b]): P3 => {
          const u = (a - wide / 2) * size;
          return [at[0] + right[0] * u, at[1] + (b - 0.5) * size, at[2] + right[2] * u];
        }),
        tint,
        [at[0] - out[0], at[1], at[2] - out[2]],
      );
  }
  /** A painted disc facing along `yaw`. */
  disc(at: P3, yaw: number, r: number, tint: string, sides = 20) {
    const right: P3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
    this.face(
      "plaster",
      Array.from({ length: sides }, (_, i): P3 => {
        const t = (i / sides) * Math.PI * 2;
        return [at[0] + right[0] * Math.cos(t) * r, at[1] + Math.sin(t) * r, at[2] + right[2] * Math.cos(t) * r];
      }),
      tint,
      [at[0] - Math.sin(yaw), at[1], at[2] - Math.cos(yaw)],
    );
  }
}
