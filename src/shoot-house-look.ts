// How the shoot house looks (its plan is src/shoot-house-map.ts): a stage set
// of a German strongpoint, knocked together by the depot's pioneers. Sawn
// planks on posts, canvas painted as brick and lime, cut-out gables on
// struts, big painted numbers over each way through.
import { groundHeight, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { grainOf, Joinery, type P3 } from "./joinery";
import {
  houseArea,
  houseBeam,
  houseBell,
  houseBench,
  houseDrawn,
  houseGantry,
  houseLoft,
  housePit,
  houseRope,
  houseRows,
  houseStair,
  houseTower,
  houseWalls,
  sap,
  wallThickness,
  type HouseWall,
} from "./shoot-house-map";
import { formatTrialTime, trialMedals } from "./training-trial";

const planks = ["#b99b70", "#ad8e63", "#c2a57b", "#a58659", "#b59569"],
  old = ["#8c7350", "#7e6645", "#957b57"],
  post = "#6f5637",
  dark = "#54412b",
  rope = "#c9b283",
  cream = "#ece3c8",
  ink = "#2a2a24",
  oxide = "#a8432f",
  brick = ["#c4705a", "#b9674f", "#c97a62"],
  lime = ["#e2d9c0", "#dcd2b8", "#e6dfc9"],
  hessian = ["#a8946a", "#9d8a61", "#b19e75"],
  iron = "#59605f",
  brass = "#c79a46";
const pick = (list: readonly string[], n: number) => list[Math.floor(grainOf(n) * list.length)];

/** The kit's own boxes, which it draws whole. */
export const houseDraws = (id: string | undefined) => !!id?.startsWith(houseDrawn);

export function shootHouseLook(map: MapDefinition): Joinery {
  const j = new Joinery();
  for (const [i, w] of houseWalls.entries()) wall(j, w, i);
  ways(j);
  tower(j);
  gantry(j);
  loft(j);
  trench(j);
  gunPit(j);
  farmhouse(j);
  scenery(j);
  dugout(j);
  finish(j, map);
  return j;
}

// --- Walls --------------------------------------------------------------------
function wall(j: Joinery, w: HouseWall, n: number) {
  const alongX = w.from.z === w.to.z,
    a = alongX ? w.from.x : w.from.z,
    b = alongX ? w.to.x : w.to.z,
    line = alongX ? w.from.z : w.from.x,
    foot = w.base ?? 0,
    top = w.h + foot,
    rand = (k: number) => grainOf(n * 53 + k);
  // A point `u` along the wall, `out` to one side of its middle.
  const at = (u: number, y: number, out: number): P3 => (alongX ? [u, y, line + out] : [line + out, y, u]);
  const t = wallThickness;
  const edge = alongX ? line === houseArea.z0 || line === houseArea.z1 : line === houseArea.x0 || line === houseArea.x1,
    // The back of the outer walls is the side the camp sees.
    back = alongX ? (line === houseArea.z0 ? -1 : 1) : line === houseArea.x0 ? -1 : 1;

  if (w.finish === "plank") {
    const course = 0.225,
      rows = Math.round(w.h / course);
    for (let r = 0; r < rows; r++) {
      const h = w.h / rows;
      let u = a - rand(r) * 1.4;
      for (let k = 0; u < b; k++) {
        const to = u + 1.9 + rand(r * 17 + k) * 1.1,
          p = Math.max(a, u),
          q = Math.min(b, to);
        if (q - p > 0.04) {
          const thick = t * (0.5 + rand(r * 7 + k * 3) * 0.16),
            y = foot + (r + 0.5) * h,
            lip = r === rows - 1 ? rand(k + 91) * 0.09 : 0;
          j.beam(
            "wood",
            at(p + 0.006, y - lip / 2, 0),
            at(q - 0.006, y - lip / 2, 0),
            alongX ? thick : thick,
            h - 0.012 - lip,
            pick(rand(r + k * 5) > 0.93 ? old : planks, n * 31 + r * 13 + k),
          );
        }
        u = to;
      }
    }
  } else {
    const list = w.finish === "brick" ? brick : w.finish === "lime" ? lime : hessian,
      surface = w.finish === "brick" ? "brick" : w.finish === "lime" ? "limewash" : "fabric",
      n0 = Math.max(1, Math.round((b - a) / 1.8)),
      wide = (b - a) / n0;
    for (let k = 0; k < n0; k++)
      for (const side of [-1, 1]) {
        // Each length of canvas is tacked to its frame, and one or two have come adrift at a corner.
        const u0 = a + k * wide,
          u1 = u0 + wide,
          o = side * t * 0.34,
          loose = rand(k * 5 + side) > 0.82 ? 0.5 : 0,
          corners: P3[] = [
            at(u0, foot, o),
            at(u1, foot, o),
            at(u1, top - loose, o),
            at(u1 - loose * 0.8, top - 0.02, o),
            at(u0, top - 0.02, o),
          ];
        j.face(surface, corners, pick(list, n * 7 + k * 3 + side), at((u0 + u1) / 2, foot + 1, 0));
        if (loose) {
          j.beam("wood", at(u1 - 0.7, top - 0.12, 0), at(u1, top - 0.12, 0), 0.05, 0.16, pick(planks, k));
          j.beam("wood", at(u1 - 0.5, top - 0.36, 0), at(u1, top - 0.36, 0), 0.05, 0.16, pick(planks, k + 3));
          j.sheetOf(
            surface,
            [at(u1 - 0.4, top - 0.04, o), at(u1 - 0.02, top - 0.5, o), at(u1 - 0.34, top - 0.52, o + side * 0.13)],
            pick(list, k),
          );
        }
        if (w.finish === "lime") {
          // A dado of brown paint, as every French farm kitchen had.
          j.face(
            "plaster",
            [
              at(u0, foot, o + side * 0.004),
              at(u1, foot, o + side * 0.004),
              at(u1, foot + 0.95, o + side * 0.004),
              at(u0, foot + 0.95, o + side * 0.004),
            ],
            "#a28463",
            at(u0, foot, 0),
          );
          j.beam("wood", at(u0, foot + 0.97, o + side * 0.015), at(u1, foot + 0.97, o + side * 0.015), 0.03, 0.06, post);
        }
      }
    j.beam("wood", at(a, top + 0.03, 0), at(b, top + 0.03, 0), t, 0.07, pick(old, n));
    j.beam("wood", at(a, foot + 0.05, 0), at(b, foot + 0.05, 0), t * 1.05, 0.1, pick(old, n + 1));
  }

  // Posts every couple of metres, on the side the runner doesn't brush against.
  const posts = Math.max(1, Math.round((b - a) / 2.3));
  const side = edge ? back : n % 2 ? 1 : -1;
  if (w.h > 1.6 && w.base === undefined)
    for (let k = 0; k <= posts; k++) {
      const u = a + 0.06 + ((b - a - 0.12) * k) / posts,
        o = side * (t / 2 + 0.01),
        up = top + 0.08 + rand(k + 40) * 0.16;
      j.beam("wood", at(u, 0, o), at(u, up, o), 0.1, 0.1, post);
      if (edge && k < posts) {
        // Shores hold the outer walls up against the wind.
        j.beam("wood", at(u, top - 0.5, o + side * 0.04), at(u, 0, o + side * 1.25), 0.08, 0.1, dark);
        j.box("wood", ...at(u, 0, o + side * 1.3), 0.12, 0.3, 0.12, dark);
        if (k % 2 === 0)
          j.beam(
            "wood",
            at(u, 0.4, o + side * 0.06),
            at(u + (b - a - 0.12) / posts, top - 0.4, o + side * 0.06),
            0.03,
            0.14,
            pick(old, k + n),
          );
      }
    }
}

// --- The way through: a frame, a number and an arrow over each opening ---------
/** Every way from one position into the next. `yaw` is the way a man reading the number looks out from it. */
const doors: readonly (Vec & { n: string; wide: number; axis: "x" | "z"; faces: number; word: string })[] = [
  { n: "2", x: 3, z: -45.5, wide: 3, axis: "z", faces: Math.PI / 2, word: "FARMYARD" },
  { n: "3", x: -5.9, z: houseRows.spine, wide: 2.4, axis: "x", faces: 0, word: "GUN PIT" },
  { n: "4", x: 4, z: -64.5, wide: 1.6, axis: "z", faces: -Math.PI / 2, word: "FARMHOUSE" },
  { n: "5", x: 16, z: -64.2, wide: 1.8, axis: "z", faces: -Math.PI / 2, word: "LOFT" },
  { n: "6", x: 25.7, z: houseRows.lane, wide: 2.2, axis: "x", faces: 0, word: "DROP" },
  { n: "7", x: 4, z: -69.15, wide: 1.7, axis: "z", faces: Math.PI / 2, word: "DUGOUT" },
];
function ways(j: Joinery) {
  for (const d of doors) {
    const lift = d.n === "6" ? houseLoft.floor : 0,
      head = 2.12 + lift,
      out: P3 = [Math.sin(d.faces), 0, Math.cos(d.faces)],
      along = (u: number, y: number, o: number): P3 => (d.axis === "x" ? [d.x + u, y, d.z + out[2] * o] : [d.x + out[0] * o, y, d.z + u]);
    for (const s of [-1, 1]) j.beam("wood", along((s * d.wide) / 2, lift, 0), along((s * d.wide) / 2, head + 0.5, 0), 0.14, 0.2, dark);
    j.beam("wood", along(-d.wide / 2 - 0.15, head, 0), along(d.wide / 2 + 0.15, head, 0), 0.2, 0.16, dark);
    // A cream board with the number in a red round and the name beside it.
    const wide = Math.max(1.75, Math.min(2.5, d.wide)),
      y = head + 0.36,
      yaw = d.faces,
      // The reader's right.
      r = (u: number) => {
        const x = Math.cos(yaw) * u,
          z = -Math.sin(yaw) * u;
        return [d.x + x + out[0] * 0.13, y, d.z + z + out[2] * 0.13] as P3;
      };
    j.beam("wood", along(-wide / 2, y, 0.08), along(wide / 2, y, 0.08), 0.05, 0.52, cream);
    const [bx, , bz] = r(-wide / 2 + 0.32);
    j.disc([bx, y, bz], yaw, 0.21, oxide);
    j.letters(d.n, [bx + out[0] * 0.006, y, bz + out[2] * 0.006], yaw, 0.29, 0.3, cream);
    j.letters(d.word, r(0.25), yaw, 0.2, wide - 0.85, ink);
  }
  // White arrows where the way turns: along the yard, round the farmhouse, down the lane.
  arrow(j, [-1.5, 1.75, houseArea.z1 - 0.1], Math.PI, 1);
  arrow(j, [-7.88, 1.75, -48.2], Math.PI / 2, -1);
  arrow(j, [9.9, 1.6, -61.6], -Math.PI / 2, -1);
  arrow(j, [12.4, 1.75, -65.89], 0, 1);
  arrow(j, [27.88, 1.4, -68.8], -Math.PI / 2, 1);
  arrow(j, [16, 1.75, houseArea.z0 + 0.1], 0, -1);
}
/** A painted arrow on a wall it faces out of along `yaw`; `way` 1 points to its reader's right. */
function arrow(j: Joinery, at: P3, yaw: number, way: 1 | -1) {
  const r: P3 = [Math.cos(yaw) * way, 0, -Math.sin(yaw) * way],
    p = (u: number, v: number): P3 => [at[0] + r[0] * u, at[1] + v, at[2] + r[2] * u],
    behind: P3 = [at[0] - Math.sin(yaw), at[1], at[2] - Math.cos(yaw)];
  j.face("plaster", [p(-0.55, -0.07), p(0.2, -0.07), p(0.2, 0.07), p(-0.55, 0.07)], cream, behind);
  j.face("plaster", [p(0.16, -0.23), p(0.56, 0), p(0.16, 0.23)], cream, behind);
}

// --- The tower and its rope -----------------------------------------------------
function tower(j: Joinery) {
  const t = houseTower,
    x0 = t.x - t.w / 2,
    x1 = t.x + t.w / 2,
    z0 = t.z - t.d / 2,
    z1 = t.z + t.d / 2,
    roof = t.floor + 2.75;
  for (const x of [x0 + 0.12, x1 - 0.12])
    for (const z of [z0 + 0.12, z1 - 0.12]) j.beam("wood", [x, 0, z], [x, roof + (x < t.x ? 0.35 : 0), z], 0.2, 0.2, post);
  // Cross braces below the deck, but for the side the course runs past.
  for (const z of [z0 + 0.12, z1 - 0.12]) {
    j.beam("wood", [x0 + 0.1, 0.3, z], [x1 - 0.1, t.floor - 0.4, z], 0.07, 0.16, pick(old, z));
    j.beam("wood", [x1 - 0.1, 0.3, z], [x0 + 0.1, t.floor - 0.4, z], 0.07, 0.16, pick(old, z + 1));
  }
  j.beam("wood", [x1 - 0.12, 0.3, z0], [x1 - 0.12, t.floor - 0.4, z1], 0.07, 0.16, pick(old, 5));
  for (const z of [z0 + 0.1, t.z, z1 - 0.1]) j.beam("wood", [x0 - 0.1, t.floor - 0.27, z], [x1 + 0.1, t.floor - 0.27, z], 0.14, 0.2, dark);
  j.deck("floorboards", x0, z0, x1, z1, t.floor - 0.12, 0.12, planks, "x", 0.22);
  // Rails: two bars and a kick board, with the depot's own name to the road.
  const rail = (a: P3, b: P3) => {
    for (const [y, h] of [
      [1, 0.09],
      [0.55, 0.12],
      [0.1, 0.2],
    ])
      j.beam("wood", [a[0], t.floor + y, a[2]], [b[0], t.floor + y, b[2]], 0.06, h, pick(planks, a[0] + b[2] + y));
  };
  rail([x0, 0, z0 + 0.05], [x1, 0, z0 + 0.05]);
  rail([x0, 0, z1 - 0.05], [x1, 0, z1 - 0.05]);
  rail([x1 - 0.05, 0, z0], [x1 - 0.05, 0, z1]);
  for (const s of [-1, 1]) {
    const z = t.z - 0.5 + s * 1.75;
    rail([x0 + 0.05, 0, z - 0.75], [x0 + 0.05, 0, z + 0.75]);
    j.beam("wood", [x0 + 0.05, t.floor, t.z - 0.5 + s], [x0 + 0.05, t.floor + 1.05, t.z - 0.5 + s], 0.1, 0.1, post);
  }
  j.beam("plaster", [x0 + 0.03, t.floor + 0.02, t.z - 1.5], [x0 + 0.03, t.floor + 0.02, t.z + 0.5], 0.16, 0.05, oxide);
  // Corrugated iron over his head.
  const sheets = 9;
  for (let i = 0; i < sheets; i++) {
    const a = z0 - 0.35 + (i * (t.d + 0.7)) / sheets,
      b = a + (t.d + 0.7) / sheets + 0.03;
    j.beam(
      "iron",
      [x0 - 0.45, roof + 0.44, (a + b) / 2],
      [x1 + 0.4, roof + 0.04, (a + b) / 2],
      b - a,
      0.03 + (i % 2) * 0.03,
      i % 3 ? "#8d9793" : "#97928a",
    );
  }
  // The gibbet and the rope, hung clear of the deck.
  const r = houseRope;
  for (const z of [r.z - 0.9, r.z + 0.9]) j.beam("wood", [x0 + 0.1, roof + 0.18, z], [r.x - 0.35, roof + 0.18, z], 0.14, 0.18, dark);
  j.beam("wood", [r.x, roof + 0.3, r.z - 1.1], [r.x, roof + 0.3, r.z + 1.1], 0.18, 0.18, dark);
  j.round("fabric", [r.x, roof + 0.36, r.z], [r.x, r.foot + 0.12, r.z], 0.027, rope, 0.027, 6);
  for (let y = r.foot + 0.5; y < roof; y += 0.95) j.round("fabric", [r.x, y, r.z], [r.x, y + 0.09, r.z], 0.052, "#b59c6b", 0.045, 6);
  for (const y of [0.36, 0.42]) j.round("fabric", [r.x, roof + y - 0.12, r.z], [r.x, roof + y - 0.06, r.z], 0.13, "#b59c6b", 0.13, 8);
  // The bench of weapons, and a coat hook's worth of clutter.
  const b = houseBench;
  j.deck("floorboards", b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, t.floor + b.h - 0.06, 0.06, planks, "x", 0.2);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      j.beam(
        "wood",
        [b.x + x * (b.w / 2 - 0.1), t.floor, b.z + z * (b.d / 2 - 0.07)],
        [b.x + x * (b.w / 2 - 0.1), t.floor + b.h - 0.06, b.z + z * (b.d / 2 - 0.07)],
        0.08,
        0.08,
        post,
      );
  j.box("wood", x1 - 0.7, t.floor, t.z + 1.9, 0.75, 0.4, 0.5, old[1]);
  j.box("wood", x1 - 0.65, t.floor + 0.4, t.z + 1.95, 0.5, 0.26, 0.36, planks[2], 0.3);
  // The name of the place, to the road and to the course.
  j.beam("wood", [x1 + 0.06, t.floor + 0.62, t.z - 2.4], [x1 + 0.06, t.floor + 0.62, t.z + 2.4], 0.05, 0.82, cream);
  j.letters("SHOOT HOUSE", [x1 + 0.1, t.floor + 0.62, t.z], Math.PI / 2, 0.52, 4.4, ink);
  j.beam("wood", [t.x - 2, t.floor + 0.6, z1 + 0.06], [t.x + 2, t.floor + 0.6, z1 + 0.06], 0.05, 0.76, cream);
  j.letters("SHOOT HOUSE", [t.x, t.floor + 0.6, z1 + 0.1], 0, 0.46, 3.6, ink);
  // The number one, down in the sap where the rope lands.
  // A ladder up the back, the way he came.
  for (const s of [-0.26, 0.26]) j.beam("wood", [x1 + 0.75, 0, t.z + 1.8 + s], [x1 + 0.08, t.floor + 0.9, t.z + 1.8 + s], 0.07, 0.09, post);
  for (let k = 1; k < 13; k++) {
    const f = (k * 0.36) / (t.floor + 0.9);
    j.beam("wood", [x1 + 0.75 - 0.67 * f, k * 0.36, t.z + 1.52], [x1 + 0.75 - 0.67 * f, k * 0.36, t.z + 2.08], 0.05, 0.05, planks[3]);
  }
}

// --- The sergeant's gantry --------------------------------------------------------
function gantry(j: Joinery) {
  const g = houseGantry,
    z0 = g.z - g.w / 2,
    z1 = g.z + g.w / 2;
  j.deck("floorboards", g.x0, z0, g.x1, z1, g.floor - 0.07, 0.07, planks, "x", 0.18);
  for (let x = g.x0 + 0.3; x <= g.x1; x += 2.72) {
    j.beam("wood", [x, g.floor - 0.14, z0 - 0.1], [x, g.floor - 0.14, z1 + 0.1], 0.12, 0.14, dark);
    for (const z of [z0 - 0.02, z1 + 0.02]) {
      j.beam("wood", [x, g.floor - 0.2, z], [x, g.floor + 1.02, z], 0.08, 0.08, post);
      // Raking struts down to the wall's own posts.
      j.beam("wood", [x, g.floor - 0.2, z], [x, g.floor - 0.95, g.z + Math.sign(z - g.z) * 0.1], 0.07, 0.09, dark);
    }
  }
  for (const z of [z0 - 0.02, z1 + 0.02])
    for (const y of [0.52, 1]) j.beam("wood", [g.x0, g.floor + y, z], [g.x1, g.floor + y, z], 0.05, 0.09, pick(planks, y * 9 + z));
}

// --- The loft: stair, deck and rails ------------------------------------------------
function loft(j: Joinery) {
  const l = houseLoft,
    s = houseStair,
    foot = s.z - s.d / 2,
    head = s.z + s.d / 2;
  for (let i = 0; i < s.steps; i++) {
    const x = s.x0 + i * s.run,
      y = (i + 1) * s.rise;
    j.box("wood", x + s.run / 2, y - 0.05, s.z, s.run + 0.05, 0.05, s.d, pick(planks, i + 60));
    j.box("wood", x + 0.02, y - s.rise, s.z, 0.03, s.rise - 0.04, s.d - 0.02, pick(old, i));
  }
  const end = s.x0 + s.steps * s.run;
  // Board the open side under the treads.
  for (let i = 0; i < s.steps; i++)
    j.box("wood", s.x0 + (i + 0.5) * s.run, 0, head - 0.02, s.run, (i + 1) * s.rise - 0.05, 0.04, pick(planks, i + 80));
  const rail = (a: P3, b: P3, posts: number) => {
    j.beam("wood", a, b, 0.07, 0.09, planks[2]);
    j.beam("wood", [a[0], a[1] - 0.42, a[2]], [b[0], b[1] - 0.42, b[2]], 0.05, 0.09, planks[1]);
    for (let k = 0; k <= posts; k++) {
      const p = [0, 1, 2].map((q) => a[q] + ((b[q] - a[q]) * k) / posts) as P3;
      j.beam("wood", [p[0], p[1] - 0.95, p[2]], p, 0.08, 0.08, post);
    }
  };
  rail([s.x0, 1, head + 0.05], [end, l.floor + 0.95, head + 0.05], 4);
  j.deck("floorboards", l.x0, l.z0, l.x1, l.z1, l.floor - 0.06, 0.06, planks, "z", 0.2);
  for (let x = l.x0 + 0.2; x < l.x1; x += 1.1) j.beam("wood", [x, l.floor - 0.15, l.z0], [x, l.floor - 0.15, l.z1], 0.09, 0.18, dark);
  for (const x of [l.x0 + 0.1, (l.x0 + l.x1) / 2, l.x1 - 0.1]) {
    j.beam("wood", [x, 0, l.z1 - 0.12], [x, l.floor - 0.2, l.z1 - 0.12], 0.16, 0.16, post);
    if (x < l.x1 - 1) j.beam("wood", [x, 0.9, l.z1 - 0.12], [x + 0.8, l.floor - 0.24, l.z1 - 0.12], 0.07, 0.1, dark);
  }
  rail([l.x0, l.floor + 0.95, l.z1 - 0.05], [l.x1, l.floor + 0.95, l.z1 - 0.05], 4);
  rail([l.x0 + 0.05, l.floor + 0.95, head + 0.05], [l.x0 + 0.05, l.floor + 0.95, l.z1 - 0.05], 2);
  // Hay and sacks up there, against the far wall.
  for (const [x, z, a] of [
    [27.2, -61.2, 0.2],
    [27.1, -62.4, -0.1],
  ])
    j.box("fabric", x, l.floor, z, 0.95, 0.5, 0.6, "#cdb06a", a);
  // The low boards over the lane, striped so a running man sees them.
  const b = houseBeam;
  for (let k = 0; k < 9; k++)
    j.box("plaster", b.x + 0.075, b.clear + 0.01, houseArea.z0 + 0.35 + k * 0.66, 0.02, 0.24, 0.34, k % 2 ? cream : oxide);
  j.letters("GET DOWN", [b.x + 0.09, b.clear + 0.72, -69], Math.PI / 2, 0.5, 3.6, ink);
}

// --- The sap ----------------------------------------------------------------------
function trench(j: Joinery) {
  const floor = -1.45,
    inside = (x: number, z: number) => sap.some(([cx, cz, w, d]) => Math.abs(x - cx) < w / 2 - 0.01 && Math.abs(z - cz) < d / 2 - 0.01),
    ramp = (x: number, z: number) => x > 3 && x < 7.1 && Math.abs(z + 45.5) < 1.5;
  // Boards and stakes along every side that is earth.
  for (const [cx, cz, w, d] of sap)
    for (const [axis, s] of [
      ["x", -1],
      ["x", 1],
      ["z", -1],
      ["z", 1],
    ] as const) {
      const long = axis === "z" ? w : d,
        n = Math.round(long);
      for (let k = 0; k < n; k++) {
        const u = -long / 2 + (k + 0.5) * (long / n),
          x = axis === "z" ? cx + u : cx + (s * w) / 2,
          z = axis === "z" ? cz + (s * d) / 2 : cz + u,
          ox = axis === "x" ? s * 0.3 : 0,
          oz = axis === "z" ? s * 0.3 : 0;
        if (inside(x + ox, z + oz) || ramp(x + ox, z + oz)) continue;
        const half = long / n / 2,
          px = axis === "z" ? half : 0,
          pz = axis === "z" ? 0 : half,
          ix = axis === "x" ? -s * 0.05 : 0,
          iz = axis === "z" ? -s * 0.05 : 0;
        for (let r = 0; r < 5; r++) {
          const y = floor + 0.16 + r * 0.31;
          j.beam(
            "wood",
            [x - px + ix, y, z - pz + iz],
            [x + px + ix, y, z + pz + iz],
            0.05,
            0.27,
            pick(r % 2 ? old : planks, k * 5 + r + cx),
          );
        }
        if (k % 2 === 0)
          j.beam("wood", [x - px + ix * 2.6, floor, z - pz + iz * 2.6], [x - px + ix * 2.6, 0.12, z - pz + iz * 2.6], 0.09, 0.09, dark);
      }
    }
  // Duckboards down the middle.
  duckboard(j, [22.6, floor, -48.5], [14.5, floor, -48.5]);
  duckboard(j, [14.5, floor, -48], [14.5, floor, -45.6]);
  duckboard(j, [14, floor, -45.5], [7.2, floor, -45.5]);
}
function duckboard(j: Joinery, a: P3, b: P3) {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    l = Math.hypot(dx, dz),
    ux = dx / l,
    uz = dz / l;
  for (const s of [-0.24, 0.24])
    j.beam("wood", [a[0] - uz * s, a[1] + 0.03, a[2] + ux * s], [b[0] - uz * s, b[1] + 0.03, b[2] + ux * s], 0.06, 0.06, dark);
  for (let t = 0.1; t < l; t += 0.2) {
    const x = a[0] + ux * t,
      z = a[2] + uz * t;
    j.beam(
      "wood",
      [x + uz * 0.36, a[1] + 0.075, z - ux * 0.36],
      [x - uz * 0.36, a[1] + 0.075, z + ux * 0.36],
      0.12,
      0.03,
      pick(old, t * 9 + a[0]),
    );
  }
}

// --- The gun pit -------------------------------------------------------------------
function gunPit(j: Joinery) {
  const p = housePit;
  // A sham machine gun on the lip, broom handle and stovepipe, looking at the door.
  const at: P3 = [p.x - 1.9, 0.98, p.z];
  j.box("wood", at[0] + 0.25, at[1] - 0.03, at[2], 0.5, 0.1, 0.34, dark);
  j.box("iron", at[0] + 0.28, at[1] + 0.07, at[2], 0.42, 0.2, 0.14, "#3f4544");
  j.round("iron", [at[0] + 0.1, at[1] + 0.18, at[2]], [at[0] - 0.62, at[1] + 0.2, at[2]], 0.062, "#4b5250", 0.062, 9);
  j.round("iron", [at[0] - 0.62, at[1] + 0.2, at[2]], [at[0] - 0.78, at[1] + 0.2, at[2]], 0.028, "#2d3130", 0.038, 7);
  // The net behind that drops a bomb into the pit.
  const x = 3.55,
    y = 2.35;
  for (const z of [p.z - 1.9, p.z, p.z + 1.9]) j.beam("wood", [x, 0, z], [x, y + 0.1, z], 0.09, 0.09, post);
  j.beam("wood", [x, y, p.z - 1.9], [x, y, p.z + 1.9], 0.07, 0.07, post);
  for (let k = 0; k <= 15; k++) {
    const z = p.z - 1.9 + (k * 3.8) / 15;
    j.beam("fabric", [x - 0.02, 0.1, z], [x - 0.02, y, z], 0.018, 0.018, "#b9a577");
  }
  for (let k = 1; k < 9; k++) j.beam("fabric", [x - 0.02, k * 0.26, p.z - 1.9], [x - 0.02, k * 0.26, p.z + 1.9], 0.018, 0.018, "#b9a577");
  // What to do here, in red on the wall ahead of him.
  j.beam("wood", [-1.2, 1.85, -65.86], [2.6, 1.85, -65.86], 0.04, 0.8, cream);
  j.letters("BOMB THE PIT", [0.7, 1.85, -65.83], 0, 0.42, 3.4, oxide);
  // Boards round the pit's sides.
  for (const s of [-1, 1])
    for (let r = 0; r < 5; r++) {
      const h = -1.29 + r * 0.31;
      j.beam("wood", [p.x - 1.5, h, p.z + s * 1.45], [p.x + 1.5, h, p.z + s * 1.45], 0.05, 0.27, pick(old, r + s));
      j.beam("wood", [p.x + s * 1.45, h, p.z - 1.5], [p.x + s * 1.45, h, p.z + 1.5], 0.05, 0.27, pick(old, r + s + 9));
    }
}

// --- Indoors -------------------------------------------------------------------------
function farmhouse(j: Joinery) {
  const y = 0.02;
  j.deck("floorboards", 4.1, -65.9, 15.9, -54.1, y - 0.03, 0.05, ["#a98a5e", "#b2946a", "#a08157"], "x", 0.24);
  // Rafters bare to the sky, so a man looking down from the gantry sees in.
  for (let x = 5.2; x < 16; x += 1.8) j.beam("wood", [x, 2.62, -65.9], [x, 2.62, -54.1], 0.1, 0.16, x % 3.6 < 1.8 ? dark : post);
  // A dresser of painted plates and a stove, flat against the walls.
  j.box("wood", 9.72, 0, -60.8, 0.34, 1.9, 1.5, old[1]);
  for (const h of [0.95, 1.4]) {
    j.box("wood", 9.52, h, -60.8, 0.14, 0.04, 1.4, planks[2]);
    for (let k = 0; k < 4; k++) j.disc([9.5, h + 0.2, -61.3 + k * 0.34], -Math.PI / 2, 0.13, k % 2 ? cream : "#8fa3a5", 12);
  }
  j.round("iron", [4.6, 0, -61], [4.6, 0.95, -61], 0.28, iron, 0.25, 10);
  j.round("iron", [4.6, 0.95, -61], [4.6, 3.3, -61], 0.075, iron, 0.075, 8);
  // A blanket for a door in the back room, and a rack of coats.
  j.sheetOf(
    "fabric",
    [
      [15.88, 2, -57.6],
      [15.88, 2, -56.3],
      [15.8, 0.35, -56.4],
      [15.8, 0.35, -57.5],
    ],
    "#7d6f58",
  );
  frame(j, [10.12, 1.75, -59.2], Math.PI / 2, "#7d8f93");
  frame(j, [7, 1.7, -54.12], Math.PI, "#a3805a");
}
function frame(j: Joinery, at: P3, yaw: number, picture: string) {
  const r: P3 = [Math.cos(yaw), 0, -Math.sin(yaw)],
    o: P3 = [Math.sin(yaw) * 0.02, 0, Math.cos(yaw) * 0.02],
    p = (u: number, v: number, k = 1): P3 => [at[0] + r[0] * u + o[0] * k, at[1] + v, at[2] + r[2] * u + o[2] * k],
    behind: P3 = [at[0] - o[0] * 50, at[1], at[2] - o[2] * 50];
  j.face("plaster", [p(-0.36, -0.28), p(0.36, -0.28), p(0.36, 0.28), p(-0.36, 0.28)], dark, behind);
  j.face("plaster", [p(-0.29, -0.21, 1.3), p(0.29, -0.21, 1.3), p(0.29, 0.21, 1.3), p(-0.29, 0.21, 1.3)], picture, behind);
}

// --- Painted scenery ------------------------------------------------------------------
/** A flat gable on struts: a wall, its roof, and windows painted on. */
function gable(
  j: Joinery,
  axis: "x" | "z",
  line: number,
  mid: number,
  wide: number,
  eaves: number,
  rise: number,
  face: 1 | -1,
  tint: string,
  brickwork = true,
) {
  const at = (u: number, y: number, o = 0): P3 => (axis === "x" ? [mid + u, y, line + o * face] : [line + o * face, y, mid + u]),
    low = 2.66,
    behind = at(0, 3, -1),
    front = at(0, 3, 1),
    outline: P3[] = [at(-wide / 2, low), at(wide / 2, low), at(wide / 2, eaves), at(0, eaves + rise), at(-wide / 2, eaves)];
  j.face(brickwork ? "brick" : "limewash", outline, tint, behind);
  j.face(
    "wood",
    outline.map(([x, y, z]) => (axis === "x" ? [x, y, z - 0.03 * face] : [x - 0.03 * face, y, z]) as P3),
    planks[1],
    front,
    [0, 1, 0],
  );
  for (const s of [-1, 1])
    j.beam("tiles", at((s * (wide + 0.5)) / 2, eaves - 0.2, 0.03), at(0, eaves + rise + 0.08, 0.03), 0.14, 0.22, "#a5563f");
  // The struts behind.
  for (const u of [-wide / 2 + 0.2, 0, wide / 2 - 0.2]) {
    const head = eaves + (u ? 0 : rise * 0.7);
    j.beam("wood", at(u, 2.2, -0.09), at(u, head, -0.09), 0.09, 0.09, post);
  }
  painted(j, at(0, eaves + rise * 0.3, 0.012), axis === "x" ? (face > 0 ? 0 : Math.PI) : face > 0 ? Math.PI / 2 : -Math.PI / 2, 0.62, 0.72);
}
/** A window as a scene painter does it: dark panes, white bars, open shutters. */
function painted(j: Joinery, at: P3, yaw: number, w: number, h: number, shutter = "#5f7d74") {
  const r: P3 = [Math.cos(yaw), 0, -Math.sin(yaw)],
    out: P3 = [Math.sin(yaw), 0, Math.cos(yaw)],
    p = (u: number, v: number, k: number): P3 => [at[0] + r[0] * u + out[0] * k, at[1] + v, at[2] + r[2] * u + out[2] * k],
    behind: P3 = [at[0] - out[0], at[1], at[2] - out[2]],
    rect = (u0: number, u1: number, v0: number, v1: number, k: number, tint: string) =>
      j.face("plaster", [p(u0, v0, k), p(u1, v0, k), p(u1, v1, k), p(u0, v1, k)], tint, behind);
  rect(-w / 2 - 0.07, w / 2 + 0.07, -h / 2 - 0.07, h / 2 + 0.07, 0.006, cream);
  rect(-w / 2, w / 2, -h / 2, h / 2, 0.012, "#33403f");
  rect(-0.025, 0.025, -h / 2, h / 2, 0.018, cream);
  rect(-w / 2, w / 2, -0.02, 0.025, 0.018, cream);
  for (const s of [-1, 1]) {
    const u = s * (w / 2 + 0.07 + w * 0.25);
    rect(u - w * 0.23, u + w * 0.23, -h / 2 - 0.05, h / 2 + 0.05, 0.012, shutter);
    for (let k = 1; k < 5; k++)
      rect(u - w * 0.19, u + w * 0.19, -h / 2 + (k * h) / 5 - 0.012, -h / 2 + (k * h) / 5 + 0.012, 0.018, "#46605a");
  }
}
/** A cut-out tree or church on the skyline, seen over the walls from the camp and the tower. */
function cutout(
  j: Joinery,
  x: number,
  z: number,
  shape: readonly (readonly [number, number])[],
  tint: string,
  surface: "plaster" | "limewash" = "plaster",
) {
  j.sheetOf(
    surface,
    shape.map(([u, v]): P3 => [x + u, v, z]),
    tint,
  );
  j.beam("wood", [x - 0.05, 0, z - 0.08], [x - 0.05, shape.reduce((m, [, v]) => Math.max(m, v), 0) * 0.86, z - 0.08], 0.09, 0.09, post);
}
function scenery(j: Joinery) {
  // The farm: a brick front with shuttered windows, seen across the yard and from the pit.
  gable(j, "z", 3.04, -49.2, 6.4, 3.5, 2, -1, brick[1]);
  gable(j, "z", 4, -58.6, 7, 3.3, 2.3, -1, brick[0]);
  painted(j, [2.93, 1.6, -50.8], -Math.PI / 2, 0.8, 0.95);
  painted(j, [2.93, 1.6, -48.6], -Math.PI / 2, 0.8, 0.95);
  painted(j, [3.93, 1.65, -56], -Math.PI / 2, 0.8, 0.95);
  painted(j, [15.93 + 0.14, 1.65, -58], Math.PI / 2, 0.8, 0.95, "#8a5f45");
  painted(j, [15.93 + 0.14, 1.65, -61], Math.PI / 2, 0.8, 0.95, "#8a5f45");
  // A lime barn along the yard's north side, its doors painted ajar.
  const z = houseArea.z1 - 0.1;
  j.face(
    "limewash",
    [
      [-7.8, 0.05, z],
      [0.4, 0.05, z],
      [0.4, 2.64, z],
      [-7.8, 2.64, z],
    ],
    lime[1],
    [0, 1, z + 1],
  );
  gable(j, "x", houseArea.z1, -3.7, 8.2, 3.2, 2.1, -1, lime[0], false);
  j.face(
    "plaster",
    [
      [-5.1, 0.05, z - 0.01],
      [-2.5, 0.05, z - 0.01],
      [-2.5, 2.2, z - 0.01],
      [-5.1, 2.2, z - 0.01],
    ],
    "#6d4c38",
    [0, 1, z + 1],
  );
  j.face(
    "plaster",
    [
      [-3.95, 0.05, z - 0.015],
      [-3.6, 0.05, z - 0.015],
      [-3.6, 2.2, z - 0.015],
      [-3.95, 2.2, z - 0.015],
    ],
    "#2b2a25",
    [0, 1, z + 1],
  );
  for (const [a, b] of [
    [-5, -4],
    [-3.55, -2.6],
  ])
    j.beam("wood", [a, 0.25, z - 0.03], [b, 2.05, z - 0.03], 0.03, 0.12, "#4f3627");
  // A church and two poplars behind the lane, in flat paint.
  cutout(
    j,
    10.5,
    houseArea.z0 - 0.35,
    [
      [-2.6, 2.3],
      [2.4, 2.3],
      [2.4, 3.6],
      [0.7, 4.4],
      [-0.6, 4.4],
      [-0.6, 5],
      [-1.3, 7.2],
      [-2, 5],
      [-2.6, 5],
    ],
    "#c9bfa4",
    "limewash",
  );
  j.sheetOf(
    "slate",
    [
      [9.75, 5, houseArea.z0 - 0.33],
      [8.4, 5, houseArea.z0 - 0.33],
      [9.2, 7.5, houseArea.z0 - 0.33],
    ],
    "#6f7d80",
  );
  j.sheetOf(
    "tiles",
    [
      [9.9, 4.4, houseArea.z0 - 0.33],
      [11.2, 4.4, houseArea.z0 - 0.33],
      [13.1, 3.55, houseArea.z0 - 0.33],
      [9.9, 3.55, houseArea.z0 - 0.33],
    ],
    "#a5563f",
  );
  for (const [x, k] of [
    [18.2, 1],
    [20.3, 0.86],
    [4.6, 0.92],
  ])
    cutout(
      j,
      x,
      houseArea.z0 - 0.3,
      [
        [-0.35, 2.3],
        [0.35, 2.3],
        [0.85, 3.4 * k],
        [0.7, 5 * k],
        [0.05, 6.9 * k],
        [-0.62, 5.1 * k],
        [-0.8, 3.5 * k],
      ],
      k > 0.9 ? "#5f7d45" : "#547040",
    );
  // Straw trodden into the yard and the lane.
  for (let k = 0; k < 260; k++) {
    const lane = k > 160,
      x = lane ? 5 + grainOf(k) * 20 : -7.4 + grainOf(k) * 10,
      zz = lane ? -71.3 + grainOf(k + 300) * 4.6 : -53.4 + grainOf(k + 300) * 10.6,
      a = grainOf(k + 600) * 3.14,
      l = 0.05 + grainOf(k + 900) * 0.11;
    j.beam(
      "fabric",
      [x - Math.cos(a) * l, 0.012, zz - Math.sin(a) * l],
      [x + Math.cos(a) * l, 0.016, zz + Math.sin(a) * l],
      0.035 + grainOf(k + 40) * 0.05,
      0.012,
      k % 3 ? "#cdb268" : "#b99d57",
    );
  }
}

// --- The dugout ------------------------------------------------------------------------
function dugout(j: Joinery) {
  const x0 = houseArea.x0,
    x1 = 4,
    z0 = houseArea.z0,
    z1 = houseRows.lane;
  // A log roof with daylight between, and bags thrown on top.
  for (let x = x0 + 0.35, k = 0; x < x1; x += 0.52, k++)
    j.round(
      "wood",
      [x, 2.42 + grainOf(k) * 0.05, z0 - 0.2],
      [x, 2.42 + grainOf(k + 9) * 0.05, z1 + 0.2],
      0.15 + grainOf(k + 3) * 0.04,
      k % 3 ? "#7b6242" : "#6c5438",
      0.15,
      8,
    );
  for (const z of [z0 + 1.6, z1 - 1.4]) j.beam("wood", [x0, 2.2, z], [x1, 2.2, z], 0.2, 0.18, dark);
  for (const x of [x0 + 0.5, -2, x1 - 0.5])
    for (const z of [z0 + 1.6, z1 - 1.4]) if (x !== -2 || z < -69) j.beam("wood", [x, 0, z], [x, 2.15, z], 0.16, 0.16, post);
  for (let k = 0; k < 46; k++) {
    const edge = k < 30,
      x = edge ? x0 + 0.3 + (k % 15) * 0.8 : x0 + 0.6 + grainOf(k) * 11,
      z = edge ? (k < 15 ? z0 + 0.2 : z1 - 0.2) : z0 + 0.8 + grainOf(k + 70) * 4.4;
    j.box("fabric", x, 2.6, z, 0.7, 0.2, 0.36, pick(hessian, k), (grainOf(k + 20) - 0.5) * (edge ? 0.2 : 2));
  }
  // Bunks painted on the south wall and a sign from the last tenants.
  for (const y of [0.45, 1.25]) {
    j.box("wood", -5.4, y, z0 + 0.45, 1.9, 0.08, 0.7, old[0]);
    j.box("fabric", -5.4, y + 0.08, z0 + 0.45, 1.8, 0.1, 0.62, "#8d8a78");
  }
  for (const x of [-6.3, -4.5]) j.beam("wood", [x, 0, z0 + 0.8], [x, 1.7, z0 + 0.8], 0.08, 0.08, post);
  j.round("iron", [-1, 1.7, -69.4], [-1, 1.95, -69.4], 0.09, brass, 0.06, 8);
  j.round("iron", [-1, 1.95, -69.4], [-1, 2.25, -69.4], 0.01, ink, 0.01, 4);
}

// --- The dash and the bell ----------------------------------------------------------------
function finish(j: Joinery, map: MapDefinition) {
  const y = (x: number, z: number) => groundHeight(x, z, map),
    b = houseBell;
  // Ropes on iron pickets either side of the last sprint.
  for (const s of [-1, 1]) {
    const z = b.z + s * 2;
    for (let x = -8.4; x > b.x - 1; x -= 2.3) {
      j.round("iron", [x, y(x, z), z], [x, y(x, z) + 1, z], 0.022, "#4b4f4b", 0.022, 6);
      if (x - 2.3 > b.x - 1) {
        const mid = x - 1.15;
        j.beam("fabric", [x, 0.94, z], [mid, 0.82, z], 0.03, 0.03, rope);
        j.beam("fabric", [mid, 0.82, z], [x - 2.3, 0.94, z], 0.03, 0.03, rope);
      }
    }
  }
  // The banner over the line.
  const x = b.x + 1.9;
  for (const s of [-1, 1]) j.round("wood", [x, 0, b.z + s * 2.3], [x, 3.6, b.z + s * 2.3], 0.07, post, 0.055, 8);
  const drop = (z: number) => 0.14 * (1 - ((z - b.z) / 2.3) ** 2);
  for (let k = 0; k < 8; k++) {
    const p = b.z - 2.3 + k * 0.575,
      q = p + 0.575;
    j.sheetOf(
      "fabric",
      [
        [x, 3.45 - drop(p), p],
        [x, 3.45 - drop(q), q],
        [x, 2.75 - drop(q), q],
        [x, 2.75 - drop(p), p],
      ],
      k % 2 ? "#e9dfc3" : "#e4d9bb",
    );
  }
  j.letters("RING THE BELL", [x + 0.02, 2.98, b.z], Math.PI / 2, 0.4, 3.9, oxide);
  // A big brass shell case on a tripod for a bell, the hammer on a cord.
  const bx = b.x - 0.6,
    foot = y(bx, b.z);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    j.round(
      "wood",
      [bx + Math.cos(a) * 0.95, foot, b.z + Math.sin(a) * 0.95],
      [bx - Math.cos(a) * 0.06, 2.35, b.z - Math.sin(a) * 0.06],
      0.05,
      post,
      0.04,
      7,
    );
  }
  j.round("iron", [bx, 1.95, b.z], [bx, 2.2, b.z], 0.012, ink, 0.012, 5);
  j.round("iron", [bx, 2, b.z], [bx, 1.05, b.z], 0.17, brass, 0.19, 16);
  j.round("iron", [bx, 1.09, b.z], [bx, 1.02, b.z], 0.215, "#dcb25c", 0.215, 16);
  j.round("wood", [bx + 0.25, 1.75, b.z + 0.16], [bx + 0.25, 1.32, b.z + 0.16], 0.02, planks[2], 0.02, 6);
  j.round("iron", [bx + 0.18, 1.32, b.z + 0.16], [bx + 0.32, 1.32, b.z + 0.16], 0.045, iron, 0.045, 8);
  // The times to beat, by the line.
  const tx = -14.6,
    tz = b.z + 3.4,
    ty = y(tx, tz);
  for (const s of [-1, 1]) j.beam("wood", [tx + s * 1.25, ty, tz], [tx + s * 1.25, ty + 2.5, tz], 0.1, 0.1, post);
  j.beam("wood", [tx - 1.4, ty + 1.6, tz - 0.02], [tx + 1.4, ty + 1.6, tz - 0.02], 0.06, 1.65, "#2f3a35");
  j.beam("wood", [tx - 1.5, ty + 2.46, tz], [tx + 1.5, ty + 2.46, tz], 0.12, 0.09, planks[2]);
  j.letters("TIMES TO BEAT", [tx, ty + 2.17, tz - 0.06], Math.PI, 0.22, 2.5, cream);
  for (const [k, m] of trialMedals.entries()) {
    const h = ty + 1.8 - k * 0.36;
    j.letters(m.label.toUpperCase(), [tx + 0.62, h, tz - 0.06], Math.PI, 0.21, 1.15, ["#e8c55f", "#d5d8da", "#d19a68"][k]);
    j.letters(
      formatTrialTime(m.ticks).replace(/^0:/, "").replace(/\.0$/, "") + " SEC",
      [tx - 0.65, h, tz - 0.06],
      Math.PI,
      0.21,
      1.15,
      cream,
    );
  }
}
