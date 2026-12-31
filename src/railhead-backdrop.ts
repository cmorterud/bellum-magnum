import { type BeyondModels, type BeyondPaint, layBeyond, noBeyondModels } from "./beyond-models";
import { railheadRules } from "./railhead-map";
import { Builder, type CampMesh } from "./painted-builder";

// What lies outside the Railhead goods yard (src/railhead-yard.ts): nothing
// you can reach, only what a soldier sees over the walls and the camera sees
// from above. The main line running out of both gates, a burnt-out train and
// a derailed engine, telegraph poles, Bapaume's shelled roofs and church
// tower to the east, warehouses and an engine shed to the west, shattered
// poplars, cratered fields and the smoke of the burning town.
//
// One vertex-coloured mesh, one draw, no shadows cast, nothing collides and
// no bot knows it is there. Everything stays outside the yard walls (|x|,
// |z| > yard / 2 + 1) so it never meets the fight.
type P3 = [number, number, number];
const y0 = railheadRules.ground,
  half = railheadRules.yard / 2;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
export const railheadBackdropRules = {
  // How far the backdrop ground runs: past the fog's end (map look, 150 m).
  reach: 175,
  // The closest any piece stands to the yard's centre line, on either axis.
  clear: half + 1,
  // Where the main line and the loop beside it run north and south.
  lines: [-7, 7, -19, 19] as const,
};
const { reach } = railheadBackdropRules;

const flat = (b: Builder, x0: number, z0: number, x1: number, z1: number, y: number, hex: string) =>
  b.patch(
    [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
    y0 + y,
    hex,
  );
const disc = (b: Builder, x: number, z: number, r: number, y: number, hex: string, sides = 7) =>
  b.patch(
    Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2,
        k = r * (0.8 + 0.35 * hash(x * 3 + z + i));
      return [x + Math.cos(a) * k, z + Math.sin(a) * k] as [number, number];
    }),
    y0 + y,
    hex,
  );
const outside = (x: number, z: number, margin = 0) => Math.abs(x) > half + 1 + margin || Math.abs(z) > half + 1 + margin;

/** What stands here made in Blender (art/far_railway.py, art/far_ruins.py), or false where that has not come and the shape below is wanted. */
type Stand = (
  file: "far_railway" | "far_ruins" | "far_balloons",
  name: string,
  x: number,
  z: number,
  more?: { y?: number; yaw?: number; lean?: number; size?: number; paint?: BeyondPaint },
) => boolean;
/** Brick and iron of the railway's own. */
export const railwayPaint: BeyondPaint = {
  wall: "#6b3a2b",
  roof: "#45484a",
  trim: "#8b8272",
  dark: "#1a1816",
  wood: "#352b23",
  metal: "#2a2b2a",
};
export const standing =
  (b: Builder, models: BeyondModels): Stand =>
  (file, name, x, z, { y = 0, paint, ...more } = {}) => {
    if (!models(file)) return false;
    layBeyond(b.mesh, models, {
      file,
      name,
      x,
      y: y0 + y,
      z,
      ...more,
      paint: file === "far_railway" ? { ...railwayPaint, ...paint } : paint,
    });
    return true;
  };

// The ground: cinders round the yard, then the old fields, ploughed and
// grassed in strips and pocked with shell holes, out past the haze.
function ground(b: Builder) {
  const o = half + 1;
  for (const [x0, x1, z0, z1] of [
    [-reach, reach, -reach, -o],
    [-reach, reach, o, reach],
    [-reach, -o, -o, o],
    [o, reach, -o, o],
  ] as const)
    flat(b, x0, z0, x1, z1, 0.02, "#4d4840");
  // Field strips beyond the railway land, north and south of the yard and
  // past the warehouses; the town takes the east.
  const fields = ["#5a5640", "#4f4a39", "#625c43", "#57523a", "#4a4636"];
  for (const s of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const x0 = -reach + k * 36,
        x1 = x0 + 36;
      if (x0 > 40) continue;
      const near = 58 + hash(k * 5 + s) * 14;
      flat(b, x0, s * near, Math.min(x1, 40), s * reach, 0.06, fields[(k + (s > 0 ? 2 : 0)) % fields.length]);
      // Plough furrows as darker bands across each strip.
      for (let f = near + 3; f < reach - 4; f += 6) flat(b, x0 + 1, s * f, Math.min(x1, 40) - 1, s * (f + 1.4), 0.09, "#433f31");
    }
  for (const [x0, z0, x1, z1] of [[-reach, -58, -72, 58]] as const) flat(b, x0, z0, x1, z1, 0.06, "#55513d");
  // Shell holes: dark rims round darker water or mud.
  for (let i = 0; i < 70; i++) {
    const x = (hash(i * 7.1) - 0.5) * 2 * (reach - 10),
      z = (hash(i * 3.7 + 2) - 0.5) * 2 * (reach - 10);
    if (!outside(x, z, 14) || (x > 40 && Math.abs(z) < 110) || Math.abs(Math.abs(x) - 13) < 12) continue;
    const r = 1.6 + hash(i) * 2.6;
    disc(b, x, z, r * 1.35, 0.11, "#3b362c");
    disc(b, x, z, r, 0.13, hash(i + 4) > 0.6 ? "#353c3a" : "#2c2822");
  }
  // A farm track out west and the town's road coming in from the east.
  flat(b, -reach, 36, -20, 42, 0.1, "#6a6252");
  flat(b, o, 9, reach, 14, 0.1, "#6a6252");
}

// The main line: ballast, sleepers and rails out of both yard gates, and a
// loop line beside each, all the way into the haze.
function railway(b: Builder) {
  const from = half + 1;
  for (const x of railheadBackdropRules.lines) {
    const start = Math.abs(x) > 10 ? 38 : from;
    for (const s of [-1, 1]) {
      const a = s * start,
        e = s * reach;
      flat(b, x - 1.5, a, x + 1.5, e, 0.12, "#57524a");
      // Sleepers closely near the yard, more thinly where only the eye goes.
      for (let d = start + 0.3; d < 130; d += d < 70 ? 0.8 : 1.6)
        b.box(x, y0 + 0.12, s * d, 2.3, 0.07, 0.22, hash(d + x) > 0.3 ? "#3a3027" : "#4a3d30");
      for (const r of [-1, 1]) b.box(x + r * 0.72, y0 + 0.19, (s * (start + reach)) / 2, 0.1, 0.11, reach - start, "#4a4743");
    }
  }
  // Points where each loop joins the main line beyond the sheds.
  for (const s of [-1, 1])
    for (const side of [-1, 1]) {
      const z0 = s * 30,
        z1 = s * 62,
        dx = side * 12,
        len = Math.hypot(dx, z1 - z0),
        yaw = Math.atan2(dx, z1 - z0);
      for (const r of [-1, 1]) b.box(side * 7 + dx / 2 + r * 0.72, y0 + 0.19, (z0 + z1) / 2, 0.1, 0.11, len, "#4a4743", yaw);
    }
}

// A covered van standing out on the line, as plain as the far eye needs.
function van(b: Builder, stand: Stand, x: number, z: number, salt: number, burnt = false) {
  const length = 6.5,
    body = burnt ? "#2b2622" : hash(salt) > 0.5 ? "#5c605e" : "#6a3b2b";
  if (stand("far_railway", burnt ? "van_burnt" : "van", x, z, { y: 0.1, paint: { paint: body } })) return;
  for (const e of [-1, 1])
    for (const s of [-1, 1]) b.frustum([x + s * 0.68, y0 + 0.66, z + e * 2], [s, 0, 0], 0.46, 0.46, 0.1, 8, "#252422");
  b.box(x, y0 + 0.55, z, 2.1, 0.3, length - 0.2, "#222120");
  if (burnt) {
    // Only the iron frame and charred ribs are left.
    for (let k = -length / 2 + 0.2; k <= length / 2; k += 0.8)
      for (const s of [-1, 1]) b.box(x + s * 1.2, y0 + 0.85, z + k, 0.1, 2.0 - hash(salt + k) * 1.2, 0.1, "#1d1a18");
    b.box(x, y0 + 0.85, z, 2.4, 0.12, length, "#2b2622");
    return;
  }
  b.box(x, y0 + 0.85, z, 2.5, 2.2, length, body);
  b.prism(x, y0 + 3.05, z, length + 0.1, 2.6, 0.25, "#45494a", Math.PI / 2, body);
  for (const s of [-1, 1]) b.box(x + s * 1.27, y0 + 1.0, z + 0.25, 0.04, 1.9, 1.7, "#3a2c22");
}

// A 0-6-0 goods engine off the rails, leaning into the ballast.
function engine(b: Builder, stand: Stand, x: number, z: number, lean: number) {
  if (stand("far_railway", "engine", x, z, { y: -0.1, lean, paint: { paint: "#343b37" } })) return;
  const at = (dx: number, dy: number): [number, number] => [
    x + dx * Math.cos(lean) - dy * Math.sin(lean),
    y0 + dx * Math.sin(lean) + dy * Math.cos(lean),
  ];
  const part = (dx: number, dy: number, dz: number, w: number, h: number, d: number, hex: string) => {
    const [px, py] = at(dx, dy);
    b.box(px, py, z + dz, w, h, d, hex, 0, 0);
  };
  part(0, 0.5, 0, 2.3, 0.6, 9, "#1d1c1b");
  for (const k of [-2.4, -0.6, 1.2])
    for (const s of [-1, 1]) {
      const [px, py] = at(s * 1.2, 0.75);
      b.frustum([px, py, z + k], [s * Math.cos(lean), s * Math.sin(lean), 0], 0.72, 0.72, 0.12, 10, "#2a2826");
    }
  const [bx, by] = at(0, 2.1);
  b.frustum([bx, by, z - 4.2], [0, 0, 1], 0.85, 0.85, 6, 10, "#2b302e");
  const [cx, cy] = at(0, 2.9);
  b.frustum([cx, cy, z - 3.5], [-Math.sin(lean), Math.cos(lean), 0], 0.28, 0.24, 1.1, 8, "#1d1c1b");
  part(0, 1.1, 3.1, 2.5, 2.9, 2.6, "#2b302e");
  part(0, 4.0, 3.1, 2.7, 0.15, 3.0, "#1d1c1b");
  part(0, 1.1, 4.4, 2.4, 1.2, 1.4, "#1d1c1b");
}

// Telegraph poles along the line, with cross-arms and the sag of the wires.
function telegraph(b: Builder) {
  for (const s of [-1, 1]) {
    const x = s * 26,
      poles: number[] = [];
    for (let z = -reach + 10; z < reach; z += 32) poles.push(z);
    poles.forEach((z, i) => {
      if (Math.abs(z) < 36) return;
      const lean = hash(i * 3 + s) > 0.8 ? (hash(i) - 0.5) * 0.4 : 0;
      b.box(x, y0, z, 0.24, 7.5, 0.24, "#3d342a", 0, lean);
      if (lean) return;
      b.box(x, y0 + 6.9, z, 1.6, 0.12, 0.14, "#3d342a");
      b.box(x, y0 + 6.3, z, 1.2, 0.12, 0.14, "#3d342a");
      const next = poles[i + 1];
      if (next === undefined || hash((i + 1) * 3 + s) > 0.8) return;
      // Each wire in two runs down to a low point midway.
      for (const [dx, h] of [
        [-0.7, 7.02],
        [0.7, 7.02],
        [-0.5, 6.42],
        [0.5, 6.42],
      ] as const) {
        const mid = (z + next) / 2,
          dip = 0.55,
          run = (next - z) / 2,
          tilt = Math.atan2(dip, run);
        b.box(x + dx, y0 + h - dip / 2, (z + mid) / 2, 0.025, 0.025, Math.hypot(run, dip), "#1a1a1a", 0, tilt);
        b.box(x + dx, y0 + h - dip / 2, (mid + next) / 2, 0.025, 0.025, Math.hypot(run, dip), "#1a1a1a", 0, -tilt);
      }
    });
  }
}

// One shelled house: brick or plastered walls, a ragged gable, and either a
// stripped roof (rafters) or none at all.
function house(b: Builder, stand: Stand, x: number, z: number, w: number, d: number, h: number, salt: number) {
  const walls = ["#6f4535", "#7a6a58", "#8a7b66", "#5f4236"][Math.floor(hash(salt) * 4)];
  const ruin = hash(salt * 3.1);
  // Its front to the yard. The rows behind show little but their tops through the haze, so they stay plain.
  const name = ruin < 0.35 ? "stub" : h > 7 ? "farmhouse" : "cottage",
    yaw = (hash(salt * 4.3) > 0.8 ? 1 : -1) * (Math.PI / 2) + (hash(salt * 2.9) - 0.5) * 0.16;
  if (
    x < 80 &&
    stand("far_ruins", name, x, z, { yaw, size: 0.8 + h * 0.03, paint: { wall: walls, roof: ruin > 0.65 ? "#4a4a4c" : "#5a4038" } })
  )
    return;
  // Front and back walls broken to different heights.
  for (const e of [-1, 1]) {
    const top = h * (ruin > 0.35 ? 1 : 0.45 + hash(salt + e) * 0.5);
    b.box(x, y0, z + e * (d / 2 - 0.2), w, top, 0.4, walls);
  }
  for (const s of [-1, 1]) {
    const top = h * (0.55 + hash(salt * 7 + s) * 0.45);
    b.box(x + s * (w / 2 - 0.2), y0, z, 0.4, top, d - 0.8, walls);
    // A ragged gable over the taller end: two shoulders and a broken tip.
    if (top > h * 0.85) {
      b.box(x + s * (w / 2 - 0.2), y0 + top, z - d / 5, 0.4, h * 0.35, d / 3, walls);
      b.box(x + s * (w / 2 - 0.2), y0 + top, z + d / 6, 0.4, h * 0.2 * hash(salt + 9), d / 4, walls);
    }
  }
  // Window holes as dark panes on the long faces.
  for (const e of [-1, 1])
    for (let k = -w / 2 + 1.4; k < w / 2 - 0.8; k += 2.4) {
      if (hash(salt + k) < 0.3) continue;
      b.box(x + k, y0 + h * 0.55, z + e * (d / 2 + 0.01), 0.9, 1.2, 0.04, "#1a1816");
    }
  if (ruin > 0.65) {
    // The roof still on, half its slates gone to the rafters.
    b.prism(x - w / 4, y0 + h, z, w / 2, d + 0.3, h * 0.45, "#4a4a4c", 0, walls);
    for (let k = 0.2; k < w / 2; k += 0.7)
      for (const e of [-1, 1])
        b.box(x + k, y0 + h, z + (e * d) / 4, 0.12, 0.12, (d / 2) * 1.15, "#2e2620", 0, e * Math.atan2(h * 0.45, d / 2));
  } else if (ruin > 0.35) {
    b.prism(x, y0 + h, z, w, d + 0.3, h * 0.45, "#504c4a", 0, walls);
  } else {
    // Gutted: a heap of rubble inside the broken shell.
    b.blob(x, y0 + 0.4, z, w * 0.8, 1.6, d * 0.8, "#6b5a4a", salt);
  }
}

// Bapaume over the eastern walls: two streets of broken houses, the church
// with its tower shot through, and the town's smoke.
function town(b: Builder, stand: Stand) {
  let salt = 1;
  for (let x = 46; x < 140; x += 11) {
    for (const z of [-96, -72, -48, -24, 0, 22, 46, 70, 94]) {
      salt++;
      if (hash(salt * 1.7) < 0.22 || (Math.abs(x - 92) < 14 && z > -62 && z < -8)) continue;
      const w = 6 + hash(salt) * 4,
        d = 7 + hash(salt + 1) * 3,
        h = 5 + hash(salt + 2) * 5;
      house(b, stand, x + (hash(salt + 3) - 0.5) * 3, z + (hash(salt + 4) - 0.5) * 4, w, d, h, salt);
    }
  }
  // The church: nave, a choir, and the west tower with its spire gone.
  const cx = 92,
    cz = -34;
  if (!stand("far_ruins", "church", cx, cz, { yaw: Math.PI / 2, size: 1.5, paint: { wall: "#8c8270", trim: "#a0967f", roof: "#4d4d50" } }))
    codedChurch(b, cx, cz);
  if (stand("far_railway", "chimney", 60, 110) && stand("far_railway", "factory", 57, 121)) return;
  // A factory chimney at the edge of town, its top shot off.
  b.frustum([60, y0, 112], [0, 1, 0], 1.6, 1.0, 26, 10, "#6b3a2b");
  b.box(57, y0, 120, 18, 8, 12, "#6b4a3a");
  b.prism(57, y0 + 8, 120, 18, 12.4, 3, "#4b4d4f", 0, "#6b4a3a");
}
function codedChurch(b: Builder, cx: number, cz: number) {
  b.box(cx, y0, cz, 12, 11, 26, "#8c8270");
  b.prism(cx, y0 + 11, cz + 3, 20, 12.6, 5, "#4d4d50", Math.PI / 2, "#8c8270");
  b.box(cx, y0, cz + 15, 9, 9, 6, "#8c8270");
  b.box(cx, y0, cz - 16, 8, 24, 8, "#857b69");
  b.box(cx, y0 + 24, cz - 16, 8.6, 0.6, 8.6, "#7a705f");
  // The belfry's broken top: two corners still standing, the rest fallen.
  b.box(cx - 3, y0 + 24.6, cz - 19, 2, 4.5, 2, "#857b69");
  b.box(cx + 3, y0 + 24.6, cz - 13, 2, 2.6, 2, "#857b69");
  for (const k of [-2, 2]) b.box(cx + k, y0 + 17, cz - 20.02, 1.3, 3.5, 0.1, "#1a1816");
}

// To the west, the railway's own buildings: a long warehouse with its roof
// half stripped, an engine shed with its smoke vents, coal stacks.
function railwayLand(b: Builder, stand: Stand) {
  if (stand("far_railway", "warehouse", -48, -10)) {
    stand("far_railway", "engine_shed", -50, 62);
    stand("far_railway", "crane", -33, 78);
    stand("far_railway", "store", -34, -62, { size: 0.85 });
    stand("far_railway", "signal_box", -12, -54, { paint: { paint: "#4e5a52", trim: "#b5ac97" } });
  } else codedRailwayLand(b);
  // Coal stacks by the shed, and crates by the stores.
  for (let i = 0; i < 4; i++) b.blob(-36 + i * 2, y0 + 0.6, 92 + i * 5, 7, 3.2, 5, i % 2 ? "#1f1e1c" : "#171615", i + 40);
  for (const z of [-60, -48]) for (let k = 0; k < 3; k++) b.box(-29, y0 + k * 0.9, z + k * 0.2, 3, 0.9, 2, "#6a5638");
}
function codedRailwayLand(b: Builder) {
  // A long goods warehouse along the western loop, beyond the yard sheds.
  const wx = -48;
  b.box(wx, y0, -10, 16, 8, 52, "#6e4232");
  for (let z = -34; z <= 14; z += 6) b.box(wx + 8.05, y0 + 3, z, 0.05, 2.2, 2.6, "#1d1915");
  b.prism(wx, y0 + 8, -26, 20, 17, 3.6, "#4a4b4c", Math.PI / 2, "#6e4232");
  for (let z = -15; z < 16; z += 1.5) b.box(wx, y0 + 8, z, 0.16, 0.16, 9.4, "#2e2620", Math.PI / 2, 0);
  for (let z = -15; z < 16; z += 1.5)
    for (const s of [-1, 1]) {
      const run = 8.5,
        rise = 3.6;
      b.box(wx + s * 4.25, y0 + 8 + rise / 2, z, 0.14, 0.14, Math.hypot(run, rise), "#2e2620", Math.PI / 2, s * Math.atan2(rise, run));
    }
  // The engine shed: three roads, vents along its ridge.
  const ex = -50,
    ez = 62;
  b.box(ex, y0, ez, 22, 9, 30, "#6b3a2b");
  b.prism(ex, y0 + 9, ez, 30.4, 22.6, 4, "#3f4142", Math.PI / 2, "#6b3a2b");
  for (let k = -12; k <= 12; k += 6) b.box(ex, y0 + 13, ez + k, 2, 1.2, 2.4, "#2e3030");
  for (const k of [-6.5, 0, 6.5]) b.box(ex + k, y0, ez - 15.02, 4.6, 6.5, 0.1, "#1a1816");
  // A crane by the shed.
  b.box(-33, y0, 78, 0.5, 9, 0.5, "#2f3a35");
  b.box(-33 + 3, y0 + 8.6, 78, 7, 0.4, 0.4, "#2f3a35", 0, 0);
  // Stores sheds and a signal box beside the main line, north.
  b.box(-34, y0, -62, 10, 4.5, 7, "#5d4c39");
  b.prism(-34, y0 + 4.5, -62, 10.4, 7.4, 1.6, "#575b57", 0, "#5d4c39");
  b.box(-12, y0, -54, 3.5, 3, 5, "#6b3a2b");
  b.box(-12, y0 + 3, -54, 3.8, 2.4, 5.3, "#4e5a52");
  b.prism(-12, y0 + 5.4, -54, 5.6, 4.2, 1.2, "#3c3d3b", Math.PI / 2, "#4e5a52");
}

// Poplars along the roads, most shot to bare trunks: a few still carry a
// winter crown of twigs.
function trees(b: Builder, stand: Stand) {
  const rows: [number, number, number, number][] = [
    [-reach + 12, 33, -26, 33],
    [-reach + 12, 45, -64, 45],
    [-30, 130, 40, 130],
    [-30, -132, 40, -132],
    [38, 22, 38, 120],
  ];
  let salt = 100;
  for (const [x0, z0, x1, z1] of rows) {
    const length = Math.hypot(x1 - x0, z1 - z0),
      steps = Math.floor(length / 9);
    for (let i = 0; i <= steps; i++) {
      salt++;
      const t = i / steps,
        x = x0 + (x1 - x0) * t + (hash(salt) - 0.5) * 2,
        z = z0 + (z1 - z0) * t + (hash(salt + 1) - 0.5) * 2;
      if (!outside(x, z, 6) || hash(salt * 2.3) < 0.15 || railheadBackdropRules.lines.some((l) => Math.abs(x - l) < 4)) continue;
      const shot = hash(salt * 5.1),
        h = shot < 0.55 ? 3 + hash(salt + 2) * 5 : 14 + hash(salt + 3) * 6;
      const trunk = `trunk_${Math.floor(hash(salt * 1.7) * 4)}`;
      if (shot < 0.55 && stand("far_ruins", trunk, x, z, { yaw: salt, size: h, paint: { wood: "#3a332b" } })) continue;
      b.frustum([x, y0, z], [0, 1, 0], 0.35, shot < 0.55 ? 0.22 : 0.08, h, 5, "#3a332b");
      if (shot >= 0.55) b.blob(x, y0 + h * 0.62, z, 1.8, h * 0.7, 1.8, "#37322c", salt);
      else if (shot > 0.3) b.box(x, y0 + h, z, 0.18, 2.2, 0.18, "#3a332b", hash(salt) * 6, 0.7);
    }
  }
  // Hedges by the farm track, cut down to stumps and thorn in places.
  for (let x = -reach + 20; x < -60; x += 7)
    for (const s of [-1, 1]) {
      if (hash(x * s) < 0.3) continue;
      b.blob(x, y0 + 0.6, 39 + s * 4.5, 6, 1.6, 2, "#3f3b2e", x);
    }
}

// An observation balloon over the German lines, far to the east.
function balloon(b: Builder, stand: Stand) {
  const x = 110,
    y = y0 + 48,
    z = -80;
  b.box(x, y0 + 0.5, z - 1, 0.04, y - y0 - 5, 0.04, "#2a2a2a");
  if (stand("far_balloons", "sausage", x, z, { y: y - y0, yaw: 0.6, size: 0.7, paint: { cloth: "#8a8064" } })) return;
  b.blob(x, y, z, 4.5, 4.5, 13, "#7d7b70", 3);
  b.blob(x, y + 0.3, z + 6, 3, 1.8, 2.4, "#726f64", 5);
  b.box(x, y - 4.5, z - 1, 1, 0.9, 1, "#3a3530");
}

export function railheadBackdrop(models: BeyondModels = noBeyondModels): CampMesh {
  const b = new Builder(),
    stand = standing(b, models);
  ground(b);
  railway(b);
  // A burnt-out rake out north on the main line and a train of vans waiting
  // on the south loop; the engine lies off the rails beside the north loop.
  [-44, -52, -60].forEach((z, i) => van(b, stand, 7, z, i + 1, true));
  [44, 52, 60, 68, 76].forEach((z, i) => van(b, stand, 19, z, i + 7));
  [96, 104].forEach((z, i) => van(b, stand, -7, z, i + 21));
  engine(b, stand, -19, -78, 0.32);
  telegraph(b);
  town(b, stand);
  railwayLand(b, stand);
  trees(b, stand);
  balloon(b, stand);
  return b.mesh;
}

// The town's fires: smoke columns rising over the roofs, drawn as the
// training camp's chimney smoke is (one billboard draw), but tall.
export function railheadSmokeColumns() {
  return [
    { x: 70, y: y0 + 6, z: -62, scale: 3.4 },
    { x: 96, y: y0 + 8, z: 34, scale: 4 },
    { x: 60, y: y0 + 26, z: 112, scale: 1.6 },
    { x: -40, y: y0 + 3, z: -120, scale: 2.6 },
  ];
}
