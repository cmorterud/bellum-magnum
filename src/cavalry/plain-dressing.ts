// What stands on the plain the charge crosses, and never moves: the guns'
// limbers, tents and camels behind the start, a telegraph line and thorn trees
// going by on either hand, rocks, and what earlier fighting left. All of it
// stands clear of the riders' ground, so nothing here has to stop anyone.
import type { MapDefinition } from "../map";
import { Builder, type CampMesh } from "../painted-builder";
import { gunPlaces } from "./battery";
import { plainHeight } from "./horse";
import type { ChargeSetting } from "./setting";

type P3 = [number, number, number];
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** How far to either side of the middle the riders may come, with room to spare. */
const clear = 74;

/** A stone, in one colour: hard edges and no two alike. */
export function rock(b: Builder, x: number, y: number, z: number, w: number, h: number, hex: string, seed: number) {
  const at = (i: number, j: number): P3 => {
    const a = ((j % 7) / 7) * Math.PI * 2 + seed,
      out = [1, 0.86, 0.5, 0][i] * (0.78 + 0.44 * hash(seed * 7 + i * 13 + (j % 7) * 3)),
      up = [-0.15, 0.42, 0.86, 1][i];
    return [x + Math.cos(a) * out * w * 0.5, y + up * h, z + Math.sin(a) * out * w * (0.36 + 0.14 * hash(seed))];
  };
  const middle: P3 = [x, y + h * 0.3, z];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 7; j++) {
      const ring = linear(hex, 0.86 + 0.07 * i + 0.05 * hash(seed + i * 5 + j));
      b.face(i === 2 ? [at(2, j), at(2, j + 1), at(3, 0)] : [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], ring, middle);
    }
}
const linear = (hex: string, k = 1) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * k) as P3;

/** A flat-topped thorn tree: a few crooked limbs and a thin, wide roof of leaf. */
function thornTree(b: Builder, x: number, y: number, z: number, h: number, seed: number) {
  const bark = "#5d4a36",
    fork = h * 0.42,
    lean = (hash(seed) - 0.5) * 0.3;
  b.frustum([x, y - 0.3, z], [lean, Math.sqrt(1 - lean * lean), 0], 0.2, 0.13, fork + 0.3, 6, bark, false);
  const fx = x + lean * fork;
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + seed,
      out = h * (0.3 + 0.2 * hash(seed + i)),
      up = h * (0.45 + 0.12 * hash(seed + i * 3)),
      l = Math.hypot(out, up),
      tx = fx + Math.cos(a) * out,
      tz = z + Math.sin(a) * out,
      ty = y + fork + up;
    b.frustum([fx, y + fork - 0.05, z], [(Math.cos(a) * out) / l, up / l, (Math.sin(a) * out) / l], 0.1, 0.03, l, 4, bark, false);
    // Leaf in tufts, thin enough for sky between them.
    for (let k = 0; k < 16; k++) {
      const q = k * 2.4 + i,
        r = h * 0.3 * Math.sqrt((k + 0.5) / 16),
        cx = tx + Math.cos(q) * r,
        cz = tz + Math.sin(q) * r,
        cy = ty + 0.25 * hash(k * 3 + i) - r * 0.12,
        s = h * (0.07 + 0.05 * hash(k + seed));
      const leaf = linear(["#6f6d3c", "#7d7a45", "#5f6135", "#878250"][(k + i) % 4]);
      for (const turn of [0, 1.05, 2.1]) {
        const w = Math.cos(turn + q) * s * 1.7,
          d = Math.sin(turn + q) * s * 1.7;
        for (const from of [-9, 9])
          b.face(
            [
              [cx - w, cy - s * 0.25, cz - d],
              [cx + d * 0.6, cy + s * 0.35, cz - w * 0.6],
              [cx + w, cy - s * 0.1, cz + d],
              [cx - d * 0.6, cy + s * 0.2, cz + w * 0.6],
            ],
            leaf,
            [cx, cy + from, cz],
          );
      }
    }
  }
}
function wheel(b: Builder, x: number, y: number, z: number, r: number, axis: P3, hex = "#4f3e2c") {
  const side: P3 = Math.abs(axis[0]) > 0.5 ? [0, 0, 1] : [1, 0, 0];
  const at = (a: number, k: number): P3 => [x + side[0] * Math.cos(a) * k, y + Math.sin(a) * k, z + side[2] * Math.cos(a) * k];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2,
      c = ((i + 1) / 12) * Math.PI * 2,
      p = at(a, r),
      q = at(c, r),
      l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    b.frustum(p, [(q[0] - p[0]) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l], 0.045, 0.045, l, 4, hex, false);
    if (i % 2 === 0) b.frustum([x, y, z], [side[0] * Math.cos(a), Math.sin(a), side[2] * Math.cos(a)], 0.03, 0.025, r, 4, hex, false);
  }
  b.frustum([x - axis[0] * 0.13, y, z - axis[2] * 0.13], axis, 0.1, 0.1, 0.26, 8, "#3a3128");
}
/** An ammunition limber: a chest on two wheels, its lid thrown up, its pole to the east. */
function limber(b: Builder, x: number, y: number, z: number) {
  for (const s of [-1, 1]) wheel(b, x, y + 0.7, z + s * 0.78, 0.7, [0, 0, 1], "#57482f");
  b.box(x, y + 0.72, z, 0.95, 0.72, 1.24, "#51523a");
  b.box(x + 0.42, y + 1.42, z, 0.06, 0.62, 1.24, "#5a5b41", 0, 0);
  // Brass in the open chest.
  for (let k = 0; k < 10; k++)
    b.frustum([x - 0.49, y + 0.88 + 0.26 * (k % 2), z - 0.5 + (k >> 1) * 0.25], [-1, 0, 0], 0.05, 0.05, 0.05, 7, "#a9853f");
  b.frustum([x + 0.3, y + 0.62, z], [1, 0, 0], 0.05, 0.04, 6.4, 6, "#5c4a33");
}
/** By each gun: shell baskets, a few rounds stood ready and the cases thrown clear. */
function gunLitter(b: Builder, x: number, z: number, map: MapDefinition, seed: number) {
  const y = (px: number, pz: number) => plainHeight(px, pz, map);
  for (let k = 0; k < 3; k++) {
    const px = x + 2.5 + k * 0.62,
      pz = z + 1.75 + 0.12 * hash(seed + k);
    b.box(px, y(px, pz), pz, 0.5, 0.34, 0.8, k % 2 ? "#7a6038" : "#6a5432", 0.1 * k);
  }
  for (let k = 0; k < 7; k++) {
    const px = x + 1.9 + 0.16 * k,
      pz = z + 1.2;
    b.frustum([px, y(px, pz), pz], [0, 1, 0], 0.045, 0.045, 0.3, 7, "#a9853f");
    b.frustum([px, y(px, pz) + 0.3, pz], [0, 1, 0], 0.044, 0.008, 0.2, 7, "#4b4a45");
  }
  for (let k = 0; k < 14; k++) {
    const px = x + 1.6 + 2.4 * hash(seed + k * 3),
      pz = z - 1.2 - 1.7 * hash(seed + k * 7),
      a = hash(k + seed) * 6.28;
    b.frustum([px, y(px, pz) + 0.05, pz], [Math.cos(a), 0, Math.sin(a)], 0.045, 0.045, 0.3, 6, "#b08d45");
  }
}
function tent(b: Builder, x: number, y: number, z: number, seed: number) {
  const cloth = ["#cfc3a2", "#c4b793", "#d6cbad"][seed % 3];
  b.frustum([x, y, z], [0, 1, 0], 2.05, 2.0, 0.55, 14, cloth, false);
  b.frustum([x, y + 0.55, z], [0, 1, 0], 2.0, 0.1, 2.35, 14, cloth, false);
  b.frustum([x, y + 2.85, z], [0, 1, 0], 0.05, 0.03, 0.4, 5, "#5b4a35");
  // The door laces back, dark within, on the side toward the guns.
  b.face(
    [
      [x - 2.06, y, z - 0.42],
      [x - 2.06, y, z + 0.42],
      [x - 1.0, y + 1.75, z],
    ],
    linear("#3b3226"),
    [x, y + 0.5, z],
  );
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.3,
      from: P3 = [x + Math.cos(a) * 2, y + 0.6, z + Math.sin(a) * 2],
      l = Math.hypot(1.1, 0.6);
    b.frustum(from, [(Math.cos(a) * 1.1) / l, -0.6 / l, (Math.sin(a) * 1.1) / l], 0.012, 0.012, l, 3, "#a8977a", false);
  }
}
/** A baggage camel, standing or kneeling, loaded with boxes and water tanks. Faces the way `yaw` says. */
function camel(b: Builder, x: number, y: number, z: number, yaw: number, kneels: boolean, seed: number) {
  const hide = ["#a98457", "#b8946a", "#9a774d"][seed % 3],
    fx = Math.sin(yaw),
    fz = -Math.cos(yaw),
    at = (ahead: number, up: number, side = 0): P3 => [x + fx * ahead - fz * side, y + up, z + fz * ahead + fx * side],
    bone = (a: P3, c: P3, r0: number, r1: number, sides = 8) => {
      const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        l = Math.hypot(d[0], d[1], d[2]);
      b.frustum(a, [d[0] / l, d[1] / l, d[2] / l], r0, r1, l, sides, hide);
    };
  const low = kneels ? 0.52 : 1.42;
  // Barrel in four rings, the hump over it.
  bone(at(-0.95, low + 0.02), at(-0.45, low), 0.2, 0.4, 10);
  bone(at(-0.45, low), at(0.35, low), 0.4, 0.42, 10);
  bone(at(0.35, low), at(0.85, low + 0.1), 0.42, 0.25, 10);
  bone(at(-0.1, low + 0.3), at(-0.05, low + 0.78), 0.4, 0.08, 9);
  bone(at(0.75, low + 0.05), at(1.25, low + 0.12), 0.2, 0.15);
  bone(at(1.25, low + 0.12), at(1.55, low + 0.82), 0.15, 0.1);
  bone(at(1.5, low + 0.84), at(1.98, low + 0.72), 0.12, 0.07);
  bone(at(-0.95, low + 0.1), at(-1.1, low - 0.45), 0.035, 0.03, 4);
  for (const [ahead, side] of [
    [-0.65, 0.2],
    [-0.65, -0.2],
    [0.6, 0.2],
    [0.6, -0.2],
  ])
    if (kneels) bone(at(ahead, 0.14, side), at(ahead + 0.55, 0.1, side * 1.3), 0.12, 0.08, 6);
    else {
      bone(at(ahead, low - 0.1, side), at(ahead + 0.05, 0.7, side), 0.14, 0.075, 6);
      bone(at(ahead + 0.05, 0.7, side), at(ahead, 0, side), 0.075, 0.07, 6);
    }
  for (const side of [-1, 1]) {
    const c = at(-0.05, low - 0.12, side * 0.62);
    if (seed % 2) b.box(c[0], c[1] - 0.1, c[2], 0.4, 0.55, 0.85, "#6d5a3a", Math.PI - yaw);
    else {
      const d = at(-0.45, low + 0.05, side * 0.62);
      b.frustum(d, [fx, 0, fz], 0.27, 0.27, 0.85, 9, "#6b6c62");
    }
  }
  const pad = at(-0.05, low + 0.34);
  b.box(pad[0], pad[1], pad[2], 0.9, 0.09, 0.95, "#7b3b2c", Math.PI - yaw);
}
/** What is left of a supply wagon: one wheel off, a side burnt out. */
function wreck(b: Builder, x: number, y: number, z: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
  const bed = at(0, 0);
  b.box(bed[0], y + 0.55, bed[1], 3.2, 0.12, 1.4, "#4a3a29", yaw, 0.2);
  for (let k = 0; k < 6; k++) {
    const p = at(-1.4 + k * 0.56, 0.72);
    b.box(p[0], y + 0.35, p[1], 0.1, 0.75 - 0.35 * hash(k), 0.06, "#33291f", yaw, 0.2);
  }
  for (const [dx, dz] of [
    [-1.1, -0.85],
    [1.1, -0.85],
    [1.2, 0.95],
  ]) {
    const p = at(dx, dz);
    wheel(b, p[0], y + 0.6, p[1], 0.6, [s, 0, c].map((v) => (Math.abs(v) > 0.5 ? Math.sign(v) : 0)) as P3);
  }
  for (let k = 0; k < 5; k++) {
    const p = at(-2.2 + 1.1 * k, 1.8 + hash(k + x) * 1.4);
    b.box(p[0], y - 0.04, p[1], 0.6, 0.35, 0.45, k % 2 ? "#6b5636" : "#574529", k);
  }
}

/** The whole of it as painted meshes, one for the start and one for each stretch of the way. */
export function* plainDressing(map: MapDefinition, s: ChargeSetting): Generator<string, CampMesh[]> {
  const y = (x: number, z: number) => plainHeight(x, z, map),
    camp = new Builder(),
    way = [new Builder(), new Builder(), new Builder()],
    from = map.width / 2 + 14,
    stretch = (x: number) => way[Math.max(0, Math.min(2, Math.floor(((x - from) / (s.start + 40 - from)) * 3)))];
  gunPlaces(s).forEach((g, i) => {
    gunLitter(camp, g.x, g.z, map, i);
    if (i % 4 < 2) limber(camp, g.x + 11.5, y(g.x + 11.5, g.z), g.z);
  });
  const rear = s.start + 46;
  for (let i = 0; i < 12; i++) {
    const x = rear + 38 + (i % 3) * 7.5 + hash(i),
      z = (i % 2 ? 1 : -1) * (17 + (i >> 1) * 8.5);
    tent(camp, x, y(x, z), z, i);
  }
  for (let i = 0; i < 12; i++) {
    const x = rear + 24 + 4.5 * hash(i * 3.1),
      z = (i % 2 ? 1 : -1) * (12 + (i >> 1) * 6.4 + hash(i));
    camel(camp, x, y(x, z), z, -1.2 + 2.6 * hash(i * 9.7), i % 3 !== 0, i);
  }
  yield "the camp";
  // A telegraph line from the ridge down to the town: it tells the eye how fast he goes.
  const line = -(clear + 14),
    poles = Array.from({ length: 24 }, (_, i) => s.start + 30 - i * 36).filter((x) => x > from);
  poles.forEach((x, i) => {
    const b = stretch(x),
      foot = y(x, line),
      top = foot + 6.6;
    b.frustum([x, foot - 0.4, line], [0, 1, 0], 0.12, 0.08, 7, 6, "#5a4732");
    b.box(x, top - 0.75, line, 0.09, 0.09, 1.5, "#4c3b29");
    for (const e of [-0.62, 0.62]) b.frustum([x, top - 0.66, line + e], [0, 1, 0], 0.045, 0.03, 0.14, 6, "#d9d3c0");
    const next = poles[i + 1];
    if (next === undefined || i % 9 === 6) return;
    const far = y(next, line) + 6.6;
    for (const e of [-0.62, 0.62])
      for (let k = 0; k < 6; k++) {
        const on = (t: number): P3 => [x + (next - x) * t, top - 0.52 + (far - top) * t - 2.6 * t * (1 - t), line + e],
          p = on(k / 6),
          q = on((k + 1) / 6),
          l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        b.frustum(p, [(q[0] - p[0]) / l, (q[1] - p[1]) / l, 0], 0.014, 0.014, l, 3, "#3a3026", false);
      }
  });
  const place = (i: number, reach: number) => {
    const x = from + hash(i * 3.7) * (s.start - 20 - from),
      z = (hash(i * 8.9) < 0.5 ? -1 : 1) * (clear + 4 + reach * hash(i * 5.1) ** 1.6);
    return { x, z, b: stretch(x) };
  };
  for (let i = 0; i < 58; i++) {
    if (i % 20 === 19) yield "thorn trees";
    const { x, z, b } = place(i, 230);
    if (Math.abs(z - line) > 5) thornTree(b, x, y(x, z), z, 3.2 + 2.8 * hash(i), i);
  }
  yield "rocks";
  for (let i = 0; i < 90; i++) {
    const { x, z, b } = place(i + 200, 260),
      n = 2 + (i % 4);
    for (let k = 0; k < n; k++) {
      const px = x + 3.4 * (hash(i + k * 7) - 0.5) * k,
        pz = z + 3.4 * (hash(i * 3 + k) - 0.5) * k,
        w = (0.8 + 2.4 * hash(i * 11 + k) ** 2) * (k ? 0.7 : 1.2);
      if (Math.abs(pz) > clear) rock(b, px, y(px, pz), pz, w, w * (0.45 + 0.3 * hash(k + i)), i % 3 ? "#7a6748" : "#6d583e", i * 5 + k);
    }
  }
  for (const [x, z, yaw] of [
    [742, 79, 0.4],
    [520, -80, 2.4],
    [436, 84, 1.2],
    [268, -79, 0.2],
    [205, 81, 2],
  ])
    wreck(stretch(x), x, y(x, z), z, yaw);
  return [camp.mesh, ...way.map((b) => b.mesh)];
}
