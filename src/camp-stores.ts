// What stands about the depot between its buildings (src/camp-life.ts lays it
// out): wagons and guns in their lines, the ammunition dump, the pioneers'
// yard, wire to practise on, the football pitch, numbers over the rifle range,
// finger posts and whitewashed stones. Nothing here is solid.
import type { MapDefinition } from "./map";
import { campField, kerbStones } from "./camp-grounds";
import { campLayout, ground } from "./camp-life";
import { campPaint as paint, cartwheel, crate, pick, Plot } from "./camp-carpentry";
import { grainOf, type Joinery, type P3 } from "./joinery";

/** Builds them all into `j`, a few at a time. */
export function* campStores(j: Joinery, map: MapDefinition): Generator<string> {
  const plot = (at: { x: number; z: number }, yaw = 0) => new Plot(j, at.x, ground(map, at.x, at.z), at.z, yaw);
  for (const [i, w] of campLayout.wagons.entries()) wagon(plot(w, 0), i);
  kitchen(plot(campLayout.fieldKitchen, Math.PI));
  magazine(plot(campLayout.magazine, -Math.PI / 2));
  yield "camp";
  for (const g of campField.guns) {
    gun(plot(g, g.yaw));
    limber(plot({ x: g.x - Math.sin(g.yaw) * 5.6, z: g.z - Math.cos(g.yaw) * 5.6 }, g.yaw));
  }
  yield "camp";
  dump(j, map);
  yield "camp";
  yard(plot(campField.pioneers));
  for (const w of campField.wire) entanglement(plot(w), w.w, w.d);
  yield "camp";
  pitch(j, map);
  butts(j, map);
  for (const f of campField.fingers) finger(plot(f), f.arms);
  for (const k of kerbStones(map)) {
    const r = grainOf(k.x * 3.1 + k.z);
    j.box(
      "limewash",
      k.x,
      ground(map, k.x, k.z) - 0.05,
      k.z,
      0.24 + r * 0.1,
      0.13 + r * 0.05,
      0.17 + r * 0.05,
      "#dcd6c6",
      k.yaw + (r - 0.5) * 0.3,
    );
  }
}

// A general service wagon with its shafts down, along the plot's front.
function wagon(p: Plot, n: number) {
  const green = paint.service;
  p.box("wood", 0, 0.92, 0, 1.55, 0.1, 3.5, green);
  for (const s of [-1, 1]) {
    for (const y of [1.02, 1.24]) p.box("wood", s * 0.77, y, 0, 0.05, 0.2, 3.5, green);
    for (const z of [-1.6, -0.55, 0.55, 1.6]) p.box("wood", s * 0.81, 0.9, z, 0.05, 0.62, 0.08, paint.dark);
    cartwheel(p, s * 0.93, 1.15, 0.52, green);
    cartwheel(p, s * 0.93, -1.05, 0.7, green);
    p.beam("wood", [s * 0.3, 0.7, 1.4], [s * 0.42, 0.08, 4.1], 0.07, 0.08, paint.post);
    p.box("wood", 0, 1.02, s * 1.75, 1.5, 0.42, 0.05, green);
  }
  for (const z of [1.15, -1.05]) p.round("iron", [-0.95, z > 0 ? 0.52 : 0.7, z], [0.95, z > 0 ? 0.52 : 0.7, z], 0.045, paint.black);
  if (n === 1) {
    // Loaded with sacks, the tilt off.
    for (let i = 0; i < 9; i++)
      p.box(
        "fabric",
        -0.45 + (i % 3) * 0.45,
        1.02 + Math.floor(i / 6) * 0.26,
        -1.2 + (Math.floor(i / 3) % 2) * 0.85 + (i > 5 ? 0.4 : 0),
        0.42,
        0.26,
        0.75,
        pick(paint.canvas, i),
        0.06 * (i % 3),
      );
    return;
  }
  // The canvas tilt, drawn tight over four hoops and drooping between them.
  const arc = 7,
    bays = 6;
  const at = (i: number, k: number): P3 => {
    const t = (i / arc) * Math.PI,
      sag = k % 2 ? 0.05 : 0;
    return [Math.cos(t) * (0.84 - sag), 1.4 + Math.sin(t) * (0.95 - sag), -1.75 + (k / bays) * 3.5];
  };
  for (let k = 0; k < bays; k++)
    for (let i = 0; i < arc; i++)
      p.sheet("fabric", [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], pick(paint.canvas, n * 9 + Math.floor(k / 2)));
  for (const k of [0, bays])
    p.face(
      "fabric",
      Array.from({ length: arc + 1 }, (_, i) => at(i, k)),
      "#4a4337",
      [0, 1.6, 0],
    );
}

function kitchen(p: Plot) {
  p.box("iron", 0, 0.62, 0, 1.15, 0.85, 2.4, "#5f6658");
  p.box("iron", 0, 1.47, 0, 1.25, 0.06, 2.5, paint.black);
  for (const z of [-0.75, 0, 0.75]) {
    p.round("iron", [0, 1.53, z], [0, 1.6, z], 0.33, paint.iron, 0.3, 10);
    p.round("iron", [0, 1.6, z], [0, 1.67, z], 0.05, paint.black);
  }
  p.round("iron", [0, 1.5, 1.1], [0, 3.05, 1.1], 0.11, paint.black);
  p.round("iron", [0, 3.1, 1.1], [0, 3.22, 1.1], 0.2, paint.black, 0.04);
  for (const s of [-1, 1]) for (const z of [-0.75, 0.75]) cartwheel(p, s * 0.72, z, 0.5, paint.service);
  p.beam("wood", [0, 0.6, -1.2], [0, 0.08, -3], 0.08, 0.1, paint.post);
  for (let i = 0; i < 7; i++)
    p.round(
      "wood",
      [-1.8 + (i % 4) * 0.22, 0.1 + Math.floor(i / 4) * 0.19, -0.5],
      [-1.8 + (i % 4) * 0.22, 0.1 + Math.floor(i / 4) * 0.19, 0.3],
      0.1,
      pick(paint.old, i),
      0.09,
      6,
    );
}

/** Filled sacks in courses, a wall of them along the plot's right. */
function sacks(p: Plot, right: number, front: number, wide: number, rows: number, across = false) {
  for (let r = 0; r < rows; r++) {
    const n = Math.max(1, Math.round(wide / 0.56));
    for (let k = 0; k < n; k++) {
      const u = -wide / 2 + (k + 0.5 + (r % 2 ? 0.25 : -0.05)) * (wide / n),
        fat = 0.25 + grainOf(r * 7 + k + right) * 0.03;
      p.box(
        "fabric",
        across ? right : right + u,
        r * 0.235,
        across ? front + u : front,
        0.55,
        fat,
        0.36,
        pick(["#a8946a", "#9d8a61", "#b19e75", "#94825a"], r * 9 + k),
        (across ? Math.PI / 2 : 0) + (grainOf(k + r * 3) - 0.5) * 0.14,
      );
    }
  }
}
function magazine(p: Plot) {
  for (const s of [-1, 1]) for (const d of [-0.18, 0.18]) sacks(p, s * 2.15 + d, 0, 4.6, 8, true);
  for (const d of [-0.18, 0.18]) sacks(p, 0, -2.2 + d, 4.2, 8);
  for (const s of [-1, 1]) p.box("wood", s * 1.5, 0, 2, 0.16, 1.95, 0.16, paint.post);
  // Curved iron over the top, and more sacks to keep it down.
  const n = 40;
  for (let k = 0; k < n; k++) {
    const a = -2.6 + (k / n) * 5.2,
      b = -2.6 + ((k + 1) / n) * 5.2;
    p.sheet(
      "iron",
      [
        [a, 1.98 + (k % 2) * 0.05, -2.6],
        [b, 1.98 + ((k + 1) % 2) * 0.05, -2.6],
        [b, 2.1 + ((k + 1) % 2) * 0.05, 2.5],
        [a, 2.1 + (k % 2) * 0.05, 2.5],
      ],
      "#858a80",
    );
  }
  for (const z of [-1.6, 0, 1.6])
    for (let k = 0; k < 4; k++)
      p.box("fabric", -1.8 + k * 1.2 + z * 0.1, 2.1 + z * 0.025, z, 0.55, 0.22, 0.36, pick(["#a8946a", "#b19e75"], k + z), z + k * 0.4);
  p.box("wood", 0, 1.55, 2.12, 2.6, 0.36, 0.05, paint.red);
  p.letters("MAGAZINE", 0, 1.73, 2.15, 0.2, 2.2, paint.cream);
  for (let k = 0; k < 4; k++) crate(p, -0.9 + (k % 3) * 0.75, Math.floor(k / 3) * 0.4, 0.9, 0.7, 0.4, 0.5, k);
}

// An eighteen-pounder, its trail on the ground behind it, muzzle to the front.
function gun(p: Plot) {
  const paintwork = "#6f7657";
  for (const s of [-1, 1]) cartwheel(p, s * 0.78, 0, 0.7, paintwork);
  p.round("iron", [-0.8, 0.7, 0], [0.8, 0.7, 0], 0.06, paint.black);
  // The shield in three plates, with the slot the barrel runs through.
  for (const s of [-1, 1]) p.box("iron", s * 0.42, 0.55, 0.22, 0.6, 1.05, 0.03, paintwork);
  p.box("iron", 0, 1.22, 0.22, 0.26, 0.38, 0.03, paintwork);
  p.box("iron", 0, 1.6, 0.2, 1.3, 0.16, 0.03, paintwork);
  p.round("iron", [0, 1, -0.55], [0, 1.06, 1.75], 0.085, paintwork, 0.065, 10);
  p.round("iron", [0, 1.2, -0.3], [0, 1.24, 1.05], 0.06, paint.service, 0.06, 8);
  p.box("iron", 0, 0.88, -0.72, 0.2, 0.24, 0.26, paint.black);
  p.beam("iron", [0, 0.72, -0.1], [0, 0.12, -2.6], 0.2, 0.16, paintwork);
  p.box("iron", 0, 0, -2.65, 0.5, 0.26, 0.06, paint.black);
  p.round("fabric", [0, 1.06, 1.68], [0, 1.065, 1.84], 0.09, "#8a7f5e", 0.09, 8);
}
function limber(p: Plot) {
  for (const s of [-1, 1]) cartwheel(p, s * 0.78, 0, 0.7, "#6f7657");
  p.round("iron", [-0.8, 0.7, 0], [0.8, 0.7, 0], 0.06, paint.black);
  p.box("wood", 0, 0.8, 0, 1.2, 0.6, 0.8, paint.service);
  p.box("wood", 0, 1.4, 0, 1.26, 0.05, 0.86, paint.dark);
  p.beam("wood", [0, 0.72, -0.4], [0, 0.1, -3], 0.09, 0.09, paint.post);
  for (const s of [-1, 1]) p.box("iron", s * 0.4, 0.95, 0.41, 0.06, 0.4, 0.03, paint.black);
}

/** Shells stood on their bases in close rows. */
function shells(p: Plot, right: number, front: number, across: number, deep: number, tall: number, r: number, body: string) {
  for (let a = 0; a < across; a++)
    for (let d = 0; d < deep; d++) {
      const x = right + (a - (across - 1) / 2) * r * 2.25,
        z = front + (d - (deep - 1) / 2) * r * 2.25;
      p.round("iron", [x, 0.08, z], [x, 0.08 + tall * 0.62, z], r, body, r, 8, false);
      p.round("iron", [x, 0.08 + tall * 0.62, z], [x, 0.08 + tall, z], r, d % 5 ? body : "#b0603c", r * 0.2, 8);
      p.round("iron", [x, 0.08 + tall * 0.5, z], [x, 0.08 + tall * 0.56, z], r * 1.03, "#c79a46", r * 1.03, 8, false);
    }
  for (const s of [-1, 1]) p.box("wood", right, 0, front + s * deep * r * 0.7, across * r * 2.4, 0.08, 0.12, paint.dark);
}
function dump(j: Joinery, map: MapDefinition) {
  const { dump: d } = campLayout;
  let n = 0;
  for (let x = d.x0; x <= d.x1; x += 9, n++) {
    const p = new Plot(j, x, ground(map, x, d.z), d.z, Math.PI * (n % 2));
    if (n % 3 === 1) {
      shells(p, -1.2, 0, 7, 9, 0.62, 0.115, "#8d9077");
      shells(p, 1.4, 0.2, 5, 6, 0.9, 0.17, "#7d8570");
    } else {
      // Ammunition boxes stacked like bricks under a sheet.
      const rows = n % 3 ? 3 : 4;
      for (let r = 0; r < rows; r++)
        for (let a = 0; a < 6; a++)
          for (let b = 0; b < 3; b++) {
            if (r > 0 && b === 1 && a > 0 && a < 5) continue;
            crate(
              p,
              -2 + a * 0.8,
              r * 0.4,
              -0.75 + b * 0.75,
              0.75,
              0.38,
              0.68,
              n * 40 + r * 9 + a * 3 + b,
              (grainOf(n + r * 5 + a + b) - 0.5) * 0.05,
            );
          }
      const top = rows * 0.4 + 0.03,
        sheet = pick(paint.sheet, n);
      for (let a = 0; a < 5; a++) {
        const x0 = -2.55 + a * 1.02,
          x1 = x0 + 1.02,
          dip = (k: number) => (k % 2 ? 0 : 0.07) + top;
        p.face(
          "fabric",
          [
            [x0, dip(a), -1.2],
            [x1, dip(a + 1), -1.2],
            [x1, dip(a + 1), 1.2],
            [x0, dip(a), 1.2],
          ],
          sheet,
          [0, 0, 0],
        );
        // The sheet hangs over the edge, uneven.
        for (const s of [-1, 1])
          p.sheet(
            "fabric",
            [
              [x0, dip(a), s * 1.2],
              [x1, dip(a + 1), s * 1.2],
              [x1, top - 0.35 - grainOf(n * 7 + a + 1 + s) * 0.35, s * 1.3],
              [x0, top - 0.35 - grainOf(n * 7 + a + s) * 0.35, s * 1.3],
            ],
            sheet,
          );
      }
    }
    crate(p, 3.6, 0, 0.5, 0.75, 0.38, 0.5, n + 70, 0.4);
    crate(p, 3.9, 0, -0.6, 0.75, 0.38, 0.5, n + 71, -0.2);
    p.box("wood", -3.5, 0.7, 1.3, 0.9, 0.34, 0.04, paint.ink);
    p.letters(["PICRIC", "SHELL", "BOMBS"][n % 3], -3.5, 0.87, 1.325, 0.17, 0.75, paint.cream);
    p.box("wood", -3.5, 0, 1.25, 0.08, 1.1, 0.08, paint.post);
  }
}

// Where the pioneers made the shoot house: timber in stacks, a saw bench, trestles.
function yard(p: Plot) {
  for (const [i, [x, z, count]] of (
    [
      [-7, -2, 4],
      [-7, 2.4, 3],
      [6.5, -3, 3],
    ] as const
  ).entries())
    for (let r = 0; r < count; r++) {
      for (let k = 0; k < 6; k++)
        p.box(
          "wood",
          x,
          0.12 + r * 0.22,
          z - 0.75 + k * 0.3,
          5 - grainOf(i * 9 + r + k) * 0.5,
          0.15,
          0.26,
          pick(paint.plank, i * 31 + r * 7 + k),
        );
      for (const s of [-1.8, 0, 1.8]) p.box("wood", x + s, r * 0.22, z, 0.12, r ? 0.075 : 0.12, 1.9, paint.dark);
    }
  // Logs waiting for the saw.
  for (let i = 0; i < 9; i++) {
    const row = i < 5 ? 0 : 1,
      z = 5.6 + (row ? i - 5 : i) * 0.52 + row * 0.26;
    p.round("wood", [-9, 0.25 + row * 0.44, z], [-4 + grainOf(i) * 0.6, 0.25 + row * 0.44, z], 0.26, "#8a765c", 0.22, 9);
  }
  // The saw bench, its blade half through a plank.
  p.box("wood", 0, 0.78, -1, 1.1, 0.08, 2.6, pick(paint.old, 4));
  for (const x of [-0.45, 0.45]) for (const z of [-2.1, 0.1]) p.box("wood", x, 0, z, 0.1, 0.78, 0.1, paint.post);
  p.j.disc(p.at(0, 0.86, -0.9), p.yaw + Math.PI / 2, 0.36, "#9aa09c");
  p.j.disc(p.at(-0.01, 0.86, -0.9), p.yaw - Math.PI / 2, 0.36, "#9aa09c");
  p.box("wood", 0.16, 0.87, 0, 0.24, 0.05, 3.2, pick(paint.plank, 12));
  for (let k = 0; k < 5; k++)
    p.round(
      "wood",
      [-1.1, k * 0.012, -1.6 + k * 0.35],
      [-1.1, 0.12 + k * 0.012, -1.6 + k * 0.35],
      0.7 - k * 0.1,
      "#d9bf8c",
      0.12,
      9,
      false,
    );
  // Two trestles with a wall of the house lying across them, half boarded.
  for (const x of [2.6, 5]) {
    p.box("wood", x, 0.7, 2.6, 0.1, 0.1, 1.6, paint.post);
    for (const s of [-1, 1])
      for (const e of [-1, 1]) p.beam("wood", [x + e * 0.22, 0, 2.6 + s * 0.65], [x, 0.72, 2.6 + s * 0.65], 0.07, 0.07, paint.post);
  }
  for (const z of [1.9, 3.3]) p.box("wood", 3.8, 0.8, z, 3.8, 0.08, 0.1, paint.post);
  for (let k = 0; k < 9; k++) p.box("wood", 2.1 + k * 0.24, 0.88, 2.6, 0.22, 0.03, 1.6, pick(paint.plank, k + 60));
  // Duckboards made up and stacked.
  for (let r = 0; r < 5; r++) {
    for (const s of [-0.28, 0.28]) p.box("wood", 8.4 + s, r * 0.13, 4, 0.08, 0.08, 2.4, paint.post);
    for (let k = 0; k < 11; k++) p.box("wood", 8.4, 0.08 + r * 0.13, 2.9 + k * 0.22, 0.72, 0.03, 0.12, pick(paint.plank, r * 11 + k));
  }
  // Drums of wire and a stack of screw pickets.
  for (const [x, z] of [
    [1.6, 6.2],
    [2.6, 6.6],
    [2, 7.2],
  ]) {
    p.round("iron", [x, 0.05, z], [x, 0.62, z], 0.3, "#6d5f50", 0.3, 10);
    for (const y of [0, 0.62]) p.round("wood", [x, y, z], [x, y + 0.05, z], 0.42, pick(paint.old, x + y), 0.42, 10);
  }
  for (let k = 0; k < 8; k++)
    p.round(
      "iron",
      [4.4 + (k % 4) * 0.09, 0.05 + Math.floor(k / 4) * 0.08, 5.2],
      [4.5 + (k % 4) * 0.09, 0.05 + Math.floor(k / 4) * 0.08, 7],
      0.03,
      "#5c5148",
      0.03,
      5,
    );
  p.box("wood", 0, 1.3, 9, 3, 0.5, 0.05, paint.ink);
  p.letters("PIONEERS", 0, 1.55, 9.03, 0.27, 2.6, paint.cream);
  for (const s of [-1.4, 1.4]) p.box("wood", s, 0, 8.95, 0.11, 1.95, 0.11, paint.post);
}

// A stretch of double apron to learn on: pickets, strands and loose coils.
function entanglement(p: Plot, w: number, d: number) {
  const wire = "#6f6558",
    n = Math.round(w / 2.6);
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + (i / n) * w;
    for (const z of [-d / 2, 0, d / 2])
      p.round("iron", [x, 0, z], [x + (grainOf(i + z) - 0.5) * 0.12, z ? 0.45 : 1.1, z], 0.022, "#4d463e", 0.018, 5);
    if (i === n) break;
    const x1 = x + w / n;
    for (const [a, b] of [
      [0.3, 0.3],
      [0.7, 0.72],
      [1.05, 1.05],
      [0.25, 1],
      [1, 0.25],
    ])
      p.round("iron", [x, a, 0], [x1, b, 0], 0.008, wire, 0.008, 3, false);
    for (const s of [-1, 1])
      for (const t of [0, 0.35, 0.7])
        p.round(
          "iron",
          [x, 0.42 + t * 0.62, s * (d / 2) * (1 - t)],
          [x1, 0.42 + t * 0.62, s * (d / 2) * (1 - t)],
          0.008,
          wire,
          0.008,
          3,
          false,
        );
    for (const s of [-1, 1]) p.round("iron", [x, 1.05, 0], [x1, 0.4, (s * d) / 2], 0.008, wire, 0.008, 3, false);
    // A coil of loose barbed wire thrown over it.
    const turns = 12;
    let last: P3 | undefined;
    for (let k = 0; k <= turns; k++) {
      const t = (k / turns) * Math.PI * 6,
        q: P3 = [x + (k / turns) * (x1 - x), 0.42 + Math.sin(t) * 0.34, d * 0.24 + Math.cos(t) * 0.34];
      if (last) p.round("iron", last, q, 0.009, "#7d6a55", 0.009, 3, false);
      last = q;
    }
  }
}

// Lines of lime on the grass, two goals and a corner flag at each corner.
function pitch(j: Joinery, map: MapDefinition) {
  const { x, z, w, d } = campField.pitch,
    p = new Plot(j, x, ground(map, x, z), z);
  const line = (a: [number, number], b: [number, number]) => {
    const along = a[0] !== b[0],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6);
    for (let k = 0; k < n; k++) {
      // Trodden away here and there.
      if (grainOf(k * 3 + a[0] + a[1] * 7) > 0.9) continue;
      const q = (t: number, side: number): P3 => {
        const u = a[0] + (b[0] - a[0]) * t + (along ? 0 : side),
          v = a[1] + (b[1] - a[1]) * t + (along ? side : 0);
        return [u, ground(map, x + u, z + v) - p.y + 0.025, v];
      };
      p.face("plaster", [q(k / n, -0.05), q((k + 1) / n, -0.05), q((k + 1) / n, 0.05), q(k / n, 0.05)], "#cfd0bd", [0, -9, 0]);
    }
  };
  for (const s of [-1, 1]) {
    line([-w / 2, (s * d) / 2], [w / 2, (s * d) / 2]);
    line([(s * w) / 2, -d / 2], [(s * w) / 2, d / 2]);
    line([(s * w) / 2 - s * 3.4, -3.6], [(s * w) / 2 - s * 3.4, 3.6]);
    for (const e of [-1, 1]) {
      line([(s * w) / 2 - (s > 0 ? 3.4 : 0), e * 3.6], [(s * w) / 2 + (s > 0 ? 0 : 3.4), e * 3.6]);
      p.round("wood", [(s * w) / 2, 0, (e * d) / 2], [(s * w) / 2, 1.3, (e * d) / 2], 0.025, paint.white, 0.02, 5);
      p.sheet(
        "fabric",
        [
          [(s * w) / 2, 1.3, (e * d) / 2],
          [(s * w) / 2 + 0.34, 1.16, (e * d) / 2],
          [(s * w) / 2, 1.02, (e * d) / 2],
        ],
        paint.red,
      );
      p.round("wood", [(s * w) / 2, 0, e * 1.9], [(s * w) / 2, 2.1, e * 1.9], 0.055, paint.white, 0.055, 7);
    }
    p.round("wood", [(s * w) / 2, 2.1, -1.95], [(s * w) / 2, 2.1, 1.95], 0.055, paint.white, 0.055, 7);
  }
  line([0, -d / 2], [0, d / 2]);
  p.j.disc(p.at(2.1, 0.13, 1.4), 0, 0.11, "#7c5535", 10);
  p.round("fabric", [2.1, 0.02, 1.4], [2.1, 0.12, 1.4], 0.06, "#7c5535", 0.12, 9);
  p.round("fabric", [2.1, 0.12, 1.4], [2.1, 0.22, 1.4], 0.12, "#7c5535", 0.05, 9);
}

// The rifle range's bank: a wall of sleepers along its foot and a number for each firer.
function butts(j: Joinery, map: MapDefinition) {
  const { x0, x1, numbers, sleepers } = campField.butts;
  for (let k = 0; x0 + k * 0.5 < x1; k++) {
    const x = x0 + k * 0.5 + 0.25,
      y = ground(map, x, sleepers);
    j.box("wood", x, y - 0.4, sleepers, 0.46, 1.25 + grainOf(k) * 0.14, 0.14, pick(paint.creosote, k));
  }
  for (const [i, x] of campField.butts.lanes.entries()) {
    const p = new Plot(j, x, ground(map, x, numbers), numbers);
    p.box("wood", 0, 0.25, 0, 1.05, 1.05, 0.05, paint.cream);
    for (const s of [-1, 1]) p.box("wood", s * 0.4, -0.5, -0.06, 0.1, 1.8, 0.08, paint.post);
    p.letters(String(i + 1), 0, 0.78, 0.03, 0.72, 0.7, paint.ink);
  }
}

function finger(p: Plot, arms: readonly { yaw: number; text: string }[]) {
  p.box("wood", 0, 0, 0, 0.13, 2.75, 0.13, paint.white);
  p.box("wood", 0, 0, 0, 0.15, 0.4, 0.15, paint.ink);
  p.round("wood", [0, 2.75, 0], [0, 2.9, 0], 0.09, paint.white, 0.02, 6);
  for (const [i, arm] of arms.entries()) {
    // The arm points along +x of its own plot; a point is sawn at its end.
    const high = 2.32 - i * 0.3,
      at = p.at(0, high, 0),
      q = new Plot(p.j, at[0], at[1], at[2], arm.yaw),
      long = Math.max(1.15, arm.text.length * 0.125);
    q.box("wood", 0.06 + long / 2, 0, 0, long, 0.24, 0.045, paint.white);
    for (const s of [-1, 1])
      q.face(
        "wood",
        [
          [0.06 + long, 0, s * 0.022],
          [0.06 + long, 0.24, s * 0.022],
          [0.22 + long, 0.12, s * 0.022],
        ],
        paint.white,
        [long, 0.1, -s],
      );
    q.letters(arm.text, 0.1 + long / 2, 0.12, 0.026, 0.14, long * 0.9, paint.ink);
    q.letters(arm.text, 0.1 + long / 2, 0.12, -0.026, 0.14, long * 0.9, paint.ink, Math.PI);
  }
}
