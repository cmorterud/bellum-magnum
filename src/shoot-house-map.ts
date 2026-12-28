// The shoot house: the Training Grounds' timed course, a roofless mock-up of a
// German strongpoint knocked together from planks and painted canvas. A man
// starts on the tower at the east end, goes down the rope into the sap and
// fights his way through seven numbered positions to the bell outside.
//
//        x -8                                               28
//   -42  +-----------------+--------------------------------+
//        | 2 farmyard        1 the sap (trench)      tower  |
//   -54  +--  -------------+--------------------------------+   <- the gantry
//        | 3 gun pit       | 4 farmhouse   | 5 loft         |
//   -66  +-----------------+---------------+-----------  ---+
//  bell <- 7 dugout        | 6 sunken lane      <- drop     |
//   -72  +-----------------+--------------------------------+
//
// Everything here is plain data: src/shoot-house.ts runs the course and
// src/shoot-house-look.ts draws the place.
import type { Box, MapDefinition } from "./map";
import type { V3, Vec } from "./engine/vec";

export type HouseFinish = "plank" | "brick" | "lime" | "hessian";
export interface HouseWall {
  id: string;
  /** The middle line, running along x or along z. */
  from: Vec;
  to: Vec;
  h: number;
  base?: number;
  finish: HouseFinish;
}
export interface HouseFigure extends Vec {
  /** The position (1 to 7) that puts him up. */
  at: number;
  /** Ticks after the position opens. */
  wait: number;
  /** One of ours: a stretcher bearer, not to be shot. */
  friend?: boolean;
  /** What he stands on, where that isn't the ground. */
  y?: number;
}
export interface HousePosition {
  name: string;
  /** What the sergeant shouts as it opens. */
  call: string;
  /** The ground that opens it, once the one before is open. */
  opens: { x0: number; x1: number; z0: number; z1: number };
}

export const houseArea = { x0: -8, x1: 28, z0: -72, z1: -42 };
/** Rows A to C are parted by these walls. */
export const houseRows = { spine: -54, lane: -66 };
export const wallThickness = 0.16;
const high = 2.7;

export const housePositions: readonly HousePosition[] = [
  { name: "The sap", call: "Go, go, go!", opens: { x0: 7, x1: 28, z0: -54, z1: -42 } },
  { name: "Farmyard", call: "Out of the trench! Farmyard!", opens: { x0: -8, x1: 6.6, z0: -54, z1: -42 } },
  { name: "Gun pit", call: "Machine gun in the pit. Bomb it!", opens: { x0: -8, x1: 4, z0: -66, z1: -54 } },
  { name: "Farmhouse", call: "Inside! Check your corners!", opens: { x0: 4, x1: 16, z0: -66, z1: -54 } },
  { name: "The loft", call: "Up the stairs! Shoot down on them!", opens: { x0: 16, x1: 28, z0: -66, z1: -54 } },
  { name: "Sunken lane", call: "Drop down! Slide under the boards!", opens: { x0: 4, x1: 28, z0: -72, z1: -66.2 } },
  { name: "Dugout", call: "Last one. Clear the dugout!", opens: { x0: -8, x1: 4, z0: -72, z1: -66.2 } },
  { name: "The dash", call: "Sprint for the bell!", opens: { x0: -30, x1: -8, z0: -76, z1: -62 } },
];
export const houseFigures: readonly HouseFigure[] = [
  { at: 1, wait: 12, x: 14.4, z: -48.6 },
  { at: 1, wait: 34, x: 14.6, z: -44.8 },
  { at: 1, wait: 44, x: 8.2, z: -45.6 },
  { at: 2, wait: 0, x: -6.7, z: -44.3 },
  { at: 2, wait: 10, x: -1.5, z: -51 },
  { at: 2, wait: 16, x: -6.9, z: -51.3, friend: true },
  { at: 3, wait: 0, x: 1, z: -60, y: -0.3 },
  { at: 3, wait: 8, x: 2.2, z: -61.2, y: -0.3 },
  { at: 4, wait: 0, x: 8.9, z: -59.2 },
  { at: 4, wait: 14, x: 5.3, z: -56.8 },
  { at: 4, wait: 30, x: 14.8, z: -56.2, friend: true },
  { at: 4, wait: 36, x: 12, z: -64.6 },
  { at: 4, wait: 36, x: 14.9, z: -61.4 },
  { at: 5, wait: 24, x: 18.4, z: -55.8 },
  { at: 5, wait: 32, x: 22.6, z: -55.2 },
  { at: 5, wait: 40, x: 26.6, z: -56.4 },
  { at: 6, wait: 10, x: 15.6, z: -67.3 },
  { at: 6, wait: 16, x: 13.4, z: -70.7 },
  { at: 6, wait: 40, x: 6.4, z: -69 },
  { at: 7, wait: 0, x: -1.4, z: -67.2 },
  { at: 7, wait: 6, x: -5.6, z: -67.6, friend: true },
  { at: 7, wait: 6, x: -1, z: -71.1 },
  { at: 7, wait: 14, x: -5.2, z: -70.2 },
];
/** Figures that count against him while they stand. */
export const houseEnemies = houseFigures.filter((f) => !f.friend).length;

export const houseTower = { x: 25.3, z: -48, w: 4.6, d: 5.4, floor: 4.2 };
/** The rope hangs clear of the tower's open side, down into the sap. */
export const houseRope = { x: 22, z: -48.5, top: houseTower.floor, foot: -1.45, grab: 22.95 };
export const houseStart = { x: 25.6, z: -48.5, yaw: -Math.PI / 2 };
/** The bench of other weapons along the tower's far rail. */
export const houseBench = { x: 25.2, z: -50.2, w: 2.8, d: 0.6, h: 0.82 };
export const houseBell = { x: -20, z: -70.6, radius: 1.7 };
/** The sergeant's walk over the spine wall, from where he sees most of the course. */
export const houseGantry = { z: houseRows.spine, x0: -6.6, x1: 21.6, floor: 3.05, w: 1.1 };
export const housePit = { x: 1.5, z: -60.5, w: 3, d: 3 };
export const houseLoft = { x0: 22.2, x1: 27.9, z0: -65.9, z1: -60, floor: 1.8 };
/** Solid treads from the farmhouse's back door up to the loft. */
export const houseStair = { x0: 17.2, steps: 9, run: 5 / 9, rise: 0.2, z: -64.2, d: 2.4 };
export const houseBeam = { x: 20, clear: 1.3 };

const walls: HouseWall[] = [];
// A wall along one line with openings in it, each `[from, to]` along the line.
function run(
  id: string,
  axis: "x" | "z",
  line: number,
  a: number,
  b: number,
  finish: HouseFinish,
  doors: readonly (readonly [number, number])[] = [],
) {
  let from = a,
    n = 0;
  const piece = (to: number) => {
    if (to - from > 0.05)
      walls.push({
        id: `${id}-${n++}`,
        from: axis === "x" ? { x: from, z: line } : { x: line, z: from },
        to: axis === "x" ? { x: to, z: line } : { x: line, z: to },
        h: high,
        finish,
      });
  };
  for (const [open, shut] of [...doors].sort((p, q) => p[0] - q[0])) {
    piece(open);
    from = shut;
  }
  piece(b);
}
const { x0, x1, z0, z1 } = houseArea,
  { spine, lane } = houseRows;
run("north", "x", z1, x0, x1, "plank");
run("south", "x", z0, x0, x1, "plank");
run("east", "z", x1, z0, z1, "plank");
run("west", "z", x0, z0, z1, "plank", [[-71.5, -69.7]]);
run("yard", "z", 3, spine, z1, "brick", [[-47, -44]]);
run("spine", "x", spine, x0, x1, "plank", [[-7.1, -4.7]]);
run("house-front", "z", 4, lane, spine, "brick", [[-65.3, -63.7]]);
run("house-stub", "x", -60.4, 4, 7.2, "lime");
run("house-hall", "z", 10, lane, spine, "lime", [[-57.2, -55.6]]);
run("house-back", "z", 16, lane, spine, "brick", [[-65.1, -63.3]]);
run("lane", "x", lane, x0, x1, "plank", [[24.6, 26.8]]);
run("dugout", "z", 4, z0, lane, "hessian", [[-70, -68.3]]);
export const houseWalls: readonly HouseWall[] = [
  ...walls,
  // Under the loft's way out: he goes over it, never through.
  { id: "loft-sill", from: { x: 24.6, z: lane }, to: { x: 26.8, z: lane }, h: houseLoft.floor, finish: "plank" },
  // Boards across the lane that leave room to slide.
  { id: "low-boards", from: { x: houseBeam.x, z: z0 }, to: { x: houseBeam.x, z: lane }, h: 1.4, base: houseBeam.clear, finish: "plank" },
];
/** Sandbagged lips of the sap and the pit, at ground level. */
export const houseBags: readonly (Vec & { w: number; d: number; h: number })[] = [
  { x: 19.6, z: -46.6, w: 6.8, d: 0.7, h: 0.75 },
  { x: 18, z: -50.4, w: 10, d: 0.7, h: 0.75 },
  { x: 12.6, z: -48.7, w: 0.7, d: 2.6, h: 0.75 },
  { x: 16.4, z: -45.3, w: 0.7, d: 2.4, h: 0.75 },
  { x: 11.6, z: -43.6, w: 9.6, d: 0.7, h: 0.75 },
  { x: 8, z: -47.4, w: 9.4, d: 0.7, h: 0.75 },
  { x: 5, z: -43.6, w: 3.4, d: 0.7, h: 0.75 },
  // The gun pit.
  { x: -0.4, z: -60.5, w: 0.7, d: 3.6, h: 0.95 },
  { x: 1.45, z: -58.6, w: 4.4, d: 0.7, h: 0.95 },
  { x: 1.45, z: -62.4, w: 4.4, d: 0.7, h: 0.95 },
  // Cover in the farmyard and under the loft, and the wall across the lane.
  { x: -4, z: -47.2, w: 2.2, d: 0.7, h: 1.05 },
  { x: 18.6, z: -56.8, w: 2.2, d: 0.7, h: 0.8 },
  { x: 25.6, z: -57.6, w: 2.4, d: 0.7, h: 0.8 },
  { x: 10.4, z: -69, w: 0.7, d: 5.8, h: 0.95 },
];

/** Far past what a bomb or a burst can do: the house stands however often it is stormed. */
const standing = 1e6;
/** The kit draws every box whose id starts so; the sandbags and props draw themselves. */
export const houseDrawn = "training-house-";

/** Lays the shoot house on the Training Grounds. */
export function layShootHouse(map: MapDefinition, dig: (x: number, z: number, w: number, d: number, h: number) => void) {
  const put = (id: string, x: number, z: number, w: number, d: number, h: number, more: Partial<Box> = {}) =>
    map.boxes.push({ id: houseDrawn + id, x, z, w, d, h, kind: "wood", baseY: 0, maxHp: standing, ...more });
  for (const w of houseWalls) {
    const alongX = w.from.z === w.to.z;
    put(
      `wall-${w.id}`,
      (w.from.x + w.to.x) / 2,
      (w.from.z + w.to.z) / 2,
      alongX ? w.to.x - w.from.x : wallThickness,
      alongX ? wallThickness : w.to.z - w.from.z,
      w.h,
      { baseY: w.base ?? 0 },
    );
  }
  for (const [i, b] of houseBags.entries())
    map.boxes.push({ id: `training-shoot-bags-${i}`, ...b, kind: "sandbag", baseY: 0, maxHp: standing, founded: true });
  // Boots have worn the grass away right through it.
  map.streets?.push(
    ...[
      [
        { x: 12, z: -45 },
        { x: -4.5, z: -45 },
        { x: -4.5, z: -56 },
        { x: 7, z: -57 },
        { x: 26, z: -57 },
        { x: 26, z: -62 },
        { x: 7, z: -62.5 },
      ],
      [
        { x: 26, z: -69 },
        { x: -6, z: -69 },
        { x: houseBell.x, z: houseBell.z },
      ],
      [
        { x: 21, z: -48.5 },
        { x: 9, z: -48.5 },
        { x: 9, z: -45 },
      ],
      [
        { x: 3, z: -48 },
        { x: 3, z: -51.5 },
        { x: -4, z: -51.5 },
      ],
    ].map((points) => ({ width: 4, points })),
  );
  const t = houseTower;
  put("tower-floor", t.x, t.z, t.w, t.d, 0.2, { baseY: t.floor - 0.2, walkable: true });
  for (const side of [-1, 1]) put(`tower-rail-${side}`, t.x, t.z + side * (t.d / 2 - 0.05), t.w, 0.1, 1.05, { baseY: t.floor });
  put("tower-rail-back", t.x + t.w / 2 - 0.05, t.z, 0.1, t.d, 1.05, { baseY: t.floor });
  // Short rails either side of the way to the rope.
  for (const side of [-1, 1]) put(`tower-lip-${side}`, t.x - t.w / 2 + 0.05, t.z - 0.5 + side * 1.75, 0.1, 1.5, 1.05, { baseY: t.floor });
  put("bench", houseBench.x, houseBench.z, houseBench.w, houseBench.d, houseBench.h, { baseY: t.floor });
  const g = houseGantry;
  put("gantry", (g.x0 + g.x1) / 2, g.z, g.x1 - g.x0, g.w, 0.14, { baseY: g.floor - 0.14, walkable: true });
  const l = houseLoft,
    s = houseStair;
  put("loft-floor", (l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2, l.x1 - l.x0, l.z1 - l.z0, 0.16, { baseY: l.floor - 0.16, walkable: true });
  put("loft-rail", (l.x0 + l.x1) / 2, l.z1 - 0.05, l.x1 - l.x0, 0.08, 0.95, { baseY: l.floor });
  put("loft-side", l.x0 + 0.05, (s.z + s.d / 2 + l.z1) / 2, 0.08, l.z1 - s.z - s.d / 2, 0.95 + l.floor);
  for (let i = 0; i < s.steps; i++) put(`stair-${i}`, s.x0 + (i + 0.5) * s.run, s.z, s.run, s.d, (i + 1) * s.rise, { walkable: true });
  put("stair-rail", s.x0 + (s.steps * s.run) / 2, s.z + s.d / 2 + 0.05, s.steps * s.run, 0.08, l.floor + 0.6);

  const prop = (id: string, x: number, z: number, w: number, d: number, h: number, farmProp: Box["farmProp"]) =>
    map.boxes.push({ id: `training-shoot-${id}`, x, z, w, d, h, kind: "wood", baseY: 0, farmProp, maxHp: standing });
  prop("cart", -2, -49.6, 2.4, 1.3, 0.95, "cart");
  prop("yard-crate", -6.7, -45.4, 1.3, 0.9, 0.95, "crate");
  prop("yard-barrels", 1.6, -52.6, 1.4, 1.4, 1.1, "barrels");
  prop("table", 6, -61.6, 1.9, 0.95, 0.8, "worktable");
  prop("kitchen-bench", 5.3, -58.4, 1.8, 0.5, 0.5, "bench");
  prop("room-crates", 12.6, -59, 1.2, 1.1, 1.15, "crate");
  prop("lane-timber", 23.4, -71, 3.2, 1.1, 0.95, "timber");
  prop("lane-barrels", 17.6, -70.9, 1.4, 1.4, 1.1, "barrels");
  prop("dugout-table", -3.4, -69, 1.6, 0.9, 0.8, "worktable");
  prop("dugout-crates", 2.6, -71, 1.2, 1, 0.95, "crate");

  // The sap: a bay, a traverse and a second bay, then a ramp up to the yard.
  for (const [x, z, w, d] of sap) dig(x, z, w, d, -1.45);
  dig(housePit.x, housePit.z, housePit.w, housePit.d, -1.45);
  map.terrain!.ramps.push({ x: 5, z: -45.5, w: 4, d: 3, low: -1.45, high: 0, direction: -1 });
}
export const sap = [
  [19.5, -48.5, 7, 3],
  [14.5, -47, 3, 6],
  [10, -45.5, 6, 3],
] as const;

/** Where a man is, `ticks` after he took the rope. */
export function ropeAt(ticks: number): V3 & { down: boolean } {
  const r = houseRope,
    fall = r.top - r.foot,
    // Gathers for the first third of a second, then runs at an even pace.
    t = ticks / 30,
    gone = t < 0.35 ? 11 * t * t : 1.3475 + 7.7 * (t - 0.35);
  return { x: r.x, z: r.z, y: Math.max(r.foot, r.top - gone), down: gone >= fall };
}
