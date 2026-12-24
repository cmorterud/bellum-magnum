import { groundHeight, type Box, type MapDefinition, type WireSegment } from "./map";
import type { Vec } from "./engine/vec";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, onceWork } from "./lazy-map";
import { buildTrenchElevation, buildTrenchRelief } from "./terrain-relief";

// The St Eloi craters, south of Ypres, April 1916, at night. Mines had blown
// seven craters across the line, and for two weeks neither army knew who held
// which: patrols lost their way in the dark, sat down in the wrong hole and
// reported the wrong number, and the maps at headquarters were wrong.
//
// So there is no line between the sides here, only craters. Each is a flag: a
// high lip to climb, broken down in two places, and water in the bottom round
// a hump of mud. Each side has one trench at its own end. What a side knows of
// a crater is what its own men last saw there (src/flag-reports.ts).
//
// The two halves are the same ground turned half a circle about the centre
// crater (point symmetry), so neither side has the better ground.
const playWidth = 160,
  playDepth = 112,
  deadZone = 16,
  bankHeight = 2.4,
  width = playWidth + deadZone * 2,
  depth = playDepth + deadZone * 2;

const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
// Gentler than `smooth` in the middle, so a tall slope stays one a man can walk.
const ease = (t: number) => 0.5 * smooth(t) + 0.5 * Math.max(0, Math.min(1, t));
const turned = (p: Vec): Vec => ({ x: -p.x, z: -p.z });

export interface Crater extends Vec {
  id: string;
  name: string;
  home?: "blue" | "red";
  radius: number;
  // The lip above the field and the floor below it, metres.
  lip: number;
  deep: number;
  // Where the lip is broken down, radians round from +x toward +z.
  gaps: number[];
}
const west: Crater[] = [
  { id: "A", name: "Crater 1", home: "blue", x: -40, z: -21, radius: 11.5, lip: 2.1, deep: 1.9, gaps: [2.8, 0.5] },
  { id: "B", name: "Crater 2", home: "blue", x: -38, z: 26, radius: 10.5, lip: 1.9, deep: 1.85, gaps: [-2.7, -0.7] },
  { id: "C", name: "Crater 3", x: -8, z: -34, radius: 12.5, lip: 2.2, deep: 1.95, gaps: [2.4, 0.2] },
];
export const stEloiCraters: Crater[] = [
  ...west,
  { id: "D", name: "Crater 4", x: 0, z: 0, radius: 16, lip: 2.6, deep: 2.1, gaps: [2.95, 2.95 - Math.PI] },
  ...[...west].reverse().map(
    (c, i): Crater => ({
      ...c,
      ...turned(c),
      id: "EFG"[i],
      name: `Crater ${5 + i}`,
      home: c.home && "red",
      gaps: c.gaps.map((a) => a - Math.PI),
    }),
  ),
];
export const craterRules = {
  // How far the thrown earth of a lip runs out into the field.
  apron: 7,
  // The bottom of the bowl, as a part of the radius at the lip.
  floor: 0.34,
  // Half the width of a gap in the lip, metres, and how much of the lip it takes.
  gap: 4,
  broken: 0.75,
  // The water, below the field, and the hump of mud standing out of it.
  water: 1.2,
  hump: { above: 0.12, top: 1.5, foot: 4 },
};
const angleBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Shell holes between the craters, west half: deep enough to hide a man lying
// down, too shallow to hold water.
const holes: (Vec & { radius: number; depth: number })[] = [
  { x: -52, z: -3, radius: 3.4, depth: 0.8 },
  { x: -47, z: 9, radius: 3, depth: 0.75 },
  { x: -23, z: 9, radius: 3.6, depth: 0.85 },
  { x: -24, z: -3, radius: 2.8, depth: 0.7 },
  { x: -29, z: 47, radius: 3.2, depth: 0.8 },
  { x: -32, z: -45, radius: 3.4, depth: 0.8 },
  { x: -17, z: 21, radius: 3.1, depth: 0.8 },
  { x: -14, z: 33, radius: 3.4, depth: 0.85 },
  { x: -18, z: 46, radius: 2.8, depth: 0.7 },
  { x: -6, z: 50, radius: 3.2, depth: 0.8 },
  { x: -31, z: -2, radius: 2.7, depth: 0.7 },
  { x: -57, z: 32, radius: 3, depth: 0.75 },
];

// Height above the field: craters and shell holes, the same at x, z and -x, -z.
function shape(x: number, z: number) {
  const r = craterRules;
  let lips = 0,
    cut = 0;
  for (const c of stEloiCraters) {
    const dx = x - c.x,
      dz = z - c.z,
      d = Math.hypot(dx, dz);
    if (d > c.radius * 1.12 + r.apron) continue;
    // Turned craters turn their outline too.
    const a = Math.atan2(dz, dx) + (c.x > 0 || (c.x === 0 && c.z > 0) ? Math.PI : 0);
    // The middle crater maps onto itself, so its outline has only even lobes.
    const rim =
      c.radius * (c.id === "D" ? 1 + 0.05 * Math.sin(2 * a + 0.4) : 1 + 0.045 * Math.sin(3 * a + c.radius) + 0.03 * Math.sin(5 * a));
    let broken = 0;
    for (const gap of c.gaps)
      broken = Math.max(broken, 1 - smooth((angleBetween(Math.atan2(dz, dx), gap) * Math.max(d, 1) - r.gap / 2) / r.gap));
    const lip = c.lip * (1 - r.broken * broken * smooth(d / (rim * 0.6)));
    lips = Math.max(lips, lip * (1 - ease((d - rim) / r.apron)));
    if (d >= rim) continue;
    const floor = rim * r.floor,
      bowl = (lip + c.deep) * ease((rim - d) / (rim - floor)),
      hump = (c.deep - r.water + r.hump.above) * (1 - ease((d - r.hump.top) / (r.hump.foot - r.hump.top)));
    cut = Math.max(cut, bowl - hump);
  }
  let hole = 0;
  for (const h of holes)
    for (const at of [h, turned(h)]) {
      const d = Math.hypot(x - at.x, z - at.z);
      if (d < h.radius) hole = Math.max(hole, h.depth * (1 - ease((d - 0.6) / (h.radius - 0.6))));
    }
  return lips - cut - hole;
}

// Each side's one trench, west half: a zigzag across the whole field, with
// five ways up to the front and two out behind.
const trench = [
  { x: -68, z: -40, length: 24 },
  { x: -65, z: -14, length: 28 },
  { x: -69, z: 14, length: 28 },
  { x: -66, z: 40, length: 24 },
];
const waysUp = [-46, -24, -6, 18, 44];
const waysBack = [-32, 30];
const sectionAt = (z: number) => trench.find((s) => Math.abs(z - s.z) <= s.length / 2)!;

// Dugouts in front of the trench, where each side keeps its maps: a roof on
// sandbags with its back to the enemy and its mouth to its own side.
export const stEloiDugouts: (Vec & { id: string; name: string })[] = [
  { id: "A", name: "North dugout", x: -53, z: -42 },
  { id: "B", name: "Middle dugout", x: -51, z: 3.5 },
  { id: "C", name: "South dugout", x: -53, z: 45 },
];
const drop = { name: "Headquarters", x: sectionAt(0).x, z: 0 };

const stEloi = onceWork(function* () {
  const spacing = 1,
    columns = width / spacing + 1,
    rows = depth / spacing + 1,
    values = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) values[row * columns + col] = shape(col * spacing - width / 2, row * spacing - depth / 2);
    if (row % 24 === 0) yield "map";
  }
  const heights = new Float32Array(width * depth).fill(bankHeight);
  const boxes: Box[] = [],
    vegetation: Box[] = [];
  const terrain: NonNullable<MapDefinition["terrain"]> = {
    bankHeight,
    cellSize: 1,
    columns: width,
    rows: depth,
    heights,
    rectangles: [],
    ramps: [],
    lining: [],
    craters: [],
    shellScars: [],
    trenchLines: [],
    communicationRoutes: [],
    branchRoutes: [],
    shelterBays: [],
    hill: { originX: -width / 2, originZ: -depth / 2, spacing, columns, rows, values },
  };
  const dig = (x: number, z: number, w: number, d: number) => terrain.rectangles.push({ x, z, w, d, h: 0 });
  for (const team of ["blue", "red"] as const) {
    const s = team === "blue" ? 1 : -1;
    const sections = trench.map((q) => ({ x: q.x * s, z: q.z * s, length: q.length })).sort((a, b) => a.z - b.z);
    terrain.trenchLines!.push({ team, role: "rear", sections, floor: { offset: 0, half: 1 } });
    sections.forEach((q, i) => {
      dig(q.x, q.z, 2, q.length);
      const before = sections[i - 1];
      if (before) dig((before.x + q.x) / 2, q.z - q.length / 2, Math.abs(before.x - q.x) + 2, 2);
    });
    for (const z of waysUp)
      terrain.ramps.push({ x: (sectionAt(z).x + 5) * s, z: z * s, w: 8, d: 3, low: 0, high: bankHeight, direction: s as 1 | -1 });
    for (const z of waysBack)
      terrain.ramps.push({ x: (sectionAt(z).x - 5) * s, z: z * s, w: 8, d: 3, low: 0, high: bankHeight, direction: -s as 1 | -1 });
    // A bay behind the trench at each end, with a fire in it.
    for (const z of [-14, 22]) {
      const bay = { x: (sectionAt(z).x - 2) * s, z: z * s };
      dig(bay.x, bay.z, 4, 5);
      terrain.shelterBays!.push({ ...bay, team });
    }
  }
  for (const r of terrain.rectangles)
    for (let row = 0; row < depth; row++)
      for (let col = 0; col < width; col++)
        if (Math.abs(col + 0.5 - width / 2 - r.x) < r.w / 2 && Math.abs(row + 0.5 - depth / 2 - r.z) < r.d / 2)
          heights[row * width + col] = 0;
  yield "map";

  const map: MapDefinition = {
    id: "st-eloi",
    name: "St Eloi Craters",
    width,
    depth,
    night: { sight: 15, flares: 4 },
    reports: true,
    navSpacing: 4,
    navigationPoints: [],
    defaultTeamSize: 16,
    maxTeamSize: 16,
    playArea: { width: playWidth, depth: playDepth },
    boundary: { warningTicks: 5 * 30, wireDepth: 3 },
    backdrop: true,
    // Patrols, not a bombardment.
    artillery: false,
    gas: false,
    scoring: "domination",
    // Quicker than elsewhere: a patrol that slips in while nobody looks can turn a crater and be gone.
    captureTicks: 8 * 30,
    homesHeld: true,
    ctfLayout: {
      pickups: [
        ...stEloiDugouts.map((d) => ({ ...d, team: "blue" as const })),
        ...[...stEloiDugouts].reverse().map((d, i) => ({ id: "DEF"[i], name: stEloiDugouts[i].name, team: "red" as const, ...turned(d) })),
      ],
      drops: { blue: { ...drop }, red: { name: drop.name, ...turned(drop) } },
    },
    ctfCaptureLimit: 3,
    flood: {
      level: bankHeight - craterRules.water,
      banks: [-playDepth / 2, playDepth / 2].map((z) => ({ z, west: -48, east: 48 })),
      tracks: [],
    },
    spawn: { blue: { x: sectionAt(0).x, z: 0 }, red: { x: -sectionAt(0).x, z: 0 } },
    sectors: stEloiCraters.map(({ id, name, x, z, home }) => ({ id, name, x, z, ...(home ? { home } : {}) })),
    landmarks: stEloiCraters.map(({ id, name, x, z, radius }) => ({ id, name, x, z, radius, kind: "bunker" as const })),
    boxes,
    vegetation,
    terrain,
  };
  terrain.banks = buildTrenchBanks(map);
  yield "map";
  // The craters and the dugouts keep the ground they were given.
  const flat = [
    ...stEloiCraters.map((c) => ({ x: c.x, z: c.z, w: c.radius * 2, d: c.radius * 2 })),
    ...stEloiDugouts.flatMap((d) => [d, turned(d)].map((p) => ({ x: p.x, z: p.z, w: 6, d: 6 }))),
  ];
  terrain.elevation = buildTrenchElevation(map, 30, undefined, flat);
  yield "map";
  terrain.relief = buildTrenchRelief(map, []);
  yield "map";

  const ground = (x: number, z: number) => groundHeight(x, z, map);
  // The lowest ground under a piece, so nothing on a slope hangs in the air.
  const foot = (x: number, z: number, w: number, d: number) =>
    Math.min(...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((k) => ground(x + (i * w) / 2, z + (k * d) / 2))));
  const add = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"], extra: Partial<Box> = {}) =>
    boxes.push({ id: "st-eloi-" + id, x, z, w, d, h, kind, baseY: foot(x, z, w, d) - 0.05, ...extra });
  const both = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"], extra: Partial<Box> = {}) => {
    add("w-" + id, x, z, w, d, h, kind, extra);
    add("e-" + id, -x, -z, w, d, h, kind, extra);
  };

  for (const d of stEloiDugouts)
    for (const [side, at, s] of [
      ["w", d, 1],
      ["e", turned(d), -1],
    ] as const) {
      const floor = ground(at.x, at.z) - 0.05,
        piece = (id: string, dx: number, dz: number, w: number, deep: number, h: number, kind: Box["kind"], extra: Partial<Box> = {}) =>
          add(`${side}-dugout-${d.id}-${id}`, at.x + dx * s, at.z + dz * s, w, deep, h, kind, { baseY: floor, ...extra });
      piece("back", 2, 0, 0.8, 5, 2.1, "sandbag");
      piece("side-n", 0, -2.1, 3.2, 0.8, 2.1, "sandbag");
      piece("side-s", 0, 2.1, 3.2, 0.8, 2.1, "sandbag");
      piece("roof", 0.3, 0, 4.4, 5.2, 0.35, "wood", {
        baseY: floor + 2.1,
        supports: ["side-n", "side-s"].map((id) => `st-eloi-${side}-dugout-${d.id}-${id}`),
      });
      piece("table", 1.2, -1.2, 0.7, 0.9, 0.75, "wood");
    }

  // On each lip a man can lie behind sandbags, facing the far side.
  for (const c of [...west, stEloiCraters.find((q) => q.id === "D")!])
    for (const [i, a] of [c.gaps[1] - 1.1, c.gaps[1] + 1.1, c.gaps[0] - 1.2].entries()) {
      const x = c.x + Math.cos(a) * (c.radius + 0.6),
        z = c.z + Math.sin(a) * (c.radius + 0.6),
        along = Math.abs(Math.sin(a)) > 0.7;
      both(`lip-${c.id}-${i}`, x, z, along ? 2.4 : 0.9, along ? 0.9 : 2.4, 0.95, "sandbag");
    }
  // What the mines threw about: beams of a buried trench, stumps, a cart.
  for (const [i, [x, z, w, d]] of (
    [
      [-25, 15, 3.4, 0.7],
      [-21, -17, 0.7, 3.2],
      [-47, 47, 3, 0.7],
      [-55, 14, 0.7, 3],
      [-24, 34, 0.7, 3.2],
      [-46, -41, 3.2, 0.7],
      [-20, 53, 3, 0.7],
      [-57, -16, 0.7, 2.6],
    ] as const
  ).entries())
    both(`beam-${i}`, x, z, w, d, 0.7, "log");
  for (const [i, [x, z]] of (
    [
      [-28, 5],
      [-20, 1],
      [-54, 22],
      [-26, 41],
      [-9, 41],
      [-27, -34],
      [-49, -34],
      [-21, 28],
    ] as const
  ).entries())
    both(`stump-${i}`, x, z, 0.7, 0.7, 0.6 + (i % 3) * 0.35, "stump");
  yield "map";

  // Old wire in front of each trench, where no crater swallowed it. Each side
  // knows the lanes through its own, marked with white tape.
  const wire: WireSegment[] = [];
  const near = (b: { x: number; z: number; w: number; d: number }, x: number, z: number, margin: number) =>
    Math.abs(b.x - x) < (b.w + 3) / 2 + margin && Math.abs(b.z - z) < (b.d + 4) / 2 + margin;
  for (const team of ["blue", "red"] as const) {
    const s = team === "blue" ? 1 : -1;
    for (let k = -52; k <= 52; k += 4) {
      const x = -56.5 * s,
        z = k * s;
      if (waysUp.some((w) => Math.abs(w - k) < 5)) continue;
      if (boxes.some((b) => near(b, x, z, 0.6)) || terrain.ramps.some((b) => near(b, x, z, 1))) continue;
      if (ground(x, z) < bankHeight - 0.5) continue;
      wire.push({ id: `belt-${team}-${k}`, team, x, z, w: 3, d: 4 });
    }
  }
  map.wireBelts = wire;
  map.noMansLand = { width: 116 };

  // Fine waypoints through the craters, round their lips and in at the gaps,
  // to the dugouts, and along the trenches to every way out.
  const nav = map.navigationPoints!;
  for (const c of stEloiCraters) {
    for (let dx = -6; dx <= 6; dx += 2) for (let dz = -6; dz <= 6; dz += 2) nav.push({ x: c.x + dx, z: c.z + dz });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const r of [c.radius * 0.75, c.radius + 2.2]) nav.push({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r });
    }
    for (const a of c.gaps) for (let r = 4; r < c.radius + 8; r += 2) nav.push({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r });
  }
  for (const d of stEloiDugouts)
    for (const [at, s] of [
      [d, 1],
      [turned(d), -1],
    ] as const)
      for (const dx of [0.3, -1, -2.5, -4.5]) nav.push({ x: at.x + dx * s, z: at.z });
  for (const s of [1, -1]) {
    for (const q of trench) for (let z = q.z - q.length / 2; z <= q.z + q.length / 2; z += 2) nav.push({ x: q.x * s, z: z * s });
    for (const [ways, out] of [
      [waysUp, 1],
      [waysBack, -1],
    ] as const)
      for (const z of ways) for (let dx = 0; dx <= 11; dx += 2) nav.push({ x: (sectionAt(z).x + dx * out) * s, z: z * s });
  }
  return map;
});
export const stEloiMap: MapDefinition = lazyMap({ id: "st-eloi", name: "St Eloi Craters" }, stEloi);
