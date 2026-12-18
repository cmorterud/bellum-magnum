// Tank models as merged, vertex-coloured meshes (src/tank-render.ts draws
// them). Each tank is a static hull mesh plus, for each side, a track loop
// baked at a handful of phases: shoes, sprocket, idler and road wheels all
// repeat once the track has run one shoe pitch, so swapping the baked phase
// animates the running gear with no per-frame geometry work. Local -Z is
// forward, +Y up, +X right; y = 0 is the bottom of the tracks.
import { modelUV, type ModelSurface } from "./model-surfaces";
import type { TankModel } from "./tanks";

export interface TankMeshData {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}
type ZY = [number, number];

// One shoe pitch: the track runs this far before the running gear repeats.
export const trackPitch = 0.34;
export const trackPhases = 10;

export const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
// Deterministic jitter so plates differ a little in tone.
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export interface Paint {
  // Mud caked up the lower hull: colour and how high it reaches.
  mud: string;
  mudHeight: number;
  // Instead of the height rule: how dirty (0..1) a point is.
  grime?: (p: number[]) => number;
}

export class TankMeshBuilder {
  readonly data: TankMeshData = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
  protected n = 0;
  constructor(private paint: Paint = { mud: "#4a3d2c", mudHeight: 0.9 }) {}

  // Shade a vertex: the plate's colour, dirtied towards mud near the ground
  // and a little darker on downward faces. Output is linear.
  protected colour(rgb: [number, number, number], y: number, ny: number, tone: number, p?: number[]) {
    const mud = hexRgb(this.paint.mud);
    const k =
      this.paint.grime && p
        ? Math.max(0, Math.min(1, this.paint.grime(p)))
        : Math.max(0, Math.min(1, 1 - y / this.paint.mudHeight)) ** 1.4 * 0.85;
    const face = ny < -0.5 ? 0.62 : 1;
    return rgb.map((c, i) => Math.max(0, (c * (1 - k) + mud[i] * k) * tone * face) ** 2.2);
  }

  // A quad from four corners (counter-clockwise seen from outside).
  quad(a: number[], b: number[], c: number[], d: number[], hex: string, surface: ModelSurface = "metal", tone = 1) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = d[0] - a[0],
      vy = d[1] - a[1],
      vz = d[2] - a[2];
    // The normal from the diagonals, so a quad folded to a triangle (two
    // corners at one point, as in a cylinder's end cap) still has one.
    const px = c[0] - a[0],
      py = c[1] - a[1],
      pz = c[2] - a[2],
      qx = d[0] - b[0],
      qy = d[1] - b[1],
      qz = d[2] - b[2];
    let nx = py * qz - pz * qy,
      ny = pz * qx - px * qz,
      nz = px * qy - py * qx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const rgb = hexRgb(hex),
      du = Math.hypot(ux, uy, uz),
      dv = Math.hypot(vx, vy, vz);
    const corners = [a, b, c, d],
      uv = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
    for (let i = 0; i < 4; i++) {
      const p = corners[i];
      this.data.positions.push(p[0], p[1], p[2]);
      this.data.normals.push(nx, ny, nz);
      // Tile the atlas cell about once a metre.
      const [u, v] = modelUV((uv[i][0] * Math.min(du, 1)) % 1.0001, (uv[i][1] * Math.min(dv, 1)) % 1.0001, surface);
      this.data.uvs.push(u, v);
      const [r, g, bl] = this.colour(rgb, p[1], ny, tone, p);
      this.data.colors.push(r, g, bl, 1);
    }
    const n = this.n;
    this.data.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    this.n += 4;
  }

  // A box centred at (x, y, z), turned rx about X (nose up positive) then ry
  // about Y. `tone` scales the colour.
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hex: string,
    o: { rx?: number; ry?: number; rz?: number; tone?: number; surface?: ModelSurface } = {},
  ) {
    const cx = Math.cos(o.rx ?? 0),
      sx = Math.sin(o.rx ?? 0),
      cy = Math.cos(o.ry ?? 0),
      sy = Math.sin(o.ry ?? 0),
      cz = Math.cos(o.rz ?? 0),
      sz = Math.sin(o.rz ?? 0);
    const at = (px: number, py: number, pz: number) => {
      // Z roll, then X pitch, then Y yaw.
      let X = px * cz - py * sz,
        Y = px * sz + py * cz,
        Z = pz;
      const y2 = Y * cx - Z * sx,
        z2 = Y * sx + Z * cx;
      Y = y2;
      Z = z2;
      const x3 = X * cy + Z * sy,
        z3 = -X * sy + Z * cy;
      return [x + x3, y + Y, z + z3];
    };
    const hw = w / 2,
      hh = h / 2,
      hd = d / 2,
      tone = o.tone ?? 0.94 + hash(x * 7 + y * 13 + z * 17) * 0.1,
      s = o.surface ?? "metal";
    const p = (i: number, j: number, k: number) => at(i * hw, j * hh, k * hd);
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), hex, s, tone); // back (+z)
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), hex, s, tone); // front (-z)
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), hex, s, tone); // right
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), hex, s, tone); // left
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), hex, s, tone); // top
    this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), hex, s, tone); // bottom
  }

  // A plate between two points in the side (z, y) plane, `width` across in x.
  beam(x: number, a: ZY, b: ZY, width: number, thickness: number, hex: string, tone?: number) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.box(x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, width, thickness, length, hex, { rx: Math.atan2(b[1] - a[1], -(b[0] - a[0])), tone });
  }

  // A convex outline in the (z, y) plane extruded across x from x0 to x1.
  slab(x0: number, x1: number, outline: ZY[], hex: string, tone = 1, surface: ModelSurface = "metal") {
    const n = outline.length;
    // Sides.
    for (let i = 0; i < n; i++) {
      const [za, ya] = outline[i],
        [zb, yb] = outline[(i + 1) % n];
      this.quad([x1, ya, za], [x1, yb, zb], [x0, yb, zb], [x0, ya, za], hex, surface, tone);
    }
    // Faces: fans, one wound each way.
    const fan = (x: number, flip: boolean) => {
      const rgb = hexRgb(hex),
        first = this.n;
      for (const [z, y] of outline) {
        this.data.positions.push(x, y, z);
        this.data.normals.push(flip ? -1 : 1, 0, 0);
        const [u, v] = modelUV(((z % 1) + 1) % 1, ((y % 1) + 1) % 1, surface);
        this.data.uvs.push(u, v);
        const [r, g, b] = this.colour(rgb, y, 0, tone, [x, y, z]);
        this.data.colors.push(r, g, b, 1);
      }
      for (let i = 1; i < n - 1; i++)
        if (flip) this.data.indices.push(first, first + i + 1, first + i);
        else this.data.indices.push(first, first + i, first + i + 1);
      this.n += n;
    };
    fan(x1, false);
    fan(x0, true);
  }

  // A cylinder along an axis through (x, y, z). `spokes` adds that many ribs
  // on the outer face, turned by `turn`, so a wheel can be seen turning.
  cylinder(
    x: number,
    y: number,
    z: number,
    radius: number,
    length: number,
    axis: "x" | "y" | "z",
    hex: string,
    o: { sides?: number; turn?: number; spokes?: number; hub?: string; tone?: number; surface?: ModelSurface } = {},
  ) {
    const sides = o.sides ?? 12,
      turn = o.turn ?? 0,
      tone = o.tone ?? 1,
      s = o.surface ?? "steel";
    const place = (a: number, r: number, along: number): number[] => {
      const c = Math.cos(a) * r,
        si = Math.sin(a) * r;
      return axis === "x" ? [x + along, y + si, z + c] : axis === "y" ? [x + c, y + along, z + si] : [x + c, y + si, z + along];
    };
    const h = length / 2;
    for (let i = 0; i < sides; i++) {
      const a0 = turn + (i / sides) * Math.PI * 2,
        a1 = turn + ((i + 1) / sides) * Math.PI * 2;
      this.quad(
        place(a0, radius, h),
        place(a1, radius, h),
        place(a1, radius, -h),
        place(a0, radius, -h),
        hex,
        s,
        tone * (0.92 + 0.08 * Math.cos(a0)),
      );
      // End caps as thin wedges.
      for (const end of [h, -h]) {
        const centre = place(0, 0, end),
          p0 = place(a0, radius, end),
          p1 = place(a1, radius, end);
        if (end > 0) this.quad(centre, centre, p1, p0, hex, s, tone * 0.85);
        else this.quad(centre, centre, p0, p1, hex, s, tone * 0.85);
      }
    }
    if (o.spokes) {
      for (let i = 0; i < o.spokes; i++) {
        const a = turn + (i / o.spokes) * Math.PI * 2;
        const mid = place(a, radius * 0.5, 0);
        const [mx, my, mz] = mid;
        // A rib across the wheel face, on both faces.
        if (axis === "x")
          this.box(mx, my, mz, length + 0.04, radius * 0.18, radius * 0.95, o.hub ?? hex, { rx: -a, tone: tone * 0.8, surface: s });
      }
      if (axis === "x") this.box(x, y, z, length + 0.06, radius * 0.38, radius * 0.38, o.hub ?? hex, { tone: tone * 0.7, surface: s });
    }
  }

  // A row of rivet heads on a face whose outward normal is along +x or -x.
  rivets(x: number, from: ZY, to: ZY, count: number, hex: string, size = 0.045) {
    for (let i = 0; i < count; i++) {
      const k = count === 1 ? 0.5 : i / (count - 1);
      this.box(x, from[1] + (to[1] - from[1]) * k, from[0] + (to[0] - from[0]) * k, size, size, size, hex, { tone: 0.8 });
    }
  }
  // The same on a face whose normal is along -z (a front plate).
  rivetsFront(z: number, y: number, x0: number, x1: number, count: number, hex: string, size = 0.045) {
    for (let i = 0; i < count; i++) this.box(x0 + ((x1 - x0) * i) / Math.max(1, count - 1), y, z, size, size, size, hex, { tone: 0.8 });
  }
}

// ---- Track loops -----------------------------------------------------------

// A closed path in the (z, y) plane with its corners rounded, sampled evenly.
export function loopPath(corners: ZY[], radius: number): ZY[] {
  const out: ZY[] = [];
  const n = corners.length;
  for (let i = 0; i < n; i++) {
    const prev = corners[(i + n - 1) % n],
      c = corners[i],
      next = corners[(i + 1) % n];
    const a = [prev[0] - c[0], prev[1] - c[1]],
      b = [next[0] - c[0], next[1] - c[1]];
    const la = Math.hypot(a[0], a[1]),
      lb = Math.hypot(b[0], b[1]);
    const r = Math.min(radius, la / 2.2, lb / 2.2);
    const p0: ZY = [c[0] + (a[0] / la) * r, c[1] + (a[1] / la) * r],
      p1: ZY = [c[0] + (b[0] / lb) * r, c[1] + (b[1] / lb) * r];
    // A quadratic bend from p0 through the corner to p1.
    for (let k = 0; k <= 6; k++) {
      const t = k / 6,
        u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]);
    }
  }
  return out;
}

// Points every `step` metres along a closed path, starting `offset` in, with
// the path's direction at each.
export function alongLoop(path: ZY[], step: number, offset: number) {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < path.length; i++) {
    const a = path[i],
      b = path[(i + 1) % path.length];
    lengths.push(Math.hypot(b[0] - a[0], b[1] - a[1]));
    total += lengths[i];
  }
  const count = Math.max(1, Math.round(total / step)),
    pitch = total / count;
  const out: { z: number; y: number; dz: number; dy: number }[] = [];
  let seg = 0,
    start = 0;
  for (let k = 0; k < count; k++) {
    const s = (offset * (pitch / step) + k * pitch) % total;
    while (s >= start + lengths[seg] && seg < path.length - 1) {
      start += lengths[seg];
      seg++;
    }
    while (s < start && seg > 0) {
      seg--;
      start -= lengths[seg];
    }
    const a = path[seg],
      b = path[(seg + 1) % path.length],
      l = lengths[seg] || 1,
      t = (s - start) / l;
    out.push({ z: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dz: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l });
  }
  return { points: out, total };
}

export interface RunningGear {
  // Track loop corners (z, y), the bend radius and the track's width.
  loop: ZY[];
  bend: number;
  width: number;
  x: number;
  // Wheels: z, y, radius; a sprocket shows teeth.
  wheels: { z: number; y: number; r: number; kind: "sprocket" | "idler" | "road" | "roller" }[];
}

export const runningGear: Record<TankModel, RunningGear> = {
  // The Mark IV's track runs right round the rhomboid side frame. Rollers
  // hide behind the frame; the sprocket at the rear and idler at the nose show.
  "mark-iv": {
    loop: [
      [-2.5, 0.02],
      [-4.08, 1.36],
      [-3.05, 2.42],
      [3.32, 2.42],
      [4.02, 1.5],
      [2.95, 0.02],
    ],
    bend: 0.55,
    width: 0.52,
    x: 1.42,
    wheels: [
      { z: 3.3, y: 1.42, r: 0.42, kind: "sprocket" },
      { z: -3.55, y: 1.32, r: 0.38, kind: "idler" },
      ...[-2, -1.2, -0.4, 0.4, 1.2, 2].map((z) => ({ z, y: 0.24, r: 0.17, kind: "roller" as const })),
    ],
  },
  // The A7V's Holt-type running gear under the overhanging box: sprung bogies
  // of small road wheels, a sprocket at the rear, an idler at the front.
  a7v: {
    loop: [
      [-3.05, 0.02],
      [-3.2, 0.62],
      [3.2, 0.62],
      [3.05, 0.02],
    ],
    bend: 0.32,
    width: 0.5,
    x: 1.18,
    wheels: [
      { z: 2.9, y: 0.36, r: 0.34, kind: "sprocket" },
      { z: -2.9, y: 0.36, r: 0.32, kind: "idler" },
      ...[-2.2, -1.65, -1.1, -0.55, 0, 0.55, 1.1, 1.65, 2.2].map((z) => ({ z, y: 0.17, r: 0.15, kind: "road" as const })),
    ],
  },
  "saint-chamond": {
    loop: [
      [-2.45, 0.02],
      [-2.6, 0.62],
      [3.15, 0.62],
      [3.0, 0.02],
    ],
    bend: 0.32,
    width: 0.46,
    x: 1.1,
    wheels: [
      { z: 2.85, y: 0.36, r: 0.33, kind: "sprocket" },
      { z: -2.3, y: 0.36, r: 0.32, kind: "idler" },
      ...[-1.6, -1.05, -0.5, 0.05, 0.6, 1.15, 1.7, 2.25].map((z) => ({ z, y: 0.17, r: 0.15, kind: "road" as const })),
    ],
  },
};

// One side's running gear with the track `offset` metres (0..trackPitch)
// along: shoes with grousers round the loop, and every wheel turned to match.
export function trackGeometry(
  model: TankModel,
  side: -1 | 1,
  offset: number,
  colours: { shoe: string; wheel: string; hub: string },
  paint?: Paint,
): TankMeshData {
  const gear = runningGear[model],
    b = new TankMeshBuilder(paint ?? { mud: "#4a3d2c", mudHeight: 1.6 });
  const x = side * gear.x,
    path = loopPath(gear.loop, gear.bend);
  const { points } = alongLoop(path, trackPitch, offset);
  points.forEach((p, i) => {
    const angle = Math.atan2(p.dy, -p.dz);
    // Outward from the loop: the shoe's outer face and its grouser.
    const nx = -p.dy,
      ny = p.dz;
    const out = (d: number): [number, number] => [p.z + -nx * d, p.y + -ny * d];
    const [sz, sy] = out(0);
    b.box(x, sy, sz, gear.width, 0.06, trackPitch * 0.86, colours.shoe, { rx: angle, tone: 0.82 + (i % 3) * 0.06, surface: "steel" });
    const [gz, gy] = out(0.045);
    b.box(x, gy, gz, gear.width * 0.96, 0.05, 0.07, colours.shoe, { rx: angle, tone: 0.7, surface: "steel" });
  });
  // Each wheel turns one spoke (the sprocket one tooth) per shoe pitch, so the
  // last baked phase runs on into the first without a jump.
  for (const w of gear.wheels) {
    const phase = offset / trackPitch;
    const width = w.kind === "roller" ? gear.width * 0.5 : gear.width * 0.62;
    if (w.kind === "sprocket") {
      const teeth = 12,
        turn = (-phase * (Math.PI * 2)) / teeth;
      b.cylinder(x, w.y, w.z, w.r * 0.86, width, "x", colours.wheel, { sides: 12, spokes: 6, turn, hub: colours.hub });
      for (let k = 0; k < teeth; k++) {
        const a = turn + (k / teeth) * Math.PI * 2;
        b.box(x, w.y + Math.sin(a) * w.r * 0.93, w.z + Math.cos(a) * w.r * 0.93, width * 0.5, 0.08, 0.08, colours.hub, {
          rx: -a,
          tone: 0.75,
          surface: "steel",
        });
      }
    } else {
      const spokes = w.kind === "roller" ? 4 : w.r > 0.25 ? 6 : 4,
        turn = (-phase * (Math.PI * 2)) / spokes;
      b.cylinder(x, w.y, w.z, w.r, width, "x", colours.wheel, {
        sides: spokes * 2,
        spokes: w.kind === "roller" ? 0 : spokes,
        turn,
        hub: colours.hub,
      });
    }
  }
  return b.data;
}

// ---- Hulls -------------------------------------------------------------------

export const tankPalette: Record<
  TankModel,
  { body: string; frame: string; dark: string; trim: string; shoe: string; wheel: string; mud: string }
> = {
  "mark-iv": { body: "#6b6447", frame: "#58523b", dark: "#2a2822", trim: "#77663f", shoe: "#3b3833", wheel: "#4a463c", mud: "#4d3f2c" },
  a7v: { body: "#5d6653", frame: "#4b5244", dark: "#262821", trim: "#727764", shoe: "#3a3a35", wheel: "#474a40", mud: "#55493a" },
  "saint-chamond": {
    body: "#77704f",
    frame: "#5e5a41",
    dark: "#2a2822",
    trim: "#6a6549",
    shoe: "#3b3a34",
    wheel: "#4b4a3e",
    mud: "#5a4a33",
  },
};

export function hullGeometry(model: TankModel): TankMeshData {
  const c = tankPalette[model],
    b = new TankMeshBuilder({ mud: c.mud, mudHeight: model === "mark-iv" ? 1.5 : 1.25 });
  if (model === "mark-iv") markIV(b, c);
  else if (model === "a7v") a7v(b, c);
  else saintChamond(b, c);
  return b.data;
}

type Colours = (typeof tankPalette)[TankModel];

// The rhomboid British tank: the side frames carry the track right round,
// the 6-pounders sit in side sponsons, an unditching beam rides on rails.
function markIV(b: TankMeshBuilder, c: Colours) {
  // Inside the track loop: the side frame, slightly inset from the track path.
  const frame: [number, number][] = [
    [-2.42, 0.2],
    [-3.86, 1.36],
    [-2.96, 2.24],
    [3.2, 2.24],
    [3.82, 1.5],
    [2.86, 0.2],
  ];
  for (const side of [-1, 1]) {
    const x = side * 1.42;
    b.slab(x - 0.22, x + 0.22, frame, c.frame, 0.95);
    // The outer track guard plate stands proud of the frame, rivets round it.
    const outer = x + side * 0.27;
    b.slab(
      Math.min(outer, outer + side * 0.04),
      Math.max(outer, outer + side * 0.04),
      [
        [-2.2, 0.55],
        [-3.45, 1.4],
        [-2.75, 2.0],
        [3.0, 2.0],
        [3.5, 1.5],
        [2.65, 0.55],
      ],
      c.body,
      1.02,
    );
    const face = outer + side * 0.045;
    b.rivets(face, [-2.2, 0.62], [2.6, 0.62], 22, c.dark);
    b.rivets(face, [-2.7, 1.94], [2.95, 1.94], 24, c.dark);
    b.rivets(face, [-3.35, 1.42], [-2.25, 0.6], 6, c.dark);
    b.rivets(face, [3.45, 1.5], [2.7, 0.6], 5, c.dark);
    // Plate seams.
    for (const z of [-1.4, 0.1, 1.6]) b.box(face, 1.28, z, 0.02, 1.3, 0.04, c.dark, { tone: 0.7 });
    // Mud chutes in the frame.
    for (const z of [-1.8, -0.4, 1.0, 2.2]) b.box(face, 0.8, z, 0.02, 0.22, 0.42, "#1e1c18", { tone: 1 });
    // The sponson: a box with a sloped face and the gun shield.
    const sx = side * 1.98;
    b.box(sx, 1.2, -0.55, 0.62, 0.95, 1.85, c.body);
    b.beam(sx + side * 0.05, [-1.48, 0.72], [-1.75, 1.2], 0.55, 0.12, c.body);
    b.beam(sx + side * 0.05, [-1.75, 1.2], [-1.48, 1.68], 0.55, 0.12, c.body);
    b.box(sx, 1.69, -0.55, 0.66, 0.06, 1.9, c.trim);
    b.rivets(sx + side * 0.32, [-1.3, 1.62], [0.3, 1.62], 8, c.dark);
    b.rivets(sx + side * 0.32, [-1.3, 0.78], [0.3, 0.78], 8, c.dark);
    b.box(sx + side * 0.32, 1.2, 0.05, 0.03, 0.55, 0.42, c.frame); // sponson door
    b.cylinder(sx + side * 0.18, 1.25, -1.28, 0.24, 0.3, "x", c.frame, { sides: 10, surface: "metal" }); // gun shield
    // Recognition stripes, red-white-red, on the front horns.
    for (const [i, stripe] of ["#8f2f26", "#d7d2c4", "#8f2f26"].entries())
      b.box(face + side * 0.005, 1.62 - i * 0.18, -2.9, 0.02, 0.16, 0.95, stripe, { tone: 1, surface: "solid" });
    // A painted name-plate panel on the rear horn.
    b.box(face + side * 0.006, 1.25, 2.4, 0.02, 0.3, 0.9, "#2c2a24", { tone: 1, surface: "solid" });
  }
  // The hull between the frames.
  b.box(0, 1.42, 0.3, 2.4, 1.7, 6.2, c.body);
  b.box(0, 2.29, 0.4, 2.42, 0.06, 5.6, c.trim);
  // Cab at the front with its visors.
  b.box(0, 2.55, -2.45, 1.5, 0.55, 1.15, c.body);
  b.beam(0, [-3.02, 2.05], [-2.95, 2.82], 1.5, 0.08, c.frame);
  for (const x of [-0.4, 0.4]) {
    b.box(x, 2.6, -3.04, 0.42, 0.18, 0.04, "#14130f", { tone: 1, surface: "solid" });
    b.box(x, 2.71, -3.06, 0.46, 0.04, 0.06, c.dark);
  }
  b.rivetsFront(-3.06, 2.32, -0.66, 0.66, 9, c.dark);
  b.box(0, 2.85, -2.45, 1.52, 0.05, 1.17, c.trim);
  // Rails and the unditching beam with its chains.
  for (const x of [-0.95, 0.95]) {
    b.box(x, 2.62, 0.6, 0.1, 0.1, 6.0, c.dark);
    for (const z of [-1.8, 0.6, 2.8]) b.box(x, 2.45, z, 0.08, 0.3, 0.08, c.dark);
  }
  b.box(0, 2.84, 2.55, 3.1, 0.32, 0.32, "#5a4630", { surface: "walnut", tone: 1 });
  for (const x of [-1.2, 1.2]) b.box(x, 2.84, 2.55, 0.06, 0.36, 0.36, c.dark);
  // Exhaust stack and silencer on the roof.
  b.cylinder(0.55, 2.55, 0.9, 0.1, 2.2, "z", "#3a2e25", { sides: 8, surface: "metal" });
  b.cylinder(0.55, 2.62, 2.1, 0.14, 0.5, "z", "#2a2420", { sides: 8, surface: "metal" });
  // Roof hatch and ventilators.
  b.box(0, 2.34, -0.9, 0.7, 0.08, 0.6, c.frame);
  for (const z of [0.6, 1.4]) b.cylinder(-0.45, 2.42, z, 0.12, 0.18, "y", c.frame, { sides: 8 });
  // Rear door with the rear gun.
  b.box(0, 1.5, 3.42, 0.9, 1.1, 0.06, c.frame);
  b.rivetsFront(3.46, 2.0, -0.4, 0.4, 6, c.dark);
  // Front plate and towing shackles.
  b.box(0, 1.35, -2.82, 1.9, 1.1, 0.1, c.frame, { rx: -0.25 });
  for (const x of [-0.7, 0.7]) b.box(x, 0.85, -3.0, 0.12, 0.18, 0.2, c.dark);
}

// The German box on a tractor chassis: a 57 mm gun in the nose, machine
// guns all round, a raised cupola for commander and driver.
function a7v(b: TankMeshBuilder, c: Colours) {
  for (const side of [-1, 1]) {
    // Track frame girders between the wheels.
    b.box(side * 1.18, 0.48, 0, 0.34, 0.22, 5.6, c.dark);
    for (const z of [-1.92, -0.27, 1.38]) b.box(side * 1.18, 0.36, z, 0.36, 0.3, 0.22, c.dark); // bogie springs
    // Balkenkreuz-style recognition cross.
    const x = side * 1.575;
    b.box(x, 1.9, 0.8, 0.02, 0.66, 0.66, "#d8d4c6", { tone: 1, surface: "solid" });
    b.box(x + side * 0.004, 1.9, 0.8, 0.02, 0.46, 0.13, "#1c1c1a", { tone: 1, surface: "solid" });
    b.box(x + side * 0.004, 1.9, 0.8, 0.02, 0.13, 0.46, "#1c1c1a", { tone: 1, surface: "solid" });
    // Side doors, vision flaps and rivet rows.
    b.box(x, 1.75, -1.6, 0.04, 0.95, 0.75, c.frame);
    b.box(x + side * 0.02, 2.05, -1.6, 0.03, 0.08, 0.4, "#14130f", { tone: 1, surface: "solid" });
    b.rivets(x + side * 0.03, [-3.1, 2.3], [3.1, 2.3], 28, c.dark);
    b.rivets(x + side * 0.03, [-3.1, 1.38], [3.1, 1.38], 28, c.dark);
    for (const z of [-2.3, -0.9, 0.4, 1.9]) b.box(x + side * 0.01, 1.85, z, 0.02, 0.9, 0.04, c.dark, { tone: 0.7 });
    // The skirt: armour hanging low over the running gear.
    b.box(side * 1.5, 0.92, 0, 0.1, 0.72, 6.9, c.frame);
    b.rivets(side * 1.56, [-3.3, 1.2], [3.3, 1.2], 26, c.dark, 0.04);
  }
  b.box(0, 0.95, 0, 2.9, 0.72, 6.8, c.frame);
  b.box(0, 1.85, 0.15, 3.1, 1.05, 6.4, c.body);
  b.beam(0, [-3.5, 1.32], [-3.0, 2.36], 3.1, 0.25, c.body);
  b.beam(0, [3.5, 1.32], [3.25, 2.36], 3.1, 0.25, c.body);
  b.beam(0, [-3.55, 0.6], [-3.5, 1.32], 2.8, 0.2, c.frame);
  b.box(0, 2.39, 0.15, 3.14, 0.06, 6.44, c.trim);
  // Bevelled roof edges, tow cables coiled on the flanks, a spare road wheel
  // and the lamp and shovel the crews hung on the nose.
  for (const side of [-1, 1]) {
    b.box(side * 1.45, 2.36, 0.15, 0.32, 0.07, 6.3, c.body, { rz: side * -0.55 });
    for (let k = 0; k < 3; k++) b.box(side * 1.6, 1.42 + k * 0.05, 2.25, 0.05, 0.04, 1.6 - k * 0.15, "#3b3730", { tone: 0.9 });
    b.cylinder(side * 1.63, 1.95, -2.75, 0.22, 0.12, "x", c.wheel, { sides: 10, spokes: 5, hub: c.dark });
    b.box(side * 1.0, 2.1, -3.33, 0.18, 0.18, 0.12, "#2a2a26");
    b.box(side * 1.0, 2.1, -3.4, 0.12, 0.12, 0.02, "#cfc8a8", { tone: 1, surface: "solid" });
  }
  b.box(0.6, 1.0, -3.6, 0.9, 0.06, 0.2, "#4a3a28", { surface: "walnut", tone: 1, rz: 0.1 });
  // Cupola with slits all round, a hatch on top.
  b.box(0, 2.68, -0.7, 1.7, 0.6, 1.7, c.body);
  b.box(0, 2.99, -0.7, 1.74, 0.05, 1.74, c.trim);
  b.box(0, 2.75, -1.56, 1.4, 0.06, 0.02, "#111", { tone: 1, surface: "solid" });
  for (const side of [-1, 1]) b.box(side * 0.86, 2.75, -0.7, 0.02, 0.06, 1.2, "#111", { tone: 1, surface: "solid" });
  b.box(0, 3.04, -0.5, 0.7, 0.06, 0.7, c.frame);
  // Gun mantlet in the nose and the front plate rivets.
  b.box(0, 1.45, -3.35, 0.9, 0.7, 0.3, c.frame);
  b.rivetsFront(-3.52, 1.95, -1.3, 1.3, 14, c.dark);
  // Exhaust boxes on the rear deck and the tow hooks.
  for (const x of [-0.9, 0.9]) {
    b.box(x, 2.48, 2.7, 0.5, 0.18, 0.9, "#2b2621");
    b.box(x, 0.75, 3.5, 0.15, 0.2, 0.2, c.dark);
  }
  // A painted name on the nose plate panel.
  b.box(0, 2.15, -3.27, 1.1, 0.22, 0.02, "#e2ddcf", { tone: 0.9, surface: "solid" });
}

// The French Saint-Chamond: a long armoured body overhanging short tracks,
// the 75 mm field gun in the nose and a cupola at each end.
function saintChamond(b: TankMeshBuilder, c: Colours) {
  for (const side of [-1, 1]) {
    b.box(side * 1.1, 0.48, 0.3, 0.32, 0.22, 5.0, c.dark);
    for (const z of [-1.3, 0.35, 2.0]) b.box(side * 1.1, 0.36, z, 0.34, 0.3, 0.22, c.dark);
    // Painted camouflage patches.
    for (const [z, y, w, h, tint] of [
      [-2.4, 1.5, 1.6, 0.7, "#7c5d3a"],
      [-0.5, 1.95, 1.2, 0.5, "#4e5a3a"],
      [0.9, 1.35, 1.4, 0.8, "#a08850"],
      [2.6, 1.85, 1.3, 0.6, "#4e5a3a"],
    ] as const)
      b.box(side * 1.365, y, z, 0.02, h, w, tint, { tone: 1, surface: "solid" });
    b.rivets(side * 1.38, [-3.4, 2.18], [3.7, 2.18], 26, c.dark);
    b.rivets(side * 1.38, [-3.4, 0.95], [3.7, 0.95], 26, c.dark);
    b.box(side * 1.37, 1.55, 1.4, 0.03, 0.8, 0.6, c.frame); // side door
  }
  b.box(0, 1.55, 0.2, 2.7, 1.45, 7.4, c.body);
  b.beam(0, [-3.5, 0.85], [-4.05, 1.9], 2.6, 0.3, c.body);
  b.box(0, 2.1, -3.65, 2.6, 0.45, 0.6, c.frame);
  b.box(-0.55, 2.52, -2.7, 0.85, 0.45, 0.85, c.body);
  b.box(-0.55, 2.76, -2.7, 0.9, 0.04, 0.9, c.trim);
  b.box(0.55, 2.52, 3.0, 0.85, 0.45, 0.85, c.body);
  b.box(0.55, 2.76, 3.0, 0.9, 0.04, 0.9, c.trim);
  b.box(-0.55, 2.55, -3.14, 0.6, 0.05, 0.02, "#111", { tone: 1, surface: "solid" });
  b.box(0, 2.3, 0.2, 2.52, 0.08, 7.0, c.trim);
  // Roof louvres over the petrol-electric engine.
  for (let z = -0.6; z <= 1.6; z += 0.36) b.box(0, 2.37, z, 1.4, 0.05, 0.12, c.dark);
  b.box(0, 1.25, -3.85, 0.7, 0.55, 0.3, c.frame); // gun mantlet
  b.cylinder(-0.9, 2.42, 2.2, 0.09, 1.2, "z", "#2b2621", { sides: 8, surface: "metal" });
}
