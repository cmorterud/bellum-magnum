// The depot's buildings (laid out in src/camp-life.ts): bell tents, Nissen
// huts, the cookhouse, the stores, the YMCA hut, the medical marquee, the
// water tower and the gate, of boards, canvas and corrugated iron.
import type { MapDefinition } from "./map";
import { campLayout, ground } from "./camp-life";
import { buckets, campPaint as paint, cartwheel, crate, door, pick, Plot, weatherboards, window } from "./camp-carpentry";
import { grainOf, type Joinery, type P3 } from "./joinery";

/** Builds them all into `j`, a few at a time. */
export function* campBuildings(j: Joinery, map: MapDefinition): Generator<string> {
  const plot = (at: { x: number; z: number }, yaw = 0) => new Plot(j, at.x, ground(map, at.x, at.z), at.z, yaw);
  let n = 0;
  for (const [row, z] of campLayout.tentRows.entries())
    for (const [col, x] of campLayout.tentXs.entries()) {
      // Pitched in line, though never quite at the same tension.
      belltent(plot({ x, z }, Math.PI + (grainOf(n * 3) - 0.5) * 0.12), n, (row * 2 + col) % 5 === 1);
      n++;
    }
  yield "camp";
  for (const [i, at] of campLayout.nissens.entries()) nissen(plot(at, Math.PI / 2), i);
  yield "camp";
  cookhouse(plot(campLayout.cookhouse, Math.PI / 2));
  stores(plot(campLayout.stores, Math.PI / 2));
  canteen(plot(campLayout.ymca, Math.PI));
  yield "camp";
  marquee(plot(campLayout.medical, -Math.PI / 2));
  waterTower(plot(campLayout.waterTower));
  gate(j, map);
}

/** Canvas that is aired and brushed: the fabric sheet is for mildewed cloth. */
const cloth = "limewash";
// A bell tent on its pole: a low wall, a sagging cone of gores and a door tied back.
function belltent(p: Plot, n: number, shut: boolean) {
  const gores = 14,
    wall = 0.62,
    top = 3.05,
    r = 2.1,
    tints = paint.canvas;
  const ring = (radius: number, y: number, i: number): P3 => {
    const t = ((i + 0.5) / gores) * Math.PI * 2 + Math.PI / 2;
    return [Math.cos(t) * radius, y, Math.sin(t) * radius];
  };
  for (let i = 0; i < gores; i++) {
    const tint = pick(tints, n * 17 + i),
      doorway = i === gores - 1 && !shut;
    if (doorway) {
      // The dark inside, and the two flaps rolled to either side.
      const dark = "#3a342a";
      p.face(
        cloth,
        [ring(r * 0.93, 0, i), ring(r * 0.93, 0, i + 1), ring(r * 0.5, 1.75, i + 0.72), ring(r * 0.5, 1.75, i + 0.28)],
        dark,
        [0, 0.5, 0],
      );
      for (const [a, b] of [
        [i, i + 0.17],
        [i + 1, i + 0.83],
      ])
        p.beam(
          cloth,
          ring(r * 1.02, 0.02, (a + b) / 2),
          ring(r * 0.52, 1.72, i + 0.5 + (a < i + 0.5 ? -0.24 : 0.24)),
          0.16,
          0.16,
          pick(tints, n),
        );
      p.face(cloth, [ring(r * 0.53, 1.68, i), ring(r * 0.53, 1.68, i + 1), ring(0.06, top, i + 1), ring(0.06, top, i)], tint, [0, 1, 0]);
      continue;
    }
    p.face(cloth, [ring(r * 0.97, 0, i), ring(r * 0.97, 0, i + 1), ring(r, wall, i + 1), ring(r, wall, i)], tint, [0, 0.3, 0]);
    // The canvas hangs a little between the wall and the pole.
    p.face(
      cloth,
      [ring(r + 0.06, wall - 0.03, i), ring(r + 0.06, wall - 0.03, i + 1), ring(r * 0.46, 1.78, i + 1), ring(r * 0.46, 1.78, i)],
      tint,
      [0, 0.6, 0],
    );
    p.face(cloth, [ring(r * 0.46, 1.78, i), ring(r * 0.46, 1.78, i + 1), ring(0.05, top, i + 1), ring(0.05, top, i)], tint, [0, 1, 0]);
  }
  p.round(cloth, [0, top - 0.32, 0], [0, top + 0.03, 0], 0.22, pick(tints, n + 5), 0.05, 8);
  p.round("wood", [0, top, 0], [0, top + 0.28, 0], 0.035, paint.post, 0.03, 5);
  for (let i = 0; i < gores; i += 2) {
    const peg = ring(r + 0.95, 0, i);
    p.round(cloth, ring(r + 0.05, wall, i), [peg[0], 0.05, peg[2]], 0.012, paint.rope, 0.012, 3, false);
    p.box("wood", peg[0], 0, peg[2], 0.05, 0.16, 0.05, paint.post);
  }
}

// The Nissen hut: a half barrel of corrugated iron with a boarded end.
function nissen(p: Plot, n: number) {
  const length = 11,
    r = 2.75,
    foot = 0.3,
    pitch = 0.4,
    arc = 9,
    tint = n % 2 ? "#8b9087" : "#949689";
  p.box("fort-concrete", 0, 0, 0, r * 2 + 0.3, foot, length + 0.3, "#b0a998");
  const ring = (i: number, radius: number, z: number): P3 => {
    const t = (i / arc) * Math.PI;
    return [Math.cos(t) * radius, foot + Math.sin(t) * radius, z];
  };
  // The ridges and hollows of the iron are modelled, so they catch the sun.
  const ribs = Math.round(length / pitch) * 2;
  for (let k = 0; k < ribs; k++) {
    const z0 = -length / 2 - 0.15 + (k / ribs) * (length + 0.3),
      z1 = -length / 2 - 0.15 + ((k + 1) / ribs) * (length + 0.3),
      r0 = r + (k % 2 ? 0.05 : 0),
      r1 = r + (k % 2 ? 0 : 0.05);
    for (let i = 0; i < arc; i++)
      p.face(
        "iron",
        [ring(i, r0, z0), ring(i + 1, r0, z0), ring(i + 1, r1, z1), ring(i, r1, z1)],
        grainOf(n * 91 + Math.floor(k / 5) * 7 + i) > 0.86 ? "#8d7c66" : tint,
        [0, foot, (z0 + z1) / 2],
      );
  }
  for (const s of [-1, 1]) {
    // Upright boards under the arch.
    const boards = 22;
    for (let i = 0; i < boards; i++) {
      const x0 = -r + (i / boards) * r * 2,
        x1 = x0 + (r * 2) / boards - 0.012,
        z = (s * length) / 2;
      const high = (x: number) => foot + Math.sqrt(Math.max(0, r * r - x * x));
      p.face(
        "wood",
        [
          [x0, foot, z],
          [x1, foot, z],
          [x1, high(x1), z],
          [x0, high(x0), z],
        ],
        pick(paint.creosote, n * 31 + i + s),
        [0, 1, 0],
        [0, 1, 0],
      );
    }
    const side = s > 0 ? "front" : "back";
    for (const w of [-1.6, 1.6]) window(p, w, foot + 0.85, (s * length) / 2, side, 0.8, 0.85);
  }
  door(p, 0, foot, length / 2, "front", "#66745a", n === 2 || n === 4 ? 1.9 : 0);
  p.box("wood", 0, foot + 2.2, length / 2 + 0.02, 1.15, 0.3, 0.05, paint.ink);
  p.letters(`HUT ${n + 1}`, 0, foot + 2.35, length / 2 + 0.05, 0.17, 0.95, paint.cream);
  // The stove pipe and its cap.
  p.round("iron", [-1.05, 2.5, -2.4], [-1.05, 4.05, -2.4], 0.09, paint.black);
  p.round("iron", [-1.05, 4.1, -2.4], [-1.05, 4.24, -2.4], 0.19, paint.black, 0.02);
  buckets(p, 2.3, length / 2 + 0.55, 2);
  // A form to clean boots on, or somebody's washing tub.
  if (n % 2) {
    p.box("wood", -1.9, 0.42, length / 2 + 0.75, 1.6, 0.06, 0.32, pick(paint.plank, n));
    for (const s of [-1, 1]) p.box("wood", -1.9 + s * 0.62, 0, length / 2 + 0.75, 0.07, 0.42, 0.28, paint.post);
  } else p.round("iron", [-1.9, 0, length / 2 + 0.8], [-1.9, 0.34, length / 2 + 0.8], 0.3, paint.iron, 0.36, 9);
}

// A timber hut on brick piers: lapped boards, a felt roof held by battens.
function hut(p: Plot, length: number, width: number, walls: readonly string[], doorAt = 0, doorTint = "#66745a") {
  const foot = 0.4,
    h = 2.5,
    rise = 1.6,
    x = length / 2,
    z = width / 2;
  for (let i = 0; i <= 4; i++)
    for (const s of [-1, 1]) p.box("brick", -x + 0.25 + (i / 4) * (length - 0.5), 0, s * (z - 0.2), 0.4, foot, 0.4, "#b56f58");
  p.box("wood", 0, 0.12, 0, length - 0.5, foot - 0.12, width - 0.6, "#2d271f");
  weatherboards(p, [-x, z], [x, z], foot, h, walls);
  weatherboards(p, [-x, -z], [x, -z], foot, h, walls);
  weatherboards(p, [-x, -z], [-x, z], foot, h, walls, rise);
  weatherboards(p, [x, -z], [x, z], foot, h, walls, rise);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box("wood", sx * x, foot - 0.05, sz * z, 0.14, h + 0.05, 0.14, paint.cream);
  // The roof, in strips of tarred felt, with its barge boards and gutter boards.
  const eave = foot + h - 0.12,
    ridge = foot + h + rise,
    over = 0.35,
    strips = Math.round(length / 1.1);
  for (const s of [-1, 1]) {
    for (let k = 0; k < strips; k++) {
      const a = -x - over + (k / strips) * (length + over * 2),
        b = -x - over + ((k + 1) / strips) * (length + over * 2),
        lift = 0.06;
      p.face(
        "fabric",
        [
          [a, eave + lift, s * (z + over)],
          [b, eave + lift, s * (z + over)],
          [b, ridge + lift, 0],
          [a, ridge + lift, 0],
        ],
        pick(paint.felt, k * 7 + s + length),
        [0, 0, 0],
      );
      p.beam("wood", [a, eave + lift + 0.015, s * (z + over)], [a, ridge + lift + 0.015, 0], 0.05, 0.03, paint.dark);
    }
    p.face(
      "wood",
      [
        [-x - over, eave, s * (z + over)],
        [x + over, eave, s * (z + over)],
        [x + over, ridge, 0],
        [-x - over, ridge, 0],
      ],
      paint.dark,
      [0, 20, 0],
    );
    p.beam("wood", [-x - over, eave, s * (z + over)], [x + over, eave, s * (z + over)], 0.05, 0.16, paint.cream);
    for (const e of [-1, 1]) p.beam("wood", [e * (x + over), eave, s * (z + over)], [e * (x + over), ridge, 0], 0.05, 0.2, paint.cream);
  }
  const bays = Math.round(length / 2.3);
  for (const s of [-1, 1] as const)
    for (let i = 0; i < bays; i++) {
      const at = -x + ((i + 0.5) / bays) * length;
      if (s === 1 && Math.abs(at - doorAt) < 1.05) continue;
      window(p, at, foot + 0.95, s * z, s === 1 ? "front" : "back");
    }
  door(p, doorAt, foot, z, "front", doorTint, 1.7);
}
function board(
  p: Plot,
  right: number,
  up: number,
  front: number,
  text: string,
  w: number,
  h: number,
  back: string = paint.ink,
  ink: string = paint.cream,
) {
  p.box("wood", right, up, front, w, h, 0.05, back);
  p.letters(text, right, up + h / 2, front + 0.032, h * 0.52, w * 0.88, ink);
}
/** A brick stack, tapered, with a course standing out near the top. */
function chimney(p: Plot, right: number, front: number, high: number) {
  p.box("brick", right, 0, front, 1, high * 0.72, 1, "#b8705a");
  p.box("brick", right, high * 0.72, front, 0.86, high * 0.28, 0.86, "#b8705a");
  p.box("brick", right, high - 0.35, front, 1, 0.16, 1, "#a8634e");
  p.round("brick", [right, high, front], [right, high + 0.35, front], 0.2, "#c07b5e", 0.17, 8);
}

function cookhouse(p: Plot) {
  hut(p, 10, 6, paint.creosote, -1);
  board(p, -1, 2.94, 3.42, "COOKHOUSE", 2.4, 0.36);
  chimney(p, -1.5, -2, 6.4);
  // The serving shelter: a lean-to of iron over the hot plates.
  for (const x of [-2.4, 2.4]) {
    p.box("wood", x + 1.2, 0, 6, 0.14, 2.2, 0.14, paint.post);
    p.beam("wood", [x + 1.2, 2.62, 3.1], [x + 1.2, 2.22, 6.3], 0.09, 0.12, paint.post);
    p.beam("wood", [x + 1.2, 1.6, 6], [x + 1.2, 2.3, 5.2], 0.07, 0.07, paint.post);
  }
  iron(p, -1.6, 4, [2.72, 3.1], [2.28, 6.45]);
  p.box("wood", 1.2, 0.84, 5, 4.4, 0.07, 0.8, pick(paint.plank, 3));
  for (const x of [-0.8, 1.2, 3.2]) p.box("wood", x, 0, 5, 0.09, 0.84, 0.7, paint.post);
  for (const [k, x] of [-0.3, 0.7, 1.7].entries()) {
    // Dixies: oval camp kettles with their lids.
    p.round("iron", [x, 0.91, 5], [x, 1.24, 5], 0.24, paint.black, 0.26, 9);
    p.round("iron", [x, 1.24, 5], [x, 1.3, 5], 0.27, paint.iron, 0.1, 9);
    if (k === 1) p.box("wood", x + 0.7, 0.91, 5.1, 0.5, 0.1, 0.34, pick(paint.old, k), 0.3);
  }
  // Coal in its bin and split logs against the wall.
  p.box("wood", -4.1, 0, 3.7, 1.6, 0.7, 0.07, pick(paint.old, 2));
  p.box("fort-stone", -4.1, 0, 3.35, 1.5, 0.55, 0.6, "#44423f");
  for (let i = 0; i < 12; i++) {
    const row = i % 6,
      up = 0.12 + Math.floor(i / 6) * 0.22;
    p.round("wood", [3.6 + row * 0.23, up, 3.2], [3.6 + row * 0.23, up, 3.9], 0.11, pick(paint.old, i), 0.1, 6);
  }
}
/** Sheets of corrugated iron from one eave to the other, right from `x0` for `wide`. */
function iron(p: Plot, x0: number, wide: number, high: [number, number], low: [number, number], tint = "#8d8f86") {
  const n = Math.round(wide / 0.12);
  for (let k = 0; k < n; k++) {
    const a = x0 + (k / n) * (wide + 1.6),
      b = x0 + ((k + 1) / n) * (wide + 1.6),
      ya = k % 2 ? 0.04 : 0,
      yb = k % 2 ? 0 : 0.04,
      t = grainOf(Math.floor(k / 7) + x0) > 0.8 ? "#8f7a62" : tint,
      quad: P3[] = [
        [a, high[0] + ya, high[1]],
        [b, high[0] + yb, high[1]],
        [b, low[0] + yb, low[1]],
        [a, low[0] + ya, low[1]],
      ];
    p.sheet("iron", quad, t);
  }
}

function stores(p: Plot) {
  hut(p, 10, 6, paint.creosote, 1);
  board(p, 1, 2.94, 3.42, "QUARTERMASTER", 2.6, 0.34);
  for (let k = 0; k < 8; k++) {
    const row = k > 4 ? 1 : 0;
    crate(p, -4.4 + (k % 5) * 0.78 + row * 0.4, row * 0.52, 3.75, 0.72, 0.5, 0.6, k + 3, (grainOf(k) - 0.5) * 0.12);
  }
  for (const [k, x] of [2.7, 3.4, 4.1].entries()) barrel(p, x, 3.75 + (k % 2) * 0.12, k);
  // Bales of blankets under the window.
  for (let k = 0; k < 3; k++) p.box("fabric", 4.5, k * 0.36, 5.1, 0.9 - k * 0.1, 0.36, 0.6, ["#7c7a6c", "#8a7f69", "#74776a"][k], k * 0.1);
  handcart(p, -2.6, 5.6);
}
function barrel(p: Plot, right: number, front: number, n: number) {
  const tint = pick(paint.old, n);
  p.round("wood", [right, 0, front], [right, 0.45, front], 0.26, tint, 0.32, 10);
  p.round("wood", [right, 0.45, front], [right, 0.9, front], 0.32, tint, 0.26, 10);
  for (const y of [0.12, 0.74])
    p.round("iron", [right, y, front], [right, y + 0.06, front], y < 0.4 ? 0.295 : 0.29, paint.black, 0.3, 10, false);
}
function handcart(p: Plot, right: number, front: number) {
  for (const s of [-1, 1]) cartwheel(p, right + s * 0.62, front, 0.5);
  p.box("wood", right, 0.62, front, 1.1, 0.08, 1.8, pick(paint.plank, 8));
  for (const s of [-1, 1]) {
    p.box("wood", right + s * 0.52, 0.7, front, 0.05, 0.28, 1.8, pick(paint.plank, 9));
    p.beam("wood", [right + s * 0.45, 0.66, front + 0.8], [right + s * 0.45, 0.12, front + 2], 0.06, 0.06, paint.post);
  }
}

function canteen(p: Plot) {
  hut(p, 14, 6.5, paint.green, 0, "#8a3b2f");
  board(p, 0, 2.94, 3.67, "CANTEEN", 2.2, 0.4, "#7d2c25");
  // The red triangle that every man of the war knew.
  const c = p.at(3.6, 3.25, 3.75);
  p.j.disc(c, p.yaw, 0.72, paint.white);
  p.face(
    "plaster",
    [
      [3.05, 3.55, 3.77],
      [4.15, 3.55, 3.77],
      [3.6, 2.68, 3.77],
    ],
    paint.red,
    [3.6, 3.2, 0],
  );
  chimney(p, 5.4, -1.8, 5.6);
  // Trestle tables and forms out in the sun, with mugs left on them.
  for (const [i, x] of [-4.2, 0.6, 5].entries()) {
    const z = 6.3;
    p.box("wood", x, 0.74, z, 2.4, 0.05, 0.8, pick(paint.plank, i));
    for (const s of [-1, 1]) {
      p.beam("wood", [x + s * 0.9, 0, z - 0.34], [x + s * 0.9, 0.74, z + 0.2], 0.07, 0.07, paint.post);
      p.beam("wood", [x + s * 0.9, 0, z + 0.34], [x + s * 0.9, 0.74, z - 0.2], 0.07, 0.07, paint.post);
      p.box("wood", x, 0.42, z + s * 0.78, 2.4, 0.05, 0.28, pick(paint.plank, i + 9));
      for (const e of [-1, 1]) p.box("wood", x + e * 0.95, 0, z + s * 0.78, 0.06, 0.42, 0.24, paint.post);
    }
    for (let k = 0; k < 4; k++) {
      const mx = x - 0.9 + k * 0.55 + grainOf(i * 5 + k) * 0.2,
        mz = z + (k % 2 ? 0.2 : -0.18);
      p.round("iron", [mx, 0.79, mz], [mx, 0.89, mz], 0.045, k % 3 ? paint.white : "#7d93a3", 0.045, 7);
    }
  }
}

// The medical marquee: long canvas walls, a ridge on two poles, and its cross.
function marquee(p: Plot) {
  const x = 4.6,
    z = 2.6,
    wall = 1.75,
    top = 3.6,
    bays = 6,
    tint = (k: number) => pick(paint.canvas, k * 5 + 3);
  for (let k = 0; k < bays; k++) {
    const a = -x + (k / bays) * x * 2,
      b = -x + ((k + 1) / bays) * x * 2,
      m = (a + b) / 2;
    for (const s of [-1, 1]) {
      const open = s === 1 && k === 4;
      if (open)
        p.face(
          cloth,
          [
            [a, 0, z - 0.12],
            [b, 0, z - 0.12],
            [b, wall, z - 0.12],
            [a, wall, z - 0.12],
          ],
          "#3a342a",
          [0, 1, 0],
        );
      else
        p.face(
          cloth,
          [
            [a, 0, s * z],
            [b, 0, s * z],
            [b, wall, s * (z + 0.05)],
            [a, wall, s * (z + 0.05)],
          ],
          tint(k + s),
          [0, 1, 0],
        );
      // The roof sags between its ropes.
      p.face(
        cloth,
        [
          [a, wall - 0.05, s * (z + 0.2)],
          [m, wall - 0.12, s * (z + 0.2)],
          [m, top - 0.06, 0],
          [a, top, 0],
        ],
        tint(k + s),
        [0, 0, 0],
      );
      p.face(
        cloth,
        [
          [m, wall - 0.12, s * (z + 0.2)],
          [b, wall - 0.05, s * (z + 0.2)],
          [b, top, 0],
          [m, top - 0.06, 0],
        ],
        tint(k + s),
        [0, 0, 0],
      );
      p.round(cloth, [a, wall, s * (z + 0.2)], [a, 0.05, s * (z + 1.7)], 0.014, paint.rope, 0.014, 3, false);
      p.box("wood", a, 0, s * (z + 1.7), 0.06, 0.2, 0.06, paint.post);
    }
  }
  for (const e of [-1, 1]) {
    p.face(
      cloth,
      [
        [e * x, 0, -z],
        [e * x, 0, z],
        [e * x, wall, z],
        [e * x, wall, -z],
      ],
      tint(e + 9),
      [0, 1, 0],
    );
    p.face(
      cloth,
      [
        [e * x, wall, -z],
        [e * x, wall, z],
        [e * x, top, 0],
      ],
      tint(e + 12),
      [0, 1, 0],
    );
    p.round("wood", [e * x * 0.8, top - 0.2, 0], [e * x * 0.8, top + 0.4, 0], 0.05, paint.post);
  }
  p.box(cloth, -1.3, 0.35, z + 0.05, 1.3, 1.25, 0.02, paint.white);
  p.box(cloth, -1.3, 0.8, z + 0.065, 1, 0.34, 0.02, paint.red);
  p.box(cloth, -1.3, 0.47, z + 0.07, 0.34, 1, 0.02, paint.red);
  // Stretchers stacked on their feet by the way in.
  for (let k = 0; k < 3; k++) {
    const y = 0.14 + k * 0.2;
    p.box(cloth, 3.9, y, z + 1.1, 0.6, 0.03, 1.8, "#8b8a70");
    for (const s of [-1, 1]) p.beam("wood", [3.9 + s * 0.3, y, z], [3.9 + s * 0.3, y, z + 2.2], 0.045, 0.045, pick(paint.plank, k));
  }
}

function waterTower(p: Plot) {
  const r = 1.45;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) p.beam("wood", [sx * (r + 0.3), 0, sz * (r + 0.3)], [sx * r, 5, sz * r], 0.24, 0.24, paint.post);
  for (const s of [-1, 1]) {
    for (const [a, b] of [
      [0.2, 2.5],
      [2.6, 4.8],
    ]) {
      const w = r + 0.28 - a * 0.05,
        v = r + 0.28 - b * 0.05;
      p.beam("wood", [-w, a, s * w], [v, b, s * v], 0.07, 0.14, pick(paint.old, a));
      p.beam("wood", [w, a, s * w], [-v, b, s * v], 0.07, 0.14, pick(paint.old, b));
      p.beam("wood", [s * w, a, -w], [s * v, b, v], 0.07, 0.14, pick(paint.old, a + 3));
      p.beam("wood", [s * w, a, w], [s * v, b, -v], 0.07, 0.14, pick(paint.old, b + 3));
    }
    p.box("wood", 0, 2.45, s * (r + 0.16), 3.4, 0.18, 0.14, paint.post);
    p.box("wood", s * (r + 0.16), 2.45, 0, 0.14, 0.18, 3.4, paint.post);
  }
  p.box("wood", 0, 5, 0, 4, 0.16, 4, pick(paint.old, 6));
  p.box("iron", 0, 5.16, 0, 3.6, 2, 3.6, "#6d7169");
  // Flanged plates, bolted.
  for (const s of [-1, 1])
    for (const k of [-1.8, -0.6, 0.6, 1.8]) {
      p.box("iron", k, 5.16, s * 1.82, 0.09, 2, 0.07, "#5b5f58");
      p.box("iron", s * 1.82, 5.16, k, 0.07, 2, 0.09, "#5b5f58");
    }
  for (const y of [5.16, 6.12, 7.1]) p.box("iron", 0, y, 0, 3.76, 0.09, 3.76, "#5b5f58");
  p.round("iron", [1.2, 0.4, 0], [1.2, 5.1, 0], 0.08, paint.black);
  p.round("iron", [1.2, 0.5, 0], [2.1, 0.5, 0], 0.07, paint.black);
  p.round("fabric", [2.1, 0.5, 0], [2.25, 0.08, 0.1], 0.08, "#6b5f4c");
  for (const s of [-1, 1]) p.beam("wood", [-0.6 + s * 0.22, 0, 2.2], [-0.6 + s * 0.22, 5.4, 1.9], 0.06, 0.08, paint.post);
  for (let k = 1; k < 14; k++) p.box("wood", -0.6, k * 0.38, 2.2 - k * 0.021, 0.44, 0.05, 0.05, paint.post);
}

function gate(j: Joinery, map: MapDefinition) {
  const { insetZ, gate: g } = campLayout.hedge,
    p = new Plot(j, g.x, ground(map, g.x, insetZ), insetZ, Math.PI);
  for (const s of [-1, 1]) {
    p.box("brick", s * g.half, 0, 0, 0.8, 2.4, 0.8, "#b8705a");
    p.box("fort-concrete", s * g.half, 2.4, 0, 1, 0.16, 1, "#cfc7b4");
    p.box("fort-concrete", s * g.half, 2.56, 0, 0.62, 0.16, 0.62, "#cfc7b4");
    // Five-barred, swung back outside.
    for (let bar = 0; bar < 5; bar++)
      p.beam("wood", [s * g.half, 0.3 + bar * 0.25, -0.4], [s * (g.half + 0.3), 0.3 + bar * 0.25, -3], 0.05, 0.1, paint.white);
    p.beam("wood", [s * g.half, 0.3, -0.4], [s * (g.half + 0.3), 1.3, -3], 0.05, 0.09, paint.white);
    p.beam("wood", [s * (g.half + 0.3), 0.15, -3], [s * (g.half + 0.3), 1.45, -3], 0.09, 0.09, paint.white);
  }
  p.box("wood", -g.half - 2.4, 1.3, 2.4, 2.8, 0.8, 0.07, paint.ink);
  p.letters("BRITISH", -g.half - 2.4, 1.9, 2.44, 0.22, 2.5, paint.cream);
  p.letters("RECRUIT DEPOT", -g.half - 2.4, 1.52, 2.44, 0.22, 2.5, paint.cream);
  for (const x of [-1.3, 1.3]) p.box("wood", -g.half - 2.4 + x, 0, 2.35, 0.12, 2.3, 0.12, paint.post);
  // The sentry box, painted in slanting bands.
  const box = new Plot(j, g.x + g.half + 1.6, ground(map, g.x + g.half + 1.6, insetZ - 1.4), insetZ - 1.4, Math.PI);
  box.box("wood", 0, 0, -0.5, 1.1, 2.3, 0.06, pick(paint.creosote, 1));
  for (const s of [-1, 1]) {
    box.box("wood", s * 0.53, 0, 0, 0.06, 2.3, 1.05, paint.white);
    for (let k = 0; k < 4; k++)
      box.face(
        "wood",
        [
          [s * 0.565, 0.1 + k * 0.56, -0.5],
          [s * 0.565, 0.38 + k * 0.56, -0.5],
          [s * 0.565, 0.68 + k * 0.5, 0.5],
          [s * 0.565, 0.4 + k * 0.5, 0.5],
        ],
        paint.red,
        [0, 1, 0],
      );
  }
  box.box("wood", 0, 2.06, 0.5, 1.1, 0.24, 0.06, paint.white);
  for (const s of [-1, 1])
    box.face(
      "wood",
      [
        [0, 2.8, 0.68],
        [0, 2.8, -0.68],
        [s * 0.72, 2.24, -0.68],
        [s * 0.72, 2.24, 0.68],
      ],
      pick(paint.felt, s),
      [0, 0, 0],
    );
  for (const e of [-0.52, 0.52])
    box.face(
      "wood",
      [
        [-0.55, 2.3, e],
        [0.55, 2.3, e],
        [0, 2.74, e],
      ],
      paint.white,
      [0, 2.4, 0],
    );
}
