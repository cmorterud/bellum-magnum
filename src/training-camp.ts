import { groundHeight, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import type { RearFigure } from "./rear-figures";
import { phaseOf } from "./wind";
import { dressed } from "./map-traits";

// The Training Grounds as a home depot (issue 134: "lifeless, lacks vibe"):
// an immaculate British camp around the course. A hedged boundary with elms
// and fields beyond instead of the bare perimeter wall, bell-tent lines and a
// parade square with the Union Jack and a squad at drill, Nissen huts, the
// cookhouse and quartermaster's stores, a YMCA hut, horse lines and wagons,
// a light railway past the ammunition dump, whitewashed kerbstones along the
// roads and red flags flying over the ranges. Presentation only: nothing
// here collides, and the course, its routes and its stations are untouched.
// Everything solid is one vertex-coloured mesh and the foliage one more, so
// the whole camp costs a handful of draws.

export const trainingCampDressed = (map: Pick<MapDefinition, "id">) => dressed(map, "training-camp");

type P3 = [number, number, number];
type Linear = [number, number, number];
export type CampMesh = { positions: number[]; normals: number[]; colors: number[]; indices: number[]; sway?: number[] };

export const linear = (hex: string): Linear => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as Linear;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// Flat-shaded pieces. Every face is wound to point away from its piece's
// centre, so no primitive has to get its corner order right by hand.
export class Builder {
  readonly mesh: CampMesh;
  // Foliage: how far up its crown a vertex sits (0 at the foot, 1 at the top).
  private swayFoot = 0;
  private swayHeight = 1;
  constructor(swaying = false) {
    this.mesh = { positions: [], normals: [], colors: [], indices: [], ...(swaying ? { sway: [] } : {}) };
  }
  swayFrom(foot: number, height: number) {
    this.swayFoot = foot;
    this.swayHeight = Math.max(0.1, height);
  }
  face(points: P3[], color: Linear, centre: P3) {
    const m = this.mesh,
      [a, b, c] = points;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(n[0], n[1], n[2]);
    if (length < 1e-9) return;
    n = n.map((k) => k / length);
    const mid = points.reduce((s, p) => [s[0] + p[0] / points.length, s[1] + p[1] / points.length, s[2] + p[2] / points.length], [0, 0, 0]);
    const out = (mid[0] - centre[0]) * n[0] + (mid[1] - centre[1]) * n[1] + (mid[2] - centre[2]) * n[2];
    const ordered = out < 0 ? [...points].reverse() : points;
    if (out < 0) n = n.map((k) => -k);
    // Undersides sit in shade; tops catch a little more of the sky.
    const shade = n[1] < -0.3 ? 0.6 : 0.92 + 0.08 * Math.max(0, n[1]);
    const first = m.positions.length / 3;
    for (const p of ordered) {
      m.positions.push(p[0], p[1], p[2]);
      m.normals.push(n[0], n[1], n[2]);
      m.colors.push(color[0] * shade, color[1] * shade, color[2] * shade, 1);
      if (m.sway) {
        const up = Math.max(0, Math.min(1, (p[1] - this.swayFoot) / this.swayHeight));
        m.sway.push(up * up, 0.08 * up, phaseOf(p[0], p[1], p[2]), 0);
      }
    }
    for (let i = 1; i + 1 < ordered.length; i++) m.indices.push(first, first + i, first + i + 1);
  }
  // A box standing on (x, y, z), turned by yaw (radians, about y) and leaned
  // by lean (radians, about its own x axis at its foot).
  box(x: number, y: number, z: number, w: number, h: number, d: number, hex: string, yaw = 0, lean = 0) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cl = Math.cos(lean),
      sl = Math.sin(lean),
      color = linear(hex);
    const at = (lx: number, ly: number, lz: number): P3 => {
      const ty = ly * cl - lz * sl,
        tz = ly * sl + lz * cl;
      return [x + lx * cy + tz * sy, y + ty, z - lx * sy + tz * cy];
    };
    const c = at(0, h / 2, 0),
      hw = w / 2,
      hd = d / 2;
    const k = [
      at(-hw, 0, -hd),
      at(hw, 0, -hd),
      at(hw, 0, hd),
      at(-hw, 0, hd),
      at(-hw, h, -hd),
      at(hw, h, -hd),
      at(hw, h, hd),
      at(-hw, h, hd),
    ];
    for (const f of [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ])
      this.face(
        f.map((i) => k[i]),
        color,
        c,
      );
  }
  // A ridged roof (or tent) along its local x: gable ends and two slopes.
  prism(x: number, y: number, z: number, length: number, width: number, height: number, hex: string, yaw = 0, ends = hex) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    const at = (lx: number, ly: number, lz: number): P3 => [x + lx * cy + lz * sy, y + ly, z - lx * sy + lz * cy];
    const hl = length / 2,
      hw = width / 2,
      c = at(0, height / 3, 0),
      color = linear(hex),
      end = linear(ends);
    for (const s of [-1, 1]) {
      this.face([at(-hl, 0, s * hw), at(hl, 0, s * hw), at(hl, height, 0), at(-hl, height, 0)], color, c);
      this.face([at(s * hl, 0, -hw), at(s * hl, 0, hw), at(s * hl, height, 0)], end, c);
    }
  }
  // A frustum about an axis from `foot` along unit `axis`: a pole, a tent
  // cone (top radius 0), a wheel (short and on its side), a bucket.
  frustum(foot: P3, axis: P3, r0: number, r1: number, length: number, sides: number, hex: string, caps = true) {
    const color = linear(hex);
    const up = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const e1 = norm(cross(axis, up as P3)),
      e2 = cross(e1, axis);
    const ring = (r: number, t: number) =>
      Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2,
          ca = Math.cos(a) * r,
          sa = Math.sin(a) * r;
        return [
          foot[0] + axis[0] * t + e1[0] * ca + e2[0] * sa,
          foot[1] + axis[1] * t + e1[1] * ca + e2[1] * sa,
          foot[2] + axis[2] * t + e1[2] * ca + e2[2] * sa,
        ] as P3;
      });
    const bottom = ring(r0, 0),
      top = ring(r1, length);
    const c: P3 = [foot[0] + (axis[0] * length) / 2, foot[1] + (axis[1] * length) / 2, foot[2] + (axis[2] * length) / 2];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (r1 > 1e-4) this.face([bottom[i], bottom[j], top[j], top[i]], color, c);
      else this.face([bottom[i], bottom[j], top[0]], color, c);
    }
    if (caps) {
      this.face(bottom, color, c);
      if (r1 > 1e-4) this.face(top, color, c);
    }
  }
  pole(x: number, y: number, z: number, r: number, h: number, hex: string, sides = 6, top = r) {
    this.frustum([x, y, z], [0, 1, 0], r, top, h, sides, hex);
  }
  // A Nissen hut's half-round shell along its local x, with timber ends.
  vault(x: number, y: number, z: number, length: number, radius: number, yaw: number, iron: string, ends: string) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      steps = 9,
      hl = length / 2;
    const at = (lx: number, ly: number, lz: number): P3 => [x + lx * cy + lz * sy, y + ly, z - lx * sy + lz * cy];
    const c = at(0, 0, 0),
      arc = (i: number) => {
        const a = (i / steps) * Math.PI;
        return [Math.cos(a) * radius, Math.sin(a) * radius];
      };
    for (let i = 0; i < steps; i++) {
      const [z0, y0] = arc(i),
        [z1, y1] = arc(i + 1);
      // Corrugations read as alternating bands of light.
      const band = linear(iron).map((k) => k * (i % 2 ? 0.9 : 1.04)) as Linear;
      this.face([at(-hl, y0, z0), at(hl, y0, z0), at(hl, y1, z1), at(-hl, y1, z1)], band, c);
    }
    for (const s of [-1, 1]) {
      const fan: P3[] = [];
      for (let i = 0; i <= steps; i++) {
        const [zz, yy] = arc(i);
        fan.push(at(s * (hl - 0.05), yy, zz));
      }
      this.face(fan, linear(ends), c);
    }
  }
  // A rounded blob of leaves (or a horse's barrel): a coarse ellipsoid.
  blob(x: number, y: number, z: number, w: number, h: number, d: number, hex: string, seed = 0) {
    const lat = 4,
      lon = 7,
      color = linear(hex),
      c: P3 = [x, y, z];
    const point = (i: number, j: number): P3 => {
      const t = (i / lat) * Math.PI,
        p = (j / lon) * Math.PI * 2 + seed;
      const wobble = i === 0 || i === lat ? 1 : 0.88 + 0.24 * hash(seed * 31 + i * 7 + j);
      return [
        x + ((Math.sin(t) * Math.cos(p) * w) / 2) * wobble,
        y + (Math.cos(t) * h) / 2,
        z + ((Math.sin(t) * Math.sin(p) * d) / 2) * wobble,
      ];
    };
    for (let i = 0; i < lat; i++)
      for (let j = 0; j < lon; j++) {
        const a = point(i, j),
          b = point(i, j + 1),
          e = point(i + 1, j + 1),
          f = point(i + 1, j);
        const tint = color.map((k) => k * (0.92 + 0.16 * hash(seed + i * 13 + j * 3))) as Linear;
        if (i === 0) this.face([a, f, e], tint, c);
        else if (i === lat - 1) this.face([a, b, f], tint, c);
        else this.face([a, b, e, f], tint, c);
      }
  }
  // A flat quad lying on the ground (or just above it).
  patch(corners: [number, number][], y: number, hex: string) {
    this.face(
      corners.map(([px, pz]) => [px, y, pz] as P3),
      linear(hex),
      [corners[0][0], y - 1, corners[0][1]],
    );
  }
}
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: P3): P3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// --- the layout -------------------------------------------------------------
// The course fills the middle; the camp keeps to the margins. The muster yard
// and the player's start are at the north-west (+z), so the tent lines and
// the parade square sit behind them, between the muster road and the hedge.
export const campLayout = {
  hedge: { insetX: 88.6, insetZ: 103.6, gate: { x: -20, half: 3 } },
  square: { x: -20, z: 94.5, w: 34, d: 15 },
  flagpole: { x: -20, z: 101.2, h: 10 },
  tentRows: [88.8, 94.2, 99.6],
  tentXs: Array.from({ length: 9 }, (_, i) => -82 + i * 5),
  nissens: [-6, 5, 16, 27, 38, 49].map((z) => ({ x: -79, z })),
  hutStreet: { x: -71.5, z0: -9, z1: 84 },
  cookhouse: { x: -79, z: 61 },
  stores: { x: -79, z: 72 },
  waterTower: { x: -83, z: 82 },
  ymca: { x: 12, z: 97 },
  fieldKitchen: { x: 22, z: 90 },
  horseLine: { x: 80, z0: -28, z1: 8 },
  wagons: [
    { x: 78, z: 18 },
    { x: 78, z: 27 },
    { x: 81, z: 36 },
  ],
  medical: { x: 78, z: 50 },
  magazine: { x: 79, z: 84 },
  railway: { z: -93 },
  dump: { x0: -24, x1: 30, z: -84 },
  rangeFlags: [
    { x: -22, z: 27 },
    { x: 22, z: 27 },
    { x: 31, z: 98 },
  ],
};

export type CampFlag = { x: number; y: number; z: number; length: number; height: number; kind: "union" | "range" | "redcross" };

const ground = (map: MapDefinition, x: number, z: number) =>
  Math.abs(x) < map.width / 2 && Math.abs(z) < map.depth / 2 ? groundHeight(x, z, map) : 0;

function boundary(solid: Builder, leaves: Builder, map: MapDefinition) {
  const { insetX, insetZ, gate } = campLayout.hedge,
    hx = map.width / 2,
    hz = map.depth / 2;
  // Meadow beyond the terrain's edge, so the hedge has land behind it, and
  // a patchwork of fields further out (they fade into the haze).
  const far = 420;
  solid.patch(
    [
      [-far, -far],
      [far, -far],
      [far, -hz],
      [-far, -hz],
    ],
    -0.02,
    "#5d6b43",
  );
  solid.patch(
    [
      [-far, hz],
      [far, hz],
      [far, far],
      [-far, far],
    ],
    -0.02,
    "#5d6b43",
  );
  solid.patch(
    [
      [-far, -hz],
      [-hx, -hz],
      [-hx, hz],
      [-far, hz],
    ],
    -0.02,
    "#5d6b43",
  );
  solid.patch(
    [
      [hx, -hz],
      [far, -hz],
      [far, hz],
      [hx, hz],
    ],
    -0.02,
    "#5d6b43",
  );
  const fields: [number, number, number, number, string][] = [
    [-150, 120, 70, 50, "#8e8a52"],
    [-40, 150, 80, 40, "#6f7a46"],
    [70, 135, 60, 45, "#9a9058"],
    [140, 20, 45, 90, "#76804b"],
    [-150, -40, 50, 80, "#868250"],
    [30, -160, 90, 45, "#6a7444"],
    [-110, -150, 70, 40, "#958d55"],
    [150, -120, 55, 60, "#7d8449"],
  ];
  for (const [x, z, w, d, hex] of fields)
    solid.patch(
      [
        [x - w / 2, z - d / 2],
        [x + w / 2, z - d / 2],
        [x + w / 2, z + d / 2],
        [x - w / 2, z + d / 2],
      ],
      -0.01,
      hex,
    );
  // Field hedges far off: low, dark, continuous.
  for (const [x, z, w, d] of fields)
    for (const [ex, ez, ew, ed] of [
      [x, z - d / 2, w, 1.4],
      [x - w / 2, z, 1.4, d],
    ] as const)
      solid.box(ex, 0, ez, ew, 2.2, ed, "#3b4a2c");
  // The depot hedge: a dense core and lumpy crowns over it, with a gap for
  // the gate on the camp side.
  const greens = ["#3f5230", "#4a5e35", "#384a2b", "#44562f"];
  const run = (x0: number, z0: number, x1: number, z1: number, salt: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(length / 2.4)),
      along = Math.atan2(-(z1 - z0), x1 - x0);
    solid.box((x0 + x1) / 2, 0, (z0 + z1) / 2, length, 2.3, 1.5, "#33442a", along);
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        x = x0 + (x1 - x0) * t,
        z = z0 + (z1 - z0) * t,
        r = hash(salt + i);
      const h = 2.6 + r * 1.3;
      leaves.swayFrom(0, h + 1);
      leaves.blob(x, 1.15 + h * 0.3, z, 3.1, h, 2.5, greens[(i + salt) % greens.length], salt + i);
    }
  };
  run(-insetX, -insetZ, insetX, -insetZ, 1);
  run(-insetX, insetZ, gate.x - gate.half - 1, insetZ, 200);
  run(gate.x + gate.half + 1, insetZ, insetX, insetZ, 300);
  run(-insetX, -insetZ, -insetX, insetZ, 400);
  run(insetX, -insetZ, insetX, insetZ, 600);
  // The gate: brick piers with white caps, the leaves swung open, a sentry box.
  for (const s of [-1, 1]) {
    const px = gate.x + s * gate.half,
      py = ground(map, px, insetZ);
    solid.box(px, py, insetZ, 0.75, 2.3, 0.75, "#8a4b38");
    solid.box(px, py + 2.3, insetZ, 0.9, 0.16, 0.9, "#e4e0d4");
    solid.blob(px, py + 2.52, insetZ, 0.36, 0.3, 0.36, "#e4e0d4");
    // Five-bar gate leaf, swung back against the hedge outside.
    for (let bar = 0; bar < 5; bar++) solid.box(px + s * 0.1, py + 0.25 + bar * 0.26, insetZ + 1.35, 0.08, 0.07, 2.6, "#e8e4d8");
    solid.box(px + s * 0.1, py, insetZ + 0.2, 0.1, 1.45, 0.1, "#e8e4d8");
    solid.box(px + s * 0.1, py, insetZ + 2.6, 0.1, 1.45, 0.1, "#e8e4d8");
  }
  const sx = gate.x + gate.half + 1.6,
    sz = insetZ - 1.4,
    sy = ground(map, sx, sz);
  solid.box(sx, sy, sz, 1.1, 2.3, 1.1, "#5d5038");
  solid.box(sx, sy + 0.5, sz - 0.56, 0.7, 1.6, 0.02, "#2a2622");
  solid.prism(sx, sy + 2.3, sz, 1.3, 1.3, 0.45, "#3f423b");
  // The road out through the gate toward the village.
  solid.patch(
    [
      [gate.x - 2.4, campLayout.square.z + campLayout.square.d / 2],
      [gate.x + 2.4, campLayout.square.z + campLayout.square.d / 2],
      [gate.x + 2.4, 420],
      [gate.x - 2.4, 420],
    ],
    0.025,
    "#9a9079",
  );
  // Elms and poplars beyond the hedge, rising over it all round.
  const tree = (x: number, z: number, salt: number, poplar = false) => {
    const h = poplar ? 15 + hash(salt) * 4 : 11 + hash(salt) * 7;
    solid.pole(x, 0, z, poplar ? 0.25 : 0.4, h * 0.55, "#4b4034", 6, 0.2);
    leaves.swayFrom(h * 0.3, h * 0.75);
    if (poplar) {
      leaves.blob(x, h * 0.62, z, 2.4, h * 0.8, 2.4, "#4d6236", salt);
      return;
    }
    leaves.blob(x, h * 0.72, z, h * 0.6, h * 0.42, h * 0.55, "#455a32", salt);
    for (let k = 0; k < 3; k++) {
      const a = hash(salt * 3 + k) * Math.PI * 2;
      leaves.blob(
        x + Math.cos(a) * h * 0.2,
        h * (0.55 + 0.1 * k),
        z + Math.sin(a) * h * 0.2,
        h * 0.4,
        h * 0.32,
        h * 0.38,
        k % 2 ? "#4e6337" : "#3d512d",
        salt * 7 + k,
      );
    }
  };
  let salt = 1;
  for (let x = -hx - 6; x <= hx + 6; x += 13) {
    if (Math.abs(x - gate.x) > 7) tree(x + hash(salt) * 5, hz + 7 + hash(salt + 1) * 12, salt++);
    tree(x + hash(salt) * 5, -hz - 7 - hash(salt + 1) * 12, salt++);
  }
  for (let z = -hz; z <= hz; z += 14) {
    tree(-hx - 7 - hash(salt) * 12, z + hash(salt + 2) * 5, salt++);
    tree(hx + 7 + hash(salt) * 12, z + hash(salt + 2) * 5, salt++);
  }
  // Poplars lining the road to the village.
  for (let z = hz + 14; z < 200; z += 11) for (const s of [-1, 1]) tree(gate.x + s * 5, z, salt++, true);
  // The village up the road: cottages and a squat church tower, half lost in haze.
  const village = { x: -30, z: 205 };
  for (let i = 0; i < 9; i++) {
    const x = village.x + (hash(i + 90) - 0.5) * 60,
      z = village.z + (hash(i + 120) - 0.5) * 30,
      yaw = (hash(i + 150) - 0.5) * 0.6;
    solid.box(x, 0, z, 7, 4.2, 5, i % 3 ? "#9c8f78" : "#8b5a44", yaw);
    solid.prism(x, 4.2, z, 7.6, 5.6, 2.6, "#5a4a42", yaw);
  }
  solid.box(village.x + 8, 0, village.z - 4, 5, 15, 5, "#8f8a7c");
  solid.frustum([village.x + 8, 15, village.z - 4], [0, 1, 0], 3, 0, 9, 4, "#5a5550", false);
}

function belltent(solid: Builder, x: number, y: number, z: number, salt: number) {
  const canvas = hash(salt) < 0.5 ? "#c4b995" : "#bcb18c";
  solid.frustum([x, y, z], [0, 1, 0], 2.05, 2.05, 0.6, 12, canvas, false);
  solid.frustum([x, y + 0.6, z], [0, 1, 0], 2.15, 0, 2.5, 12, hash(salt + 1) < 0.5 ? "#cbc09c" : "#c2b791", false);
  solid.pole(x, y + 3.05, z, 0.04, 0.35, "#5b4a36", 4);
  // The door flap, tied back on the side facing the lines' street (-z).
  solid.box(x, y, z - 1.98, 0.8, 1.35, 0.06, "#4a443a", 0, -0.18);
  // Brailing pegs and the trench dug round the skirt read as a dark ring.
  solid.patch(
    [
      [x - 2.5, z - 2.5],
      [x + 2.5, z - 2.5],
      [x + 2.5, z + 2.5],
      [x - 2.5, z + 2.5],
    ],
    y + 0.012,
    "#6a6450",
  );
}

function tentLines(solid: Builder, map: MapDefinition) {
  const { tentRows, tentXs } = campLayout;
  let salt = 10;
  for (const [row, z] of tentRows.entries())
    for (const [col, x] of tentXs.entries()) {
      const y = ground(map, x, z);
      belltent(solid, x, y, z, salt++);
      // Kit laid out for inspection on a blanket outside every other front-row tent.
      if (row === 0 && col % 2 === 0) {
        solid.box(x, y, z - 3.2, 1.7, 0.03, 0.9, "#5f5b50");
        solid.box(x - 0.5, y + 0.03, z - 3.2, 0.3, 0.08, 0.2, "#7b7d72");
        solid.blob(x, y + 0.08, z - 3.2, 0.34, 0.14, 0.38, "#59573f", col);
        solid.box(x + 0.5, y + 0.03, z - 3.15, 0.45, 0.12, 0.3, "#6a6248");
      }
    }
  // Whitewashed stones lining the lines' streets, and a fire-bucket rack at each row's end.
  for (const z of tentRows) {
    for (let x = tentXs[0] - 1; x <= tentXs[tentXs.length - 1] + 1; x += 1.6)
      solid.box(x, ground(map, x, z - 2.9), z - 2.9, 0.42, 0.16, 0.26, "#aaa598");
    const rx = tentXs[0] - 3.9,
      ry = ground(map, rx, z);
    solid.box(rx, ry, z, 0.1, 1.4, 0.1, "#6d5a42");
    solid.box(rx + 1.4, ry, z, 0.1, 1.4, 0.1, "#6d5a42");
    solid.box(rx + 0.7, ry + 1.3, z, 1.6, 0.1, 0.12, "#6d5a42");
    for (let k = 0; k < 4; k++) solid.frustum([rx + 0.16 + k * 0.36, ry + 0.9, z], [0, 1, 0], 0.11, 0.15, 0.3, 7, "#a3282a");
  }
  // A washing line behind the back row.
  const wz = tentRows[1] + 2.7,
    wy = ground(map, -70, wz);
  solid.box(-74, wy, wz, 0.08, 2, 0.08, "#6d5a42");
  solid.box(-62, wy, wz, 0.08, 2, 0.08, "#6d5a42");
  solid.box(-68, wy + 1.92, wz, 12, 0.02, 0.02, "#cfcab8");
  for (let i = 0; i < 9; i++) solid.box(-73 + i * 1.25, wy + 1.35, wz, 0.55, 0.55, 0.03, ["#c9c3ad", "#77704f", "#a89f84"][i % 3]);
}

function paradeSquare(solid: Builder, map: MapDefinition) {
  const { square, flagpole } = campLayout,
    y = ground(map, square.x, square.z) + 0.022;
  const x0 = square.x - square.w / 2,
    x1 = square.x + square.w / 2,
    z0 = square.z - square.d / 2,
    z1 = square.z + square.d / 2;
  solid.patch(
    [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
    y,
    "#7f7764",
  );
  for (let x = x0; x <= x1 + 0.01; x += 1.4) for (const z of [z0, z1]) solid.box(x, y - 0.02, z, 0.5, 0.18, 0.26, "#aca79a");
  for (let z = z0 + 1.4; z < z1; z += 1.4) for (const x of [x0, x1]) solid.box(x, y - 0.02, z, 0.26, 0.18, 0.5, "#aca79a");
  // The flagstaff, whitewashed, with its ball finial; the saluting base before it.
  const fy = ground(map, flagpole.x, flagpole.z);
  solid.box(flagpole.x, fy, flagpole.z, 1.2, 0.3, 1.2, "#e6e2d6");
  solid.pole(flagpole.x, fy + 0.3, flagpole.z, 0.1, flagpole.h - 0.3, "#ece8dc", 8, 0.055);
  solid.blob(flagpole.x, fy + flagpole.h + 0.08, flagpole.z, 0.2, 0.2, 0.2, "#b8963c");
  solid.box(flagpole.x, fy, flagpole.z - 2.2, 3.2, 0.45, 2, "#7a6a52");
  solid.box(flagpole.x, fy + 0.45, flagpole.z - 2.2, 3.3, 0.05, 2.1, "#e6e2d6");
  // Rifles piled in threes at the edge of the square while the squad drills.
  for (const [i, px] of [-8.5, -6.8, -5.1].entries()) {
    const pz = z0 + 1.6,
      py = ground(map, px, pz);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      solid.box(px + Math.sin(a) * 0.32, py, pz + Math.cos(a) * 0.32, 0.07, 1.3, 0.05, "#4f3b2a", a, -0.25);
    }
  }
  // Benches along the square's edge facing it.
  for (const bx of [x0 + 4, x0 + 9]) {
    const by = ground(map, bx, z0 - 1.4);
    solid.box(bx, by + 0.42, z0 - 1.4, 2.4, 0.06, 0.4, "#7a6243");
    for (const s of [-1, 1]) solid.box(bx + s * 1, by, z0 - 1.4, 0.08, 0.42, 0.36, "#5d4a34");
  }
}

// A timber hut with a felt roof: an Adrian or a Armstrong hut.
function timberHut(
  solid: Builder,
  x: number,
  y: number,
  z: number,
  length: number,
  width: number,
  yaw: number,
  walls = "#4f4337",
  roof = "#42443d",
) {
  const h = 2.5;
  solid.box(x, y, z, length + 0.3, 0.3, width + 0.3, "#8f887a", yaw);
  solid.box(x, y + 0.3, z, length, h, width, walls, yaw);
  solid.prism(x, y + 0.3 + h, z, length + 0.6, width + 0.8, 1.7, roof, yaw, walls);
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  // Windows down both long sides, the door in the middle of the front (-z local).
  for (const s of [-1, 1])
    for (let i = -2; i <= 2; i++) {
      if (s === -1 && i === 0) continue;
      const lx = (i * length) / 5.5,
        lz = s * (width / 2 + 0.02);
      solid.box(x + lx * cy + lz * sy, y + 1.35, z - lx * sy + lz * cy, 0.85, 0.85, 0.06, "#2c3236", yaw);
    }
  const dz = -(width / 2 + 0.03);
  solid.box(x + dz * sy, y + 0.3, z + dz * cy, 0.95, 2, 0.06, "#3b3128", yaw);
  solid.box(x + (dz - 0.5) * sy, y, z + (dz - 0.5) * cy, 1.4, 0.18, 0.8, "#9a958a", yaw);
}

function huts(solid: Builder, map: MapDefinition) {
  const { nissens, hutStreet, cookhouse, stores, waterTower } = campLayout;
  // Nissen huts end-on to the hut street, their doors facing the course.
  for (const [i, n] of nissens.entries()) {
    const y = ground(map, n.x, n.z);
    solid.box(n.x, y, n.z, 11.4, 0.25, 6.2, "#8f887a");
    solid.vault(n.x, y + 0.25, n.z, 11, 2.9, 0, i % 2 ? "#676a62" : "#6e6f66", "#56483a");
    solid.box(n.x + 5.47, y + 0.25, n.z, 0.06, 2, 1, "#3b3128");
    for (const s of [-1, 1]) solid.box(n.x + 5.47, y + 1.3, n.z + s * 1.7, 0.06, 0.7, 0.8, "#2c3236");
    solid.box(n.x + 6, y, n.z, 0.9, 0.18, 1.4, "#9a958a");
    solid.pole(n.x - 2.5, y + 2.6, n.z + 1, 0.09, 1.6, "#2f2d2a", 6);
    // Fire point beside each door: red buckets on a hook board.
    solid.box(n.x + 5.7, y, n.z - 2.4, 0.5, 1.5, 0.06, "#6d5a42");
    solid.frustum([n.x + 5.75, y + 0.9, n.z - 2.4], [0, 1, 0], 0.11, 0.15, 0.3, 7, "#a3282a");
  }
  // The gravel hut street with whitewashed stones on both edges.
  const sy = ground(map, hutStreet.x, (hutStreet.z0 + hutStreet.z1) / 2);
  solid.patch(
    [
      [hutStreet.x - 1.2, hutStreet.z0],
      [hutStreet.x + 1.2, hutStreet.z0],
      [hutStreet.x + 1.2, hutStreet.z1],
      [hutStreet.x - 1.2, hutStreet.z1],
    ],
    sy + 0.02,
    "#9a9079",
  );
  for (let z = hutStreet.z0; z <= hutStreet.z1; z += 2)
    for (const s of [-1, 1]) solid.box(hutStreet.x + s * 1.5, ground(map, hutStreet.x + s * 1.5, z), z, 0.26, 0.16, 0.42, "#aaa598");
  // Cookhouse: a timber hut with a brick chimney and an open serving shelter.
  const cy = ground(map, cookhouse.x, cookhouse.z);
  timberHut(solid, cookhouse.x, cy, cookhouse.z, 10, 6, Math.PI / 2, "#4a3f34");
  solid.box(cookhouse.x - 2, cy, cookhouse.z + 1.5, 1, 6.4, 1, "#8a4b38");
  solid.box(cookhouse.x - 2, cy + 6.4, cookhouse.z + 1.5, 1.15, 0.2, 1.15, "#6e3c2e");
  for (const [dx, dz] of [
    [3.6, -2.4],
    [3.6, 2.4],
    [6, -2.4],
    [6, 2.4],
  ])
    solid.box(cookhouse.x + dx, cy, cookhouse.z + dz, 0.14, 2.3, 0.14, "#5d4a34");
  solid.box(cookhouse.x + 4.8, cy + 2.3, cookhouse.z, 3.2, 0.1, 5.6, "#4f5148");
  solid.box(cookhouse.x + 4.6, cy, cookhouse.z, 0.8, 0.85, 4, "#7a6243");
  for (let k = 0; k < 3; k++)
    solid.frustum([cookhouse.x + 4.6, cy + 0.85, cookhouse.z - 1.2 + k * 1.2], [0, 1, 0], 0.28, 0.26, 0.4, 8, "#6d6d68");
  // Quartermaster's stores with crates, barrels and a hand cart outside.
  const qy = ground(map, stores.x, stores.z);
  timberHut(solid, stores.x, qy, stores.z, 10, 6, Math.PI / 2);
  for (let k = 0; k < 5; k++)
    solid.box(stores.x + 4.3, qy + (k > 2 ? 0.6 : 0), stores.z - 2.8 + (k % 3) * 0.75, 0.7, 0.6, 0.65, "#7a6243", hash(k) * 0.3);
  for (let k = 0; k < 3; k++) solid.frustum([stores.x + 4.4, qy, stores.z + 2.4 + k * 0.7], [0, 1, 0], 0.3, 0.3, 0.9, 8, "#5a4632");
  // Water tower: a black iron tank on a timber trestle.
  const wy = ground(map, waterTower.x, waterTower.z);
  for (const [dx, dz] of [
    [-1.4, -1.4],
    [1.4, -1.4],
    [1.4, 1.4],
    [-1.4, 1.4],
  ])
    solid.box(waterTower.x + dx, wy, waterTower.z + dz, 0.25, 5, 0.25, "#5d4a34");
  solid.box(waterTower.x, wy + 2.4, waterTower.z, 3, 0.12, 0.12, "#5d4a34");
  solid.box(waterTower.x, wy + 2.4, waterTower.z, 0.12, 0.12, 3, "#5d4a34");
  solid.box(waterTower.x, wy + 5, waterTower.z, 3.6, 2.2, 3.6, "#2e302d");
  solid.pole(waterTower.x + 1.6, wy, waterTower.z, 0.08, 5, "#2e302d", 5);
}

function eastCamp(solid: Builder, leaves: Builder, map: MapDefinition) {
  const { ymca, fieldKitchen, horseLine, wagons, medical, magazine } = campLayout;
  // YMCA hut with its red triangle board, trestle tables outside.
  const yy = ground(map, ymca.x, ymca.z);
  timberHut(solid, ymca.x, yy, ymca.z, 14, 6.5, 0, "#54473a", "#45473f");
  solid.box(ymca.x - 4, yy + 2.9, ymca.z - 3.35, 1.4, 1.2, 0.05, "#ece8dc");
  solid.prism(ymca.x - 4, yy + 3.05, ymca.z - 3.4, 0.03, 0.9, 0.8, "#b0262a", Math.PI / 2);
  for (const tx of [ymca.x - 1, ymca.x + 4]) {
    const tz = ymca.z - 6.2,
      ty = ground(map, tx, tz);
    solid.box(tx, ty + 0.74, tz, 2.4, 0.05, 0.8, "#8a7152");
    for (const s of [-1, 1]) solid.box(tx + s * 1, ty, tz, 0.08, 0.74, 0.7, "#5d4a34");
    for (const s of [-1, 1]) solid.box(tx, ty + 0.44, tz + s * 0.75, 2.4, 0.05, 0.3, "#7a6243");
  }
  // A travelling field kitchen: boilers on wheels with a tall flue.
  const ky = ground(map, fieldKitchen.x, fieldKitchen.z);
  solid.box(fieldKitchen.x, ky + 0.55, fieldKitchen.z, 2.6, 1.1, 1.3, "#3e423b");
  solid.pole(fieldKitchen.x + 0.8, ky + 1.65, fieldKitchen.z, 0.12, 1.5, "#2a2b28", 6);
  for (const s of [-1, 1]) for (const dx of [-0.8, 0.8]) wheel(solid, fieldKitchen.x + dx, ky, fieldKitchen.z + s * 0.72, 0.5);
  solid.box(fieldKitchen.x - 1.9, ky + 0.5, fieldKitchen.z, 1.4, 0.06, 0.1, "#5d4a34");
  // Horse lines: posts and a picket rope, horses tethered along it, hay and a trough.
  const ly = ground(map, horseLine.x, (horseLine.z0 + horseLine.z1) / 2);
  for (let z = horseLine.z0; z <= horseLine.z1 + 0.01; z += 6) solid.box(horseLine.x, ly, z, 0.16, 1.4, 0.16, "#5d4a34");
  solid.box(horseLine.x, ly + 1.2, (horseLine.z0 + horseLine.z1) / 2, 0.04, 0.04, horseLine.z1 - horseLine.z0, "#8c8270");
  const coats = ["#5b3a26", "#7a4a2a", "#2a2420", "#6f6a62", "#4a3020"];
  let k = 0;
  for (let z = horseLine.z0 + 2; z < horseLine.z1 - 1; z += 3.2, k++)
    horse(solid, horseLine.x - 1.6 - hash(k) * 0.3, ly, z, (hash(k + 9) - 0.5) * 0.25, coats[k % coats.length], hash(k + 4) < 0.4);
  solid.box(horseLine.x + 2.5, ly, horseLine.z0 + 4, 2.8, 0.7, 0.7, "#6d5a42");
  for (let i = 0; i < 6; i++)
    solid.box(horseLine.x + 3 + (i % 3) * 1.05, ly + Math.floor(i / 3) * 0.5, horseLine.z1 - 2, 1, 0.5, 0.55, "#b5a26a");
  // General service wagons parked in line, shafts down.
  for (const [i, w] of wagons.entries()) {
    const wy = ground(map, w.x, w.z),
      yaw = Math.PI / 2;
    solid.box(w.x, wy + 0.8, w.z, 1.5, 0.12, 3.4, "#5a5a45", 0);
    for (const s of [-1, 1]) solid.box(w.x + s * 0.72, wy + 0.92, w.z, 0.06, 0.45, 3.4, "#5a5a45");
    for (const s of [-1, 1]) solid.box(w.x, wy + 0.92, w.z + s * 1.67, 1.5, 0.45, 0.06, "#5a5a45");
    if (i !== 1) {
      // A canvas tilt over hoops.
      solid.vault(w.x, wy + 1.35, w.z, 3.3, 0.78, yaw, "#c8bf9e", "#bfb593");
    }
    for (const s of [-1, 1]) for (const dz of [-1.1, 1.1]) wheel(solid, w.x + s * 0.85, wy, w.z + dz, dz < 0 ? 0.52 : 0.68);
    for (const s of [-1, 1]) solid.box(w.x + s * 0.3, wy, w.z - 3, 0.07, 0.07, 2.6, "#5d4a34", 0, -0.28);
  }
  // Medical inspection marquee with the red cross on its flank.
  const my = ground(map, medical.x, medical.z);
  solid.box(medical.x, my, medical.z, 5, 1.9, 9, "#c6bc9a");
  solid.prism(medical.x, my + 1.9, medical.z, 9.2, 5.3, 1.6, "#cdc3a1", Math.PI / 2);
  solid.box(medical.x - 2.53, my + 0.6, medical.z, 0.02, 0.36, 1.2, "#b0262a");
  solid.box(medical.x - 2.53, my + 0.18, medical.z, 0.02, 1.2, 0.36, "#b0262a");
  solid.box(medical.x - 2.55, my, medical.z - 3, 0.05, 1.7, 1, "#4a443a");
  // Bombing-school magazine: sandbagged walls and a corrugated roof.
  const gy = ground(map, magazine.x, magazine.z);
  for (let row = 0; row < 5; row++)
    for (const [dx, dz, w, d] of [
      [0, -2.1, 5, 0.7],
      [0, 2.1, 5, 0.7],
      [2.15, 0, 0.7, 3.5],
    ] as const)
      solid.box(magazine.x + dx, gy + row * 0.33, magazine.z + dz, w, 0.32, d, row % 2 ? "#a8956a" : "#9c8a60");
  solid.box(magazine.x, gy + 1.65, magazine.z, 5.6, 0.12, 5, "#5f625b", 0, 0.05);
  // A few trees inside the camp to shade the east lines.
  for (const [i, [tx, tz]] of [
    [74, -45],
    [84, -12],
    [72, 64],
    [85, 70],
  ].entries()) {
    const h = 9 + hash(i + 70) * 3;
    solid.pole(tx, ground(map, tx, tz), tz, 0.32, h * 0.5, "#4b4034", 6, 0.18);
    leaves.swayFrom(h * 0.3, h * 0.7);
    leaves.blob(tx, h * 0.68, tz, h * 0.55, h * 0.45, h * 0.5, "#4a5f35", i + 70);
    leaves.blob(tx + 1.2, h * 0.55, tz - 0.8, h * 0.35, h * 0.3, h * 0.35, "#3e532e", i + 80);
  }
}

function wheel(solid: Builder, x: number, y: number, z: number, r: number) {
  solid.frustum([x - 0.05, y + r, z], [1, 0, 0], r, r, 0.1, 10, "#4b3c2c");
  solid.frustum([x - 0.12, y + r, z], [1, 0, 0], 0.12, 0.12, 0.24, 6, "#2d2a26");
}

// A tethered horse standing at the line, from a dozen boxes; `grazing` drops its head.
function horse(solid: Builder, x: number, y: number, z: number, yaw: number, coat: string, grazing: boolean) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const at = (lx: number, lz: number): [number, number] => [x + lx * cy + lz * sy, z - lx * sy + lz * cy];
  // Turned a quarter, a box's lean tips it toward the horse's head.
  const side = yaw + Math.PI / 2;
  const [bx, bz] = at(0, 0);
  solid.blob(bx, y + 1.25, bz, 1.9, 0.75, 0.68, coat, Math.round(x + z));
  for (const [lx, lz] of [
    [0.65, 0.2],
    [0.65, -0.2],
    [-0.65, 0.2],
    [-0.65, -0.2],
  ]) {
    const [px, pz] = at(lx, lz);
    solid.box(px, y, pz, 0.14, 1.0, 0.16, coat, yaw);
    solid.box(px, y, pz, 0.15, 0.14, 0.17, "#2a2420", yaw);
  }
  const neck = grazing ? 2.0 : 0.6,
    length = grazing ? 0.85 : 0.75;
  const [nx, nz] = at(0.82, 0);
  solid.box(nx, y + 1.35, nz, 0.28, length, 0.3, coat, side, neck);
  const [hx, hz] = at(0.82 + Math.sin(neck) * length, 0),
    hy = y + 1.35 + Math.cos(neck) * length;
  solid.box(hx, hy - 0.1, hz, 0.24, 0.6, 0.26, coat, side, grazing ? 2.7 : 2.0);
  solid.box(nx, y + 1.45, nz, 0.06, length * 0.9, 0.31, "#2a2420", side, neck);
  const [tx, tz] = at(-0.92, 0);
  solid.box(tx, y + 1.5, tz, 0.1, 0.8, 0.12, "#2a2420", side, -2.8);
}

function railway(solid: Builder, map: MapDefinition) {
  const { railway: rail, dump } = campLayout,
    hx = map.width / 2 - 2;
  const y = ground(map, 0, rail.z);
  // Ballast bed, sleepers and two light rails across the back of the depot.
  solid.patch(
    [
      [-hx, rail.z - 0.9],
      [hx, rail.z - 0.9],
      [hx, rail.z + 0.9],
      [-hx, rail.z + 0.9],
    ],
    y + 0.02,
    "#7d7466",
  );
  for (let x = -hx + 0.4; x < hx; x += 0.9) solid.box(x, y + 0.02, rail.z, 0.16, 0.07, 1.25, "#4d4032");
  for (const s of [-1, 1]) solid.box(0, y + 0.09, rail.z + s * 0.3, hx * 2, 0.06, 0.05, "#5a5550");
  // A petrol tractor and its train of trucks waiting at the dump.
  const lx = dump.x0 - 6;
  solid.box(lx, y + 0.35, rail.z, 2.8, 0.9, 1.1, "#3f4a39");
  solid.box(lx - 0.9, y + 1.25, rail.z, 0.9, 0.9, 1.15, "#3f4a39");
  solid.box(lx - 0.9, y + 2.15, rail.z, 1.2, 0.08, 1.35, "#2f3530");
  for (const dx of [-0.8, 0.8]) for (const s of [-1, 1]) wheelAcross(solid, lx + dx, y + 0.08, rail.z + s * 0.36, 0.3);
  for (let i = 0; i < 4; i++) {
    const tx = lx + 4 + i * 3.6;
    solid.box(tx, y + 0.45, rail.z, 3.1, 0.12, 1.2, "#5d4a34");
    for (let c = 0; c < 4; c++) solid.box(tx + (c < 2 ? -0.7 : 0.7), y + 0.57, rail.z + (c % 2 ? 0.28 : -0.28), 0.9, 0.38, 0.5, "#6f6146");
    for (const dx of [-1, 1]) for (const s of [-1, 1]) wheelAcross(solid, tx + dx, y + 0.08, rail.z + s * 0.36, 0.22);
  }
  // The dump: stacks of shell and cartridge boxes under sheeted tarpaulins.
  for (let x = dump.x0; x <= dump.x1; x += 9) {
    const dy = ground(map, x, dump.z);
    solid.box(x, dy, dump.z, 5, 1.5, 3, "#6f6146");
    solid.box(x, dy + 1.5, dump.z, 5.4, 0.08, 3.4, "#4d5244");
    solid.prism(x, dy + 1.58, dump.z, 5.4, 3.4, 0.5, "#4d5244");
    solid.box(x + 3.4, dy, dump.z + 0.4, 0.8, 0.5, 0.6, "#7a6243");
  }
}
function wheelAcross(solid: Builder, x: number, y: number, z: number, r: number) {
  solid.frustum([x, y + r - 0.08, z - 0.04], [0, 0, 1], r, r, 0.08, 8, "#2d2a26");
}

// Whitewashed kerbstones along both edges of the muster road, the hallmark
// of a depot kept by a sergeant-major. Skipped where a side path joins.
function kerbstones(solid: Builder, map: MapDefinition) {
  const streets = map.streets ?? [];
  const main = streets.reduce(
    (a, b) => (b.width > a.width || (b.width === a.width && b.points.length > a.points.length) ? b : a),
    streets[0],
  );
  if (!main) return;
  const others = streets.filter((s) => s !== main && s.width < 5);
  const nearPath = (x: number, z: number) =>
    others.some((s) => s.points.slice(1).some((b, i) => segmentDistance({ x, z }, s.points[i], b) < s.width / 2 + 0.7));
  for (let i = 1; i < main.points.length; i++) {
    const a = main.points[i - 1],
      b = main.points[i],
      length = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / length,
      uz = (b.z - a.z) / length,
      yaw = Math.atan2(-uz, ux);
    for (let t = 1; t < length; t += 2.2)
      for (const s of [-1, 1]) {
        const x = a.x + ux * t - uz * s * (main.width / 2 + 0.35),
          z = a.z + uz * t + ux * s * (main.width / 2 + 0.35);
        if (nearPath(x, z)) continue;
        if (main.points.some((p, k) => k !== i && k !== i - 1 && segmentDistance({ x, z }, main.points[k - 1] ?? p, p) < main.width / 2))
          continue;
        solid.box(x, ground(map, x, z) - 0.02, z, 0.4, 0.12, 0.22, "#aaa598", yaw);
      }
  }
}
export function segmentDistance(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

// Finger posts at the main turnings, white arms pointing along the road.
function fingerposts(solid: Builder, map: MapDefinition) {
  for (const [x, z, arms] of [
    [-36, 85.5, [0.3, Math.PI + 0.2]],
    [16, 81.5, [0.6, Math.PI - 0.1]],
    [67.5, 40, [-1.3, 1.8]],
    [-74, 76, [Math.PI / 2, -0.4]],
  ] as const) {
    const y = ground(map, x, z);
    solid.box(x, y, z, 0.13, 2.6, 0.13, "#ece8dc");
    arms.forEach((a, i) => solid.box(x + Math.cos(a) * 0.55, y + 2.1 - i * 0.32, z - Math.sin(a) * 0.55, 1.1, 0.2, 0.04, "#ece8dc", a));
  }
}

function flagpoles(solid: Builder, map: MapDefinition): CampFlag[] {
  const { flagpole, rangeFlags, medical, magazine } = campLayout;
  const flags: CampFlag[] = [
    { x: flagpole.x, y: ground(map, flagpole.x, flagpole.z) + flagpole.h - 0.15, z: flagpole.z, length: 2.6, height: 1.3, kind: "union" },
  ];
  // Red flags fly over the butts while a range is in use.
  for (const f of [...rangeFlags, { x: magazine.x - 3.2, z: magazine.z }]) {
    const y = ground(map, f.x, f.z);
    solid.pole(f.x, y, f.z, 0.05, 4.2, "#e4e0d4", 5, 0.035);
    flags.push({ x: f.x, y: y + 4.1, z: f.z, length: 1.3, height: 0.8, kind: "range" });
  }
  const my = ground(map, medical.x - 3.4, medical.z + 3.4);
  solid.pole(medical.x - 3.4, my, medical.z + 3.4, 0.05, 4.6, "#e4e0d4", 5, 0.035);
  flags.push({ x: medical.x - 3.4, y: my + 4.5, z: medical.z + 3.4, length: 1.3, height: 0.85, kind: "redcross" });
  return flags;
}

// Where smoke rises: the cookhouse chimney, the field kitchen's flue and
// the stove pipes of two of the Nissen huts.
export function campChimneys(map: MapDefinition) {
  const { cookhouse, fieldKitchen, nissens } = campLayout;
  return [
    { x: cookhouse.x - 2, y: ground(map, cookhouse.x, cookhouse.z) + 6.6, z: cookhouse.z + 1.5, scale: 1.5 },
    { x: fieldKitchen.x + 0.8, y: ground(map, fieldKitchen.x, fieldKitchen.z) + 3.15, z: fieldKitchen.z, scale: 0.9 },
    ...[nissens[1], nissens[4]].map((n) => ({ x: n.x - 2.5, y: ground(map, n.x, n.z) + 4.45, z: n.z + 1, scale: 0.6 })),
  ];
}
// One puff of chimney smoke `i` of `count` at `seconds`: rising, swelling,
// carried downwind and fading out at the top.
export const campSmokeRules = { puffs: 8, rise: 9, drift: 5, cycle: 11 };
export function campSmokePuff(
  c: { x: number; y: number; z: number; scale: number },
  i: number,
  seconds: number,
  wind: { dir: { x: number; z: number }; strength: number },
) {
  const k = (seconds / campSmokeRules.cycle + i / campSmokeRules.puffs + c.x * 0.013) % 1;
  const bend = k ** 1.3 * campSmokeRules.drift * c.scale * (0.4 + 1.6 * wind.strength);
  const size = (0.8 + k * 3.4) * c.scale;
  return {
    x: c.x + bend * wind.dir.x,
    y: c.y + k * campSmokeRules.rise * c.scale,
    z: c.z + bend * wind.dir.z,
    size,
    alpha: Math.min(1, k * 6) * (1 - k) ** 1.5,
  };
}

export type TrainingCamp = { solid: CampMesh; foliage: CampMesh; flags: CampFlag[] };
export function trainingCamp(map: MapDefinition): TrainingCamp {
  const solid = new Builder(),
    leaves = new Builder(true);
  boundary(solid, leaves, map);
  tentLines(solid, map);
  paradeSquare(solid, map);
  huts(solid, map);
  eastCamp(solid, leaves, map);
  railway(solid, map);
  kerbstones(solid, map);
  fingerposts(solid, map);
  const flags = flagpoles(solid, map);
  return { solid: solid.mesh, foliage: leaves.mesh, flags };
}

// Cloth pictures for the camp's flags, sRGB RGBA, `width` x `height`.
// The Union Flag of the day (navy field, the white-edged red saltire and
// cross); the plain red range flag; the Red Cross on white.
export function campFlagPixels(kind: CampFlag["kind"], width = 64, height = 32) {
  const out = new Uint8Array(width * height * 4);
  const navy = [26, 38, 92],
    red = [184, 32, 40],
    white = [236, 232, 222];
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const u = (i + 0.5) / width,
        v = (j + 0.5) / height;
      let c = red;
      if (kind === "redcross") {
        const du = Math.abs(u - 0.5) * 2,
          dv = Math.abs(v - 0.5);
        c = (du < 0.13 && dv < 0.32) || (dv < 0.13 && du < 0.32) ? red : white;
      }
      if (kind === "union") {
        // Distance from each diagonal, in units of the flag's height.
        const x = u * 2,
          y = v,
          d1 = Math.abs(x - 2 * y) / Math.sqrt(5),
          d2 = Math.abs(x - 2 * (1 - y)) / Math.sqrt(5);
        const diag = Math.min(d1, d2),
          crossH = Math.abs(v - 0.5),
          crossV = Math.abs(u - 0.5) * 2;
        c = navy;
        if (diag < 0.1) c = white;
        if (diag < 0.04) c = red;
        if (crossH < 0.17 || crossV < 0.17) c = white;
        if (crossH < 0.1 || crossV < 0.1) c = red;
      }
      out.set([...c, 255], (j * width + i) * 4);
    }
  return out;
}

// Life about the camp (src/rear-figures.ts draws them as stand-ins): a squad
// at drill marching up and down the square in two files with its sergeant
// watching, a sentry at the gate, a groom at the horse lines and a fatigue
// party carrying between the stores and the cookhouse.
export const campFigureRules = { files: 2, perFile: 6, gap: 1.25, near: 14 };
export function trainingCampFigures(map: MapDefinition): RearFigure[] {
  if (!trainingCampDressed(map)) return [];
  const { square, hedge, horseLine, stores, cookhouse, hutStreet } = campLayout,
    figures: RearFigure[] = [];
  const reach = square.w / 2 - 3;
  for (let f = 0; f < campFigureRules.files; f++) {
    const z = square.z - 0.6 + f * 1.2;
    for (let i = 0; i < campFigureRules.perFile; i++)
      figures.push({
        team: "blue",
        kind: "carrier",
        at: { x: square.x - reach, z },
        to: { x: square.x + reach, z },
        yaw: 0,
        offset: i * campFigureRules.gap,
      });
  }
  // Facing the squad from the square's near edge (yaw 0 looks toward -z).
  figures.push({ team: "blue", kind: "sentry", at: { x: square.x + 1.5, z: square.z - square.d / 2 + 2.2 }, yaw: Math.PI });
  figures.push({ team: "blue", kind: "sentry", at: { x: hedge.gate.x + hedge.gate.half + 1.6, z: hedge.insetZ - 2.4 }, yaw: 0 });
  figures.push({
    team: "blue",
    kind: "sentry",
    at: { x: horseLine.x - 3.4, z: (horseLine.z0 + horseLine.z1) / 2 + 1.5 },
    yaw: Math.PI / 2,
  });
  for (let i = 0; i < 2; i++)
    figures.push({
      team: "blue",
      kind: "carrier",
      at: { x: hutStreet.x, z: stores.z },
      to: { x: hutStreet.x, z: cookhouse.z - 40 },
      yaw: 0,
      offset: i * 1.6,
    });
  for (const f of figures) f.near = campFigureRules.near;
  return figures;
}
