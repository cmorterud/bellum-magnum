import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, onceWork } from "./lazy-map";
import { buildTrenchElevation, buildTrenchRelief } from "./terrain-relief";
import { buildKitHouse } from "./house-kit";
import { barn } from "./house-kit-plans";
import { ruinKitHouse } from "./kit-ruin";
import { streamChannel } from "./streams";

// Sawmill Valley: a small capture-the-flag valley in the Vosges, summer 1915.
// Two blockhouses face each other across an open valley floor, each on a low
// knoll with its one flag and a shed for its patrol car. Each side comes up on
// its own flank, not behind its flag, so a raider who takes the flag has a
// head start. A sunken lane runs along the foot of each ridge: the slow,
// covered way across, where the road is the fast, open one. A ruined sawmill stands either side of the millstream in
// the middle, and a hide on each side's own ridge looks down on the middle
// and the far half of the road.
//
// The two halves are the same ground turned half a circle about the centre
// (point symmetry, h(x, z) = h(-x, -z)), not mirrored, so neither side has
// the better ridge. Everything authored for the west (blue) half is placed
// again at (-x, -z) for the east (red) half by `both`.
//
// The fought-over 360 x 176 m area sits in a 16 m dead zone where the ridges
// keep climbing. Terrain patches are 8 m and start at whole multiples of 8.
// The valley was first laid out at 240 x 128 m (blockhouses 188 m apart);
// Cody asked for a bigger one (2026-12-13), so the ground between the bases
// is spread by `spread` (1.5 along the valley, 1.375 across), while the
// buildings and the mill yard in the middle keep their size.
const playWidth = 360,
  playDepth = 176,
  deadZone = 16,
  bankHeight = 2.4;
const SX = 1.5,
  SZ = 1.375;
const spread = (x: number, z: number): Vec => ({ x: x * SX, z: z * SZ });
const width = playWidth + deadZone * 2,
  depth = playDepth + deadZone * 2;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const turned = (p: Vec): Vec => ({ x: -p.x, z: -p.z });

// The places the map is built round, west half; sawmillPlaces.east turns them.
// Each base is laid out round its blockhouse.
const base = { x: -141, z: 0 };
const atBase = (dx: number, dz: number): Vec => ({ x: base.x + dx, z: base.z + dz });
export const sawmillPlaces = {
  // In the dead ground on the flank, 59 m from the flag. Behind the
  // blockhouse the whole side came back on top of every carrier: no flag got
  // home in 12 bot matches (map review, 2026-12-22).
  spawn: atBase(42, -42),
  knoll: atBase(3, 0),
  blockhouse: atBase(0, 0),
  // The flag stands inside the blockhouse.
  flag: atBase(0, 0),
  // A sandbag ring in front of the blockhouse door.
  outpost: atBase(11, 0),
  shed: atBase(1, 14),
  // The patrol car stands in front of its shed.
  vehicle: atBase(8, 14),
  motorcycle: atBase(8, 17),
  perch: spread(-42, -49),
  mill: { x: -9, z: -15 },
  // A machine-gun nest beside the mill bridge, off the road; its twin across it.
  nest: { x: -4, z: -5.5 },
};
// Rises on the valley floor, west half (x, z, radius, height): off the road,
// the stream and the hides' track, each turned for the east half.
export const sawmillRises: [number, number, number, number][] = (
  [
    [-67, -9, 9, 2.1],
    [-48, -15, 10, 2.6],
    [-58, 24, 8, 2.2],
    [-31, -23, 8, 2.3],
    [-36, 27, 9, 2.4],
    [-22, -5, 6, 1.7],
    [-75, 20, 6, 1.6],
    // Added with the bigger valley, to keep the floor as broken as before.
    [-90, 24, 8, 2.2],
    [-17, 30, 7, 2.0],
    [-79, -25, 7, 2.0],
  ] as [number, number, number, number][]
).map(([x, z, r, h]) => [x * SX, z * SZ, r * 1.25, h]);
// The valley road: blockhouse gate to the mill bridge in the middle and on.
const roadWest: Vec[] = [atBase(10, 2.75), spread(-70, 6), spread(-54, 11), spread(-38, 13), spread(-24, 12), { x: -11, z: 2.2 }];
export const sawmillRoad: Vec[] = [...roadWest, { x: 0, z: 0 }, ...roadWest.map(turned).reverse()];
// The millstream comes down the north ridge, crosses the valley under the
// mill bridge and climbs away up the south ridge's gully (the same line turned).
const streamNorth: Vec[] = [
  spread(6, -74),
  spread(4, -60),
  spread(3, -46),
  spread(6, -34),
  { x: 12, z: -22 },
  { x: 8, z: -11 },
  { x: 0, z: 0 },
];
export const sawmillStream: Vec[] = [...streamNorth, ...streamNorth.slice(0, -1).map(turned).reverse()];
// The track up each side's ridge to its hide, on foot.
const perchTrack: Vec[] = [spread(-70, -15), spread(-60, -26), spread(-66, -34), spread(-54, -42), spread(-46, -47)];
// The sunken lane along the foot of the north ridge, from the west spawn to the
// east base's far flank; its twin runs under the south ridge. Deep enough to
// hide a standing man from the valley floor.
export const sawmillLane: Vec[] = [
  { x: -104, z: -39 },
  { x: -86, z: -43 },
  { x: -60, z: -47 },
  { x: -30, z: -46 },
  { x: 4, z: -47 },
  { x: 24, z: -45 },
  { x: 40, z: -43 },
  { x: 56, z: -43 },
  { x: 72, z: -44 },
  { x: 92, z: -45 },
  { x: 112, z: -40 },
];
// The timber slide on the north ridge, from above the east blockhouse to the
// mill: the way home for a west soldier with the flag. Its twin runs down the
// south ridge from above the west blockhouse.
export const sawmillSlide: Vec[] = [
  { x: 135, z: -41 },
  { x: 121, z: -49 },
  { x: 107, z: -55 },
  { x: 92, z: -56.5 },
  { x: 76, z: -54.5 },
  { x: 62, z: -51.5 },
  { x: 48, z: -47 },
  { x: 33, z: -41 },
  { x: 17, z: -35 },
  { x: 1, z: -30 },
  { x: -13, z: -26.5 },
  { x: -25, z: -24 },
];
// The back way out of each blockhouse: a covered trench from the rear door,
// round behind it and up to the head of the slide.
export const sawmillPassage: Vec[] = [
  { x: 149, z: 0 },
  { x: 151.5, z: -8 },
  { x: 148.5, z: -22 },
  { x: 140, z: -34 },
];
// Each slide starts on a spur of its ridge that comes down close behind the blockhouse.
const spur = { x: 137, z: -41, height: 8, top: 5, foot: 32 };
const passageRules = { depth: 1.9, floor: 1.2, bank: 3.6, run: 12 };
const laneRules = { depth: 1.9, floor: 1.6, bank: 5.5, run: 9 };
// The mill bridge carries the road over the stream: no water within this of the centre.
export const bridgeHalf = 5;

function segmentDistance(p: Vec, points: Vec[]) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t));
  }
  return best;
}

// Where the ridges start to climb, metres from the valley's middle line, and how high they rise.
const ridgeFoot = 45,
  ridgeHeight = 16;
// Height above the valley floor, before the stream is cut: point symmetric.
function shape(x: number, z: number) {
  const north = z < 0 ? 1 : -1;
  // The ridge foot wanders in and out along the valley; cos keeps h(x,z) = h(-x,-z).
  const foot = ridgeFoot + 5 * Math.cos(x * 0.03 + north * 1.3) + 2.5 * Math.cos(x * 0.075 + north * 0.4);
  const climb = Math.abs(z) - foot;
  let h = climb > 0 ? ridgeHeight * smooth(0, 38, climb) + 0.08 * climb : 0;
  // A gentle roll in the valley floor.
  h += 0.35 * Math.cos(x * 0.06) * Math.cos(z * 0.095) + 0.2 * Math.cos(x * 0.14 + z * 0.12);
  // Grassy rises across the valley floor, high enough to hide a man.
  for (const [mx, mz, r, height] of sawmillRises)
    for (const k of [{ x: mx, z: mz }, turned({ x: mx, z: mz })]) {
      const d = Math.hypot(x - k.x, z - k.z);
      if (d < r) h += height * (1 - smooth(0, r, d));
    }
  // Each side's knoll under its blockhouse.
  for (const k of [sawmillPlaces.knoll, turned(sawmillPlaces.knoll)]) h += 1.7 * (1 - smooth(9, 19, Math.hypot(x - k.x, z - k.z)));
  for (const k of [spur, turned(spur)]) h += Math.max(0, spur.height - h) * (1 - smooth(spur.top, spur.foot, Math.hypot(x - k.x, z - k.z)));
  // The mill bridge's approaches are level with its deck.
  {
    const d = Math.hypot(x, z);
    if (d < 11) h += (0.55 - h) * (1 - smooth(6, 11, d));
  }
  // Each hide stands on a level shoulder of its ridge.
  for (const p of [sawmillPlaces.perch, turned(sawmillPlaces.perch)]) {
    const d = Math.hypot(x - p.x, z - p.z),
      level = shapeRidgeOnly(p.x, p.z);
    h += (level - h) * (1 - smooth(3.5, 7, d));
  }
  return h;
}
function shapeRidgeOnly(x: number, z: number) {
  const north = z < 0 ? 1 : -1;
  const foot = ridgeFoot + 5 * Math.cos(x * 0.03 + north * 1.3) + 2.5 * Math.cos(x * 0.075 + north * 0.4);
  const climb = Math.abs(z) - foot;
  return climb > 0 ? ridgeHeight * smooth(0, 38, climb) + 0.08 * climb : 0;
}
const streams = [{ points: sawmillStream, gap: bridgeHalf }];
const channel = (x: number, z: number) => streamChannel(x, z, streams);
// How deep the sunken lanes are cut here. They run out to nothing at both ends
// and where the stream crosses, which soldiers wade at its own level.
function laneCut(x: number, z: number) {
  let cut = 0;
  for (const p of [{ x, z }, turned({ x, z })]) {
    const d = segmentDistance(p, sawmillLane);
    if (d >= laneRules.bank) continue;
    const ends = Math.min(...[sawmillLane[0], sawmillLane[sawmillLane.length - 1]].map((e) => Math.hypot(p.x - e.x, p.z - e.z)));
    const fade = smooth(0, laneRules.run, ends) * smooth(3, 8, segmentDistance(p, sawmillStream));
    cut = Math.max(cut, laneRules.depth * fade * (1 - smooth(laneRules.floor, laneRules.bank, d)));
  }
  for (const p of [{ x, z }, turned({ x, z })]) {
    const r = passageRules,
      d = segmentDistance(p, sawmillPassage);
    if (d >= r.bank) continue;
    const ends = Math.min(...[sawmillPassage[0], sawmillPassage[sawmillPassage.length - 1]].map((e) => Math.hypot(p.x - e.x, p.z - e.z)));
    cut = Math.max(cut, r.depth * smooth(0, r.run, ends) * (1 - smooth(r.floor, r.bank, d)));
  }
  return cut;
}

// Laid out on first use (src/lazy-map.ts).
const sawmill = onceWork(function* () {
  const spacing = 1,
    hillColumns = width / spacing + 1,
    hillRows = depth / spacing + 1;
  const hillValues = new Float32Array(hillColumns * hillRows);
  for (let row = 0; row < hillRows; row++) {
    for (let col = 0; col < hillColumns; col++) {
      const x = col * spacing - width / 2,
        z = row * spacing - depth / 2;
      hillValues[row * hillColumns + col] = shape(x, z) - channel(x, z) - laneCut(x, z);
    }
    if (row % 32 === 0) yield "map";
  }
  const heights = new Float32Array(width * depth).fill(bankHeight);
  const boxes: Box[] = [],
    vegetation: Box[] = [];
  const flags = [
    { id: "A", team: "blue" as const, name: "West blockhouse", ...sawmillPlaces.flag },
    { id: "B", team: "red" as const, name: "East blockhouse", ...turned(sawmillPlaces.flag) },
  ];
  const map: MapDefinition = {
    id: "sawmill",
    name: "Sawmill Valley",
    width,
    depth,
    navSpacing: 4,
    navigationPoints: [],
    defaultTeamSize: 8,
    maxTeamSize: 16,
    playArea: { width: playWidth, depth: playDepth },
    boundary: { warningTicks: 5 * 30, wireDepth: 3 },
    backdrop: true,
    // A skirmish: no shellfire, gas, trench mortars or flame.
    artillery: false,
    gas: false,
    flamethrower: false,
    scoring: "ctf",
    ctfLayout: {
      pickups: flags.map(({ id, team, name, x, z }) => ({ id, team, name, x, z })),
      // Bring the enemy's flag home to your own stand.
      drops: { blue: { name: "West blockhouse", ...sawmillPlaces.flag }, red: { name: "East blockhouse", ...turned(sawmillPlaces.flag) } },
    },
    ctfCaptureLimit: 3,
    // Each hide holds its own side's scoped rifle, back 30 s after it is taken;
    // the nest on the mill bridge has a machine gun either side can man.
    weaponPickups: [
      { id: "west-hide", team: "blue", kind: "scoped", yaw: Math.PI / 2, x: sawmillPlaces.perch.x, z: sawmillPlaces.perch.z + 0.8 },
      {
        id: "east-hide",
        team: "red",
        kind: "scoped",
        yaw: -Math.PI / 2,
        ...turned({ x: sawmillPlaces.perch.x, z: sawmillPlaces.perch.z + 0.8 }),
      },
    ],
    nests: [
      { id: "mill-north", ...sawmillPlaces.nest, yaw: Math.PI / 2 },
      { id: "mill-south", ...turned(sawmillPlaces.nest), yaw: -Math.PI / 2 },
    ],
    // A patrol car at each shed, facing out across the valley.
    motorcycles: [
      { team: "blue", yaw: Math.PI / 2, ...sawmillPlaces.vehicle },
      { team: "red", yaw: -Math.PI / 2, ...turned(sawmillPlaces.vehicle) },
      // And a motorcycle for two beside it, to run a raider down.
      { team: "blue", yaw: Math.PI / 2, solo: true, ...sawmillPlaces.motorcycle },
      { team: "red", yaw: -Math.PI / 2, solo: true, ...turned(sawmillPlaces.motorcycle) },
    ],
    streams,
    coveredWays: [sawmillLane, sawmillLane.map(turned)],
    streets: [{ width: 5, points: sawmillRoad }],
    spawn: { blue: { ...sawmillPlaces.spawn }, red: { ...turned(sawmillPlaces.spawn) } },
    sectors: flags.map(({ id, name, x, z, team }) => ({ id, name, x, z, home: team })),
    landmarks: [
      { id: "A", name: "West blockhouse", kind: "bunker", ...sawmillPlaces.blockhouse, radius: 10 },
      { id: "B", name: "East blockhouse", kind: "bunker", ...turned(sawmillPlaces.blockhouse), radius: 10 },
      { id: "M", name: "The sawmill", kind: "farmhouse", x: 0, z: 0, radius: 16 },
    ],
    boxes,
    vegetation,
    terrain: {
      columns: width,
      rows: depth,
      cellSize: 1,
      heights,
      trodden: [sawmillPassage, sawmillPassage.map(turned)].map((points) => ({ width: 2, points })),
      bankHeight,
      rectangles: [],
      ramps: [],
      trenchLines: [],
      communicationRoutes: [],
      lining: [],
      craters: [],
      shellScars: [],
      hill: { originX: -width / 2, originZ: -depth / 2, spacing, columns: hillColumns, rows: hillRows, values: hillValues },
    },
  };
  const terrain = map.terrain!;
  yield "map";
  terrain.banks = buildTrenchBanks(map);
  yield "map";
  // The sawmill sheds keep level floors.
  const millFoot = { x: sawmillPlaces.mill.x, z: sawmillPlaces.mill.z, w: 17, d: 12, h: 1, kind: "building" as const };
  // So do the blockhouses, with an apron round their doors: bots plan routes
  // from the ground under the flag, so it must meet the floor.
  const blockFoot = { x: sawmillPlaces.blockhouse.x, z: sawmillPlaces.blockhouse.z, w: 13, d: 10, h: 1, kind: "building" as const };
  // And the ground at the head of each slide, where the sledges stand.
  const slideFoot = { x: sawmillSlide[0].x + 1, z: sawmillSlide[0].z, w: 7, d: 5, h: 1, kind: "building" as const };
  terrain.elevation = buildTrenchElevation({
    ...map,
    boxes: [
      slideFoot,
      { ...slideFoot, ...turned(slideFoot) },
      millFoot,
      { ...millFoot, ...turned(millFoot) },
      blockFoot,
      { ...blockFoot, ...turned(blockFoot) },
    ],
  });
  yield "map";
  terrain.relief = buildTrenchRelief(map, []);
  yield "map";

  const ground = (x: number, z: number) => groundHeight(x, z, map);
  const add = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"], extra: Partial<Box> = {}) => {
    const b: Box = { id: "sawmill-" + id, x, z, w, d, h, kind, baseY: ground(x, z) - 0.05, ...extra };
    boxes.push(b);
    return b;
  };
  // West piece and its east twin, turned half a circle (w and d stay: a turn by
  // 180 degrees keeps an axis-aligned box's extents).
  const both = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"], extra: Partial<Box> = {}) => {
    add("w-" + id, x, z, w, d, h, kind, extra);
    add("e-" + id, -x, -z, w, d, h, kind, extra);
  };
  // The same for a piece of something built level: `lift` metres above the
  // ground at `at` on its own side. The turf's fine relief is not point
  // symmetric, so the east's stand can lie most of a metre above the west's:
  // measured from the west alone, the east hide's roof hung at chest height.
  const bothLevel = (
    at: Vec,
    lift: number,
    id: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    kind: Box["kind"],
    extra: Partial<Box> = {},
  ) => {
    add("w-" + id, x, z, w, d, h, kind, { ...extra, baseY: ground(at.x, at.z) - 0.05 + lift });
    add("e-" + id, -x, -z, w, d, h, kind, { ...extra, baseY: ground(-at.x, -at.z) - 0.05 + lift });
  };

  // --- Blockhouses: a concrete box on the knoll with the flag inside, a wide
  // door toward the valley and one to the spawn behind, a slab roof soldiers
  // can stand on behind its parapet, and a flight of steps up the north side.
  // A sandbag ring in front holds the approach. All heights from the knoll's top.
  {
    const b = sawmillPlaces.blockhouse,
      W = 8,
      D = 9,
      H = 3.2,
      t = 0.5,
      door = 2.85;
    // The floor: a concrete plinth level with the highest ground inside, so
    // the doors stay full height wherever the knoll's turf dips or swells.
    // Both blockhouses share one floor height (each piece is placed again,
    // turned, for the east), so it is the highest ground inside either.
    let floor = -Infinity;
    for (let dx = -W / 2; dx <= W / 2; dx += 0.5)
      for (let dz = -D / 2; dz <= D / 2; dz += 0.5) floor = Math.max(floor, ground(b.x + dx, b.z + dz), ground(-b.x - dx, -b.z - dz));
    floor += 0.02;
    const piece = (
      id: string,
      dx: number,
      dz: number,
      w: number,
      d: number,
      h: number,
      y = 0,
      kind: Box["kind"] = "concrete",
      extra: Partial<Box> = {},
    ) => both("blockhouse-" + id, b.x + dx, b.z + dz, w, d, h, kind, { baseY: floor + y, ...extra });
    piece("plinth", 0, 0, W + 0.4, D + 0.4, 1.2, -1.2, "concrete", { walkable: true });
    // West wall (rear) with a door to the spawn; east wall (front) with a wide door.
    piece("rear-n", -W / 2 + t / 2, -2.75, t, 3.5, H);
    piece("rear-s", -W / 2 + t / 2, 2.75, t, 3.5, H);
    piece("front-n", W / 2 - t / 2, -2.95, t, 3.1, H);
    piece("front-s", W / 2 - t / 2, 2.95, t, 3.1, H);
    piece("front-lintel", W / 2 - t / 2, 0, t, 2.8, H - door, door);
    piece("rear-lintel", -W / 2 + t / 2, 0, t, 2, H - door, door);
    // Side walls with a firing slit each: a low wall, then the wall above the slit.
    for (const side of [-1, 1]) {
      piece(`side-${side}-low`, 0, side * (D / 2 - t / 2), W, t, 1.25);
      piece(`side-${side}-high`, 0, side * (D / 2 - t / 2), W, t, H - 1.85, 1.85);
      piece(`side-${side}-post-w`, -W / 2 + 1.2, side * (D / 2 - t / 2), 2.4, t, 0.6, 1.25);
      piece(`side-${side}-post-e`, W / 2 - 1.2, side * (D / 2 - t / 2), 2.4, t, 0.6, 1.25);
    }
    const roof = H + 0.3;
    piece("roof", 0, 0, W, D, 0.3, H, "concrete", { walkable: true });
    piece("parapet-s", 0, D / 2 - 0.2, W, 0.4, 0.7, roof);
    // The north parapet leaves a gap at its west end where the steps come up.
    piece("parapet-n", 0.9, -D / 2 + 0.2, W - 1.8, 0.4, 0.7, roof);
    piece("parapet-front", W / 2 - 0.2, 0, 0.4, D - 0.8, 0.7, roof);
    // Steps up the north side, rising westward to the roof: low risers a man walks up.
    const tread = 0.38,
      foot = ground(b.x + W / 2, b.z - D / 2 - 0.65) - floor;
    const steps = Math.ceil((roof - foot) / 0.2),
      rise = (roof - foot) / steps,
      start = -2.4 + (steps - 1) * tread;
    for (let i = 0; i < steps; i++)
      piece(`step-${i}`, start - i * tread, -D / 2 - 0.65, tread + 0.02, 1.3, foot + rise * (i + 1) + 1, -1, "concrete", {
        walkable: true,
      });
    // A landing at the top, level with the roof, beside the parapet gap.
    piece("landing", -W / 2 + 0.9, -D / 2 - 0.65, 1.8, 1.3, roof + 1, -1, "concrete", { walkable: true });
    // Door steps: the turf round each blockhouse lies at its own height (the
    // relief noise is not point symmetric), so each door gets low concrete
    // steps from the floor down to the ground outside it, measured side by
    // side. A soldier steps up 0.23 m at most; these rise 0.2 m or less.
    for (const [side, c] of [
      ["w", b],
      ["e", turned(b)],
    ] as const) {
      const out = side === "w" ? 1 : -1;
      for (const [door, dir, wide] of [
        ["front", out, 3.2],
        ["rear", -out, 2.4],
      ] as const) {
        const edge = c.x + dir * (W / 2 + 0.2),
          tread = 0.45;
        let low = Infinity;
        for (let k = 0; k < 8; k++)
          for (const dz of [-wide / 2, 0, wide / 2]) low = Math.min(low, ground(edge + dir * (k + 0.5) * tread, c.z + dz));
        const drop = floor - low;
        if (drop <= 0.2) continue;
        const steps = Math.ceil(drop / 0.2),
          rise = drop / steps;
        for (let k = 1; k < steps; k++) {
          const x = edge + dir * (k - 0.5) * tread,
            top = floor - rise * k;
          add(`${side}-blockhouse-${door}-step-${k}`, x, c.z, tread + 0.02, wide, top - (low - 0.4), "concrete", {
            baseY: low - 0.4,
            walkable: true,
          });
        }
      }
    }
    // The sandbag ring in front of the door: broken at front and rear.
    const f = sawmillPlaces.outpost;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
      if (Math.abs(Math.cos(a)) > 0.92) continue;
      const r = 5.5,
        x = f.x + Math.cos(a) * r,
        z = f.z + Math.sin(a) * r;
      const along = Math.abs(Math.sin(a)) > 0.7;
      both(`ring-${i}`, x, z, along ? 2.6 : 0.9, along ? 0.9 : 2.6, 0.95, "sandbag");
    }
  }

  // --- The car shed: three timber walls and a roof, open to the road.
  {
    const s = sawmillPlaces.shed;
    bothLevel(s, 0, "shed-back", s.x, s.z + 2.6, 6.4, 0.25, 2.3, "wood");
    bothLevel(s, 0, "shed-w", s.x - 3.1, s.z + 0.4, 0.25, 4.4, 2.3, "wood");
    bothLevel(s, 0, "shed-e", s.x + 3.1, s.z + 0.4, 0.25, 4.4, 2.3, "wood");
    bothLevel(s, 2.3, "shed-roof", s.x, s.z + 0.4, 6.8, 5, 0.18, "wood");
    bothLevel(s, 0, "shed-fuel", s.x - 2.2, s.z + 1.8, 1.2, 0.8, 0.9, "wood", { farmProp: "barrels" });
  }

  // --- The hides on the ridges: a timber and sandbag nest on the shoulder.
  {
    const p = sawmillPlaces.perch;
    bothLevel(p, 0, "hide-front", p.x, p.z + 2, 4.2, 0.9, 1.0, "sandbag");
    bothLevel(p, 0, "hide-w", p.x - 2.3, p.z + 0.6, 0.9, 2.2, 1.0, "sandbag");
    bothLevel(p, 0, "hide-e", p.x + 2.3, p.z + 0.6, 0.9, 2.2, 1.0, "sandbag");
    bothLevel(p, 2.1, "hide-roof", p.x, p.z + 0.2, 5, 3.6, 0.15, "wood");
    for (const dx of [-2.2, 2.2]) bothLevel(p, 0, `hide-post-${dx}`, p.x + dx, p.z - 1.4, 0.2, 0.2, 2.1, "wood");
  }

  // --- The back way out: baulks of timber over the trench, so a man leaving
  // by it is seen from the knoll only in the gaps.
  for (const [k, t] of [0.35, 0.8, 1.25, 1.7].entries()) {
    const i = Math.floor(t),
      a = sawmillPassage[i],
      b = sawmillPassage[i + 1],
      x = a.x + (b.x - a.x) * (t - i),
      z = a.z + (b.z - a.z) * (t - i);
    for (const [side, at] of [
      ["e", { x, z }],
      ["w", turned({ x, z })],
    ] as const) {
      // Clear of a man's head all the way under it.
      const floor = Math.max(ground(at.x, at.z), ground(at.x, at.z - 1.1), ground(at.x, at.z + 1.1));
      add(`${side}-passage-roof-${k}`, at.x, at.z, 5.4, 2.4, 0.18, "wood", { baseY: floor + 2.15 });
      // Held up by props wherever the bank is lower than the timber.
      for (const [n, [dx, dz]] of [
        [-2.45, -1],
        [2.45, -1],
        [-2.45, 1],
        [2.45, 1],
      ].entries()) {
        const foot = ground(at.x + dx, at.z + dz) - 0.2,
          tall = floor + 2.15 - foot;
        if (tall > 0.35) add(`${side}-passage-prop-${k}-${n}`, at.x + dx, at.z + dz, 0.2, 0.2, tall, "wood", { baseY: foot });
      }
    }
  }

  // --- The slides: a log track on the ridge, then out over the valley floor
  // on trestles. Both run at one height for the same place on the track,
  // over whichever side's ground is higher.
  {
    const line: Vec[] = [];
    for (let i = 1; i < sawmillSlide.length; i++) {
      const a = sawmillSlide[i - 1],
        b = sawmillSlide[i],
        n = Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 2);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) line.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
    }
    const low = line.map((p) => Math.max(ground(p.x, p.z), ground(-p.x, -p.z)) + 0.25);
    // Always downhill, and never into the ground: from the foot back up.
    // It keeps its height out over the valley's edge and drops to the mill.
    const y = low.map((_, i) => low[0] + (low[low.length - 1] - low[0]) * (i / (low.length - 1)) ** 1.7);
    for (let i = y.length - 2; i >= 0; i--) y[i] = Math.max(y[i], low[i], y[i + 1] + 0.02);
    const east = line.map((p, i) => ({ ...p, y: y[i] }));
    map.slides = [
      { id: "north", name: "North slide", points: east, approach: sawmillPassage },
      { id: "south", name: "South slide", points: east.map((p) => ({ ...turned(p), y: p.y })), approach: sawmillPassage.map(turned) },
    ];
    east.forEach((p, i) => {
      const high = p.y - (low[i] - 0.25);
      if (high < 0.8 || i === east.length - 1) return;
      // Chest high it stands on cribs of stacked logs; higher, on trestles a man walks between.
      const crib = high < 2.2;
      if (!crib && i % 3) return;
      const size = crib ? 1.3 : 0.4;
      for (const [side, at] of [
        ["n", p],
        ["s", turned(p)],
      ] as const) {
        const foot = ground(at.x, at.z) - 0.3;
        add(`slide-${side}-${i}`, at.x, at.z, size, size, p.y - 0.15 - foot, "wood", { baseY: foot });
      }
    });
  }

  // --- The sawmill: a ruined timber mill shed either side of the stream, and
  // the bridge between them. Logs and sawn timber lie in the yard.
  for (const [i, at] of [sawmillPlaces.mill, turned(sawmillPlaces.mill)].entries()) {
    const house = buildKitHouse(map, barn, {
      id: i ? "mill-east" : "mill-west",
      name: "Sawmill shed",
      x: at.x,
      z: at.z,
      baseY: ground(at.x, at.z),
      variant: i * 3,
      turns: i ? 2 : 0,
    });
    ruinKitHouse(map, house, {
      keepLevels: 1,
      seed: 17,
      open: 0.35,
      sill: 0.3,
      topless: 0.25,
      partitions: 0.6,
      rubble: 0.5,
      clear: [{ x: 0, z: 0, r: 7 }],
    });
  }
  {
    const y = ground(0, 0);
    // The deck: planks over the culvert, with rails along both sides of the road.
    add("bridge-deck", 0, 0, 7.5, 7.5, 0.12, "wood", { baseY: y - 0.08, walkable: true });
    // Along the road where it crosses (it meets the stream at about 45 degrees).
    const ux = 11 / Math.hypot(11, 2.2),
      uz = -2.2 / Math.hypot(11, 2.2);
    for (const side of [-1, 1])
      for (let k = -1; k <= 1; k++)
        add(`bridge-rail-${side}-${k}`, ux * k * 2.4 + side * -uz * 3.6, uz * k * 2.4 + side * ux * 3.6, 0.2, 0.2, 1.0, "wood", {
          baseY: y,
        });
    // A machine-gun nest each side of the bridge, beside the road: a ring of
    // sandbags open at the back, away from the road.
    for (const [k, at] of [sawmillPlaces.nest, turned(sawmillPlaces.nest)].entries()) {
      const ny = ground(at.x, at.z) - 0.05,
        back = Math.atan2(at.z, at.x);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        if (Math.cos(a - back) > 0.8) continue;
        const r = 2.3;
        add(`nest-${k}-${i}`, at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, 1.2, 1.2, 0.9, "sandbag", { baseY: ny });
      }
    }
  }

  // --- Cover across the valley floor, west half authored and turned for the east.
  const logs: [number, number, number, number][] = [
    [-62, -11, 6.5, 1.1],
    [-61, -9.6, 6, 1.1],
    [-53, 21, 7, 1.1],
    [-27, -18, 6, 1.1],
    [-38, 4, 1.1, 8],
    [-72, -24, 1.1, 6],
    [-18, 22, 6, 1.1],
    [-46, -26, 6, 1.1],
    [-95, 6, 6.5, 1.1],
    [-70, 23, 1.1, 7],
    [-12, 40, 6, 1.1],
    [-88, -34, 6, 1.1],
  ];
  for (const [i, [x, z, w, d]] of logs.entries()) {
    const at = spread(x, z);
    both(`logs-${i}`, at.x, at.z, w, d, 1.05, "log");
  }
  const rocks: [number, number, number][] = [
    [-34, -4, 2.6],
    [-30, 25, 3.2],
    [-73, 25, 2.2],
    [-16, -26, 2.4],
    [-58, 2, 1.8],
    [-44, 19.5, 2],
    [-24, 25, 2.6],
    [-80, -20, 2.4],
    [-100, -12, 2.4],
    [-64, -24, 2.8],
    [-40, 41, 2.4],
  ];
  for (const [i, [x, z, s]] of rocks.entries()) {
    const at = spread(x, z);
    both(`rock-${i}`, at.x, at.z, s, s * 0.75, s * 0.42, "rubble");
  }
  const timber: [number, number][] = [
    [-12, -4],
    [-20, -10],
    [-4, -26],
  ];
  for (const [i, [x, z]] of timber.entries()) both(`timber-${i}`, x, z, 3.4, 1.4, 0.9, "wood", { farmProp: "timber" });
  {
    const cart = atBase(17, -15),
      crates = atBase(16, -9);
    both("cart", cart.x, cart.z, 2.4, 1.3, 0.95, "wood", { farmProp: "cart" });
    both("crates", crates.x, crates.z, 1.1, 0.9, 0.9, "wood", { farmProp: "crate" });
  }
  for (const [k, [x, z]] of (
    [
      [-50, -18],
      [-36, -30],
      [-22, 18],
      [-60, 40],
      [-92, 14],
    ] as const
  ).entries()) {
    const at = spread(x, z);
    both(`stumps-${"abcde"[k]}`, at.x, at.z, 0.8, 0.8, 0.5, "stump");
  }

  // --- Pines on the ridges and brush along the stream, from a fixed sequence:
  // no gameplay RNG. Each tree is placed in the west half's rule and turned.
  const avoid = (x: number, z: number, r: number) =>
    boxes.some((b) => !b.architecture && Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r) ||
    vegetation.some((v) => Math.hypot(x - v.x, z - v.z) < r + 1.8);
  const tree = (x: number, z: number, i: number, style: Box["treeStyle"], h: number, kind: Box["kind"] = "tree") => {
    for (const [p, side] of [
      [{ x, z }, "w"],
      [turned({ x, z }), "e"],
    ] as const)
      vegetation.push({
        id: `sawmill-${kind}-${side}-${i}`,
        x: p.x,
        z: p.z,
        w: kind === "brush" ? 1.4 : 0.6,
        d: kind === "brush" ? 1.4 : 0.6,
        h,
        kind,
        treeStyle: style,
        baseY: ground(p.x, p.z),
      });
  };
  const clearOf = (x: number, z: number) =>
    segmentDistance({ x, z }, sawmillStream) > 3.5 &&
    segmentDistance({ x, z }, sawmillRoad) > 4 &&
    segmentDistance({ x, z }, perchTrack) > 2.5 &&
    [{ x, z }, turned({ x, z })].every((p) => segmentDistance(p, sawmillLane) > 4) &&
    [{ x, z }, turned({ x, z })].every((p) => segmentDistance(p, sawmillSlide) > 3 && segmentDistance(p, sawmillPassage) > 3.5) &&
    [sawmillPlaces.perch, turned(sawmillPlaces.perch)].every((p) => Math.hypot(x - p.x, z - p.z) > 9) &&
    Math.abs(x) < width / 2 - 2 &&
    Math.abs(z) < depth / 2 - 2;
  for (let i = 0, placed = 0; i < 3600 && placed < 230; i++) {
    // Half the trees go on each ridge, from the west half's sequence.
    const x = -width / 2 + ((i * 7919) % (width * 10)) / 10,
      zr = ((i * 3571) % 640) / 10;
    const z = (i % 2 ? -1 : 1) * (ridgeFoot - 3 + zr);
    const climb = Math.abs(z) - ridgeFoot;
    if (climb < (i % 5) * 1.5 || !clearOf(x, z) || avoid(x, z, 2.2)) continue;
    // Open ground below each hide so it sees the valley.
    if (
      z * Math.sign(sawmillPlaces.perch.z) > 0 &&
      Math.abs(x - sawmillPlaces.perch.x) < 18 &&
      Math.abs(z) < Math.abs(sawmillPlaces.perch.z)
    )
      continue;
    tree(x, z, placed, "pine", 7 + (placed % 4) * 1.5);
    placed++;
  }
  for (let i = 0, placed = 0; i < 400 && placed < 14; i++) {
    const along = sawmillStream[2 + (i % (sawmillStream.length - 4))],
      dx = ((i * 37) % 9) - 4,
      dz = ((i * 53) % 9) - 4;
    const x = along.x + dx,
      z = along.z + dz,
      d = segmentDistance({ x, z }, sawmillStream);
    if (z > 0 || d < 2.4 || d > 5 || Math.hypot(x, z) < 9 || avoid(x, z, 1.2)) continue;
    tree(x, z, placed, undefined, 0.9 + (placed % 3) * 0.2, "brush");
    placed++;
  }

  // Waypoints along the road, the stream crossings, the tracks, the lanes and round each base.
  const nav = map.navigationPoints!;
  for (const p of sawmillRoad) nav.push({ ...p });
  const uphill = [...sawmillPassage, sawmillSlide[0]];
  for (let i = 1; i < uphill.length; i++)
    for (let t = 0; t < 1; t += 0.2) {
      const a = uphill[i - 1],
        b = uphill[i],
        p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      nav.push(p, turned(p));
    }
  nav.push({ ...sawmillSlide[0] }, turned(sawmillSlide[0]));
  for (const p of [...perchTrack, ...perchTrack.map(turned), ...sawmillLane, ...sawmillLane.map(turned)]) nav.push({ ...p });
  // Round the hide's west wall to its open back, and in to the rifle.
  {
    const h = sawmillPlaces.perch;
    for (const [dx, dz] of [
      [-4.5, 1],
      [-4, -2],
      [0, -2.8],
      [0, -1.4],
      [0, -0.7],
      [-0.8, -0.3],
      [0.8, -0.3],
      [0, 0],
      [0, 0.5],
    ])
      for (const p of [{ x: h.x + dx, z: h.z + dz }]) nav.push(p, turned(p));
  }
  for (const f of flags) for (let dx = -8; dx <= 8; dx += 2) for (let dz = -8; dz <= 8; dz += 2) nav.push({ x: f.x + dx, z: f.z + dz });
  for (let x = -6; x <= 6; x += 2) for (let z = -6; z <= 6; z += 2) nav.push({ x, z });
  return map;
});
export const sawmillMap: MapDefinition = lazyMap({ id: "sawmill", name: "Sawmill Valley" }, sawmill);
