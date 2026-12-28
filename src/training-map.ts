import type { Box, MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { buildVillageBuilding } from "./village-buildings";
import { layShootHouse } from "./shoot-house-map";

export const trainingStations = [
  { id: "movement", name: "Movement & cover", x: -48, z: 72, target: { x: -48, z: 55 } },
  { id: "weapons", name: "Weapon range", x: 0, z: 72, target: { x: 0, z: 47 } },
  { id: "grenades", name: "Grenades & smoke", x: 48, z: 64, target: { x: 48, z: 85 } },
  { id: "bayonet", name: "Bayonet lane", x: 48, z: 22, target: { x: 48, z: 7 } },
  { id: "artillery", name: "Fire support", x: 0, z: 22, target: { x: 0, z: -8 } },
  { id: "destruction", name: "Demolition yard", x: -48, z: 22, target: { x: -48, z: -8 } },
  { id: "gas", name: "Gas drill", x: -19, z: -16, target: { x: -18, z: -44 } },
  { id: "tank", name: "Tank handling", x: -62, z: -35, target: { x: -51, z: -56 } },
  { id: "squad", name: "Squad exercise", x: -40, z: -40, target: { x: -40, z: -65 } },
  { id: "finale", name: "Final exercise", x: 40, z: -40, target: { x: 40, z: -65 } },
] as const;
export type TrainingStationId = (typeof trainingStations)[number]["id"];
export function trainingYaw(station: { x: number; z: number; target: Vec }) {
  return Math.atan2(station.target.x - station.x, station.z - station.target.z);
}

export function trainingForwardZ(station: { z: number; target: Vec }) {
  return Math.sign(station.target.z - station.z);
}

const musterRoad = [
  { x: -61, z: 78 },
  { x: -50, z: 80 },
  { x: -33, z: 83 },
  { x: -18, z: 79 },
  { x: -5, z: 78 },
  { x: 13, z: 78 },
  { x: 27, z: 69 },
  { x: 32, z: 59 },
  { x: 42, z: 57 },
  { x: 54, z: 57 },
  { x: 62, z: 49 },
  { x: 64, z: 37 },
  { x: 59, z: 29 },
  { x: 48, z: 28 },
  { x: 31, z: 30 },
  { x: 28, z: 21 },
];
// Each leg runs from the completed exercise to the next station's entrance.
export const trainingRoutes: readonly (readonly Vec[])[] = [
  [{ x: -36, z: 74 }, ...musterRoad.slice(2, 5), trainingStations[1]],
  [...musterRoad.slice(4, 9), trainingStations[2]],
  [...musterRoad.slice(8, 14), trainingStations[3]],
  [...musterRoad.slice(13), { x: 21, z: 20 }, { x: 10, z: 20 }, { x: 3.5, z: 20 }, trainingStations[4]],
  [{ x: -12, z: 22 }, { x: -29, z: 24 }, { x: -42, z: 25 }, trainingStations[5]],
  [{ x: -35, z: 23 }, { x: -27, z: 13 }, { x: -28, z: 2 }, { x: -27, z: -10 }, trainingStations[6]],
  [{ x: -37, z: -32 }, { x: -50, z: -34 }, trainingStations[7]],
  [{ x: -58, z: -51 }, { x: -52, z: -44 }, trainingStations[8]],
  [
    trainingStations[8],
    { x: -30, z: -35 },
    { x: -12, z: -31 },
    { x: 9, z: -33 },
    { x: 26, z: -34 },
    { x: 36, z: -37 },
    trainingStations[9],
  ],
];
export const trainingTrenchExit: readonly Vec[] = [
  { x: -43.6, z: 48 },
  { x: -36, z: 48 },
  { x: -36, z: 65 },
];
export const trainingAid = { x: -33, z: -31 };
// The bayonet lane as in the real drill: straw sacks hung on frames. Two in
// the thrust lane on the left; one in the charge lane on the right, beyond
// a short trench the run goes down into and up out of.
export const bayonetLane = {
  thrust: [
    { x: 44, z: 17 },
    { x: 44, z: 13 },
  ],
  charge: { x: 52, z: 4 },
  trench: { x: 52, z: 13, w: 5, floor: 1.2, ramp: 2, depth: -1 },
};
export const trainingTank = {
  spawn: { x: -74, z: -35 },
  steeringGate: { x: -74, z: -49 },
  firingBay: { x: -67, z: -57 },
};
export const trainingFinale = { approach: { x: 40, z: -51 } };
export const trainingInstructor = { x: -44.5, z: 67.5 };
// Checkpoints sit on the playable side of each obstacle.
export const movementMarks = {
  walk: { x: -48, z: 64 },
  sprint: { x: -48, z: 60 },
  hop: { x: -56, z: 64 },
  mantle: { x: -48, z: 57.1 },
  trench: { x: -48, z: 49 },
  step: { x: -48, z: 46 },
};
// Barbed wire strung low on stakes above the crawl lane: only a soldier
// flat on his belly passes under (see proneRules and moveAcrossSupports).
export const trainingWire = { x: -60.5, z: 58, w: 2.4, d: 6, baseY: 0.7 };
export const wireMarks = {
  entry: { x: trainingWire.x, z: trainingWire.z + trainingWire.d / 2 + 1.2 },
  exit: { x: trainingWire.x, z: trainingWire.z - trainingWire.d / 2 - 1.2 },
};
export const demolitionMarks = {
  breach: { x: -48, z: -8 },
  tree: { x: -22.5, z: -7.5 },
  crater: { x: -39, z: 13 },
};
// Basic training (src/basic-training.ts) runs over the same camp in one go.
// Its own obstacles: a beam only a man sliding or stooping passes under, a
// second run of low wire that leads back to the camp road, a row of sacks for
// the section's charge, a lane for the tank, and the jump-off trench of the last assault.
export const basicMarks = {
  start: { x: -47.5, z: 80 },
  muster: { x: -44.6, z: 72.5 },
  beam: { x: -42.2, z: 63.5, w: 3.2, clear: 1.3 },
  wall: { x: -46.2, z: 56 },
  wire: { x: -38.5, z: 56.6, w: 2.2, d: 4.4 },
  range: { x: 0, z: 73 },
  grenades: { x: 48, z: 64 },
  chargeLine: { x: 48.2, z: 24.8 },
  sacks: [44.6, 46.4, 48.2, 50, 51.8].map((x) => ({ x, z: 4 })),
  observer: { x: 27, z: 20 },
  casualty: { x: 29, z: -8 },
  // A short lane for the Mark IV, and what its side gun shoots at.
  tank: { spawn: { x: 38, z: -17 }, bay: { x: 52, z: -17 }, target: { x: 62, z: -36 } },
  trench: { x: 41, z: -32.3, w: 14, d: 2.4, step: -34.1 },
} as const;
const boxes: Box[] = [],
  width = 180,
  depth = 210;
const add = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"] = "wood", baseY = 0) => {
  const box: Box = { id: "training-" + id, x, z, w, d, h, kind, baseY };
  boxes.push(box);
  return box;
};
export const trainingMap: MapDefinition = {
  id: "training",
  name: "Training grounds",
  width,
  depth,
  navSpacing: 4,
  navigationPoints: [],
  scoring: "domination",
  spawn: { blue: { x: -48, z: 72 }, red: { x: 40, z: -65 } },
  sectors: [{ id: "C", name: "Exercise objective", x: 40, z: -65 }],
  boxes,
  vegetation: [],
  buildings: [],
  streets: [
    { width: 5, points: musterRoad },
    {
      width: 3,
      points: [
        { x: -50, z: 80 },
        { x: -48, z: 72 },
      ],
    },
    {
      width: 3,
      points: [
        { x: -5, z: 78 },
        { x: 0, z: 72 },
      ],
    },
    {
      width: 3,
      points: [
        { x: 42, z: 57 },
        { x: 48, z: 64 },
      ],
    },
    { width: 2.6, points: [...trainingTrenchExit.slice(1), ...trainingRoutes[0].slice(0, 2)] },
    { width: 3, points: [musterRoad[13], trainingStations[3]] },
    { width: 3, points: trainingRoutes[3].slice(2) },
    { width: 3, points: [trainingStations[4], ...trainingRoutes[4]] },
    { width: 3, points: [trainingStations[5], ...trainingRoutes[5], ...trainingRoutes[6]] },
    { width: 3, points: [trainingAid, ...trainingRoutes[6]] },
    { width: 5, points: [trainingTank.spawn, trainingTank.steeringGate, trainingTank.firingBay] },
    { width: 3, points: [trainingTank.firingBay, ...trainingRoutes[7]] },
    { width: 3, points: [...trainingRoutes[8]] },
  ],
  terrain: {
    bankHeight: 0,
    cellSize: 1,
    columns: width,
    rows: depth,
    heights: new Float32Array(width * depth),
    rectangles: [],
    ramps: [],
    lining: [],
    craters: [],
  },
};
for (const [i, s] of trainingStations.entries()) {
  const downrange = trainingForwardZ(s);
  const boardZ = s.z + (s.id === "tank" ? 4 : downrange);
  const sign = add("board-" + s.id, s.x - 7, boardZ, 4.8, 0.16, 0.8, "wood", 1.3);
  sign.architecture = {
    building: "range-board",
    part: "wall",
    level: 0,
    tint: "#6d755c",
    signBothSides: true,
    sign: `${i + 1}. ${s.name.toUpperCase()}`,
  };
  add("post-" + s.id, s.x - 7, boardZ, 0.16, 0.3, 2.5);
  const table = add("supply-" + s.id, s.x + 6, s.z + (s.id === "tank" ? -4 : 0), 2.2, 1, 0.85);
  table.farmProp = "worktable";
  if (i < 4 && s.id !== "weapons")
    for (const side of [-1, 1])
      for (let n = 0; n < 5; n++) add(`lane-${i}-${side}-${n}`, s.x + side * 15, s.z + downrange * (5 + n * 6), 0.35, 5.4, 0.9);
}
// The camp side of the ready line stays occupied by ordinary range furniture.
for (const [id, x, z, label] of [
  ["muster", -57, 76, "MUSTER YARD"],
  ["depot", -54, 68, "BRITISH RECRUIT DEPOT"],
  ["range-turn", -9, 75, "RIFLE RANGE"],
  ["grenade-turn", 40, 61, "GRENADE BAY"],
  ["bayonet-turn", 53, 26, "BAYONET LANE"],
  ["support-turn", 20, 17, "FIRE SUPPORT"],
  ["demolition-turn", -29, 27, "DEMOLITION YARD"],
  ["gas-turn", -31, 10, "GAS DRILL"],
  ["tank-turn", -47, -36, "TANK TRAINING"],
  ["squad-turn", -51, -48, "SQUAD EXERCISE"],
  ["capture-turn", 19, -37, "FINAL EXERCISE"],
  ["aid-post", -34.5, -32.5, "AID POST"],
] as const) {
  const board = add(id + "-board", x, z, 3.4, 0.16, 0.66, "wood", 1.35);
  board.architecture = { building: "range-board", part: "wall", level: 0, tint: "#6d755c", signBothSides: true, sign: label };
}
add("muster-rations", -58, 82, 1.4, 1, 0.9);
add("muster-crates", -59.5, 81, 1, 1, 0.65).farmProp = "crate";
add("depot-desk", -54, 70, 2.4, 1, 0.85).farmProp = "worktable";
add("depot-bench", -57, 70, 2.6, 0.55, 0.55).farmProp = "bench";
add("depot-water", -56, 67, 1.2, 1, 0.9).farmProp = "barrels";
add("squad-ready-bench", -47, -37, 2.6, 0.55, 0.55).farmProp = "bench";
add("squad-stores", -45, -37, 1, 1, 0.65).farmProp = "crate";
add("capture-stores", 44, -36, 1.4, 0.9, 0.75).farmProp = "crate";
add("aid-pack", trainingAid.x - 1.7, trainingAid.z, 1.25, 0.9, 0.85).farmProp = "crate";
add("tank-target", -51, -56, 4, 2.6, 2.7, "sandbag");
add("tank-backstop", -46, -56, 2, 11, 3.8, "masonry");
add("final-approach-cover", 42.6, -50, 2.8, 1.1, 1.1, "sandbag");
for (const x of [-9, 0, 9]) add(`ready-bench-${x}`, x, 76, 3, 0.65, 0.55).farmProp = "worktable";
// Leave the center position clear for the machine-gun tripod and its crew.
for (const x of [-9, -3, 3, 9]) add(`firing-line-${x}`, x, 71, 3, 0.12, 0.07);

// Real terrain closes the sightline behind each bay. Keep the berm feet out
// of the firing positions, road, and the separate fire-support checkpoint.
const berms = [
  { x: -48, z: 35, halfWidth: 12, halfDepth: 6, height: 4.5 },
  { x: 0, z: 27, halfWidth: 25, halfDepth: 5, height: 6 },
  ...[-19, 19].map((x) => ({ x, z: 49, halfWidth: 6, halfDepth: 22, height: 5 })),
  { x: 48, z: 98, halfWidth: 19, halfDepth: 6, height: 5 },
];
const spacing = 1,
  columns = width + 1,
  rows = depth + 1;
const elevation = new Float32Array(columns * rows);
for (let row = 0; row < rows; row++)
  for (let col = 0; col < columns; col++) {
    const x = col - width / 2,
      z = row - depth / 2;
    for (const berm of berms) {
      const across = Math.min(1, Math.max(0, (berm.halfWidth - Math.abs(x - berm.x)) / 5));
      const profile = Math.min(1, Math.max(0, 1 - Math.abs(z - berm.z) / berm.halfDepth) * 1.35);
      elevation[row * columns + col] = Math.max(elevation[row * columns + col], berm.height * across * profile);
    }
  }
trainingMap.terrain!.elevation = { originX: -width / 2, originZ: -depth / 2, spacing, columns, rows, values: elevation };

// A real, low masonry mantle obstacle, a higher cover wall and a hop lane.
add("mantle-wall", -48, 56, 8, 0.5, 0.9, "masonry");
add("cover-wall", -40, 57, 0.5, 8, 1.8, "masonry");
// A shallow trench and raised firing shelf use the same height field as combat maps.
const dig = (x: number, z: number, w: number, d: number, h: number) => {
  trainingMap.terrain!.rectangles.push({ x, z, w, d, h });
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++)
      if (Math.abs(col + 0.5 - width / 2 - x) < w / 2 && Math.abs(row + 0.5 - depth / 2 - z) < d / 2)
        trainingMap.terrain!.heights[row * width + col] = h;
};
dig(-48, 48, 12, 6, -1.45);
dig(-48, 46, 12, 2, -0.5);
trainingMap.terrain!.ramps.push({ x: -39, z: 48, w: 6, d: 3, low: -1.45, high: 0, direction: 1 });
layShootHouse(trainingMap, dig);
{
  // The charge lane's trench: a duckboard floor with a sloped side each way,
  // so a charge runs down into it and up out of it without stopping.
  const t = bayonetLane.trench,
    edge = t.floor / 2 + t.ramp / 2;
  dig(t.x, t.z, t.w, t.floor, t.depth);
  for (const side of [1, -1] as const)
    trainingMap.terrain!.ramps.push({ x: t.x, z: t.z + side * edge, w: t.w, d: t.ramp, low: t.depth, high: 0, direction: side, axis: "z" });
  for (const [id, x, label] of [
    ["thrust", bayonetLane.thrust[0].x, "THRUST"],
    ["charge", bayonetLane.charge.x, "CHARGE"],
  ] as const) {
    const board = add(`bayonet-${id}-board`, x + (id === "thrust" ? -2.2 : 2.2), 20.5, 1.6, 0.14, 0.45, "wood", 1.05);
    board.architecture = { building: "range-board", part: "wall", level: 0, tint: "#6d755c", signBothSides: true, sign: label };
  }
}
{
  const { beam, wire, tank, trench } = basicMarks;
  add("basic-tank-target", tank.target.x, tank.target.z, 3.6, 2.4, 2.2, "sandbag");
  add("slide-beam", beam.x, beam.z, beam.w, 0.3, 0.3, "wood", beam.clear);
  for (const side of [-1, 1]) add(`slide-post-${side}`, beam.x + side * (beam.w / 2 + 0.1), beam.z, 0.2, 0.3, beam.clear + 0.3);
  add("basic-wire", wire.x, wire.z, wire.w, wire.d, 0.3, "wire", trainingWire.baseY);
  // The jump-off trench: a floor, a firing step on the enemy's side and a
  // sloped way in from the camp road.
  dig(trench.x, trench.z, trench.w, trench.d, -1.45);
  dig(trench.x, trench.step, trench.w, 1.2, -0.5);
  trainingMap.terrain!.ramps.push({
    x: trench.x - trench.w / 2 - 3,
    z: trench.z,
    w: 6,
    d: 2,
    low: -1.45,
    high: 0,
    direction: -1,
  });
}
for (const z of [62, 58]) add("hop-rail-" + z, -56, z, 3, 0.25, 0.35);
const hopSign = add("hop-sign", -52.5, 66, 1.8, 0.14, 0.45, "wood", 1.05);
add("crawl-wire", trainingWire.x, trainingWire.z, trainingWire.w, trainingWire.d, 0.3, "wire", trainingWire.baseY);
const wireSign = add("crawl-sign", trainingWire.x - 1, wireMarks.entry.z + 1.7, 1.7, 0.14, 0.45, "wood", 1.05);
wireSign.architecture = { building: "range-board", part: "wall", level: 0, tint: "#6d755c", signBothSides: true, sign: "WIRE CRAWL" };
hopSign.architecture = { building: "range-board", part: "wall", level: 0, tint: "#6d755c", signBothSides: true, sign: "HOP LANE" };
for (const [i, z] of [57, 47, 32].entries()) {
  const sign = add("range-distance-" + i, -7, z, 1.4, 0.14, 0.6, "wood", 0.75);
  sign.architecture = {
    building: "range-board",
    part: "wall",
    level: 0,
    tint: "#6d755c",
    signBothSides: true,
    sign: `${[15, 25, 40][i]} M`,
  };
}
add("bayonet-backstop", 48, -2, 27, 0.8, 4, "masonry");
for (const s of trainingStations.slice(2, 7).filter((s) => s.id !== "bayonet"))
  for (const side of [-1, 1]) add("safe-cover-" + s.id + side, s.x + side * 5, s.z + trainingForwardZ(s) * 5, 3, 0.9, 1.1, "sandbag");
for (const [id, x, z, w, d, stories] of [
  ["shell-house", 0, -8, 14, 12, 1],
  ["demolition-house", -48, -8, 28, 22, 2],
] as const) {
  const b = { id, name: id === "shell-house" ? "Fire support target" : "Demolition house", x, z, w, d, stories, baseY: 0, posts: [] };
  trainingMap.buildings!.push(b);
  buildVillageBuilding(trainingMap, b, id === "shell-house" ? 1 : 2);
}
trainingMap.vegetation!.push({
  id: "training-demo-tree",
  ...demolitionMarks.tree,
  w: 0.9,
  d: 0.9,
  h: 7,
  kind: "tree",
  treeStyle: "pine",
  baseY: 0,
});
for (const s of trainingStations.slice(8))
  for (const [i, dx, dz] of [
    [0, -7, -5],
    [1, 6, -10],
    [2, -5, -17],
    [3, 6, -25],
    [4, 0, -32],
  ])
    add(`${s.id}-cover-${i}`, s.x + dx, s.z + dz, 4, 1, 1.05, i % 2 ? "masonry" : "sandbag");
for (let z = -90; z <= 90; z += 12)
  for (const x of [-84, 84])
    trainingMap.vegetation!.push({ id: `training-edge-${x}-${z}`, x, z, w: 0.6, d: 0.6, h: 5, kind: "tree", treeStyle: "pine", baseY: 0 });
