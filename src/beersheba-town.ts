// The look of Beersheba (src/beersheba-map.ts): mud-brick houses with flat
// roofs, the mosque and its minaret, stone wells with their troughs, and past
// the edge of the field the rest of the town, its palms and the railway station.
// One painted mesh. What stands in the field is solid there and is drawn inside
// its own box, so what a player sees is what stops a round.
import { houses, mosque, plainRise, walls, wellShape } from "./beersheba-map";
import { beersheba } from "./cavalry/setting";
import { Builder, type CampMesh } from "./training-camp";

const base = 1.25;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const mud = ["#c49a68", "#b98f60", "#cda673", "#b0875a", "#d0ae80"],
  lime = "#e6d6b8",
  shade = "#5a4030",
  timber = "#5b3e28",
  stone = "#c8b48e";

/** A house: thick walls, a low parapet round the roof, roof poles showing, and dark doors and windows. */
function house(b: Builder, x: number, y: number, z: number, w: number, d: number, h: number, seed: number) {
  const wall = seed % 7 === 3 ? lime : mud[seed % mud.length],
    top = h - 0.35;
  b.box(x, y, z, w, top, d, wall);
  // The roof is sunk behind its parapet.
  for (const e of [-1, 1]) {
    b.box(x + e * (w / 2 - 0.17), y + top, z, 0.34, 0.35, d, wall);
    b.box(x, y + top, z + e * (d / 2 - 0.17), w - 0.68, 0.35, 0.34, wall);
  }
  // A footing darker with damp and dirt.
  for (const e of [-1, 1]) {
    b.box(x + e * (w / 2 + 0.004), y, z, 0.01, 0.5, d, "#9c7850");
    b.box(x, y, z + e * (d / 2 + 0.004), w, 0.5, 0.01, "#9c7850");
  }
  const openings = (along: number, face: (at: number, up: number, wide: number, high: number, hex: string) => void, k: number) => {
    const n = Math.max(1, Math.floor(along / 3.4)),
      door = Math.floor(hash(seed + k) * n);
    for (let i = 0; i < n; i++) {
      const at = ((i + 0.5) / n - 0.5) * along;
      if (i === door) {
        face(at, 0, 1.05, 2.05, shade);
        face(at, 2.05, 1.35, 0.16, timber);
      } else if (hash(seed * 3 + k + i) > 0.25) {
        face(at, 1.45, 0.62, 0.8, shade);
        face(at, 1.34, 0.86, 0.11, "#d9c39c");
      }
    }
    // Poles that carry the roof come through the wall.
    for (let p = -along / 2 + 0.6; p < along / 2 - 0.3; p += 0.95) face(p, top - 0.42, 0.13, 0.13, timber);
  };
  for (const e of [-1, 1]) {
    openings(d, (at, up, wide, high, hex) => b.box(x + e * (w / 2 + 0.01), y + up, z + at, 0.03, high, wide, hex), e + 2);
    openings(w, (at, up, wide, high, hex) => b.box(x + at, y + up, z + e * (d / 2 + 0.01), wide, high, 0.03, hex), e + 5);
  }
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
/** A date palm: a leaning trunk and a crown of drooping fronds. */
function palm(b: Builder, x: number, y: number, z: number, h: number, seed: number) {
  const lean = (hash(seed) - 0.5) * 0.16,
    way = hash(seed + 1) * 6.28,
    ax = Math.sin(way) * lean,
    az = Math.cos(way) * lean,
    ay = Math.sqrt(1 - ax * ax - az * az);
  b.frustum([x, y - 0.2, z], [ax, ay, az], 0.24, 0.16, h, 7, "#7a5c3e");
  const cx = x + ax * h,
    cy = y + ay * h,
    cz = z + az * h;
  b.blob(cx, cy, cz, 0.9, 0.8, 0.9, "#6b7038", seed);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + seed,
      up = i % 2 ? 0.45 : 0.05,
      long = 2.5 + hash(seed + i) * 0.7,
      green = i % 3 ? "#66743a" : "#7d8542";
    // Each frond is two leaves of a roof: out, then down.
    const at = (r: number, dy: number, side: number): [number, number, number] => [
      cx + Math.cos(a) * r - Math.sin(a) * side,
      cy + dy,
      cz + Math.sin(a) * r + Math.cos(a) * side,
    ];
    // Seen from above and from under it.
    for (const c of [
      [cx, cy - 4, cz],
      [cx, cy + 9, cz],
    ] as [number, number, number][]) {
      b.face(
        [at(0.1, 0.1, -0.08), at(0.1, 0.1, 0.08), at(long * 0.55, up + 0.15, 0.36), at(long * 0.55, up + 0.15, -0.36)],
        tint(green),
        c,
      );
      b.face([at(long * 0.55, up + 0.15, -0.36), at(long * 0.55, up + 0.15, 0.36), at(long, up - 1.05, 0)], tint(green), c);
    }
  }
}
const tint = (hex: string) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];

export function beershebaTown(): { near: CampMesh; far: CampMesh } {
  const near = new Builder(),
    far = new Builder();
  houses.forEach((h, i) => {
    house(near, h.x, base - 0.05, h.z, h.w, h.d, h.h, i * 5 + 1);
    if (h.upper) house(near, h.x + h.upper.dx, base + h.h - 0.05, h.z + h.upper.dz, h.upper.w, h.upper.d, h.upper.h, i * 5 + 3);
  });
  theMosque(near);
  for (const w of walls) {
    near.box(w.x, base - 0.05, w.z, w.w, w.h - 0.08, w.d, "#b89062");
    near.box(w.x, base + w.h - 0.13, w.z, w.w, 0.08, w.d, "#c9a677");
  }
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
  // The rest of the town, too far off to walk to.
  for (let i = 0; i < 120; i++) {
    const x = -134 - hash(i * 3.3) * 190,
      z = (hash(i * 7.1) * 2 - 1) * (90 + hash(i) * 90),
      w = 7 + hash(i * 2.1) * 7,
      d = 7 + hash(i * 4.7) * 7;
    const y = base + plainRise(x, z) - 0.6,
      h = 3.8 + hash(i * 9.1) * 1.4;
    far.box(x, y, z, w, h, d, mud[i % mud.length]);
    far.box(x + w / 2, y + 1, z + (hash(i) - 0.5) * d * 0.5, 0.1, 2, 1, shade);
    if (i % 4 === 0) far.box(x, y + h, z, w * 0.5, 2.6, d * 0.5, mud[(i + 2) % mud.length]);
  }
  for (let i = 0; i < 46; i++) {
    const x = -132 - hash(i * 5.9) * 130,
      z = (hash(i * 8.3) * 2 - 1) * 190;
    palm(far, x, base + plainRise(x, z), z, 6 + hash(i) * 3.5, i * 1.7);
  }
  // The station on the line to the north, with its water tower.
  const sx = -150,
    sz = -230,
    sy = base + plainRise(sx, sz) - 0.4;
  far.box(sx, sy, sz, 12, 7, 26, "#cbb58c");
  far.prism(sx, sy + 7, sz, 27, 13, 3, "#a5563a", Math.PI / 2);
  far.frustum([sx + 22, sy, sz + 20], [0, 1, 0], 3, 3, 7, 12, "#cbb58c");
  far.frustum([sx + 22, sy + 7, sz + 20], [0, 1, 0], 3.6, 3.6, 3, 12, "#54504a");
  return { near: near.mesh, far: far.mesh };
}
