// Landmarks drawn in their own shape rather than as the box they collide as:
// round brick stacks and bottle kilns, a windmill's cap and lattice sails, a
// broken spire, a tank on its tower, a pit's winding wheel. Each keeps inside
// its box, so a shot that looks clear is clear. Picked by the piece's name.
import type { Box } from "./map";
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { scatterHash } from "./ground-scatter";

type V = [number, number, number];
const linear = (hex: string, shade = 1) => [1, 3, 5].map((i) => Math.min(1, (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * shade));
const tile = 1.6;

class Shape {
  private sheets = new Map<ArchitectureSurface, ArchitectureMesh>();
  sheet(surface: ArchitectureSurface) {
    let m = this.sheets.get(surface);
    if (!m) this.sheets.set(surface, (m = { surface, positions: [], normals: [], uvs: [], colors: [], indices: [] }));
    return m;
  }
  meshes() {
    return [...this.sheets.values()];
  }
  private vertex(m: ArchitectureMesh, p: V, n: V, u: number, v: number, c: number[]) {
    m.positions.push(...p);
    m.normals.push(...n);
    m.uvs.push(u, v);
    m.colors.push(c[0], c[1], c[2], 1);
    return m.positions.length / 3 - 1;
  }
  // A turned body: rings of (height, half width), `square` 2 for round up to
  // about 6 for a square with softened corners. Smooth round, flat-lit up.
  lathe(
    surface: ArchitectureSurface,
    tint: string,
    rings: [y: number, half: number, square?: number, shade?: number][],
    sides = 16,
    closed = true,
  ) {
    const m = this.sheet(surface),
      girth = (Math.max(...rings.map((r) => r[1])) * Math.PI * 2) / tile;
    const at = (half: number, square: number, a: number): [number, number] => {
      const c = Math.cos(a),
        s = Math.sin(a),
        r = half / (Math.abs(c) ** square + Math.abs(s) ** square) ** (1 / square);
      return [c * r, s * r];
    };
    for (let i = 0; i + 1 < rings.length; i++) {
      const [y0, h0, q0 = 2, s0 = 1] = rings[i],
        [y1, h1, q1 = 2, s1 = 1] = rings[i + 1],
        rise = Math.hypot(y1 - y0, h1 - h0) || 1,
        out = (y1 - y0) / rise,
        up = (h0 - h1) / rise,
        row = m.positions.length / 3;
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2 + Math.PI / 4,
          n: V = [Math.cos(a) * out, up, Math.sin(a) * out],
          soot = 0.94 + scatterHash(s % sides, 3, i, 0) * 0.1;
        const [x0, z0] = at(h0, q0, a),
          [x1, z1] = at(h1, q1, a);
        this.vertex(m, [x0, y0, z0], n, (-s / sides) * girth, y0 / tile, linear(tint, s0 * soot));
        this.vertex(m, [x1, y1, z1], n, (-s / sides) * girth, y1 / tile + (y0 === y1 ? 0.2 : 0), linear(tint, s1 * soot));
      }
      for (let s = 0; s < sides; s++) {
        const k = row + s * 2;
        m.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    if (!closed) return;
    const [y, half, square = 2, shade = 1] = rings[rings.length - 1],
      centre = this.vertex(m, [0, y, 0], [0, 1, 0], 0, 0, linear(tint, shade));
    for (let s = 0; s <= sides; s++) {
      const [x, z] = at(half, square, (s / sides) * Math.PI * 2 + Math.PI / 4);
      this.vertex(m, [x, y, z], [0, 1, 0], x / tile, z / tile, linear(tint, shade));
      if (s) m.indices.push(centre, centre + s + 1, centre + s);
    }
  }
  // A beam between two points, square in section.
  beam(surface: ArchitectureSurface, tint: string, a: V, b: V, w: number, t = w, side: V = [1, 0, 0]) {
    const m = this.sheet(surface),
      axis: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      length = Math.hypot(...axis) || 1,
      d = axis.map((v) => v / length) as V,
      dot = side[0] * d[0] + side[1] * d[1] + side[2] * d[2];
    let u = side.map((v, i) => v - d[i] * dot) as V;
    const ul = Math.hypot(...u) || 1;
    u = u.map((v) => v / ul) as V;
    const v: V = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]],
      c = linear(tint);
    const corner = (p: V, i: number, j: number): V => [0, 1, 2].map((k) => p[k] + (u[k] * i * w) / 2 + (v[k] * j * t) / 2) as V;
    const face = (p: [V, V, V, V], n: V, across: number) => {
      const k = this.vertex(m, p[0], n, 0, 0, c);
      this.vertex(m, p[1], n, across / tile, 0, c);
      this.vertex(m, p[2], n, across / tile, length / tile, c);
      this.vertex(m, p[3], n, 0, length / tile, c);
      m.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const neg = (n: V) => n.map((q) => -q) as V;
    face([corner(a, 1, -1), corner(a, 1, 1), corner(b, 1, 1), corner(b, 1, -1)], u, t);
    face([corner(a, -1, 1), corner(a, -1, -1), corner(b, -1, -1), corner(b, -1, 1)], neg(u), t);
    face([corner(a, 1, 1), corner(a, -1, 1), corner(b, -1, 1), corner(b, 1, 1)], v, w);
    face([corner(a, -1, -1), corner(a, 1, -1), corner(b, 1, -1), corner(b, -1, -1)], neg(v), w);
    face([corner(b, 1, -1), corner(b, 1, 1), corner(b, -1, 1), corner(b, -1, -1)], d, t);
    face([corner(a, -1, -1), corner(a, -1, 1), corner(a, 1, 1), corner(a, 1, -1)], neg(d), t);
  }
  // A flat panel seen from both sides.
  sheetPanel(surface: ArchitectureSurface, tint: string, p: [V, V, V, V], n: V) {
    const m = this.sheet(surface),
      c = linear(tint);
    for (const s of [1, -1]) {
      const k = m.positions.length / 3;
      for (const q of p) this.vertex(m, q, n.map((v) => v * s) as V, (q[0] + q[2]) / tile, q[1] / tile, c);
      m.indices.push(...(s > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
    }
  }
}

const brick = "#a87464";
// A works chimney: a square foot, a slender battered shaft, and corbelled
// courses under a sooty rim.
function chimney(s: Shape, half: number, h: number, broken: boolean) {
  const foot = Math.min(2.2, h * 0.14),
    top = half * 0.66;
  s.lathe(
    "brick",
    brick,
    [
      [0, half, 6, 0.7],
      [foot, half, 6],
      [foot, half * 1.0, 6],
    ],
    20,
    true,
  );
  s.lathe(
    "stone",
    "#b9b1a0",
    [
      [foot, half, 6],
      [foot + 0.18, half * 0.99, 6],
    ],
    20,
    true,
  );
  if (broken)
    s.lathe(
      "brick",
      brick,
      [
        [foot, half * 0.86, 3],
        [h * 0.96, top * 1.05],
        [h, top * 0.8, 2, 0.5],
      ],
      20,
    );
  else
    s.lathe(
      "brick",
      brick,
      [
        [foot, half * 0.88, 3],
        [foot + 0.8, half * 0.86],
        [h - 1.5, top, 2, 0.92],
        [h - 1.5, top * 1.08, 2, 0.9],
        [h - 1.2, top * 1.08, 2, 0.9],
        [h - 1.2, top * 1.18, 2, 0.85],
        [h - 0.5, top * 1.22, 2, 0.7],
        [h - 0.3, top * 1.34, 2, 0.6],
        [h, top * 1.34, 2, 0.45],
        [h, top * 0.7, 2, 0.12],
      ],
      20,
    );
}

// One pair of a windmill's sails about its middle: the tapered stock with a
// lattice of bars to one side of each arm and what is left of the canvas.
function sails(s: Shape, along: (u: number, v: number, off: number) => V, length: number, width: number, thick: number, n: V) {
  const oak = "#7d6b52",
    grey = "#928470";
  const reach = length / 2;
  s.beam("wood", oak, along(-reach, 0, 0), along(reach, 0, 0), Math.min(0.24, thick * 0.8), 0.2, n);
  for (const arm of [-1, 1]) {
    const from = reach * 0.2,
      to = reach * 0.98,
      lee = arm * width * 0.46;
    for (const v of [lee, lee * 0.52]) s.beam("wood", grey, along(arm * from, v, 0.03), along(arm * to, v, 0.03), 0.06, 0.05, n);
    const bars = Math.round((to - from) / 0.42);
    for (let i = 0; i <= bars; i++) {
      // A bar or two is gone from every sail.
      if (i && scatterHash(i, arm + 2, 7, 0) > 0.86) continue;
      const u = arm * (from + ((to - from) * i) / bars);
      s.beam("wood", grey, along(u, -lee * 0.12, 0.03), along(u, lee, 0.03), 0.05, 0.05, n);
    }
    // Rags of canvas laced to the inner half, torn off beyond.
    const cloth = arm > 0 ? 0.62 : 0.34,
      end = from + (to - from) * cloth;
    s.sheetPanel(
      "fabric",
      "#cfc3a6",
      [
        along(arm * from, lee * 0.02, 0.07),
        along(arm * end, lee * 0.02, 0.07),
        along(arm * (end - 0.35), lee, 0.07),
        along(arm * from, lee, 0.07),
      ],
      n,
    );
  }
}

/** The shape of a named landmark piece, foot at y 0 and centred, or nothing for an ordinary box. */
export function landmarkMeshes(b: Pick<Box, "id" | "w" | "d">, h: number, stage: number): ArchitectureMesh[] | undefined {
  const id = b.id ?? "",
    s = new Shape(),
    half = Math.min(b.w, b.d) / 2;
  if (/(brick|pottery|brewery)-chimney$/.test(id)) chimney(s, half, h, stage > 0);
  else if (/kiln-\d-base$/.test(id))
    s.lathe(
      "brick",
      "#a06b5b",
      [
        [0, half, 7, 0.65],
        [0.5, half, 7],
        [h * 0.72, half * 0.99, 6],
        [h, half * 0.78, 2.6],
      ],
      24,
    );
  else if (/kiln-\d-shoulder$/.test(id))
    s.lathe(
      "brick",
      "#a06b5b",
      [
        [0, half * 1.0, 2.4],
        [h * 0.45, half * 0.82, 2, 0.95],
        [h, half * 0.52, 2, 0.85],
      ],
      24,
    );
  else if (/kiln-\d-neck$/.test(id))
    s.lathe(
      "brick",
      "#96675a",
      [
        [0, half * 0.98, 2, 0.9],
        [h * 0.8, half * 0.74, 2, 0.7],
        [h * 0.86, half * 0.86, 2, 0.6],
        [h, half * 0.84, 2, 0.4],
        [h, half * 0.5, 2, 0.1],
      ],
      20,
    );
  else if (/mill-cap$/.test(id)) {
    // A boat-shaped cap: weathered boards curving in to a ridge along x.
    const hw = b.w / 2,
      hd = b.d / 2,
      ribs = 7;
    for (let i = 0; i < ribs; i++) {
      const t0 = i / ribs,
        t1 = (i + 1) / ribs,
        profile = (t: number): [number, number] => [Math.cos((t * Math.PI) / 2) ** 0.7, Math.sin((t * Math.PI) / 2)];
      const [z0, y0] = profile(t0),
        [z1, y1] = profile(t1);
      for (const side of [-1, 1]) {
        const n = Math.hypot(1, 1);
        s.sheetPanel(
          "wood",
          i % 2 ? "#6d6151" : "#7a6d5a",
          [
            [-hw * (1 - t0 * 0.12), y0 * h, side * z0 * hd],
            [hw * (1 - t0 * 0.04), y0 * h, side * z0 * hd],
            [hw * (1 - t1 * 0.04), y1 * h, side * z1 * hd],
            [-hw * (1 - t1 * 0.12), y1 * h, side * z1 * hd],
          ],
          [0, (t0 + 0.3) / n, (side * (1.2 - t0)) / n],
        );
        // The gables close up board by board.
        for (const end of [-1, 1])
          s.sheetPanel(
            "wood",
            "#6a5e4e",
            [
              [end * hw * 0.97, y0 * h, 0],
              [end * hw * 0.97, y0 * h, side * z0 * hd],
              [end * hw * 0.94, y1 * h, side * z1 * hd],
              [end * hw * 0.94, y1 * h, 0],
            ],
            [end, 0, 0],
          );
      }
    }
    s.beam("wood", "#554a3c", [-hw * 0.9, h - 0.06, 0], [hw * 0.96, h - 0.06, 0], 0.14, 0.12);
  } else if (/mill-sail-(up|across)$/.test(id)) {
    const upright = id.endsWith("up"),
      length = upright ? h : b.d,
      width = upright ? b.d : h;
    sails(s, (u, v, off) => (upright ? [off, h / 2 + u, v] : [off, h / 2 + v, u]), length, width, b.w, [1, 0, 0]);
  } else if (/mill-sail-\d$/.test(id)) {
    const alongX = b.w > b.d;
    sails(
      s,
      (u, v, off) => (alongX ? [u, 0.1 + off + Math.abs(u) * 0.02, v] : [v, 0.1 + off + Math.abs(u) * 0.02, u]),
      Math.max(b.w, b.d),
      Math.min(b.w, b.d) * 1.9,
      0.2,
      [0, 1, 0],
    );
  } else if (/tower-spire$/.test(id)) {
    // The stump of a slated spire, one side shot through to its rafters.
    s.lathe(
      "slate",
      "#a3a29c",
      [
        [0, half, 6],
        [h * 0.55, half * 0.55, 5],
      ],
      4 * 4,
      false,
    );
    s.lathe(
      "slate",
      "#928f88",
      [
        [h * 0.55, half * 0.55, 5, 0.8],
        [h * 0.72, half * 0.3, 4, 0.7],
      ],
      16,
      false,
    );
    for (const [x, z, top] of [
      [1, 1, 1],
      [-1, 1, 0.94],
      [1, -1, 0.82],
      [-1, -1, 0.97],
    ])
      s.beam(
        "wood",
        "#5a4b3b",
        [x * half * 0.62, h * 0.05, z * half * 0.62],
        [x * half * 0.62 * (1 - top), h * top, z * half * 0.62 * (1 - top)],
        0.1,
      );
  } else if (/water-tower-tank$/.test(id)) {
    // Riveted iron, banded, rusted from its seams, under a shallow lid.
    s.lathe(
      "iron",
      "#8d8478",
      [
        [0, half * 0.9, 2, 0.6],
        [0.15, half * 0.98],
        [h - 0.35, half * 0.98],
      ],
      24,
      false,
    );
    for (const y of [0.12, h * 0.36, h * 0.7])
      s.lathe(
        "iron",
        "#5c5148",
        [
          [y, half * 0.985],
          [y + 0.02, half],
          [y + 0.12, half],
          [y + 0.14, half * 0.985],
        ],
        24,
        false,
      );
    s.lathe(
      "iron",
      "#6f665b",
      [
        [h - 0.35, half],
        [h - 0.28, half],
        [h, half * 0.1],
      ],
      24,
    );
  } else if (/headframe-wheel$/.test(id)) {
    // The sheave: a rim, a hub and eight spokes, turning across x.
    const cy = h / 2,
      r = Math.min(b.d, h) / 2 - 0.06,
      at = (a: number, k: number, x = 0): V => [x, cy + Math.sin(a) * r * k, Math.cos(a) * r * k];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2,
        c = ((i + 1) / 20) * Math.PI * 2;
      s.beam("iron", "#4b4a47", at(a, 0.98), at(c, 0.98), b.w * 0.7, 0.14);
    }
    for (let i = 0; i < 8; i++) s.beam("iron", "#55534f", at((i / 8) * Math.PI * 2, 0.08), at((i / 8) * Math.PI * 2, 0.95), 0.08, 0.06);
    s.beam("iron", "#3c3b39", [-b.w / 2, cy, 0], [b.w / 2, cy, 0], 0.26, 0.26, [0, 1, 0]);
  } else return undefined;
  return s.meshes();
}
