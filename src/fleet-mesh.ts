import { coastalRules } from "./coastal-scenery";
import { gallipoliShips, type Ship } from "./fleet";

// How the ships off Anzac look (src/fleet.ts says where they are). They are
// seen from 130 m and more, against the sky, so what counts is the outline:
// a ram bow, tall funnels, fighting tops, guns over the side. Built once with
// the backdrop. The turrets are apart, since they turn (src/battery-render.ts).

export interface ShipMesh {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}
type P = readonly [number, number, number];
type Flat = readonly [number, number];
export const emptyMesh = (): ShipMesh => ({ positions: [], normals: [], colors: [], indices: [] });

const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const cross = (a: P, b: P, c: P): P => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
};
const unit = (n: P): P => {
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

function vertex(mesh: ShipMesh, p: P, n: P, tint: readonly number[], shade = 1) {
  mesh.positions.push(...p);
  mesh.normals.push(...n);
  mesh.colors.push(tint[0] * shade, tint[1] * shade, tint[2] * shade, 1);
  return mesh.positions.length / 3 - 1;
}
/** A flat face with its corners in order round it, turned to look away from `inside`. */
function face(mesh: ShipMesh, corners: readonly P[], inside: P, hex: string, shades: readonly number[] = []) {
  const middle = [0, 1, 2].map((k) => corners.reduce((sum, c) => sum + c[k], 0) / corners.length);
  let n = unit(cross(corners[0], corners[1], corners[2]));
  const out = n[0] * (middle[0] - inside[0]) + n[1] * (middle[1] - inside[1]) + n[2] * (middle[2] - inside[2]) >= 0;
  if (!out) n = [-n[0], -n[1], -n[2]];
  const tint = linear(hex),
    first = corners.map((c, i) => vertex(mesh, c, n, tint, shades[i] ?? 1))[0];
  for (let i = 1; i + 1 < corners.length; i++) mesh.indices.push(first, out ? first + i : first + i + 1, out ? first + i + 1 : first + i);
}

interface Walls {
  hex: string;
  roof?: string;
  /** The top's size against the foot's. */
  taper?: number;
  /** How dark the walls are at the foot, where they meet a deck. */
  foot?: number;
}
/** Upright walls round an outline (corners in order), with a roof. */
function walls(mesh: ShipMesh, outline: readonly Flat[], y0: number, y1: number, { hex, roof = hex, taper = 1, foot = 0.62 }: Walls) {
  const cx = outline.reduce((sum, p) => sum + p[0], 0) / outline.length,
    cz = outline.reduce((sum, p) => sum + p[1], 0) / outline.length,
    inside: P = [cx, (y0 + y1) / 2, cz],
    top = outline.map(([x, z]): P => [cx + (x - cx) * taper, y1, cz + (z - cz) * taper]);
  outline.forEach((a, i) => {
    const j = (i + 1) % outline.length,
      b = outline[j];
    face(mesh, [[a[0], y0, a[1]], [b[0], y0, b[1]], top[j], top[i]], inside, hex, [foot, foot, 1, 1]);
  });
  face(mesh, top, inside, roof);
}
const block = (x: number, z: number, w: number, d: number): Flat[] => [
  [x - w / 2, z - d / 2],
  [x + w / 2, z - d / 2],
  [x + w / 2, z + d / 2],
  [x - w / 2, z + d / 2],
];
/** A house with its fore and after corners cut off. */
const chamfered = (x: number, z: number, w: number, d: number, cut: number): Flat[] => [
  [x - w / 2 + cut, z - d / 2],
  [x + w / 2 - cut, z - d / 2],
  [x + w / 2, z - d / 2 + cut],
  [x + w / 2, z + d / 2 - cut],
  [x + w / 2 - cut, z + d / 2],
  [x - w / 2 + cut, z + d / 2],
  [x - w / 2, z + d / 2 - cut],
  [x - w / 2, z - d / 2 + cut],
];

interface Tube {
  hex: string;
  sides?: number;
  /** The radius at the far end; the same if left out. */
  to?: number;
  end?: string;
  foot?: number;
}
/** A round spar, barrel or drum from a to b, closed at b. */
function tube(mesh: ShipMesh, a: P, b: P, r: number, { hex, sides = 6, to = r, end = hex, foot = 1 }: Tube) {
  const along = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
    side: P = Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
    u = unit(cross([0, 0, 0], along, side)),
    v = cross([0, 0, 0], along, u),
    tint = linear(hex),
    first = mesh.positions.length / 3;
  for (let i = 0; i <= sides; i++) {
    const t = (i / sides) * Math.PI * 2,
      n = [0, 1, 2].map((k) => u[k] * Math.cos(t) + v[k] * Math.sin(t)) as unknown as P;
    vertex(mesh, [a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r], n, tint, foot);
    vertex(mesh, [b[0] + n[0] * to, b[1] + n[1] * to, b[2] + n[2] * to], n, tint);
  }
  for (let i = 0; i < sides; i++) {
    const k = first + i * 2;
    mesh.indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  const cap = linear(end),
    middle = vertex(mesh, b, along, cap);
  for (let i = 0; i <= sides; i++) {
    const at = (first + i * 2 + 1) * 3;
    vertex(mesh, [mesh.positions[at], mesh.positions[at + 1], mesh.positions[at + 2]], along, cap);
  }
  for (let i = 0; i < sides; i++) mesh.indices.push(middle, middle + 1 + i, middle + 2 + i);
}
const drum = (mesh: ShipMesh, x: number, z: number, y0: number, y1: number, r: number, look: Tube) =>
  tube(mesh, [x, y0, z], [x, y1, z], r, { sides: 12, ...look });

const paint = {
  waterline: "#453532",
  glass: "#2b3236",
  dark: "#3c4447",
  soot: "#26282a",
  teak: "#a3906c",
  canvas: "#d2cbb4",
  boat: "#c6c7bd",
};
interface Livery {
  hull: string;
  strake: string;
  upper: string;
}
const liveries: Record<Ship["kind"], Livery> = {
  cruiser: { hull: "#64757f", strake: "#7f8f97", upper: "#8a9aa1" },
  battleship: { hull: "#566770", strake: "#708189", upper: "#7c8d95" },
  transport: { hull: "#3b4042", strake: "#c4bfae", upper: "#cdc7b4" },
};

/** Funnels: how thick, and how far aft of the forward one the others stand. */
const stacks: Record<Ship["kind"], { r: number; back: readonly number[] }> = {
  cruiser: { r: 1.3, back: [0, 7.4, 14.8] },
  battleship: { r: 1.85, back: [0, 9.6] },
  transport: { r: 1.5, back: [0] },
};
const funnelsOf = ({ kind, funnel: { z, top } }: Ship) => stacks[kind].back.map((back) => ({ z: z + back, r: stacks[kind].r, top }));

/** Her shape: half her width, and how far along, at `t` from stem (0) to stern (1) and `h` from the water (0) to the deck (1). */
function lines(ship: Ship) {
  const { length, beam, deck, kind } = ship,
    war = kind !== "transport",
    half = (t: number, h: number) => {
      const entry = war ? 0.36 - 0.05 * h : 0.24 - 0.06 * h,
        run = 0.24 - 0.08 * h,
        fore = t < entry ? Math.sin(((t / entry) * Math.PI) / 2) ** (1.05 - 0.2 * h) : 1,
        aft = t > 1 - run ? Math.sqrt(Math.max(0, 1 - ((t - 1 + run) / run) ** (1.7 + 0.8 * h))) : 1,
        // A warship of the day leans in toward her deck.
        side = war ? 1 - 0.06 * h : 1;
      return (beam / 2) * Math.min(fore, aft) * side;
    },
    // A warship's stem runs out under water to a ram; a steamer's stands upright.
    z = (t: number, h: number) => {
      const stem = war ? -3.2 * (1 - h) ** 1.4 : 0.5 * (1 - h),
        stern = (war ? -1.4 : -3) * (1 - h);
      return (t - 0.5) * length + stem * (1 - smooth(0, 0.16, t)) + stern * smooth(0.86, 1, t);
    },
    // Her deck rises toward the ends, well past the turrets.
    sheer = (t: number) => deck + (war ? 1.5 : 1.9) * smooth(0.24, 0, t) ** 1.2 + (war ? 0.4 : 1) * smooth(0.8, 1, t);
  return { half, z, sheer };
}
const stations = (n: number) =>
  // Closer together at the ends, where she curves.
  Array.from({ length: n + 1 }, (_, i) => {
    const v = i / n;
    return v - (Math.sin(v * Math.PI * 2) / (Math.PI * 2)) * 0.72;
  });

function hull(mesh: ShipMesh, ship: Ship) {
  const { half, z, sheer } = lines(ship),
    { hull: grey, strake } = liveries[ship.kind],
    ts = stations(30),
    // Bands of paint up her side: each its own strip, so their edges are clean.
    bands: [from: number, to: number, hex: string, low: number][] = [
      [-0.3, 0.13, paint.waterline, 0.8],
      [0.13, 0.5, grey, 0.78],
      [0.5, 0.86, grey, 0.95],
      [0.86, 1, strake, 1],
    ];
  const point = (side: number, t: number, h: number): P => [side * half(t, Math.max(0, h)), h * sheer(t), z(t, Math.max(0, h))];
  const normal = (side: number, t: number, h: number): P => {
    const e = 0.012,
      a = point(side, Math.max(0, t - e), h),
      b = point(side, Math.min(1, t + e), h),
      low = point(side, t, Math.max(0, h - 0.1)),
      high = point(side, t, Math.min(1, Math.max(0, h) + 0.1)),
      n = unit(cross([0, 0, 0], [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [high[0] - low[0], high[1] - low[1], high[2] - low[2]]));
    return n[0] * side < 0 ? [-n[0], -n[1], -n[2]] : n;
  };
  for (const side of [-1, 1])
    for (const [from, to, hex, low] of bands) {
      const tint = linear(hex),
        first = mesh.positions.length / 3;
      for (const t of ts) {
        vertex(mesh, point(side, t, from), normal(side, t, from), tint, low);
        vertex(mesh, point(side, t, to), normal(side, t, to), tint, from < 0.5 && to < 0.6 ? 0.95 : 1);
      }
      for (let i = 0; i < ts.length - 1; i++) {
        const k = first + i * 2;
        if (side > 0) mesh.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        else mesh.indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
  // The deck, planked, a hand below the edge's top.
  const teak = linear(paint.teak),
    first = mesh.positions.length / 3;
  for (const t of ts) for (const side of [-1, 1]) vertex(mesh, [side * half(t, 1) * 0.99, sheer(t) - 0.04, z(t, 1)], [0, 1, 0], teak);
  for (let i = 0; i < ts.length - 1; i++) {
    const k = first + i * 2;
    mesh.indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
}
/** The place on her side at `along` metres from amidships and `h` of the way up. */
function onSide(ship: Ship, side: number, along: number, h: number, out = 0): P {
  const { half, sheer } = lines(ship),
    t = along / ship.length + 0.5;
  return [side * (half(t, h) + out), h * sheer(t), along];
}
function scuttles(mesh: ShipMesh, ship: Ship, h: number, from: number, to: number, step: number, size = 0.42) {
  for (const side of [-1, 1])
    for (let along = from; along <= to; along += step) {
      const a = onSide(ship, side, along - size / 2, h, 0.05),
        b = onSide(ship, side, along + size / 2, h, 0.05);
      face(mesh, [a, b, [b[0], b[1] + size, b[2]], [a[0], a[1] + size, a[2]]], [0, a[1], along], paint.glass);
    }
}

/** A pulling boat or a launch, with her cover laced on or her thwarts showing. */
function boat(mesh: ShipMesh, x: number, y: number, z: number, length: number, beam: number, covered: boolean) {
  const n = 8,
    ring = (k: number, wide: number, up: number): P[] =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        return [x + k * wide * beam * 0.5 * Math.sin(Math.PI * t) ** 0.6, y + up, z + (t - 0.5) * length * (up ? 1 : 0.86)];
      });
  for (const k of [-1, 1]) {
    const keel = ring(k, 0.35, 0),
      rail = ring(k, 1, 0.8);
    for (let i = 0; i < n; i++) {
      face(mesh, [keel[i], keel[i + 1], rail[i + 1], rail[i]], [x, y + 0.5, z], paint.boat, [0.6, 0.6, 1, 1]);
      const ridge = covered ? 1.15 : 0.7;
      face(
        mesh,
        [rail[i], rail[i + 1], [x, y + ridge, rail[i + 1][2]], [x, y + ridge, rail[i][2]]],
        [x, y - 9, z],
        covered ? paint.canvas : paint.teak,
      );
    }
  }
}
/** A ventilator, its cowl to the wind from ahead. */
function cowl(mesh: ShipMesh, x: number, z: number, y0: number, y1: number, r: number, hex: string) {
  tube(mesh, [x, y0, z], [x, y1, z], r, { hex, foot: 0.7 });
  tube(mesh, [x, y1 - r * 0.4, z + r * 0.9], [x, y1 + r * 0.5, z - r * 1.6], r * 0.9, { hex, to: r * 1.7, end: paint.soot, sides: 8 });
}
function funnel(mesh: ShipMesh, at: { z: number; r: number; top: number }, deck: number, hex: string, cap: number) {
  const { z, r, top } = at;
  // The casing at her foot, the stack, a band, and the sooted top with its lip.
  drum(mesh, 0, z, deck, deck + 1.9, r * 1.32, { hex, to: r * 1.24, foot: 0.6 });
  drum(mesh, 0, z, deck + 1.9, top - cap, r, { hex, sides: 14, foot: 0.72 });
  drum(mesh, 0, z, top - cap, top, r * 1.01, { hex: paint.soot, sides: 14, end: "#0d0d0d" });
  drum(mesh, 0, z, top - cap - 0.25, top - cap, r * 1.1, { hex: paint.dark, sides: 14 });
  // The steam pipe up her after side.
  tube(mesh, [0, deck + 1.5, z + r * 1.16], [0, top + 0.5, z + r * 1.16], 0.17, { hex: paint.dark });
}

/** Stays, shrouds and aerials, as pairs of ends. */
type Rig = number[];
interface Mast {
  z: number;
  foot: number;
  top: number;
  /** Heights of its fighting tops. */
  tops: readonly number[];
  yard: number;
  hex: string;
  spread: number;
}
function mast(mesh: ShipMesh, rig: Rig, m: Mast) {
  const rake = (y: number) => m.z + (y - m.foot) * 0.035,
    split = m.tops.length ? m.tops[m.tops.length - 1] + 1.4 : m.foot + (m.top - m.foot) * 0.62;
  tube(mesh, [0, m.foot, m.z], [0, split, rake(split)], 0.42, { hex: m.hex, to: 0.32, foot: 0.75 });
  tube(mesh, [0, split - 1.2, rake(split) - 0.4], [0, m.top, rake(m.top) - 0.4], 0.2, { hex: m.hex, to: 0.1, sides: 5 });
  for (const [i, y] of m.tops.entries()) {
    const r = i ? 1.15 : 1.65;
    // A round top, flared from the mast, with its rim, and a gun looking out either side.
    drum(mesh, 0, rake(y), y - 0.8, y, 0.45, { hex: m.hex, to: r, foot: 0.55 });
    drum(mesh, 0, rake(y), y, y + 1.05, r, { hex: m.hex, end: paint.dark, foot: 0.85 });
    if (!i)
      for (const k of [-1, 1]) tube(mesh, [k * 0.8, y + 1.3, rake(y)], [k * 2.7, y + 1.55, rake(y)], 0.11, { hex: paint.dark, sides: 5 });
  }
  const yz = rake(m.yard) - 0.5;
  for (const k of [-1, 1]) {
    tube(mesh, [0, m.yard, yz], [k * 4.6, m.yard + 0.15, yz], 0.14, { hex: m.hex, to: 0.07, sides: 5 });
    rig.push(0, m.yard + 2, yz, k * 4.5, m.yard + 0.15, yz);
    // Shrouds down to the deck's edge, and halyards from the yard.
    for (const back of [0.6, 2, 3.4]) rig.push(0, split - 1.4, rake(split), k * m.spread, m.foot, m.z + back);
    rig.push(k * 3.6, m.yard, yz, k * 2.6, m.foot + 2, m.z + 1);
  }
}

/** One of the side guns: a round-fronted casemate standing proud of her side, and its barrel. */
function casemate(mesh: ShipMesh, at: P, side: number, aim: number, hex: string) {
  const [x, y, z] = at;
  drum(mesh, x - side * 0.5, z, y - 0.95, y + 0.95, 1.5, { hex, foot: 0.66, sides: 10 });
  const reach = 3.6,
    dx = side * Math.cos(aim),
    dz = Math.sin(aim);
  tube(mesh, [x + dx * 0.7, y + 0.05, z + dz * 0.7], [x + dx * reach, y + 0.35, z + dz * reach], 0.2, { hex: paint.dark, to: 0.14 });
}
function searchlight(mesh: ShipMesh, x: number, y: number, z: number, side: number, hex: string) {
  tube(mesh, [x, y, z], [x, y + 0.8, z], 0.16, { hex, sides: 5 });
  tube(mesh, [x - side * 0.35, y + 1.2, z], [x + side * 0.45, y + 1.25, z], 0.55, { hex, end: "#e9ecdf", sides: 10 });
}
/** A bridge across her: a deck with wings, a wheelhouse with its windows, and canvas round the rail. */
function bridge(mesh: ShipMesh, z: number, y: number, w: number, d: number, hex: string) {
  walls(mesh, block(0, z, w, d), y, y + 0.22, { hex: paint.dark, roof: paint.teak, foot: 1 });
  const house = w * 0.42;
  walls(mesh, chamfered(0, z + 0.3, house, d * 0.72, 0.7), y + 0.22, y + 2.7, { hex });
  walls(mesh, chamfered(0, z + 0.3, house + 0.08, d * 0.72 + 0.08, 0.7), y + 1.35, y + 2.1, { hex: paint.glass, foot: 1 });
  walls(mesh, chamfered(0, z + 0.3, house + 0.7, d * 0.72 + 0.7, 0.8), y + 2.7, y + 2.88, { hex: paint.dark, roof: hex, foot: 1 });
  // Dodgers: along the front, and round the wings.
  walls(mesh, block(0, z - d / 2, w, 0.12), y + 0.22, y + 1.3, { hex: paint.canvas, foot: 0.85 });
  for (const k of [-1, 1]) {
    walls(mesh, block(k * (w / 2 - 0.06), z, 0.12, d), y + 0.22, y + 1.3, { hex: paint.canvas, foot: 0.85 });
    // Struts under the wing.
    tube(mesh, [k * house * 0.5, y - 2.2, z], [k * (w / 2 - 0.5), y, z], 0.12, { hex: paint.dark, sides: 5 });
  }
}
/** Her colours at the stern. Pale and small: strong colour is kept for the two sides. */
function ensign(mesh: ShipMesh, z: number, y: number) {
  tube(mesh, [0, y, z], [0, y + 4.6, z + 0.9], 0.09, { hex: paint.teak, sides: 5 });
  // Blown toward the shore in three folds.
  const fold = (i: number): Flat => [i * 1.05, z + 0.85 + (i % 2 ? 0.28 : 0)];
  for (let i = 0; i < 3; i++) {
    const [ax, az] = fold(i),
      [bx, bz] = fold(i + 1),
      sag = i * 0.12;
    for (const from of [-9, 9])
      face(
        mesh,
        [
          [ax, y + 2.7 - sag, az],
          [bx, y + 2.6 - sag, bz],
          [bx, y + 4.4 - sag, bz],
          [ax, y + 4.5 - sag, az],
        ],
        [ax, y, az + from],
        "#dcdccf",
      );
  }
}

function warship(mesh: ShipMesh, rig: Rig, ship: Ship) {
  const { beam, deck, kind, length, turrets } = ship,
    { upper, hull: grey } = liveries[kind],
    heavy = kind === "battleship",
    [fore, aft] = turrets,
    { sheer } = lines(ship),
    boatDeck = deck + 2.9,
    from = fore + 8.6,
    to = aft - 7.4,
    wide = beam * (heavy ? 0.7 : 0.62);
  hull(mesh, ship);
  scuttles(mesh, ship, 0.72, -length * 0.4, length * 0.4, 2.3);
  // Net booms stowed slantwise along her side, as every big ship of the day had them.
  for (const side of [-1, 1])
    for (let along = -length * 0.28; along < length * 0.3; along += 6.6)
      tube(mesh, onSide(ship, side, along, 0.24, 0.14), onSide(ship, side, along + 5.6, 0.84, 0.16), 0.11, { hex: paint.dark, sides: 4 });
  // Side guns, low in the hull and again above.
  const spots = heavy ? [-11.5, -5.2, 1.4, 8] : [-13, -4.6, 4, 12];
  for (const side of [-1, 1])
    for (const [i, along] of spots.entries()) {
      casemate(mesh, onSide(ship, side, along, 0.62), side, (i - 1.5) * 0.24, grey);
      if (i % 3 === 0) casemate(mesh, [side * (wide / 2 + 0.2), deck + 1.35, along + (i ? -1.5 : 1.5)], side, (i - 1.5) * 0.3, upper);
    }
  // The armoured rings the turrets turn on.
  for (const t of turrets) drum(mesh, 0, t, deck - 0.1, deck + 0.62, 3.5, { hex: upper, foot: 0.6, sides: 18 });
  // Breakwater, capstan and cables on the forecastle; hatches on the quarterdeck.
  for (const k of [-1, 1])
    walls(
      mesh,
      [
        [0, fore - 6.4],
        [k * 4, fore - 4.6],
        [k * 4, fore - 4.4],
        [0, fore - 6.2],
      ],
      deck,
      deck + 1,
      { hex: upper },
    );
  const forecastle = -length * 0.38,
    bowDeck = sheer(forecastle / length + 0.5);
  drum(mesh, 0, forecastle, bowDeck - 0.1, bowDeck + 0.8, 0.55, { hex: paint.dark, sides: 8 });
  for (const k of [-1, 1]) {
    tube(mesh, [k * 0.7, bowDeck + 0.1, forecastle], [k * 1.6, bowDeck + 0.65, forecastle - 4], 0.1, { hex: paint.dark, sides: 4 });
    const [ax, ay, az] = onSide(ship, k, -length * 0.42, 0.74, 0.12);
    tube(mesh, [ax, ay + 0.5, az - 0.3], [ax + k * 0.1, ay - 0.6, az + 0.2], 0.3, { hex: paint.soot, sides: 5 });
  }
  for (const along of [aft + 7, aft + 11]) walls(mesh, block(0, along, 2.4, 1.8), deck - 0.1, deck + 0.7, { hex: upper, roof: paint.dark });
  // The long house amidships, with the boat deck over it.
  walls(mesh, chamfered(0, (from + to) / 2, wide, to - from, 1.4), deck - 0.05, boatDeck, { hex: upper });
  for (const side of [-1, 1])
    for (let along = from + 2.6; along < to - 2; along += 2.4)
      walls(mesh, block(side * (wide / 2), along, 0.14, 0.5), deck + 1.7, deck + 2.2, { hex: paint.glass, foot: 1 });
  const skids = beam * 0.86;
  walls(mesh, block(0, (from + to) / 2 + 1.6, skids, to - from - 7), boatDeck, boatDeck + 0.18, {
    hex: paint.dark,
    roof: paint.teak,
    foot: 1,
  });
  // Forward: conning tower, two decks of bridge.
  drum(mesh, 0, from - 0.2, deck, boatDeck + 1.5, 1.9, { hex: upper, foot: 0.6, sides: 14 });
  drum(mesh, 0, from - 0.2, boatDeck + 0.75, boatDeck + 1.05, 1.94, { hex: paint.glass, sides: 14 });
  walls(mesh, chamfered(0, from + 3.4, wide * 0.72, 4.6, 0.9), boatDeck, boatDeck + 2.3, { hex: upper });
  bridge(mesh, from + 2.7, boatDeck + 2.3, beam * 0.92, 4, upper);
  const high = boatDeck + 5.2;
  for (const k of [-1, 1]) searchlight(mesh, k * beam * 0.38, boatDeck + 2.5, from + 3.2, k, paint.dark);
  // Aft: a lower house, the after bridge and its lights.
  walls(mesh, chamfered(0, to - 1.6, wide * 0.62, 4.4, 0.8), boatDeck, boatDeck + 2.1, { hex: upper });
  walls(mesh, block(0, to - 1.6, beam * 0.7, 3), boatDeck + 2.1, boatDeck + 2.3, { hex: paint.dark, roof: paint.teak, foot: 1 });
  walls(mesh, block(0, to - 0.1, beam * 0.7, 0.12), boatDeck + 2.3, boatDeck + 3.3, { hex: paint.canvas, foot: 0.85 });
  for (const k of [-1, 1]) searchlight(mesh, k * beam * 0.27, boatDeck + 2.3, to - 1.8, k, paint.dark);
  for (const f of funnelsOf(ship)) {
    funnel(mesh, f, boatDeck, upper, 1.1);
    for (const k of [-1, 1]) {
      cowl(mesh, k * f.r * 1.75, f.z - f.r * 1.3, boatDeck, boatDeck + 2.7, 0.32, upper);
      cowl(mesh, k * f.r * 1.6, f.z + f.r * 1.7, boatDeck, boatDeck + 1.9, 0.26, upper);
      // Funnel guys.
      rig.push(k * f.r, f.top - 1.6, f.z, k * skids * 0.5, boatDeck + 0.2, f.z + 2.6);
    }
  }
  // Boats on the skids, and the light guns between them.
  for (const k of [-1, 1])
    for (const [i, along] of [from + 9, from + 17.4, from + 25.4].entries()) {
      if (along > to - 5) continue;
      boat(mesh, k * (skids / 2 - 1.1), boatDeck + 0.55, along, 6.8 - i * 0.7, 1.9, i !== 1);
      for (const end of [-2, 2])
        walls(mesh, block(k * (skids / 2 - 1.1), along + end, 1.6, 0.2), boatDeck + 0.18, boatDeck + 0.8, { hex: paint.dark, foot: 1 });
    }
  const foreFoot = boatDeck + (heavy ? 2 : 1.8),
    foremast: Mast = {
      z: from + 6.3,
      foot: foreFoot,
      top: heavy ? 28 : 30,
      tops: heavy ? [high + 3.6, high + 8] : [high + 5],
      yard: heavy ? 23.6 : 23,
      hex: upper,
      spread: beam * 0.4,
    },
    mainmast: Mast = {
      z: to - 4.6,
      foot: boatDeck,
      top: heavy ? 26 : 28.6,
      tops: heavy ? [high + 3.2] : [],
      yard: heavy ? 21 : 22,
      hex: upper,
      spread: beam * 0.4,
    };
  mast(mesh, rig, foremast);
  mast(mesh, rig, mainmast);
  // The boat derrick: a battleship's stands up from the mainmast, a cruiser's lies stowed.
  tube(
    mesh,
    [0, boatDeck + 1.6, mainmast.z - 0.6],
    heavy ? [4.8, boatDeck + 8.6, mainmast.z - 6] : [0.4, boatDeck + 5.2, mainmast.z - 9],
    0.2,
    { hex: upper, to: 0.12, sides: 5 },
  );
  // Aerials between the topmasts, stays to stem and stern.
  const f = foremast.z + 0.4,
    m = mainmast.z + 0.4;
  rig.push(0, foremast.top - 0.5, f, 0, mainmast.top - 0.5, m);
  rig.push(0, foremast.top - 2, f, 0, sheer(0.02), -length * 0.47, 0, mainmast.top - 2, m, 0, sheer(0.97), length * 0.46);
  ensign(mesh, length * 0.475, sheer(0.98) - 0.1);
}

function transport(mesh: ShipMesh, rig: Rig, ship: Ship) {
  const { beam, deck, length } = ship,
    { upper, hull: black } = liveries.transport,
    { half, z, sheer } = lines(ship);
  hull(mesh, ship);
  scuttles(mesh, ship, 0.66, -length * 0.4, length * 0.4, 2.6);
  // Raised forecastle and poop, drawn from her own sides.
  for (const [a, b] of [
    [0.012, 0.15],
    [0.86, 0.985],
  ]) {
    const n = 7,
      edge = (k: number): Flat[] =>
        Array.from({ length: n + 1 }, (_, i) => {
          const t = a + ((b - a) * i) / n;
          return [k * half(t, 1) * 0.985, z(t, 1)];
        });
    const base = sheer((a + b) / 2) - 0.6;
    walls(mesh, [...edge(1), ...edge(-1).reverse()], base, base + 1.9, { hex: upper, roof: paint.teak, foot: 0.8 });
  }
  // Three decks of house amidships, stepped in, with her windows and promenade.
  const house = deck + 2.6;
  walls(mesh, chamfered(0, 0, beam * 0.92, 25, 1), deck - 0.05, house, { hex: upper });
  walls(mesh, block(0, 0, beam * 0.98, 26), house, house + 0.2, { hex: paint.dark, roof: paint.teak, foot: 1 });
  walls(mesh, chamfered(0, -1, beam * 0.66, 20, 1), house + 0.2, house + 2.6, { hex: upper });
  walls(mesh, block(0, -1, beam * 0.92, 21.5), house + 2.6, house + 2.8, { hex: paint.dark, roof: paint.teak, foot: 1 });
  for (const side of [-1, 1])
    for (let along = -11; along <= 11; along += 1.9) {
      walls(mesh, block(side * beam * 0.46, along, 0.14, 0.7), deck + 1.2, deck + 1.9, { hex: paint.glass, foot: 1 });
      if (Math.abs(along + 1) < 9)
        walls(mesh, block(side * beam * 0.33, along, 0.14, 0.8), house + 1.2, house + 2, { hex: paint.glass, foot: 1 });
      if (Math.abs(along) < 11)
        tube(mesh, [side * beam * 0.45, house + 0.2, along], [side * beam * 0.45, house + 2.6, along], 0.07, { hex: upper, sides: 4 });
    }
  bridge(mesh, -9.4, house + 2.8, beam, 3.6, upper);
  const [f] = funnelsOf(ship);
  funnel(mesh, f, house + 2.8, "#b59a6c", 1.6);
  for (const k of [-1, 1]) {
    for (const along of [-5.2, 0.6, 6.4]) {
      boat(mesh, k * beam * 0.43, house + 3.5, along, 5, 1.7, true);
      for (const end of [-1.9, 1.9])
        tube(mesh, [k * beam * 0.36, house + 2.8, along + end], [k * beam * 0.45, house + 5.6, along + end], 0.09, {
          hex: paint.dark,
          sides: 4,
        });
    }
    cowl(mesh, k * 1.9, 3.4, house + 2.8, house + 5.2, 0.36, upper);
    cowl(mesh, k * 1.9, -4.6, house + 2.8, house + 4.8, 0.36, upper);
  }
  // Two masts with their derricks topped up over the hatches, a lighter's work half done.
  for (const [along, topped] of [
    [-20.5, 1],
    [20.5, -1],
  ]) {
    const foot = deck - 0.1;
    mast(mesh, rig, { z: along, foot, top: 25.5, tops: [], yard: 19, hex: "#b59a6c", spread: beam * 0.42 });
    for (const [k, way] of [
      [-1, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
    ]) {
      const out: P = [k * (way === topped ? 5.6 : 2.4), foot + 9, along + way * 6.5];
      tube(mesh, [k * 0.7, foot + 1.6, along + way * 0.6], out, 0.17, { hex: "#b59a6c", to: 0.1, sides: 5 });
      rig.push(...out, 0, foot + 14, along + 0.5);
    }
    for (const way of [-1, 1]) walls(mesh, block(0, along + way * 4.4, 4.6, 4.4), foot, foot + 1, { hex: black, roof: paint.canvas });
  }
  rig.push(0, 25, -20, 0, 25, 21, 0, 23.5, -20, 0, sheer(0.02) + 2, -length * 0.47, 0, 23.5, 21, 0, sheer(0.98) + 2, length * 0.46);
  ensign(mesh, length * 0.47, sheer(0.97) + 1.2);
}

/** One ship, in the world, and her rigging as pairs of ends. */
export function shipMesh(ship: Ship): ShipMesh & { rigging: number[] } {
  const mesh = emptyMesh(),
    rig: Rig = [],
    at = [ship.x, coastalRules.seaLevel, ship.z];
  if (ship.kind === "transport") transport(mesh, rig, ship);
  else warship(mesh, rig, ship);
  const placed = (v: number, i: number) => v + at[i % 3];
  return { ...mesh, positions: mesh.positions.map(placed), rigging: rig.map(placed) };
}

/** What lies on the water round each ship: her dark reflection toward either side, and a thin line of wash. */
export function fleetWater(): ShipMesh {
  const mesh = emptyMesh(),
    shade = linear("#3f5258"),
    foam = linear("#dfe6da"),
    up: P = [0, 1, 0];
  const strip = (ship: Ship, side: number, near: number, far: number, y: number, tint: number[], alpha: number) => {
    const { half, z } = lines(ship),
      first = mesh.positions.length / 3,
      ts = stations(24);
    for (const t of ts)
      for (const [out, a] of [
        [near, alpha],
        [(near + far) / 2, alpha * 0.45],
        [far, 0],
      ]) {
        const end = smooth(0, 0.05, t) * smooth(1, 0.95, t);
        vertex(mesh, [ship.x + side * (half(t, 0) + out), coastalRules.seaLevel + y, ship.z + z(t, 0)], up, tint);
        mesh.colors[mesh.colors.length - 1] = a * end;
      }
    for (let i = 0; i < ts.length - 1; i++)
      for (const k of [first + i * 3, first + i * 3 + 1]) mesh.indices.push(k, k + 3, k + 1, k + 1, k + 3, k + 4);
  };
  for (const ship of gallipoliShips)
    for (const side of [-1, 1]) {
      strip(ship, side, -0.2, 26, 0.03, shade, 0.85);
      strip(ship, side, -0.1, 0.9, 0.06, foam, 0.8);
    }
  return mesh;
}

/** A twin turret about its own middle, looking along -z, its foot on the ring. `trunnion` is the guns' height. */
export function turretMesh(trunnion: number): ShipMesh {
  const mesh = emptyMesh(),
    hex = "#80919a",
    low = trunnion - 1.35,
    high = trunnion + 1.05;
  // A flat-sided house: a sloped face with the two ports, rounded behind.
  const plan: Flat[] = [
    [-2, -3.5],
    [2, -3.5],
    [3, -2],
    [3.1, 1],
    [2.2, 3],
    [-2.2, 3],
    [-3.1, 1],
    [-3, -2],
  ];
  walls(mesh, plan, low, high, { hex, roof: "#93a2a8", taper: 0.9, foot: 0.7 });
  for (const k of [-1, 1]) {
    walls(mesh, block(k * 0.95, -3.36, 0.95, 0.5), trunnion - 0.6, trunnion + 0.65, { hex: paint.soot, foot: 1 });
    // Sighting hoods.
    walls(mesh, chamfered(k * 1.7, -1.2, 0.9, 1.2, 0.2), high, high + 0.5, { hex, foot: 0.8 });
  }
  walls(mesh, chamfered(0, 1.2, 1.1, 1.4, 0.25), high, high + 0.6, { hex, foot: 0.8 });
  return mesh;
}
/** Her two guns about the trunnion, along -z, `length` from the turret's middle to the muzzles. */
export function turretGuns(length: number): ShipMesh {
  const mesh = emptyMesh(),
    hex = "#6b7b84";
  for (const k of [-1, 1]) {
    const x = k * 0.95;
    tube(mesh, [x, 0, -2.6], [x, 0, -6], 0.42, { hex, to: 0.36, sides: 10 });
    tube(mesh, [x, 0, -6], [x, 0, -length + 0.5], 0.3, { hex, to: 0.22, sides: 10 });
    tube(mesh, [x, 0, -length + 0.5], [x, 0, -length], 0.27, { hex, end: "#0d0d0d", sides: 10 });
  }
  return mesh;
}
