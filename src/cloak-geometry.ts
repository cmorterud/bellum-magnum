// The shape of a trench cloak in the wearer's upper-body space (metres, -z is
// the front): a sheet laid over the neck and shoulders that falls down the
// back in folds, open in front so arms and weapon stay clear, with its collar
// or hood, clasp, edge metal and the unit patch. One mesh serves every man of
// an army; the shader (src/cloak-shader.ts) bends it along his strings.
import { cloakChain } from "./cloak-motion";
import { cloakLooks, type CloakArmy, type CloakLook } from "./cloak-look";
import { smoothNormals } from "./figure-geometry";

export interface CloakMesh {
  positions: number[];
  normals: number[];
  uvs: number[];
  /** r the folds' shade, g nearness to the hem, b distance in from the edge, a cloth 1, patch 0.5, metal 0. */
  colors: number[];
  /** Down the strings, across them, off their sheet, how freely it flutters. */
  skin: number[];
  indices: number[];
}
type P3 = [number, number, number];

/** Near: a man you look at. Mid: a few steps off, and the shadow. Far: a stand-in. */
export type CloakDetail = "near" | "mid" | "far";
const grids: Record<CloakDetail, { columns: number; rows: number }> = {
  near: { columns: 40, rows: 17 },
  mid: { columns: 20, rows: 9 },
  far: { columns: 7, rows: 6 },
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** A smooth curve through [at, value] keys. */
function curve(keys: readonly (readonly [number, number])[], x: number) {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (x > keys[i][0]) continue;
    const [x1, y1] = keys[i - 1],
      [x2, y2] = keys[i],
      before = keys[i - 2] ?? keys[i - 1],
      after = keys[i + 1] ?? keys[i],
      w = x2 - x1,
      t = (x - x1) / w,
      m1 = ((y2 - before[1]) / Math.max(1e-6, x2 - before[0])) * w,
      m2 = ((after[1] - y1) / Math.max(1e-6, after[0] - x1)) * w;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y1 + (t ** 3 - 2 * t ** 2 + t) * m1 + (3 * t ** 2 - 2 * t ** 3) * y2 + (t ** 3 - t ** 2) * m2;
  }
  return keys[keys.length - 1][1];
}
const noise = (x: number) => {
  const at = (i: number) => {
    const n = Math.sin(i * 127.1 + 11.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const i = Math.floor(x),
    f = x - i;
  return mix(at(i), at(i + 1), f * f * (3 - 2 * f)) * 2 - 1;
};

/** Kit worn on the small of the back lies under the cloth: unseen, and it would poke through on the run. */
export const underCloak = (kit: { at: readonly number[]; parent?: string }) =>
  kit.parent !== "hips" && Math.abs(kit.at[0]) < 0.22 && kit.at[1] < 0.45 && kit.at[2] > 0.12 && kit.at[2] < 0.28;

/** Metres of cloth between two points of a string. */
export const cloakLink = (look: CloakLook) => (look.length - (0.5 - cloakChain.top) + look.point * 0.5) / cloakChain.points;

// The part laid over the shoulders, by v from the neck (0) to the shoulder
// blades (1): how far out it lies at the sides, behind and in front, and how high.
const shoulderEnd = 0.34;
const over = {
  sideX: [
    [0, 0.088],
    [0.25, 0.175],
    [0.5, 0.31],
    [0.72, 0.388],
    [1, 0.4],
  ] as const,
  sideY: [
    [0, 0.555],
    [0.25, 0.528],
    [0.5, 0.532],
    [0.72, 0.468],
    [1, 0.3],
  ] as const,
  backZ: [
    [0, 0.098],
    [0.25, 0.135],
    [0.5, 0.172],
    [0.72, 0.2],
    [1, 0.2],
  ] as const,
  backY: [
    [0, 0.56],
    [0.25, 0.525],
    [0.5, 0.465],
    [0.72, 0.39],
    [1, 0.3],
  ] as const,
  frontZ: [
    [0, 0.098],
    [0.25, 0.15],
    [0.5, 0.2],
    [0.72, 0.2],
    [1, 0.16],
  ] as const,
  frontY: [
    [0, 0.535],
    [0.25, 0.5],
    [0.5, 0.455],
    [0.72, 0.41],
    [1, 0.3],
  ] as const,
  // How far round it reaches, degrees from the spine: shut at the throat, open below.
  reach: [
    [0, 168],
    [0.25, 158],
    [0.5, 132],
    [0.72, 108],
    [1, 90],
  ] as const,
};

/** A point of the sheet: `u` -1 (left front edge) to 1 (right), `v` 0 (neck) to 1 (hem). */
export function cloakSheet(look: CloakLook, u: number, v: number): { at: P3; fold: number } {
  const n = look.folds,
    // Folds run down from the shoulders, sharper in the valleys, none quite like the next.
    phase = u * Math.PI * n + noise(u * 2.3 + 4) * 1.5,
    wave = Math.cos(phase),
    fold = (wave > 0 ? wave ** 0.8 : -((-wave) ** 1.5)) * (0.75 + 0.35 * noise(u * 3.1 + 9)) + 0.22 * noise(u * 9 + v * 1.4);
  if (v <= shoulderEnd) {
    const t = v / shoulderEnd,
      a = (u * curve(over.reach, t) * Math.PI) / 180,
      s = Math.sin(a),
      c = Math.cos(a),
      deep = look.depth * 0.34 * smooth(0.35, 1, t) * fold;
    const x = (curve(over.sideX, t) + deep) * s,
      z = c > 0 ? (curve(over.backZ, t) + deep) * c : curve(over.frontZ, t) * c,
      y = mix(curve(over.sideY, t), curve(c > 0 ? over.backY : over.frontY, t), c * c);
    return { at: [x, y, z], fold: fold * smooth(0.3, 1, t) * 0.4 };
  }
  const t = (v - shoulderEnd) / (1 - shoulderEnd),
    a = (u * mix(90, 82, smooth(0, 0.5, t)) * Math.PI) / 180,
    s = Math.sin(a),
    c = Math.cos(a),
    middle = 1 - Math.abs(u),
    // A corner at the spine for the tent cloth; else a hem that rises or falls to the sides.
    drop = look.length - (0.5 - cloakChain.top) + look.point * middle ** 1.15 + look.sides * (1 - c),
    rag = look.wear * smooth(0.85, 1, t) * (noise(u * 23 + 2) + 0.6 * noise(u * 57)),
    wide = mix(1, look.flare, t ** 0.85),
    deep = look.depth * mix(0.34, 1, smooth(0, 0.8, t)) * fold,
    x = (0.4 * wide + deep) * s,
    // Out over the belt and what hangs on it, before it falls straight.
    round = smooth(0, 0.35, t),
    z = (0.2 + cloakChain.drape * 3 * t + 0.045 * round + deep) * c + (1 - c) * 0.06 * round,
    y = cloakChain.top - t * drop + rag;
  return { at: [x, y, z], fold: fold * mix(0.4, 1, t) };
}

export function cloakMesh(army: CloakArmy, detail: CloakDetail): CloakMesh {
  const look = cloakLooks[army],
    link = cloakLink(look),
    mesh: CloakMesh = { positions: [], normals: [], uvs: [], colors: [], skin: [], indices: [] };
  // Where a resting point hangs on the strings.
  const bind = (p: P3, free = 1) => {
    const s = (cloakChain.top - p[1]) / link,
      hangs = s > 0;
    mesh.skin.push(
      hangs ? s : Math.max(-1.2, s),
      (p[0] + cloakChain.half) / (2 * cloakChain.half),
      p[2] - cloakChain.back - (hangs ? cloakChain.drape * s : 0),
      free * smooth(0.1, 2.6, s),
    );
  };
  const add = (points: P3[], indices: number[], uv: (i: number) => [number, number], color: (i: number) => number[], rigidTo?: P3) => {
    const base = mesh.positions.length / 3,
      flat = points.flat();
    mesh.positions.push(...flat);
    mesh.normals.push(...smoothNormals(flat, indices));
    for (const i of indices) mesh.indices.push(i + base);
    points.forEach((p, i) => {
      mesh.uvs.push(...uv(i));
      mesh.colors.push(...color(i));
      // Metal hangs from the spot it is fixed to, and does not bend.
      bind(p);
      if (rigidTo) mesh.skin[mesh.skin.length - 1] = 1 * smooth(0.1, 2.6, (cloakChain.top - rigidTo[1]) / link);
    });
  };
  // Metres of cloth to one repeat of the weave.
  const repeat = 0.34;
  const grid = (us: number[], vs: number[], at: (u: number, v: number) => P3, color: (u: number, v: number) => number[]) => {
    const points: P3[] = [],
      indices: number[] = [],
      uvs: [number, number][] = [],
      colors: number[][] = [],
      w = us.length;
    for (const [r, v] of vs.entries())
      for (const [c, u] of us.entries()) {
        const p = at(u, v);
        points.push(p);
        colors.push(color(u, v));
        // Along the cloth in metres, so the weave keeps its size.
        const left = c ? points[r * w + c - 1] : p,
          above = r ? points[(r - 1) * w + c] : p,
          du = c ? uvs[r * w + c - 1][0] + Math.hypot(p[0] - left[0], p[2] - left[2]) / repeat : -0.5 * w * 0.06,
          dv = r ? uvs[(r - 1) * w + c][1] + Math.hypot(p[0] - above[0], p[1] - above[1], p[2] - above[2]) / repeat : 0;
        uvs.push([du, dv]);
        if (r && c) {
          const d = r * w + c;
          indices.push(d - w - 1, d - 1, d, d - w - 1, d, d - w);
        }
      }
    add(
      points,
      indices,
      (i) => uvs[i],
      (i) => colors[i],
    );
  };

  // The sheet. A line of points just inside each edge carries the seam.
  const { columns, rows } = grids[detail],
    hem = detail === "far" ? [] : [0.965],
    side = detail === "far" ? [] : [0.955];
  const us = [...side.map((x) => -x), ...Array.from({ length: columns + 1 }, (_, i) => (i / columns) * 2 - 1), ...side].sort(
    (a, b) => a - b,
  );
  // Closer rows over the shoulders, where the cloth turns.
  const vs = [...Array.from({ length: rows + 1 }, (_, i) => (i / rows) ** 1.12), ...hem].sort((a, b) => a - b);
  grid(
    us,
    vs,
    (u, v) => cloakSheet(look, u, v).at,
    (u, v) => {
      const { fold } = cloakSheet(look, u, v),
        inward = Math.min((1 - Math.abs(u)) / 0.045, (1 - v) / 0.035);
      return [clamp01(0.72 + fold * 0.42) * mix(1, 0.8, smooth(0.1, 0, v)), smooth(0.55, 1, v), detail === "far" ? 1 : clamp01(inward), 1];
    },
  );

  // The unit patch, a little off the cloth between the shoulder blades.
  const patchAt = (u: number, v: number): P3 => {
    const p = cloakSheet(look, u, v).at,
      out = 0.007;
    return [p[0] + Math.sin(u * 1.4) * out, p[1], p[2] + Math.cos(u * 1.4) * out];
  };
  const cells = detail === "near" ? 5 : detail === "mid" ? 2 : 1,
    top = look.neck === "hood" ? 0.37 : 0.245;
  grid(
    Array.from({ length: cells + 1 }, (_, i) => -0.15 + (0.3 * i) / cells),
    Array.from({ length: cells + 1 }, (_, i) => top + (0.115 * i) / cells),
    patchAt,
    () => [0.95, 0, 1, 0.5],
  );

  if (detail !== "far") {
    const round = detail === "near" ? 20 : 8;
    if (look.neck === "collar") {
      // Stands round the neck and turns down over the shoulders, its points in front.
      const profile: [number, number, number][] = [
        [0.082, 0.54, 0],
        [0.084, 0.578, 0.25],
        [0.092, 0.594, 0.45],
        [0.106, 0.59, 0.6],
        [0.128, 0.562, 0.8],
        [0.148, 0.53, 1],
        // The cloth's own thickness, turned under at the edge.
        [0.144, 0.522, 0.98],
      ];
      const lines = detail === "near" ? profile : [profile[0], profile[2], profile[5]];
      grid(
        Array.from({ length: round + 1 }, (_, i) => (i / round) * 2 - 1),
        lines.map((_, i) => i),
        (u, i) => {
          const [r, y, down] = lines[i],
            a = (u * 162 * Math.PI) / 180,
            front = smooth(0.62, 1, Math.abs(u)) * down,
            // It has been slept in: the fall never lies in one plane.
            lie = 1 + (0.055 * noise(u * 5 + 9) + 0.03 * Math.sin(u * 23)) * down;
          return [
            Math.sin(a) * (r * lie + front * 0.012),
            y - front * 0.036 + 0.006 * noise(u * 7 + 2) * down - Math.cos(a) * 0.004,
            Math.cos(a) * (r * lie + 0.012) - front * 0.022,
          ];
        },
        (u, i) => [i === 0 ? 0.6 : 0.92, 0, clamp01(Math.min((lines.length - 1 - i) / 1.4, (1 - Math.abs(u)) / 0.1)), 1],
      );
    } else {
      // A hood thrown back: a thick roll round the neck, sagging into a pocket behind.
      const around = detail === "near" ? 8 : 4;
      grid(
        Array.from({ length: round + 1 }, (_, i) => (i / round) * 2 - 1),
        Array.from({ length: around + 1 }, (_, i) => i / around),
        (u, v) => {
          const a = (u * 158 * Math.PI) / 180,
            behind = smooth(0.78, 0, Math.abs(u)),
            thick = mix(0.024, 0.052, behind),
            q = -v * Math.PI * 2 + 2.4,
            ring = 0.108 + behind * 0.034,
            out = Math.cos(q) * thick,
            low = Math.sin(q) < 0 ? -Math.sin(q) : 0,
            crease = 1 + 0.1 * noise(u * 6 + 3) + 0.08 * Math.sin(u * 17 + v * 9);
          return [
            Math.sin(a) * (ring + out * crease) * mix(1, 0.92, low * behind),
            0.555 + Math.sin(q) * thick * crease - low * behind ** 1.6 * 0.115 - (1 - behind) * 0.018,
            Math.cos(a) * (ring + out * crease) + low * behind * 0.03,
          ];
        },
        (u, v) => [clamp01(0.84 + 0.16 * Math.sin(-v * Math.PI * 2 + 2.4) + 0.12 * noise(u * 6 + 3)), 0, 1, 1],
      );
    }
  }

  if (detail === "near") {
    // A small domed disc facing `n`.
    const disc = (at: P3, n: P3, r: number) => {
      const l = Math.hypot(...n) || 1,
        k = n.map((x) => x / l) as P3,
        ref: P3 = Math.abs(k[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0],
        a: P3 = [ref[1] * k[2] - ref[2] * k[1], ref[2] * k[0] - ref[0] * k[2], ref[0] * k[1] - ref[1] * k[0]],
        al = Math.hypot(...a),
        x = a.map((q) => q / al) as P3,
        y: P3 = [k[1] * x[2] - k[2] * x[1], k[2] * x[0] - k[0] * x[2], k[0] * x[1] - k[1] * x[0]],
        points: P3[] = [[at[0] + k[0] * r * 0.5, at[1] + k[1] * r * 0.5, at[2] + k[2] * r * 0.5]],
        indices: number[] = [];
      for (let i = 0; i < 10; i++) {
        const t = (i / 10) * Math.PI * 2,
          c = Math.cos(t) * r,
          s = Math.sin(t) * r;
        points.push([at[0] + x[0] * c + y[0] * s, at[1] + x[1] * c + y[1] * s, at[2] + x[2] * c + y[2] * s]);
        indices.push(0, i + 1, ((i + 1) % 10) + 1);
      }
      add(
        points,
        indices,
        () => [0, 0],
        (i) => [i ? 0.6 : 1, 0, 1, 0],
        at,
      );
    };
    // The clasp: a disc each side of the throat and the bar between.
    for (const s of [-1, 1]) disc([s * 0.045, 0.512, -0.142], [s * 0.2, 0.25, -1], 0.0135);
    disc([0, 0.508, -0.149], [0, 0.25, -1], 0.0085);
    if (look.edge !== "none")
      for (const s of [-1, 1])
        for (let i = 0; i < 6; i++) {
          const v = 0.42 + i * 0.105,
            u = s * 0.94,
            p = cloakSheet(look, u, v).at,
            q = cloakSheet(look, u - s * 0.02, v).at,
            nx = -(q[2] - p[2]) * s * -1,
            nz = (q[0] - p[0]) * s * -1,
            l = Math.hypot(nx, nz) || 1;
          disc([p[0] + (nx / l) * 0.005, p[1], p[2] + (nz / l) * 0.005], [nx, 0, nz], look.edge === "eyelets" ? 0.0095 : 0.011);
        }
  }
  return mesh;
}
