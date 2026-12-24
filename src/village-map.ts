import { groundHeight, type Box, type Canal, type MapDefinition, type TerrainElevation } from "./map";
import type { Vec } from "./engine/vec";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, mapWork, onceWork } from "./lazy-map";
import { finish } from "./engine/sliced-work";
import { buildTrenchElevation } from "./terrain-relief";
import { addVillageOutdoors } from "./village-outdoors";
import { addTerraces } from "./village-terraces";
import { addNimyLandmarks } from "./nimy-landmarks";
import { buildKitHouse, type KitPlacement, type KitPlan } from "./house-kit";
import { bakery, barn, cottage, farmhouse, manor, schoolhouse, townHall, villageInn } from "./house-kit-plans";

// Nimy, on the canal north of Mons, Sunday 23 August 1914 (Cody picked the
// Mons revamp, 2026-12-09). The Mons–Condé canal loops north round Nimy; the
// 4th Royal Fusiliers held its bridges, and the German First Army came out of
// the woods beyond it and across the water. Behind the canal lie the brick
// streets of Nimy, then the railway yards and slag heaps in front of Mons.
// Authored for play from the history, not surveyed.
//
// The attack runs east to west across the whole map. Germany (red) starts in
// the woods east of the canal; Britain (blue) holds the bridges, then Nimy,
// then the station and the slag heap. The fought-over 320 x 176 m sits inside
// a 16 m dead zone lined with wire (as on Verdun): half extents stay
// multiples of 8 for the terrain patches.
const playWidth = 320,
  playDepth = 176,
  deadZone = 16,
  bankHeight = 2.4;
const width = playWidth + deadZone * 2,
  depth = playDepth + deadZone * 2;
const heights = new Float32Array(width * depth).fill(bankHeight);
const boxes: Box[] = [],
  vegetation: Box[] = [];
const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

// The canal: 14 m of water between stone quays, its loop bowed toward the
// German side. Its three crossings are where the fighting starts.
export const villageCanal: Canal = {
  points: [
    { x: 96, z: -104 },
    { x: 98, z: -70 },
    { x: 108, z: -36 },
    { x: 116, z: 0 },
    { x: 108, z: 36 },
    { x: 98, z: 70 },
    { x: 96, z: 104 },
  ],
  width: 14,
  bed: 0.4,
  water: 1.55,
  crossings: [
    // The railway bridge (Dease's machine guns held its south end), the
    // road swing bridge into Nimy, and the lock gates further along.
    { id: "railway-bridge", x: 104.6, z: -48, w: 26, d: 8 },
    {
      id: "swing-bridge",
      x: 116,
      z: 0,
      w: 24,
      d: 9,
      // Swung open along the Nimy bank before the attack; Germany closes it
      // with the gear on that bank (Niemeyer swam over and did).
      swing: { start: "closed", winch: { x: 106.5, z: 6 }, pivot: { x: 108.6, z: -3.8 } },
    },
    { id: "lock", x: 102.1, z: 56, w: 24, d: 6 },
    // Two coal barges the lightermen left moored across the cut between the
    // crossings: a quiet way over for a few men, one behind the other. The
    // northern one lies clear of the swing span, which reaches to z -22 along
    // the bank while it stands open.
    { id: "barge-north", x: 107.6, z: -37, w: 20, d: 3 },
    { id: "barge-south", x: 110.2, z: 26, w: 20, d: 3 },
  ],
};
// Shells wear a crossing down slowly: the ground under each deck is a causeway
// (that is what men walk on), and a deck gone in one salvo left a strip of
// meadow across the canal with the bridge's ironwork hanging over it.
const crossingHp = 2400;
const isBarge = (id: string) => id.startsWith("barge");
export const canalCentreX = (z: number) => {
  const p = villageCanal.points;
  for (let i = 1; i < p.length; i++)
    if (z <= p[i].z) {
      const t = (z - p[i - 1].z) / (p[i].z - p[i - 1].z);
      return p[i - 1].x + (p[i].x - p[i - 1].x) * t;
    }
  return p[p.length - 1].x;
};
const segmentDistance = (p: Vec, a: Vec, b: Vec) => {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
};
const canalDistance = (p: Vec) => {
  let d = Infinity;
  for (let i = 1; i < villageCanal.points.length; i++)
    d = Math.min(d, segmentDistance(p, villageCanal.points[i - 1], villageCanal.points[i]));
  return d;
};
const onCrossing = (x: number, z: number) =>
  villageCanal.crossings.some((c) => !c.swing && Math.abs(x - c.x) <= c.w / 2 && Math.abs(z - c.z) <= c.d / 2);
// Landing steps down both quays: where swimmers climb out. Each bank's flight
// runs 4.5 m into the water, leaving 5 m to swim between them.
export const landingSteps = [-28, 14, 32].flatMap((z) =>
  [-1, 1].map((side) => {
    const edge = canalCentreX(z) + (side * villageCanal.width) / 2;
    return {
      id: `steps-${z}-${side < 0 ? "west" : "east"}`,
      x: edge - side * 1.7,
      z,
      w: 5.6,
      d: 3,
      low: villageCanal.bed,
      high: bankHeight,
      direction: side as 1 | -1,
    };
  }),
);

// Every place a flag stands in some mode. Flags take their letters per mode:
// west to east in domination, in the order of the attack's phases.
type Site = NonNullable<MapDefinition["landmarks"]>[number];
export const villageSites = {
  railwayBridge: { id: "railway-bridge", name: "Railway bridge", kind: "bunker", x: 90, z: -47, radius: 8 },
  swingBridge: { id: "swing-bridge", name: "Swing bridge", kind: "relay", x: 100, z: 1, radius: 8 },
  lock: { id: "lock", name: "The lock", kind: "farmhouse", x: 89, z: 60, radius: 8 },
  pottery: { id: "pottery", name: "Pottery works", kind: "farmhouse", x: 19, z: -50, radius: 10 },
  church: { id: "church", name: "Nimy church", kind: "farmhouse", x: 8, z: 20, radius: 9 },
  square: { id: "square", name: "Town square", kind: "farmhouse", x: 22, z: 60, radius: 9 },
  brewery: { id: "brewery", name: "Brewery yard", kind: "farmhouse", x: -26, z: -3, radius: 9 },
  station: { id: "station", name: "Mons station", kind: "farmhouse", x: -70, z: -47.75, radius: 10 },
  slagHeap: { id: "slag-heap", name: "The slag heap", kind: "bunker", x: -84, z: 44, radius: 10 },
} satisfies Record<string, Site>;
type SiteKey = keyof typeof villageSites;
const allSites: Site[] = Object.values(villageSites);

// The slag heap: a black cone of colliery spoil, 8 m high, walkable all round
// (steepest about 1 in 2.5). Laid as the terrain's hill field.
export const slagHeapRules = { height: 8, radius: 30, crown: 4 };
function buildSlagHeap(): TerrainElevation {
  const spacing = 2,
    columns = width / spacing + 1,
    rows = depth / spacing + 1,
    values = new Float32Array(columns * rows);
  const { x: hx, z: hz } = villageSites.slagHeap,
    { height, radius, crown } = slagHeapRules;
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      const x = -width / 2 + col * spacing,
        z = -depth / 2 + row * spacing,
        d = Math.hypot(x - hx, (z - hz) * 1.15);
      values[row * columns + col] = height * (1 - smooth((d - crown) / (radius - crown)));
    }
  return { originX: -width / 2, originZ: -depth / 2, spacing, columns, rows, values };
}

// Buildings: every one from the house kit (docs/HOUSE_KIT.md), fronts on the
// street. `site` ties a building to the flag that stands in or beside it.
type Plot = { id: string; name: string; plan: KitPlan; x: number; z: number; site?: SiteKey } & Pick<
  KitPlacement,
  "turns" | "style" | "entrance" | "bell" | "clock"
>;
const plots: Plot[] = [
  // The station on the Mons side: two storeys, the goods yard beside it.
  {
    id: "manor",
    name: "Mons station",
    plan: manor,
    x: -70,
    z: -44,
    site: "station",
    entrance: { at: "C1", side: "north", sign: "GARE", porch: true },
  },
  {
    id: "school",
    name: "Pithead lamp room",
    plan: schoolhouse,
    x: -54,
    z: 66,
    site: "slagHeap",
    bell: true,
    entrance: { at: "C1", side: "north", sign: "CHARBONNAGE", porch: true },
  },
  {
    id: "stable",
    name: "Pottery works",
    plan: barn,
    x: 28,
    z: -52,
    site: "pottery",
    turns: 1,
    style: "stable",
    entrance: { at: "A2", side: "west", sign: "FAIENCERIE" },
  },
  {
    id: "hall",
    name: "Maison communale",
    plan: townHall,
    x: 22,
    z: 62,
    site: "square",
    clock: true,
    entrance: { at: "C1", side: "north", sign: "MAISON COMMUNALE", porch: true },
  },
  {
    id: "farm",
    name: "Presbytery",
    plan: farmhouse,
    x: 8,
    z: 22,
    site: "church",
    bell: true,
    entrance: { at: "C1", side: "north", sign: "EGLISE", porch: true },
  },
  {
    id: "inn",
    name: "Estaminet du Pont",
    plan: villageInn,
    x: 76,
    z: 16,
    site: "swingBridge",
    entrance: { at: "C1", side: "north", sign: "ESTAMINET", porch: true },
  },
  {
    id: "cottage",
    name: "Lock-keeper's house",
    plan: cottage,
    x: 80,
    z: 75,
    site: "lock",
    entrance: { at: "B1", side: "north", sign: "ECLUSE" },
  },
  {
    id: "bakery",
    name: "Crossing keeper's house",
    plan: bakery,
    x: 78,
    z: -36,
    site: "railwayBridge",
    turns: 1,
    entrance: { at: "B1", side: "north", sign: "GARDE-BARRIERE" },
  },
  {
    id: "smithy",
    name: "Brewery",
    plan: barn,
    x: -26,
    z: -14,
    site: "brewery",
    turns: 3,
    style: "smithy",
    entrance: { at: "A2", side: "west", sign: "BRASSERIE" },
  },
];
const plotSize = (p: Plot) => {
  const w = p.plan.bays.x * 2.5,
    d = p.plan.bays.z * 2.5;
  return (p.turns ?? 0) % 2 ? { w: d, d: w } : { w, d };
};
const buildings: NonNullable<MapDefinition["buildings"]> = plots.map((p) => ({
  id: p.id,
  name: p.name,
  x: p.x,
  z: p.z,
  ...plotSize(p),
  stories: p.plan.levels.length,
  baseY: bankHeight,
  flag: p.site && p.entrance?.porch ? villageSites[p.site].id : undefined,
  posts: [],
}));

// The town's infill: level ground for brick terraces (src/village-terraces.ts)
// along stretches of street that were open field, so each lane of the attack
// fights down streets with back lanes behind them rather than across a meadow.
const terracePlots = [
  { x: 1.7, z: -16, w: 8, d: 20 },
  { x: 18.8, z: -16, w: 8, d: 20 },
  { x: 33.2, z: -16, w: 8, d: 20 },
  { x: 65.7, z: -16, w: 8, d: 18 },
  { x: 65.7, z: 40, w: 8, d: 20 },
  { x: 50.3, z: 21, w: 8, d: 20 },
  { x: 50.3, z: 54, w: 8, d: 20 },
  { x: -53.7, z: -15, w: 8, d: 20 },
];

// The roads: the Rue de Mons from the swing bridge west to Mons, the road on
// from the bridge into the woods, three cross streets, and lanes.
const streets: NonNullable<MapDefinition["streets"]> = [
  {
    width: 7,
    points: [
      { x: 160, z: 2 },
      { x: 128, z: 0 },
      { x: 104, z: 0 },
      { x: 60, z: 2 },
      { x: 0, z: 4 },
      { x: -60, z: 4 },
      { x: -160, z: 2 },
    ],
  },
  {
    width: 5,
    points: [
      { x: 58, z: -80 },
      { x: 58, z: 80 },
    ],
  },
  {
    width: 5,
    points: [
      { x: -6, z: -80 },
      { x: -6, z: 80 },
    ],
  },
  {
    width: 5,
    points: [
      { x: -46, z: -78 },
      { x: -46, z: 30 },
    ],
  },
  {
    width: 3.5,
    points: [
      { x: -46, z: -30 },
      { x: 58, z: -30 },
    ],
  },
  {
    width: 3.5,
    points: [
      { x: -6, z: 40 },
      { x: 58, z: 40 },
    ],
  },
  {
    width: 3,
    points: [
      { x: 58, z: -60 },
      { x: 88, z: -52 },
    ],
  },
  {
    width: 3,
    points: [
      { x: 58, z: 60 },
      { x: 86, z: 60 },
    ],
  },
  // A side street of workers' houses off the Rue de Mons.
  {
    width: 4,
    points: [
      { x: 26, z: -30 },
      { x: 26, z: 0 },
    ],
  },
];

const site = (key: SiteKey, id: string, home?: "blue" | "red") => {
  const s = villageSites[key];
  return { id, name: s.name, x: s.x, z: s.z, ...(home ? { home } : {}) };
};

// Laid out on first use (src/lazy-map.ts).
const village = onceWork(function* () {
  // The canal cut through the ground.
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      const x = col + 0.5 - width / 2,
        z = row + 0.5 - depth / 2;
      if (canalDistance({ x, z }) < villageCanal.width / 2 && !onCrossing(x, z)) heights[row * width + col] = villageCanal.bed;
    }
  const villageMap: MapDefinition = {
    id: "village",
    name: "Nimy, Mons 1914",
    width,
    depth,
    navSpacing: 4,
    navigationPoints: [],
    buildings,
    streets,
    playArea: { width: playWidth, depth: playDepth },
    boundary: { warningTicks: 5 * 30, wireDepth: 3 },
    backdrop: true,
    canal: villageCanal,
    // 1914: no gas yet, and no flame-throwers on the canal.
    gas: false,
    flamethrower: false,
    era: 1914,
    scoring: "domination",
    spawn: { blue: { x: -150, z: 2 }, red: { x: 136, z: 0 } },
    // Domination: seven flags end to end, the slag heap and station in the
    // British rear to the two bridges on the canal.
    sectors: [
      site("slagHeap", "A", "blue"),
      site("station", "B", "blue"),
      site("brewery", "C", "blue"),
      site("church", "D", "red"),
      site("pottery", "E", "red"),
      site("railwayBridge", "F", "red"),
      site("swingBridge", "G", "red"),
    ],
    landmarks: allSites.map((l) => ({ ...l })),
    // Capture the flag: each side has one flag well forward and two in its
    // depth; the carry ends at the side's own end of the Rue de Mons. With all
    // three German flags beside the German spawn and the British drop in the
    // middle of the town, Germany won both bot matches to nil (2026-12-22);
    // laid out so, they finished 4-5 and 5-3.
    ctfLayout: {
      pickups: [
        { id: "A", team: "blue", name: "The slag heap", x: -84, z: 44 },
        { id: "B", team: "blue", name: "Mons station", x: -70, z: -47.75 },
        { id: "C", team: "blue", name: "Brewery yard", x: -26, z: -3 },
        { id: "D", team: "red", name: "Railway bridge", x: 90, z: -47 },
        { id: "E", team: "red", name: "Nimy church", x: 8, z: 20 },
        { id: "F", team: "red", name: "The lock", x: 89, z: 60 },
      ],
      drops: { blue: { name: "Rue de Mons", x: -58, z: -3 }, red: { name: "Canal road", x: 75, z: 8 } },
    },
    // Soldiers come back behind each of these their side still holds, in
    // domination. From the rear alone the British walked about 230 m between
    // lives and the Germans 175 m (map review, 2026-12-22). The British point
    // lies well behind the brewery and the Germans have one by the church:
    // with a point 32 m behind the brewery and the church nobody's, Britain
    // won every bot match; this way Germany won 4 of 6, all but one within 200.
    deployments: [
      { sector: "C", x: -84, z: -3 },
      { sector: "D", x: 30, z: 24 },
      { sector: "E", x: 40, z: -48 },
      { sector: "F", x: 108, z: -44 },
      { sector: "G", x: 116, z: 4 },
    ],
    boxes,
    vegetation,
    terrain: {
      columns: width,
      rows: depth,
      cellSize: 1,
      heights,
      bankHeight,
      rectangles: [],
      ramps: landingSteps,
      trenchLines: [],
      communicationRoutes: [],
      lining: [],
      craters: [],
      shellScars: [
        { x: -29, z: -26, radiusX: 2.1, radiusZ: 2.8, depth: 0.35, rotation: 0.4, irregularity: 0.18, phase: 2 },
        { x: 40, z: 28, radiusX: 2.6, radiusZ: 2, depth: 0.4, rotation: 1.2, irregularity: 0.15, phase: 5 },
        { x: 66, z: -16, radiusX: 2, radiusZ: 2.7, depth: 0.3 },
      ],
    },
  };
  const terrain = villageMap.terrain!;
  yield "map";
  terrain.hill = buildSlagHeap();
  yield "map";
  terrain.banks = buildTrenchBanks(villageMap);
  // Level plots under the houses; the rest of the ground keeps its gentle roll.
  yield "map";
  terrain.elevation = buildTrenchElevation({
    ...villageMap,
    boxes: [
      ...buildings.map((b) => ({ x: b.x, z: b.z, w: b.w + 3, d: b.d + 3, h: 1, kind: "building" as const })),
      ...villageCanal.crossings.map((c) => ({ x: c.x, z: c.z, w: c.w + 6, d: c.d + 4, h: 1, kind: "building" as const })),
      ...terracePlots.map((p) => ({ x: p.x, z: p.z, w: p.w + 3, d: p.d + 3, h: 1, kind: "building" as const })),
    ],
  });

  yield "map";
  plots.forEach((p, i) =>
    buildKitHouse(villageMap, p.plan, {
      id: p.id,
      name: p.name,
      x: p.x,
      z: p.z,
      baseY: bankHeight,
      flag: buildings[i].flag,
      variant: i,
      turns: p.turns,
      style: p.style,
      entrance: p.entrance,
      bell: p.bell,
      clock: p.clock,
    }),
  );

  const add = (
    id: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    kind: Box["kind"] = "masonry",
    extra: Partial<Box> = {},
  ) => {
    const b: Box = { id: "village-" + id, x, z, w, d, h, kind, baseY: groundHeight(x, z, villageMap), ...extra };
    boxes.push(b);
    return b;
  };

  // Stone quays along both banks: a low kerb the defenders lie behind, in 4 m
  // lengths, left open at each crossing.
  yield "map";
  for (let i = 1; i < villageCanal.points.length; i++) {
    const a = villageCanal.points[i - 1],
      b = villageCanal.points[i],
      length = Math.hypot(b.x - a.x, b.z - a.z);
    const nx = (b.z - a.z) / length,
      nz = -(b.x - a.x) / length;
    for (let s = 2; s < length; s += 4) {
      const t = s / length,
        cx = a.x + (b.x - a.x) * t,
        cz = a.z + (b.z - a.z) * t;
      if (Math.abs(cz) > playDepth / 2 + 4) continue;
      for (const side of [-1, 1]) {
        const x = cx + nx * side * (villageCanal.width / 2 + 0.4),
          z = cz + nz * side * (villageCanal.width / 2 + 0.4);
        if (villageCanal.crossings.some((c) => Math.abs(x - c.x) < c.w / 2 + 1 && Math.abs(z - c.z) < c.d / 2 + 1)) continue;
        if (landingSteps.some((r) => Math.abs(x - r.x) < 6 && Math.abs(z - r.z) < r.d / 2 + 2.2)) continue;
        // Axis-aligned boxes: the canal runs mostly north-south.
        add(`quay-${i}-${s}-${side}`, x, z, 0.8, 4.1, bankHeight - villageCanal.bed + 0.35, "masonry", { baseY: villageCanal.bed });
      }
    }
  }
  // Each crossing: a deck over the cut and parapets down its two sides to the
  // water, so it reads as a bridge from the bank (girders and the swing span
  // come with the landmarks).
  yield "map";
  for (const c of villageCanal.crossings) {
    // The swing span is drawn on its own, turning on its pivot.
    if (c.swing) continue;
    const cut = canalCentreX(c.z),
      span = villageCanal.width + 4;
    if (isBarge(c.id)) {
      const lm = { landmark: c.id },
        long = villageCanal.width + 1;
      add(`${c.id}-deck`, cut, c.z, long, c.d, 0.12, "wood", { ...lm, walkable: true, maxHp: crossingHp, baseY: bankHeight - 0.02 });
      // The hull down into the water, its gunwale a step above the deck.
      for (const side of [-1, 1])
        add(
          `${c.id}-hull-${side < 0 ? "n" : "s"}`,
          cut,
          c.z + side * (c.d / 2 + 0.15),
          long,
          0.3,
          bankHeight - villageCanal.bed + 0.35,
          "wood",
          {
            ...lm,
            maxHp: crossingHp,
            baseY: villageCanal.bed,
          },
        );
      // Coal tubs along the gunwales, to go to ground behind.
      for (const [i, [dx, side]] of [
        [-3.5, -1],
        [3, 1],
      ].entries())
        add(`${c.id}-tub-${i}`, cut + dx, c.z + side * 1.1, 1.3, 0.7, 0.8, "wood", { ...lm, farmProp: "crate", baseY: bankHeight + 0.1 });
      continue;
    }
    add(`${c.id}-deck`, cut, c.z, span, c.d, 0.12, c.id === "lock" ? "wood" : "concrete", {
      walkable: true,
      maxHp: crossingHp,
      baseY: bankHeight - 0.02,
    });
    for (const side of [-1, 1])
      add(
        `${c.id}-parapet-${side}`,
        cut,
        c.z + side * (c.d / 2 - 0.25),
        span,
        0.5,
        bankHeight - villageCanal.water + (c.id === "lock" ? 1.05 : 1.1),
        c.id === "lock" ? "wood" : "masonry",
        // The railway's are riveted plate girders, and carry its uprights.
        {
          baseY: villageCanal.water,
          maxHp: crossingHp,
          ...(c.id === "railway-bridge"
            ? { landmark: c.id, architecture: { building: `rail-plate-${side}`, part: "wall" as const, level: 0, style: "iron-girder" } }
            : {}),
        },
      );
  }

  // The swing span's gear on the Nimy bank: a cast-iron winch drum.
  yield "map";
  for (const c of villageCanal.crossings)
    if (c.swing) add(`${c.id}-winch`, c.swing.winch.x, c.swing.winch.z, 0.9, 0.9, 1.05, "concrete", { baseY: bankHeight });

  // Garden walls round the houses, broken by gates on every side.
  yield "map";
  for (const [index, b] of buildings.entries()) {
    const w = b.w / 2 + 4,
      d = b.d / 2 + 5;
    for (const side of [-1, 1])
      for (let dz = -d; dz < d; dz += 3) {
        if (Math.abs(dz) < 3 || (side === -1 && dz > 6 && index % 2)) continue;
        add("garden-" + b.id + "-" + side + "-" + dz, b.x + side * w, b.z + dz, 0.45, 2.85, 0.85 + (index % 3) * 0.12);
      }
    for (const side of [-1, 1])
      for (let dx = -w; dx < w; dx += 3) {
        if (Math.abs(dx) < 3) continue;
        add("boundary-" + b.id + "-" + side + "-" + dx, b.x + dx, b.z + side * d, 2.85, 0.45, 1.05);
      }
  }
  // Cover at the flags that stand in the open: sandbags on the bridgeheads and
  // the slag heap's crown, spoil tubs and rails at the station yard.
  yield "map";
  for (const [key, pieces] of Object.entries({
    railwayBridge: [
      [-4, -3, 0.7, 3],
      [4, 3, 0.7, 3],
      [0, 5, 3, 0.7],
    ],
    swingBridge: [
      [-5, -5, 3, 0.7],
      [-5, 6, 3, 0.7],
      [3, -6, 0.7, 3],
      [3, 7, 0.7, 3],
    ],
    slagHeap: [
      [-4, 0, 0.7, 3],
      [4, 1, 0.7, 3],
      [0, -5, 3, 0.7],
      [1, 5, 3, 0.7],
    ],
    lock: [
      [-4, -4, 3, 0.7],
      [5, 3, 0.7, 3],
    ],
  } as Record<SiteKey, number[][]>)) {
    const s = villageSites[key as SiteKey];
    pieces.forEach(([dx, dz, w, d], i) => add(`${s.id}-bags-${i}`, s.x + dx, s.z + dz, w, d, 0.85, "sandbag", { landmark: s.id }));
  }

  // The woods the German attack forms up in, east of the canal: beech and oak,
  // kept off the road and the spawn ground.
  yield "map";
  // Pit props stacked along the timber road, waiting for the barges: the wood's
  // trunks alone hid nobody, and the attack came up in plain sight of the bank.
  const propStacks = [-74, -61, -48, -35, -22, 22, 35, 48, 61, 74].map((z, i) =>
    add(`wood-stack-${i}`, 142 + (i % 2) * 5, z, 1.7, 8.5, 2.3, "wood", { farmProp: "timber", maxHp: 260 }),
  );
  for (let i = 0; i < 140; i++) {
    const x = 126 + ((i * 0.618034) % 1) * 34,
      z = -86 + ((i * 0.754877) % 1) * 172;
    if (Math.abs(z) < 7 || Math.hypot(x - 148, z) < 16 || canalDistance({ x, z }) < villageCanal.width / 2 + 8) continue;
    if (propStacks.some((b) => Math.abs(x - b.x) < b.w / 2 + 1.2 && Math.abs(z - b.z) < b.d / 2 + 1.2)) continue;
    vegetation.push({
      id: `tree-nimy-wood-${i}`,
      x,
      z,
      w: 0.7,
      d: 0.7,
      h: 6 + (i % 4) * 0.8,
      kind: "tree",
      baseY: groundHeight(x, z, villageMap),
    });
  }
  // Poplars along the towpath on the Nimy side.
  yield "map";
  for (let z = -84; z <= 84; z += 12) {
    const x = canalCentreX(z) - villageCanal.width / 2 - 5;
    if (villageCanal.crossings.some((c) => Math.abs(z - c.z) < c.d / 2 + 6)) continue;
    vegetation.push({
      id: `tree-nimy-towpath-${z}`,
      x,
      z,
      w: 0.55,
      d: 0.55,
      h: 7.5,
      kind: "tree",
      treeStyle: "sparse",
      baseY: groundHeight(x, z, villageMap),
    });
  }
  yield "map";
  addVillageOutdoors(villageMap);
  // A landmark for every objective (src/nimy-landmarks.ts).
  yield "map";
  addNimyLandmarks(villageMap, add, {
    ...villageSites,
    canalWidth: villageCanal.width,
    bed: villageCanal.bed,
    railCrossing: villageCanal.crossings.find((c) => c.id === "railway-bridge")!,
    lockCrossing: villageCanal.crossings.find((c) => c.id === "lock")!,
  });
  // The bells hang in the belfry near the top of the church tower.
  {
    const tower = villageMap.boxes.find((b) => b.id === "village-church-tower")!;
    villageMap.bells = { x: tower.x, y: (tower.baseY ?? 0) + tower.h - 2.5, z: tower.z };
  }
  // The brick terraces along the cross streets, clear of every flag and post.
  const villageTerraces = addTerraces(villageMap, [
    ...allSites,
    ...villageMap.ctfLayout!.pickups,
    villageMap.ctfLayout!.drops.blue,
    villageMap.ctfLayout!.drops.red,
  ]);

  // Fine waypoints round every flag and across each crossing, so routes find
  // the bridges and the doors.
  for (const s of allSites)
    for (let x = -8; x <= 8; x += 2) for (let z = -8; z <= 8; z += 2) villageMap.navigationPoints!.push({ x: s.x + x, z: s.z + z });
  for (const c of villageCanal.crossings)
    for (let x = -c.w / 2 - 2; x <= c.w / 2 + 2; x += 2) villageMap.navigationPoints!.push({ x: c.x + x, z: c.z });
  // Down each flight of landing steps and across the water between them.
  for (const r of landingSteps)
    for (let x = -r.w / 2 - 2; x <= r.w / 2 + 3; x += 1) villageMap.navigationPoints!.push({ x: r.x + x * r.direction, z: r.z });
  return { villageMap, villageTerraces };
});
export const villageMap: MapDefinition = lazyMap({ id: "village", name: "Nimy, Mons 1914" }, function* () {
  return (yield* village()).villageMap;
});
// The brick terraces along the cross streets, clear of every flag and post.
export const villageTerraces = () => finish(village()).villageTerraces;

// The attack (the default): Germany comes out of the woods behind a short
// bombardment and storms the canal crossings; then fights through Nimy (the
// pottery works, the church, the town square); then the station and the slag
// heap in front of Mons. Britain falls back a line each time.
export const villageOffensiveMap: MapDefinition = lazyMap({ id: "village", name: "Nimy, Mons 1914" }, function* () {
  yield* mapWork(villageMap);
  return {
    ...villageMap,
    // Over the barges and up the bank, round behind the bridgeheads.
    coveredWays: villageCanal.crossings
      .filter((c) => isBarge(c.id))
      .map(({ z }) => [
        { x: canalCentreX(z) + 22, z },
        { x: canalCentreX(z) - 26, z },
      ]),
    // The attack moves the spawns with the front instead.
    deployments: undefined,
    canal: {
      ...villageCanal,
      crossings: villageCanal.crossings.map((c) => (c.swing ? { ...c, swing: { ...c.swing, start: "open" as const } } : c)),
    },
    sectors: [
      site("railwayBridge", "A", "blue"),
      site("swingBridge", "B", "blue"),
      site("lock", "C", "blue"),
      site("pottery", "D", "blue"),
      site("church", "E", "blue"),
      site("square", "F", "blue"),
      site("station", "G", "blue"),
      site("slagHeap", "H", "blue"),
    ],
    offensive: {
      attacker: "red",
      // 40 rather than 50 (Cody, 2026-12-23): in bot matches about six enemies had
      // a line on a man near an open flag instead of nine, and flanking was as common.
      teamSize: 40,
      phases: [
        { flags: ["A", "B", "C"], spawn: { red: { x: 148, z: 0 }, blue: { x: 8, z: 4 } } },
        { flags: ["D", "E", "F"], spawn: { red: { x: 80, z: 2 }, blue: { x: -40, z: 4 } } },
        { flags: ["G", "H"], spawn: { red: { x: 2, z: 4 }, blue: { x: -116, z: 2 } } },
      ],
      // Each crossing opens the town behind it (src/offensive-lanes.ts).
      lanes: [
        { name: "North", flags: ["A", "D", "G"] },
        { name: "Centre", flags: ["B", "E"] },
        { name: "South", flags: ["C", "F", "H"] },
      ],
      ambush: true,
      pool: { perSoldier: 8, perPhase: 1.65 },
      clock: { start: 465, perPhase: 360 },
      defenderRespawn: 23,
      // At the whistle the grey columns march on the canal behind the guns.
      // Sunday morning: the bells ring for mass for the first seconds, until
      // the bombardment opens.
      zeroHour: { bombardSeconds: 25, quietSeconds: 9, creep: { liftMetres: 8, liftSeconds: 3 }, columns: { seconds: 90 } },
      // Domination and capture the flag play the seven flags end to end.
      even: () => villageMap,
    },
  };
});
