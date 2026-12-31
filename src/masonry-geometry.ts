// Plain walls, sandbag cover and rock, drawn as what they are made of. The
// collision under each is still one box (src/map.ts Box); these meshes stay
// inside it, so what looks solid is, and nothing solid is hidden.
import type { Box } from "./map";
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { concreteMesh } from "./poured-concrete";
import { scatterHash } from "./ground-scatter";
import { brickSpill, brokenCrown, brokenEnds, wallWeather, type BrokenWall } from "./broken-masonry";

type V = [number, number, number];
/** Metres one architectural tile covers. */
const tile = 1.6;
const linear = (hex: string, shade = 1) => [1, 3, 5].map((i) => Math.min(1, (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * shade));

class Sheet {
  readonly mesh: ArchitectureMesh;
  constructor(surface: ArchitectureSurface) {
    this.mesh = { surface, positions: [], normals: [], uvs: [], colors: [], indices: [] };
  }
  vertex(p: V, n: V, u: number, v: number, c: number[]) {
    const m = this.mesh;
    m.positions.push(...p);
    m.normals.push(...n);
    m.uvs.push(u, v);
    m.colors.push(c[0], c[1], c[2], 1);
    return m.positions.length / 3 - 1;
  }
  // Corners in order round the face, seen from outside anticlockwise.
  quad(p: [V, V, V, V], n: V, uv: [number, number][], c: number[][]) {
    const k = p.map((q, i) => this.vertex(q, n, uv[i][0], uv[i][1], c[i]));
    this.mesh.indices.push(k[0], k[1], k[2], k[0], k[2], k[3]);
  }
  // An upright box from y0 to y1 with its texture laid in metres, so courses
  // run on from one box to the next. `omit` leaves out sides that never show.
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tint: string, shade = 1, foot = true) {
    const body = linear(tint, shade),
      low = linear(tint, shade * 0.62),
      band = foot ? Math.min(y1, y0 + 0.5) : y1;
    const side = (a: V, b: V, n: V, along: (p: V) => number) => {
      for (const [from, to] of foot && band < y1
        ? [
            [y0, band],
            [band, y1],
          ]
        : [[y0, y1]]) {
        const c0 = foot && from === y0 ? low : body,
          ua = along(a) / tile,
          ub = along(b) / tile;
        this.quad(
          [
            [a[0], from, a[2]],
            [b[0], from, b[2]],
            [b[0], to, b[2]],
            [a[0], to, a[2]],
          ],
          n,
          [
            [ua, from / tile],
            [ub, from / tile],
            [ub, to / tile],
            [ua, to / tile],
          ],
          [c0, c0, body, body],
        );
      }
    };
    side([x0, 0, z1], [x1, 0, z1], [0, 0, 1], (p) => p[0]);
    side([x1, 0, z0], [x0, 0, z0], [0, 0, -1], (p) => -p[0]);
    side([x1, 0, z1], [x1, 0, z0], [1, 0, 0], (p) => -p[2]);
    side([x0, 0, z0], [x0, 0, z1], [-1, 0, 0], (p) => p[2]);
    const top = linear(tint, shade * 1.06);
    this.quad(
      [
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
        [x0, y1, z0],
      ],
      [0, 1, 0],
      [
        [x0 / tile, z1 / tile],
        [x1 / tile, z1 / tile],
        [x1 / tile, z0 / tile],
        [x0 / tile, z0 / tile],
      ],
      [top, top, top, top],
    );
  }
  /** The face underneath a slab, where it can be seen from below. */
  under(x0: number, x1: number, y: number, z0: number, z1: number, tint: string) {
    const dim = linear(tint, 0.55);
    this.quad(
      [
        [x0, y, z0],
        [x1, y, z0],
        [x1, y, z1],
        [x0, y, z1],
      ],
      [0, -1, 0],
      [
        [x0 / tile, z0 / tile],
        [x1 / tile, z0 / tile],
        [x1 / tile, z1 / tile],
        [x0 / tile, z1 / tile],
      ],
      [dim, dim, dim, dim],
    );
  }
}

export interface WallStyle {
  surface: ArchitectureSurface;
  tint: string;
  /** Dressed stones along the top; without them the top is a broken edge. */
  coping?: string;
  /** A flat, unbroken top (poured concrete, a quay's walk). */
  flat?: boolean;
  /** Carried on something else and open below: a pillbox's roof and lintels. */
  raised?: boolean;
  /** Poured against boards (src/poured-concrete.ts). */
  poured?: boolean;
  /** Earth and grass on a hidden roof, by colour. */
  turf?: string;
}

/** A free-standing wall or pier, centred on x and z with its foot at y 0. */
export function wallMeshes(b: Pick<Box, "w" | "d" | "id"> & Partial<Box>, h: number, style: WallStyle): ArchitectureMesh[] {
  const wall = new Sheet(style.surface),
    seed = [...(b.id ?? "")].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 7),
    alongX = b.w >= b.d,
    length = Math.max(b.w, b.d),
    thick = Math.min(b.w, b.d),
    // A cornice or a belfry's pier is seen from below, and from every side as it falls.
    raised = style.raised || !!b.supports?.length;
  const lay = (sheet: Sheet, u0: number, u1: number, y0: number, y1: number, half: number, tint: string, shade: number, foot: boolean) =>
    alongX ? sheet.block(u0, u1, y0, y1, -half, half, tint, shade, foot) : sheet.block(-half, half, y0, y1, u0, u1, tint, shade, foot);
  const out = [wall.mesh];
  if (style.poured && h >= 0.25 && thick >= 0.25) return [concreteMesh(b.w, h, b.d, seed, style)];
  if (style.coping) {
    const cap = Math.min(0.12, h * 0.2),
      stones = new Sheet("stone"),
      count = Math.max(1, Math.round(length / 0.75));
    lay(wall, -length / 2 + 0.03, length / 2 - 0.03, 0, h - cap, thick / 2 - 0.03, style.tint, 1, true);
    for (let i = 0; i < count; i++) {
      const u0 = -length / 2 + (i * length) / count,
        gap = 0.012;
      lay(
        stones,
        u0 + gap,
        u0 + length / count - gap,
        h - cap,
        h - scatterHash(seed, i, 1, 0) * 0.015,
        thick / 2,
        style.coping,
        0.86 + scatterHash(seed, i, 2, 0) * 0.24,
        false,
      );
    }
    out.push(stones.mesh);
  } else if (style.flat || h < 0.5) {
    lay(wall, -length / 2, length / 2, 0, h, thick / 2, style.tint, 1, !raised);
    if (raised) wall.under(-b.w / 2, b.w / 2, 0, -b.d / 2, b.d / 2, style.tint);
  } else {
    // Whole up to where it broke, and above that brick by brick
    // (src/broken-masonry.ts), with what fell lying along both sides.
    const x = b.x ?? (seed % 97) * 1.7,
      z = b.z ?? (seed % 89) * 2.3,
      sound = Math.max(h * 0.66, h - 0.4),
      bays = Math.max(1, Math.round(length / 1.2));
    for (let i = 0; i < bays; i++)
      lay(
        wall,
        -length / 2 + (i * length) / bays,
        -length / 2 + ((i + 1) * length) / bays,
        0,
        sound,
        thick / 2,
        style.tint,
        wallWeather((alongX ? x : z) + ((i + 0.5) / bays - 0.5) * length, 2, 0) + 0.04,
        true,
      );
    if (raised) wall.under(-b.w / 2, b.w / 2, 0, -b.d / 2, b.d / 2, style.tint);
    const start = wall.mesh.positions.length / 3,
      broken: BrokenWall = {
        b: { ...b, x, z, h: sound, baseY: 0, kind: "masonry" },
        mesh: () => wall.mesh,
        tint: style.tint,
        surface: style.surface,
        ends: { low: 0, high: 0 },
      };
    brokenCrown(broken);
    if (thick < 0.9) brokenEnds(broken, 0.75);
    // Nothing lies at the foot of a piece carried on others: a belfry's piers begin in the air.
    if (h > 0.8 && !b.supports?.length) for (const side of [-1, 1] as const) brickSpill(broken, side);
    // These meshes stand on their foot, in linear colour.
    const m = wall.mesh;
    for (let k = start; k < m.positions.length / 3; k++) {
      m.positions[k * 3 + 1] += sound / 2;
      for (let c = 0; c < 3; c++) m.colors[k * 4 + c] **= 2.2;
    }
  }
  return out;
}

/** Filled bags: courses that bulge and sag, with loose-laid bags along the top. */
export function sandbagMesh(b: Pick<Box, "w" | "d" | "id">, h: number, worn = false): Omit<ArchitectureMesh, "surface"> {
  const sheet = new Sheet("fabric"),
    seed = [...(b.id ?? "")].reduce((n, c) => (Math.imul(n, 33) + c.charCodeAt(0)) | 0, 3),
    tint = worn ? "#b3a78c" : "#e9e2cf",
    bag = 0.17,
    body = Math.max(0.12, h - bag * 0.8),
    courses = Math.max(1, Math.round(body / 0.215));
  // The courses: a rounded outline swelling at the middle of each bag's height.
  const corner = Math.min(0.16, b.w / 3, b.d / 3),
    outline: { x: number; z: number; nx: number; nz: number; u: number }[] = [];
  let run = 0;
  for (const [cx, cz, from] of [
    [b.w / 2 - corner, b.d / 2 - corner, 0],
    [-b.w / 2 + corner, b.d / 2 - corner, 1],
    [-b.w / 2 + corner, -b.d / 2 + corner, 2],
    [b.w / 2 - corner, -b.d / 2 + corner, 3],
    [b.w / 2 - corner, b.d / 2 - corner, 4],
  ])
    for (const t of from === 4 ? [0] : [0, 0.5, 1]) {
      const a = ((from + t) * Math.PI) / 2,
        x = cx + Math.cos(a) * corner,
        z = cz + Math.sin(a) * corner,
        last = outline[outline.length - 1];
      if (last) run += Math.hypot(x - last.x, z - last.z);
      outline.push({ x, z, nx: Math.cos(a), nz: Math.sin(a), u: run });
    }
  for (let c = 0; c < courses; c++) {
    const y0 = (c / courses) * body,
      y1 = ((c + 1) / courses) * body,
      damp = 0.6 + 0.4 * Math.min(1, (y0 + 0.1) / 0.5);
    const rows = [
      { y: y0, out: -0.045, tilt: -0.7, v: 0 },
      { y: y0 + (y1 - y0) * 0.5, out: 0, tilt: 0.05, v: 0.24 },
      { y: y1, out: -0.045, tilt: 0.7, v: 0.48 },
    ].map((r) =>
      outline.map((p) => {
        const n = Math.hypot(1, r.tilt);
        return sheet.vertex(
          [p.x + p.nx * r.out, r.y, p.z + p.nz * r.out],
          [p.nx / n, r.tilt / n, p.nz / n],
          p.u + (c % 2) * 0.25,
          r.v + (c % 2) * 0.5 + 0.01,
          linear(tint, damp * (r.out ? 0.72 : 1)),
        );
      }),
    );
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < outline.length - 1; i++) {
        const a = rows[r][i],
          d = rows[r][i + 1],
          e = rows[r + 1][i],
          f = rows[r + 1][i + 1];
        sheet.mesh.indices.push(a, f, d, a, e, f);
      }
  }
  // The top course, bag by bag, each lying a little off true.
  const alongX = b.w >= b.d,
    length = Math.max(b.w, b.d),
    thick = Math.min(b.w, b.d),
    lines = Math.max(1, Math.round(thick / 0.42)),
    count = Math.max(1, Math.round(length / 0.52));
  for (let line = 0; line < lines; line++)
    for (let i = 0; i < count; i++) {
      const k = line * 40 + i,
        half = (length / count / 2) * (0.96 + scatterHash(seed, k, 1, 1) * 0.08),
        wide = (thick / lines / 2) * 0.98,
        tall = bag * (0.9 + scatterHash(seed, k, 2, 1) * 0.2),
        along = -length / 2 + ((i + 0.5) * length) / count,
        across = -thick / 2 + ((line + 0.5) * thick) / lines,
        yaw = (scatterHash(seed, k, 3, 1) - 0.5) * 0.16,
        shade = 0.86 + scatterHash(seed, k, 4, 1) * 0.24,
        y = Math.min(h - tall, body - 0.05);
      const rings = [
        { at: -1, r: 0.35 },
        { at: -0.72, r: 0.92 },
        { at: 0.72, r: 0.95 },
        { at: 1, r: 0.35 },
      ].map(({ at, r }, j) =>
        Array.from({ length: 7 }, (_, s) => {
          const a = (s / 6) * Math.PI * 2,
            l = at * half,
            c = Math.cos(a) * wide * r,
            up = Math.sin(a),
            px = l * Math.cos(yaw) - c * Math.sin(yaw),
            pz = l * Math.sin(yaw) + c * Math.cos(yaw),
            nl = j === 0 ? -0.8 : j === 3 ? 0.8 : 0,
            n = Math.hypot(nl, 1);
          const p: V = [along + px, y + tall * 0.5 * (1 + up * r), across + pz],
            normal: V = [nl / n, up / n, Math.cos(a) / n];
          return sheet.vertex(
            alongX ? p : [p[2], p[1], p[0]],
            alongX ? normal : [normal[2], normal[1], normal[0]],
            (at * 0.5 + 0.5) * 0.48 + 0.01,
            0.5 + (Math.abs(s - 3) / 3) * 0.46 + 0.02,
            linear(tint, shade * (0.8 + up * 0.2)),
          );
        }),
      );
      for (let j = 0; j < 3; j++)
        for (let s = 0; s < 6; s++) {
          const q = [rings[j][s], rings[j + 1][s], rings[j + 1][s + 1], rings[j][s + 1]];
          // Swapping x and z for a wall along z mirrors the bag, which turns its faces round.
          if (alongX) sheet.mesh.indices.push(q[0], q[1], q[2], q[0], q[2], q[3]);
          else sheet.mesh.indices.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        }
    }
  return sheet.mesh;
}

/** A weathered boulder, or a heap of broken stone, filling most of its box. */
export function rockMesh(
  b: Pick<Box, "w" | "d" | "id">,
  h: number,
  tint: string,
  heap = false,
  surface: ArchitectureSurface = "stone",
): ArchitectureMesh {
  const sheet = new Sheet(surface),
    seed = [...(b.id ?? "")].reduce((n, c) => (Math.imul(n, 37) + c.charCodeAt(0)) | 0, 5);
  const lump = (cx: number, cz: number, rx: number, rz: number, top: number, k: number, foot = -0.1) => {
    const rings = 5,
      sides = 9,
      at: V[][] = [];
    for (let r = 0; r <= rings; r++) {
      const t = r / rings,
        // A blunt shoulder rather than a dome: rock breaks along flat beds.
        reach = r === rings ? 0 : Math.cos((t * Math.PI) / 2) ** 0.55;
      at.push(
        Array.from({ length: sides }, (_, s) => {
          const a = (s / sides) * Math.PI * 2 + k,
            j = 0.8 + scatterHash(seed + k, r === rings ? 0 : s, Math.floor(r / 2), 6) * 0.22,
            level = foot + (top - foot) * (Math.sin((t * Math.PI) / 2) - (r && r < rings ? scatterHash(seed + k, s, r, 7) * 0.1 : 0));
          return [cx + Math.cos(a) * rx * reach * j, level, cz + Math.sin(a) * rz * reach * j] as V;
        }),
      );
    }
    for (let r = 0; r < rings; r++)
      for (let s = 0; s < sides; s++) {
        const p = [at[r][s], at[r + 1][s], at[r + 1][(s + 1) % sides], at[r][(s + 1) % sides]] as [V, V, V, V];
        const u: V = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]],
          w: V = [p[1][0] - p[3][0], p[1][1] - p[3][1], p[1][2] - p[3][2]];
        let n: V = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
        const l = Math.hypot(...n) || 1;
        n = [n[0] / l, n[1] / l, n[2] / l];
        const tone = 0.82 + scatterHash(seed + k, s, r, 8) * 0.28,
          low = linear(tint, tone * (r === 0 ? 0.6 : 0.92)),
          high = linear(tint, tone * (0.9 + n[1] * 0.12));
        // Laid flat from the nearest side, so the grain never stretches.
        const uv = (q: V): [number, number] =>
          Math.abs(n[1]) > 0.7
            ? [q[0] / 2.6, q[2] / 2.6]
            : Math.abs(n[0]) > Math.abs(n[2])
              ? [q[2] / 2.6, q[1] / 2.6]
              : [q[0] / 2.6, q[1] / 2.6];
        sheet.quad(p, n, p.map(uv), [low, high, high, low]);
      }
  };
  if (!heap) {
    lump(0, 0, b.w * 0.5, b.d * 0.52, h, 1);
    lump(b.w * 0.34, b.d * 0.3, b.w * 0.2, b.d * 0.24, h * 0.42, 2);
    lump(-b.w * 0.36, -b.d * 0.28, b.w * 0.16, b.d * 0.2, h * 0.3, 3);
  } else {
    lump(0, 0, b.w * 0.5, b.d * 0.5, h * 0.62, 1);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + scatterHash(seed, i, 1, 9),
        r = 0.32 * Math.sqrt((i + 0.4) / 7),
        size = 0.12 + scatterHash(seed, i, 2, 9) * 0.1,
        x = Math.cos(a) * r * b.w,
        z = Math.sin(a) * r * b.d,
        top = h * (0.98 - r * 1.1);
      lump(x, z, Math.max(0.12, b.w * size), Math.max(0.12, b.d * size), top, i + 2, top - Math.min(0.4, h * 0.6));
    }
  }
  return sheet.mesh;
}
