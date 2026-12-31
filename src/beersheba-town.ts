// The look of Beersheba (src/beersheba-map.ts): mud-brick houses with flat
// roofs, the mosque and its minaret, stone wells with their troughs, and past
// the edge of the field the rest of the town, its palms and the railway station.
// One painted mesh. What stands in the field is solid there and is drawn inside
// its own box, so what a player sees is what stops a round.
import { type BeyondModels, type BeyondPaint, layBeyond, noBeyondModels } from "./beyond-models";
import { houses, mosque, plainRise, walls, wellShape } from "./beersheba-map";
import { beersheba } from "./cavalry/setting";
import { Builder, type CampMesh } from "./painted-builder";

type P3 = [number, number, number];
const base = 1.25;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** What a far house has besides its walls. */
const mudPaint: BeyondPaint = { trim: "#d8c39a", dark: "#2b2119", wood: "#5b4630", brass: "#6b5a3a" };
const mud = ["#c49a68", "#b98f60", "#cda673", "#b0875a", "#d0ae80"],
  lime = "#e6d6b8",
  shade = "#5a4030",
  timber = "#5b3e28",
  stone = "#c8b48e";

const tint = (hex: string, k = 1) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * k) as P3;
/** The same colour, so much lighter or darker. */
const mixed = (hex: string, k: number) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.max(0, Math.min(255, Math.round(Number.parseInt(hex.slice(i, i + 2), 16) * k)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
const doors = ["#6b4a2e", "#4f6a68", "#7a5836", "#5d6b46"],
  cloths = ["#8e3b2c", "#b98f3e", "#3f5f66", "#a8552f", "#d8c69c"];

/** A wall that leans in a hand's breadth toward the top, darker at the foot where the damp and the dirt reach. */
function battered(b: Builder, x: number, y: number, z: number, w: number, d: number, h: number, hex: string) {
  const bands = [
    [0, 0.16, 0.74],
    [0.16, 0.34, 0.9],
    [0.34, 1, 1],
  ];
  const at = (sx: number, t: number, sz: number): P3 => {
    const lean = 0.11 * t;
    return [x + sx * (w / 2 - lean), y + t * h, z + sz * (d / 2 - lean)];
  };
  for (const [low, high, k] of bands)
    for (const [p, q] of [
      [
        [-1, -1],
        [1, -1],
      ],
      [
        [1, -1],
        [1, 1],
      ],
      [
        [1, 1],
        [-1, 1],
      ],
      [
        [-1, 1],
        [-1, -1],
      ],
    ])
      b.face([at(p[0], low, p[1]), at(q[0], low, q[1]), at(q[0], high, q[1]), at(p[0], high, p[1])], tint(hex, k), [x, y + h / 2, z]);
}

/** One face of a house: `put` sets a box on it, so far along it, up it and out from it. */
type Put = (at: number, up: number, out: number, wide: number, high: number, deep: number, hex: string) => void;
function arch(put: Put, at: number, up: number, wide: number, hex: string, deep = 0.03) {
  // A round head in courses, narrowing as a circle does.
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n;
    put(at, up + (i / n) * wide * 0.5, 0, wide * Math.sqrt(1 - a * a), (wide * 0.5) / n + 0.005, deep, hex);
  }
}
function door(put: Put, at: number, seed: number) {
  const wood = doors[seed % doors.length],
    round = seed % 3 === 0;
  put(at, 0, 0.01, 1.42, 0.07, 0.3, stone);
  put(at, 0, 0, 1.06, 2.05, 0.03, shade);
  if (round) arch(put, at, 2.05, 1.06, shade);
  else put(at, 2.05, 0, 1.5, 0.17, 0.12, timber);
  for (const e of [-1, 1]) put(at + e * 0.57, 0, 0, 0.1, 2.05, 0.09, timber);
  // One door stands open on the dark, the next is shut: planks, two ledges and a ring.
  if (seed % 4 === 1) {
    for (let k = 0; k < 7; k++) put(at - 0.42 + k * 0.14, 0.28, 0.02, 0.125, 1.75, 0.02, k % 2 ? cloths[seed % 5] : cloths[(seed + 4) % 5]);
    return;
  }
  for (let k = 0; k < 5; k++) put(at - 0.4 + k * 0.2, 0.04, 0.02, 0.185, 1.98, 0.04, mixed(wood, 0.88 + 0.24 * hash(seed + k)));
  for (const up of [0.4, 1.5]) put(at, up, 0.05, 0.98, 0.11, 0.03, mixed(wood, 0.72));
  put(at + 0.3, 1.02, 0.08, 0.07, 0.07, 0.03, "#2d2a26");
}
function window(put: Put, at: number, up: number, seed: number) {
  const wood = doors[(seed + 1) % doors.length];
  put(at, up, 0, 0.66, 0.86, 0.03, shade);
  if (seed % 2) arch(put, at, up + 0.86, 0.66, shade);
  else put(at, up + 0.86, 0, 0.96, 0.12, 0.1, timber);
  put(at, up - 0.1, 0, 0.92, 0.1, 0.16, "#d9c39c");
  // A wooden grille, or a pair of shutters thrown back.
  if (seed % 3 === 0) for (const e of [-1, 1]) put(at + e * 0.52, up, 0.01, 0.34, 0.86, 0.05, mixed(wood, 0.95 + 0.1 * e));
  else {
    for (let k = 0; k < 4; k++) put(at - 0.24 + k * 0.16, up, 0.02, 0.035, 0.86, 0.03, timber);
    for (let k = 0; k < 3; k++) put(at, up + 0.2 + k * 0.23, 0.03, 0.66, 0.03, 0.02, timber);
  }
}
/** Where the plaster has come away and the bricks show. */
function bareBricks(put: Put, at: number, up: number, seed: number) {
  for (let row = 0; row < 5; row++)
    for (let k = 0; k < 4; k++) {
      if (hash(seed + row * 5 + k * 3) < 0.28) continue;
      put(
        at - 0.6 + k * 0.36 + (row % 2) * 0.18,
        up + row * 0.15,
        0,
        0.33,
        0.12,
        0.018,
        mixed("#8f6a45", 0.86 + 0.3 * hash(seed + row + k * 7)),
      );
    }
}
function jar(b: Builder, x: number, y: number, z: number, h: number, hex: string) {
  b.frustum([x, y, z], [0, 1, 0], h * 0.2, h * 0.36, h * 0.42, 9, hex);
  b.frustum([x, y + h * 0.42, z], [0, 1, 0], h * 0.36, h * 0.15, h * 0.42, 9, hex, false);
  b.frustum([x, y + h * 0.84, z], [0, 1, 0], h * 0.15, h * 0.2, h * 0.16, 9, mixed(hex, 0.8));
}
/** A strip of striped cloth on two poles over a door or a stall. */
function awning(b: Builder, x: number, y: number, z: number, out: P3, wide: number, seed: number) {
  const along: P3 = [-out[2], 0, out[0]],
    deep = 1.9,
    at = (u: number, v: number, up: number): P3 => [x + along[0] * u + out[0] * v, y + up, z + along[2] * u + out[2] * v],
    n = Math.round(wide / 0.32);
  for (let k = 0; k < n; k++) {
    const u0 = -wide / 2 + (k / n) * wide,
      u1 = -wide / 2 + ((k + 1) / n) * wide,
      hex = tint(k % 2 ? cloths[seed % 4] : cloths[4]);
    for (const from of [-9, 9])
      for (const [v0, h0, v1, h1] of [
        [0, 2.72, deep * 0.5, 2.4],
        [deep * 0.5, 2.4, deep, 2.28],
        [deep, 2.28, deep + 0.03, 2.02],
      ])
        b.face([at(u0, v0, h0), at(u1, v0, h0), at(u1, v1, h1), at(u0, v1, h1)], hex, at((u0 + u1) / 2, (v0 + v1) / 2, h0 + from));
  }
  for (const e of [-1, 1]) b.frustum(at((e * (wide - 0.1)) / 2, deep, 0), [0, 1, 0], 0.045, 0.035, 2.3, 6, timber);
}

/** A house: thick leaning walls, a parapet round a roof with things left on it, roof poles showing, doors, grilles and bare brick. */
function house(b: Builder, x: number, y: number, z: number, w: number, d: number, h: number, seed: number, upper = false) {
  const wall = seed % 7 === 3 ? lime : mud[seed % mud.length],
    top = h - 0.42,
    rail = mixed(wall, 1.05);
  battered(b, x, y, z, w, d, top, wall);
  b.patch(
    [
      [x - w / 2 + 0.1, z - d / 2 + 0.1],
      [x + w / 2 - 0.1, z - d / 2 + 0.1],
      [x + w / 2 - 0.1, z + d / 2 - 0.1],
      [x - w / 2 + 0.1, z + d / 2 - 0.1],
    ],
    y + top,
    mixed(wall, 0.86),
  );
  // The roof is sunk behind its parapet, which is worn uneven and stands up at the corners.
  for (const e of [-1, 1])
    for (const [along, turned] of [
      [w, false],
      [d, true],
    ] as const) {
      const n = Math.max(3, Math.round(along / 1.5));
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n - 0.5) * (along - 0.24),
          high = i === 0 || i === n - 1 ? 0.42 : 0.27 + 0.11 * hash(seed + i * 3 + e),
          size = (along - 0.24) / n + 0.01;
        if (turned) b.box(x + e * (w / 2 - 0.27), y + top, z + u, 0.32, high, size, rail);
        else b.box(x + u, y + top, z + e * (d / 2 - 0.27), size, high, 0.32, rail);
      }
    }
  const faces: [number, P3][] = [
    [d, [1, 0, 0]],
    [d, [-1, 0, 0]],
    [w, [0, 0, 1]],
    [w, [0, 0, -1]],
  ];
  faces.forEach(([along, n], k) => {
    const reach = n[0] ? w / 2 : d / 2,
      put: Put = (at, up, out, wide, high, deep, hex) => {
        // Set back with the lean of the wall.
        const o = reach - (0.11 * (up + high / 2)) / top + out + deep / 2;
        b.box(x + n[0] * o + (n[0] ? 0 : at), y + up, z + n[2] * o + (n[0] ? at : 0), n[0] ? deep : wide, high, n[0] ? wide : deep, hex);
      },
      count = Math.max(1, Math.floor(along / 3)),
      way = Math.floor(hash(seed + k) * count);
    for (let i = 0; i < count; i++) {
      const at = ((i + 0.5) / count - 0.5) * along,
        own = seed * 7 + k * 5 + i * 3;
      if (i === way && (k < 3 || !upper)) {
        door(put, at, own);
        if (!upper && own % 3 !== 2) awning(b, x + n[0] * reach + (n[0] ? 0 : at), y, z + n[2] * reach + (n[0] ? at : 0), n, 2.6, own);
        if (!upper)
          for (let q = 0; q < 1 + (own % 3); q++) {
            const u = at + 1.05 + q * 0.42,
              o = reach + 0.3;
            jar(
              b,
              x + n[0] * o + (n[0] ? 0 : u),
              y,
              z + n[2] * o + (n[0] ? u : 0),
              0.5 + 0.35 * hash(own + q),
              q % 2 ? "#9c5f3c" : "#b07a50",
            );
          }
      } else if (hash(own) > 0.22) window(put, at, upper ? 0.9 : 1.3, own);
      else bareBricks(put, at, 0.5 + hash(own + 1), own);
    }
    if (hash(seed + k * 9) > 0.5) bareBricks(put, along * (0.32 - 0.6 * hash(seed + k)), 0.25, seed + k);
    // Poles that carry the roof come through the wall, each cut where it suited.
    for (let p = -along / 2 + 0.55, i = 0; p < along / 2 - 0.3; p += 0.8, i++)
      b.frustum(
        [x + n[0] * (reach - 0.12) + (n[0] ? 0 : p), y + top - 0.32, z + n[2] * (reach - 0.12) + (n[0] ? p : 0)],
        n,
        0.065,
        0.06,
        0.14 + 0.2 * hash(seed + i + k),
        6,
        timber,
      );
    // A wooden spout for the winter rain, and the streak below it.
    const spout = along * (hash(seed + k * 4) - 0.5) * 0.7;
    put(spout, top - 0.08, 0, 0.13, 0.09, 0.5, timber);
    put(spout, top * 0.45, 0, 0.16, top * 0.55 - 0.1, 0.006, mixed(wall, 0.8));
    // A carpet hung out over the parapet.
    if (hash(seed * 3 + k) > 0.68) {
      const at = along * (hash(seed + k * 6) - 0.5) * 0.5;
      put(at, top - 1.0, 0.01, 1.3, 1.42, 0.03, cloths[(seed + k) % 4]);
      for (const up of [0.12, 1.15]) put(at, top - 1.0 + up, 0.03, 1.3, 0.12, 0.02, cloths[4]);
      put(at, top - 0.45, 0.03, 0.5, 0.4, 0.02, cloths[(seed + k + 1) % 4]);
    }
  });
  const roof = y + top;
  if (!upper && seed % 3 === 0) dome(b, x + w * 0.16, roof, z - d * 0.12, Math.min(w, d) * 0.27, Math.min(w, d) * 0.22, rail);
  else if (!upper) {
    // Mats with dates drying, a stack of brushwood, jars in the shade of the wall.
    b.box(x - w * 0.22, roof + 0.01, z - d * 0.3, 1.8, 0.03, 1.2, "#b89a5c", 0.2);
    b.box(x - w * 0.22, roof + 0.03, z - d * 0.3, 1.4, 0.05, 0.8, "#6e3a20", 0.2);
    for (let k = 0; k < 9; k++)
      b.frustum(
        [x + w * 0.3 - 0.7, roof + 0.08 + 0.09 * (k % 3), z + d * 0.32 + (k / 3) * 0.22],
        [0.98, 0, 0.2],
        0.05,
        0.04,
        1.3,
        5,
        "#6b5438",
      );
  }
  for (let k = 0; k < 2; k++) jar(b, x - w * 0.36 + k * 0.5, roof, z + d * 0.34, 0.55, "#a56a45");
}
function theMosque(b: Builder) {
  const m = mosque,
    white = "#eadcc2",
    warm = "#dcc7a0";
  b.box(m.x, base, m.z, m.w, m.h - 0.5, m.d, white);
  b.box(m.x, base + m.h - 0.5, m.z, m.w, 0.5, m.d, warm);
  // Tall arched windows down each side, and the porch to the square.
  for (const e of [-1, 1])
    for (let i = -2; i <= 2; i++) {
      b.box(m.x + e * (m.w / 2 + 0.01), base + 1.2, m.z + i * 2.7, 0.03, 2.3, 0.95, shade);
      b.frustum([m.x + e * (m.w / 2), base + 3.5, m.z + i * 2.7], [e, 0, 0], 0.475, 0.475, 0.03, 12, shade);
      b.box(m.x + i * 2.5, base + 1.2, m.z + e * (m.d / 2 + 0.01), 0.95, 2.3, 0.03, shade);
      b.frustum([m.x + i * 2.5, base + 3.5, m.z + e * (m.d / 2)], [0, 0, e], 0.475, 0.475, 0.03, 12, shade);
    }
  dome(b, m.x - 1, base + m.h, m.z, 4.1, 3.5, "#d8cfb4");
  // The minaret: square foot, round shaft, a gallery to call from and a pencil top.
  const x = m.x + m.tower.dx,
    z = m.z + m.tower.dz,
    { side, h } = m.tower;
  b.box(x, base, z, side, 6.2, side, white);
  b.box(x, base + 6.2, z, side + 0.2, 0.25, side + 0.2, warm);
  b.frustum([x, base + 6.45, z], [0, 1, 0], side * 0.43, side * 0.37, h - 11.2, 14, white);
  b.frustum([x, base + h - 5.1, z], [0, 1, 0], side * 0.4, side * 0.72, 0.6, 14, warm);
  b.frustum([x, base + h - 4.5, z], [0, 1, 0], side * 0.72, side * 0.72, 0.85, 14, white);
  b.frustum([x, base + h - 4.5, z], [0, 1, 0], side * 0.3, side * 0.3, 2.6, 12, white);
  b.frustum([x, base + h - 1.9, z], [0, 1, 0], side * 0.4, 0, 3, 12, "#7d8b86");
  for (let y = 7.6; y < h - 6; y += 2.7) b.box(x + side * 0.42, base + y, z, 0.05, 0.75, 0.25, shade);
}
function dome(b: Builder, x: number, y: number, z: number, r: number, h: number, hex: string) {
  const rings = 6;
  for (let i = 0; i < rings; i++) {
    const a = (i / rings) * (Math.PI / 2),
      c = ((i + 1) / rings) * (Math.PI / 2);
    b.frustum(
      [x, y + Math.sin(a) * h, z],
      [0, 1, 0],
      Math.cos(a) * r,
      Math.max(0, Math.cos(c) * r),
      (Math.sin(c) - Math.sin(a)) * h,
      18,
      hex,
      false,
    );
  }
  b.frustum([x, y + h - 0.05, z], [0, 1, 0], 0.09, 0.02, 1.1, 6, "#8f7a45");
}
function well(b: Builder, x: number, z: number) {
  const { side, h, trough: t } = wellShape,
    r = side / 2;
  b.frustum([x, base - 0.05, z], [0, 1, 0], r, r * 0.97, h, 16, stone, false);
  b.frustum([x, base + h - 0.05, z], [0, 1, 0], r, r, 0.001, 16, "#a8946e");
  b.frustum([x, base + h - 0.03, z], [0, 1, 0], r * 0.68, r * 0.68, 0.002, 16, "#1c2a2c");
  for (let i = 0; i < 16; i += 2) {
    const a = (i / 16) * Math.PI * 2;
    b.box(x + Math.cos(a) * r * 0.985, base + 0.3, z + Math.sin(a) * r * 0.985, 0.06, 0.22, 0.42, "#ad9970", -a);
  }
  // Two posts, the roller and its rope and bucket.
  for (const e of [-1, 1]) b.box(x, base, z + e * (r - 0.12), 0.16, 2.35, 0.16, timber);
  b.frustum([x, base + 2.2, z - r + 0.1], [0, 0, 1], 0.1, 0.1, side - 0.2, 8, "#6b4a30");
  b.box(x, base + 1.05, z + 0.1, 0.03, 1.2, 0.03, "#c9b182");
  b.frustum([x, base + 0.82, z + 0.1], [0, 1, 0], 0.13, 0.17, 0.3, 8, "#6d5136");
  // The trough, full to a hand below the rim.
  const tx = x + t.dx,
    tz = z + t.dz;
  b.box(tx, base - 0.05, tz, t.w, t.h * 0.4, t.d, stone);
  for (const e of [-1, 1]) {
    b.box(tx + e * (t.w / 2 - 0.09), base - 0.05, tz, 0.18, t.h + 0.05, t.d, stone);
    b.box(tx, base - 0.05, tz + e * (t.d / 2 - 0.09), t.w, t.h + 0.05, 0.18, stone);
  }
  b.box(tx, base + t.h - 0.14, tz, t.w - 0.36, 0.02, t.d - 0.36, "#4f7078");
}
/** A date palm: a ringed trunk and a crown of drooping fronds, every leaflet of them where he may stand under it. */
function palm(b: Builder, x: number, y: number, z: number, h: number, seed: number, fine = true) {
  const lean = (hash(seed) - 0.5) * 0.16,
    way = hash(seed + 1) * 6.28,
    ax = Math.sin(way) * lean,
    az = Math.cos(way) * lean,
    ay = Math.sqrt(1 - ax * ax - az * az),
    rings = fine ? 14 : 1;
  for (let i = 0; i < rings; i++) {
    const t = (i / rings) * h - (i ? 0 : 0.2),
      long = h / rings + (i ? 0 : 0.2),
      r = 0.25 - 0.08 * (i / rings);
    b.frustum([x + ax * t, y + ay * t, z + az * t], [ax, ay, az], r, fine ? r * 1.14 : 0.16, long, 7, i % 2 ? "#735639" : "#806244", false);
  }
  const cx = x + ax * h,
    cy = y + ay * h,
    cz = z + az * h;
  b.blob(cx, cy, cz, 0.8, 0.8, 0.8, "#6b5a34", seed);
  if (fine)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + seed;
      b.blob(cx + Math.cos(a) * 0.5, cy - 0.5, cz + Math.sin(a) * 0.5, 0.42, 0.8, 0.42, "#8a4f22", i);
    }
  const fronds = fine ? 19 : 11;
  for (let i = 0; i < fronds; i++) {
    const a = i * 2.39996 + seed,
      up = 1.05 - 1.25 * (i / fronds),
      long = 2.6 + hash(seed + i) * 0.8,
      green = tint(i % 3 ? "#66743a" : "#7d8542", 0.85 + 0.3 * hash(seed + i * 3)),
      c = Math.cos(a),
      s = Math.sin(a);
    // Out and up, then over: the rib at `t` along it, and a point so far to its side and below.
    const at = (t: number, side: number, drop = 0): P3 => {
      const r = long * (t - 0.12 * t * t);
      return [cx + c * r - s * side, cy + 0.15 + up * 1.5 * t - (1.5 + 0.5 * up) * t * t - drop, cz + s * r + c * side];
    };
    const both = (points: P3[]) => {
      for (const from of [-9, 9]) b.face(points, green, [points[0][0], points[0][1] + from, points[0][2]]);
    };
    if (!fine) {
      both([at(0.02, -0.08), at(0.02, 0.08), at(0.55, 0.36), at(0.55, -0.36)]);
      both([at(0.55, -0.36), at(0.55, 0.36), at(1, 0)]);
      continue;
    }
    for (let k = 0; k < 4; k++) both([at(k / 4, -0.025), at(k / 4, 0.025), at((k + 1) / 4, 0.018), at((k + 1) / 4, -0.018)]);
    for (let k = 1; k < 11; k++) {
      const t = k / 11,
        out = 0.62 * Math.sin(Math.PI * (0.16 + 0.78 * t));
      for (const e of [-1, 1]) both([at(t - 0.035, 0), at(t + 0.035, 0), at(Math.min(1.05, t + 0.14), e * out, 0.1 + 0.22 * out)]);
    }
  }
}

/** A field wall of mud and stones, worn down unevenly, with thorn laid along the top. */
function fieldWall(b: Builder, w: (typeof walls)[number]) {
  const long = Math.max(w.w, w.d),
    turned = w.d > w.w,
    n = Math.round(long / 0.85);
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n - 0.5) * long,
      own = w.x * 3 + w.z + i,
      high = w.h - 0.05 - 0.16 * hash(own) ** 2,
      x = w.x + (turned ? 0 : u),
      z = w.z + (turned ? u : 0),
      size = long / n + 0.01,
      hex = mixed("#b89062", 0.9 + 0.16 * hash(own + 5));
    b.box(x, base - 0.05, z, turned ? w.w : size, high * 0.4, turned ? size : w.d, mixed(hex, 0.8));
    b.box(x, base - 0.05 + high * 0.4, z, turned ? w.w * 0.88 : size, high * 0.6, turned ? size : w.d * 0.88, hex);
    b.box(x, base - 0.05 + high, z, turned ? w.w * 0.7 : size * 0.94, 0.07, turned ? size * 0.94 : w.d * 0.7, mixed(hex, 1.1));
    // Stones that show in the mud.
    for (const e of [-1, 1])
      for (let k = 0; k < 2; k++) {
        const v = u + (hash(own + k * 3 + e) - 0.5) * 0.5,
          up = base + 0.06 + 0.26 * hash(own * 2 + k + e),
          o = (e * (turned ? w.w : w.d)) / 2;
        b.box(w.x + (turned ? o : v), up, w.z + (turned ? v : o), turned ? 0.05 : 0.26, 0.15, turned ? 0.26 : 0.05, "#a99a7c");
      }
  }
}
/** A two-wheeled handcart left where it stood, with sacks on it. */
function cart(b: Builder, x: number, z: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    at = (u: number, up: number, v: number): P3 => [x + u * c + v * s, base + up, z - u * s + v * c];
  const bed = at(0, 0.62, 0);
  b.box(bed[0], bed[1], bed[2], 2, 0.09, 1.05, "#6d5136", yaw);
  for (const e of [-1, 1]) {
    const rail = at(0, 0.71, e * 0.5),
      shaft = at(1, 0.64, e * 0.35),
      hub = at(-0.1, 0.55, e * 0.62);
    b.box(rail[0], rail[1], rail[2], 2, 0.26, 0.05, "#5b432c", yaw);
    b.frustum(shaft, [c * 0.95, -0.3, -s * 0.95], 0.04, 0.03, 1.5, 5, timber);
    b.frustum(hub, [s * e, 0, c * e], 0.55, 0.55, 0.07, 14, "#4c3a28");
    b.frustum(hub, [s * e, 0, c * e], 0.42, 0.42, 0.075, 14, "#7a6040");
    b.frustum(hub, [s * e, 0, c * e], 0.1, 0.08, 0.16, 8, "#3a2d20");
  }
  for (let k = 0; k < 4; k++) {
    const p = at(-0.6 + 0.42 * k, 0.86, (k % 2 ? 1 : -1) * 0.2);
    b.blob(p[0], p[1], p[2], 0.62, 0.36, 0.5, k % 2 ? "#b8a276" : "#a89166", k);
  }
}

/** The whole town, a few houses a step. */
export function* beershebaTown(models: BeyondModels = noBeyondModels): Generator<string, { near: CampMesh; far: CampMesh }> {
  const near = new Builder(),
    far = new Builder();
  for (const [i, h] of houses.entries()) {
    house(near, h.x, base - 0.05, h.z, h.w, h.d, h.h, i * 5 + 1);
    if (h.upper) house(near, h.x + h.upper.dx, base + h.h - 0.05, h.z + h.upper.dz, h.upper.w, h.upper.d, h.upper.h, i * 5 + 3, true);
    if (i % 3 === 2) yield "town";
  }
  theMosque(near);
  for (const w of walls) fieldWall(near, w);
  for (const w of beersheba.wells) well(near, w.x, w.z);
  for (const [i, [x, z, h]] of (
    [
      [-57, -47, 7.5],
      [-60, -44, 6.2],
      [-73, 9, 8],
      [-71, 13, 6.5],
      [-56, 51, 7.2],
      [-78, -42, 6.8],
      [-80, 57, 7.6],
    ] as const
  ).entries())
    palm(near, x, base, z, h, i * 3.1 + 1);
  for (const [x, z, yaw] of [
    [-78, -46, 0.4],
    [-79, 34, 2.2],
    [-94, 10, 1.3],
    [-96, -50, 2.9],
  ])
    cart(near, x, z, yaw);
  // The rest of the town, too far off to walk to: parapets, dark windows and a dome here and there.
  yield "town";
  for (let i = 0; i < 120; i++) {
    if (i % 40 === 39) yield "town";
    const x = -134 - hash(i * 3.3) * 190,
      z = (hash(i * 7.1) * 2 - 1) * (90 + hash(i) * 90),
      w = 7 + hash(i * 2.1) * 7,
      d = 7 + hash(i * 4.7) * 7;
    const y = base + plainRise(x, z) - 0.6,
      h = 3.8 + hash(i * 9.1) * 1.4,
      wall = i % 11 === 4 ? lime : mud[i % mud.length];
    if (models("far_desert")) {
      const name = i % 4 === 0 ? "mud_1" : i % 5 === 1 ? "mud_dome" : i % 3 ? "mud_0" : "mud_2";
      layBeyond(far.mesh, models, { file: "far_desert", name, x, y, z, size: [w / 10, h / 4.4, d / 10], paint: { ...mudPaint, wall } });
      continue;
    }
    battered(far, x, y, z, w, d, h, wall);
    far.box(x, y + h, z, w - 0.2, 0.04, d - 0.2, mixed(wall, 0.82));
    for (const e of [-1, 1]) {
      far.box(x + e * (w / 2 - 0.26), y + h, z, 0.3, 0.34, d - 0.22, wall);
      far.box(x, y + h, z + e * (d / 2 - 0.26), w - 0.22, 0.34, 0.3, wall);
    }
    const n = Math.floor(d / 2.6),
      way = i % n;
    for (let k = 0; k < n; k++) {
      const at = z + ((k + 0.5) / n - 0.5) * d;
      if (k === way) far.box(x + w / 2, y + 0.5, at, 0.08, 2.05, 1, shade);
      else far.box(x + w / 2 - 0.02, y + 1.9, at, 0.08, 0.85, 0.66, shade);
    }
    for (let p = -d / 2 + 0.6; p < d / 2 - 0.4; p += 1.1) far.box(x + w / 2 + 0.02, y + h - 0.45, z + p, 0.2, 0.12, 0.12, timber);
    if (i % 4 === 0) {
      battered(far, x, y + h, z, w * 0.5, d * 0.5, 2.6, mud[(i + 2) % mud.length]);
      far.box(x + w * 0.25, y + h + 0.9, z, 0.06, 0.9, 0.7, shade);
    } else if (i % 5 === 1) dome(far, x, y + h, z, Math.min(w, d) * 0.3, Math.min(w, d) * 0.26, wall);
  }
  yield "town";
  for (let i = 0; i < 70; i++) {
    const x = -132 - hash(i * 5.9) * 130,
      z = (hash(i * 8.3) * 2 - 1) * 190;
    palm(far, x, base + plainRise(x, z), z, 6 + hash(i) * 3.5, i * 1.7, false);
  }
  // The station on the line to the north, with its water tower.
  const sx = -150,
    sz = -230,
    sy = base + plainRise(sx, sz) - 0.4;
  if (models("far_desert")) {
    const paint = { ...mudPaint, wall: "#cbb58c", roof: "#a5563a", metal: "#54504a" };
    layBeyond(far.mesh, models, { file: "far_desert", name: "station", x: sx, y: sy, z: sz, paint });
    layBeyond(far.mesh, models, { file: "far_desert", name: "tower", x: sx + 22, y: sy, z: sz + 20, paint });
    return { near: near.mesh, far: far.mesh };
  }
  far.box(sx, sy, sz, 12, 7, 26, "#cbb58c");
  far.prism(sx, sy + 7, sz, 27, 13, 3, "#a5563a", Math.PI / 2);
  far.frustum([sx + 22, sy, sz + 20], [0, 1, 0], 3, 3, 7, 12, "#cbb58c");
  far.frustum([sx + 22, sy + 7, sz + 20], [0, 1, 0], 3.6, 3.6, 3, 12, "#54504a");
  return { near: near.mesh, far: far.mesh };
}
