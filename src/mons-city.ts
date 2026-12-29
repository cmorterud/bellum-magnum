import { buildHall } from "./great-hall";
import { buildKitHouse } from "./house-kit";
import { manor } from "./house-kit-plans";
import { blocked, type Box, type MapDefinition } from "./map";
import { buildRow, rowHouseRules, rowLength } from "./row-house";
import { buildShells } from "./shell-house";

// The streets of Mons behind the canal (src/village-map.ts lays the ground and
// the water). Cody, 2026-12-24: a city map that "emphasizes building to
// building fighting". Blocks of brick houses stand round courtyards, cut by
// three long streets and four cross streets, so that a squad may take the
// street, the yards behind it, or go through the houses themselves. About forty
// houses, those between the canal and the town hall, can be fought through
// (src/row-house.ts), always two side by side with a hole between them; the
// rest close the block (src/shell-house.ts). The outer rows and the streets
// behind the town hall were open too until 2026-12-29: men hardly fought there,
// and every way through them made a bot's search for his own longer. An online
// battle here took more of the server than on any other map.

type Add = (id: string, x: number, z: number, w: number, d: number, h: number, kind?: Box["kind"], extra?: Partial<Box>) => Box;

/** Blocks run in columns back from the canal and rows across the town. */
export const cityColumns = { quay: 66, middle: 29.5, market: -12, square: -60.5, west: -109.8 };
export const cityRows = [-61.5, -22, 22, 61.5] as const;
const blockDepth = 30,
  rowOffset = blockDepth / 2 - rowHouseRules.depth / 2;

/** The five halls and the town hall: a building for every flag back from the water. */
export const citySites = {
  brewery: { id: "brewery", name: "Brewery", kind: "farmhouse", x: 29.5, z: -67, radius: 10 },
  church: { id: "church", name: "Church", kind: "farmhouse", x: 29.5, z: 17.5, radius: 9 },
  market: { id: "market", name: "Market hall", kind: "farmhouse", x: -12, z: 55.5, radius: 10 },
  townHall: { id: "town-hall", name: "Town hall", kind: "farmhouse", x: -89.75, z: 0, radius: 9 },
  station: { id: "station", name: "Station", kind: "farmhouse", x: -60.5, z: -55, radius: 9 },
} as const;

/** The streets, and the Grand-Place, which is a street as wide as it is long. */
export const cityStreets: NonNullable<MapDefinition["streets"]> = [
  [14, 128, 0, -38, 0],
  [45, -60.5, -37, -60.5, 37],
  [9, 78, -41.5, -124, -41.5],
  [9, 78, 41.5, -124, 41.5],
  [8, 81, -78, 81, 78],
  [9, 49.5, -78, 49.5, 78],
  [9, 9.5, -78, 9.5, 78],
  [9, -33.5, -78, -33.5, 78],
  [5, -99.5, -78, -99.5, 78],
  [8, -122.5, -78, -122.5, 78],
  [4, 104, -78, 104, 78],
].map(([width, x0, z0, x1, z1]) => ({
  width,
  points: [
    { x: x0, z: z0 },
    { x: x1, z: z1 },
  ],
}));

// Shop names, painted over the doors.
const shops = [
  "CAFE",
  "EPICERIE",
  "BOUCHERIE",
  "TABAC",
  "COIFFEUR",
  "LIBRAIRIE",
  "HORLOGER",
  "PHARMACIE",
  "MERCERIE",
  "BOULANGER",
  "CHAPELIER",
  "ESTAMINET",
];

export function* buildCity(map: MapDefinition, add: Add, bank: number) {
  let shop = 0;
  const names = () => ({ [shop % 2]: shops[shop++ % shops.length] });
  // A street front of `count` houses facing `turns`: a pair you can enter and
  // shells for the rest, the pair at the row's start or its end.
  const front = (id: string, x: number, z: number, count: number, turns: 0 | 1 | 2 | 3, pairFirst: boolean, enterable = 2) => {
    const signs = names();
    // Shut up from end to end.
    if (!enterable) return void buildShells(map, { id, x, z, baseY: bank, count, turns, variant: shop });
    const shells = count - enterable,
      total = rowLength(enterable) + (shells ? rowLength(shells) : 0),
      along = (t: number) => (turns % 2 ? { x, z: z + t } : { x: x + t, z });
    const sign = pairFirst ? -1 : 1;
    buildRow(map, {
      id,
      ...along(sign * (total / 2 - rowLength(enterable) / 2)),
      baseY: bank,
      count: enterable,
      turns,
      variant: shop,
      signs,
    });
    if (shells)
      buildShells(map, { id, ...along(-sign * (total / 2 - rowLength(shells) / 2)), baseY: bank, count: shells, turns, variant: shop + 1 });
  };
  // A block: a row on the street to its north and to its south, and a house
  // closing each side with an alley either end of it into the yard.
  const block = (
    id: string,
    x: number,
    z: number,
    count: number,
    sides: readonly ("east" | "west")[] = ["east", "west"],
    shut: readonly ("n" | "s")[] = [],
  ) => {
    front(`${id}-n`, x, z - rowOffset, count, 0, shop % 2 === 0, shut.includes("n") ? 0 : 2);
    front(`${id}-s`, x, z + rowOffset, count, 2, shop % 2 === 0, shut.includes("s") ? 0 : 2);
    const half = (rowLength(2) + (count > 2 ? rowLength(count - 2) : 0)) / 2 - rowHouseRules.depth / 2;
    for (const side of sides)
      buildShells(map, {
        id: `${id}-${side}`,
        x: x + (side === "east" ? half : -half),
        z,
        baseY: bank,
        count: 1,
        turns: side === "east" ? 1 : 3,
        variant: shop,
      });
  };
  const both = ["east", "west"] as const,
    C = cityColumns,
    [r0, r1, r2, r3] = cityRows;
  yield "map";
  block("quay-1", C.quay, r1, 3, ["east"]);
  block("quay-2", C.quay, r2, 3, ["east"]);
  block("quay-3", C.quay, r3, 3, ["east"], ["s"]);
  yield "map";
  block("rue-1", C.middle, r1, 4);
  block("rue-3", C.middle, r3, 4, both, ["s"]);
  front("brewery-row", C.middle, r0 + rowOffset, 4, 2, true);
  front("church-row", C.middle, r2 + rowOffset, 4, 2, false);
  yield "map";
  block("clerc-0", C.market, r0, 4, both, ["n"]);
  block("clerc-1", C.market, r1, 4);
  block("clerc-2", C.market, r2, 4);
  front("market-row", C.market, r3 + rowOffset, 4, 2, true);
  yield "map";
  block("place-s", C.square, r3, 6, both, ["s"]);
  front("place-nw", -92, -22.4, 4, 1, true);
  front("place-sw", -92, 22.4, 4, 1, false);
  block("west-0", C.west, r0, 2, ["west"], ["n", "s"]);
  block("west-1", C.west, r1, 2, [], ["n", "s"]);
  block("west-2", C.west, r2, 2, [], ["n", "s"]);
  block("west-3", C.west, r3, 2, ["west"], ["n", "s"]);

  // The long streets end at a house and a yard wall either side of it, not at
  // the wire: nothing lay down there but a dead end for bots to look into.
  yield "map";
  for (const [i, [x, z, count, gap]] of [
    [49.5, 71.5, 1, 11.6],
    [8.75, 71.5, 1, 13.1],
    [-32.75, 71.5, 1, 13.1],
    [10.35, -71.5, 2, 16.3],
  ].entries()) {
    buildShells(map, { id: `street-end-${i}`, x, z, baseY: bank, count, turns: z > 0 ? 0 : 2, variant: i * 3 });
    const side = (gap - rowLength(count)) / 2;
    for (const s of [-1, 1]) add(`street-end-wall-${i}-${s}`, x + (s * (gap - side)) / 2, z, side, 0.4, 2.6, "masonry", { maxHp: 200 });
  }

  // D: the brewery. A brewing hall with a gallery over the vats.
  yield "map";
  const S = citySites;
  buildHall(map, {
    ...S.brewery,
    flag: S.brewery.id,
    baseY: bank,
    w: 22,
    d: 16,
    h: 6.6,
    sign: { side: "south", text: "BRASSERIE" },
    walls: {
      north: [
        { at: -6, kind: "window" },
        { at: 0, kind: "window" },
        { at: 6, kind: "window" },
      ],
      south: [
        { at: -7, kind: "window" },
        { at: -2.5, kind: "door", width: 2.4 },
        { at: 3, kind: "window" },
        { at: 7.5, kind: "door" },
      ],
      west: [
        { at: 5, kind: "door" },
        { at: -4.6, kind: "window" },
      ],
      east: [
        { at: 0, kind: "door", width: 2.4 },
        { at: 5, kind: "window" },
      ],
    },
    columns: [
      [-4, -1.8],
      [3, -1.8],
      [-4, 4],
      [3, 4],
    ],
    gallery: { end: "north", depth: 5.2 },
    furniture: [
      { feature: "workbench", x: -1, z: 1.2, w: 2.6, d: 0.9, h: 1 },
      { feature: "stall", x: 6.8, z: -0.4, w: 1.1, d: 2.4, h: 1.3 },
      { feature: "workbench", x: 6, z: 4.4, w: 1.2, d: 1.8, h: 1 },
      { feature: "counter", x: 0, z: -5.4, w: 3, d: 0.8, h: 1.05 },
    ],
  });
  for (const [i, [x, z]] of [
    [-6.2, 3.4],
    [0.2, 5.4],
    [8.6, -4.6],
  ].entries())
    add(`vat-${i}`, S.brewery.x + x, S.brewery.z + z, 1.8, 0.9, 1.1, "wood", { farmProp: "barrels", landmark: "brewery" });
  add("brewery-chimney", 43, -64, 1.6, 1.6, 17, "masonry", {
    landmark: "brewery",
    architecture: { building: "brewery-chimney", part: "wall", level: 0, style: "hainaut-brick-dark" },
  });

  // E: the church, its tower over the main street.
  buildHall(map, {
    ...S.church,
    flag: S.church.id,
    baseY: bank,
    w: 14,
    d: 19,
    h: 7.6,
    pitch: 0.75,
    style: "mons-stone",
    walls: {
      north: [{ at: 0, kind: "door", width: 2.4 }],
      south: [
        { at: -3.6, kind: "door" },
        { at: 3.6, kind: "window" },
      ],
      west: [
        { at: -1, kind: "window" },
        { at: 3, kind: "window" },
        { at: 6.6, kind: "window" },
      ],
      east: [
        { at: -6, kind: "window" },
        { at: -2, kind: "window" },
        { at: 2, kind: "door" },
        { at: 6, kind: "window" },
      ],
    },
    columns: [
      [-3.4, 0.5],
      [3.4, 0.5],
      [-3.4, 5.2],
      [3.4, 5.2],
    ],
    gallery: { end: "north", depth: 4 },
    furniture: [
      { feature: "counter", x: 0, z: 7.4, w: 2.6, d: 0.9, h: 1.1 },
      { feature: "stall", x: -1, z: -1.6, w: 2.6, d: 0.55, h: 0.95 },
      { feature: "stall", x: 1.2, z: 1.2, w: 2.6, d: 0.55, h: 0.95 },
      { feature: "stall", x: -1, z: 4, w: 2.6, d: 0.55, h: 0.95 },
    ],
  });
  const stone = (building: string, extra = {}) => ({ building, part: "wall" as const, level: 0, style: "mons-stone", ...extra });
  const tower = { x: 19.8, z: 11 };
  add("church-tower", tower.x, tower.z, 5, 5, 15, "masonry", {
    landmark: "church",
    maxHp: 1600,
    architecture: stone("church-tower", { exterior: -1, wallRow: 0 }),
  });
  add("church-belfry", tower.x, tower.z, 5.3, 5.3, 3.6, "masonry", {
    landmark: "church",
    baseY: bank + 15,
    supports: ["village-church-tower"],
    architecture: stone("church-belfry", { level: 1, feature: "clock" }),
  });
  add("church-spire", tower.x, tower.z, 5.2, 5.2, 12, "wood", {
    landmark: "church",
    baseY: bank + 18.6,
    supports: ["village-church-belfry"],
    architecture: { building: "church-spire", part: "detail", level: 2, style: "mons-stone", feature: "spire" },
  });

  // F: the covered market, open on every side.
  const arcade = [-9, -3, 3, 9].map((at) => ({ at, kind: "door" as const, width: 2.4 }));
  buildHall(map, {
    ...S.market,
    flag: S.market.id,
    baseY: bank,
    w: 27,
    d: 17,
    h: 5.2,
    pitch: 0.32,
    sign: { side: "north", text: "HALLES" },
    walls: {
      north: arcade,
      south: arcade.slice(1, 3),
      west: [
        { at: -4, kind: "door", width: 2.4 },
        { at: 4, kind: "window" },
      ],
      east: [
        { at: -4, kind: "window" },
        { at: 4, kind: "door", width: 2.4 },
      ],
    },
    columns: [-6, 0, 6].flatMap((x) => [[x, -3] as [number, number], [x, 3.4] as [number, number]]),
    furniture: [-9.6, -3, 3, 9.6].flatMap((x, i) => [
      { feature: "stall" as const, x, z: -0.2 + (i % 2), w: 2.6, d: 1.1, h: 1.35 },
      { feature: "counter" as const, x: x + 1.2, z: i % 2 ? -5.4 : 6, w: 1.9, d: 0.8, h: 1.05 },
    ]),
  });

  // G: the town hall, two floors over the Grand-Place, the belfry behind it.
  yield "map";
  buildKitHouse(map, manor, {
    id: S.townHall.id,
    name: S.townHall.name,
    x: -93.5,
    z: 0,
    baseY: bank,
    flag: S.townHall.id,
    turns: 1,
    clock: true,
    entrance: { at: "C1", side: "north", sign: "HOTEL DE VILLE", porch: true },
  });
  map.buildings!.find((b) => b.id === S.townHall.id)!.held = true;
  add("belfry", -106.5, 0, 6, 6, 20, "masonry", {
    landmark: "town-hall",
    maxHp: 2000,
    architecture: stone("belfry", { exterior: 1, wallRow: 0 }),
  });
  add("belfry-clock", -106.5, 0, 6.4, 6.4, 4.4, "masonry", {
    landmark: "town-hall",
    baseY: bank + 20,
    supports: ["village-belfry"],
    architecture: stone("belfry-clock", { level: 1, feature: "clock" }),
  });
  add("belfry-bulbs", -106.5, 0, 6.6, 6.6, 11, "wood", {
    landmark: "town-hall",
    baseY: bank + 24.4,
    supports: ["village-belfry-clock"],
    architecture: { building: "belfry-bulbs", part: "detail", level: 2, style: "mons-stone", feature: "bulbs" },
  });

  // H: the station: a booking hall on the Grand-Place, a platform behind it
  // and a train that never left.
  buildHall(map, {
    ...S.station,
    flag: S.station.id,
    baseY: bank,
    w: 22,
    d: 13,
    h: 5.4,
    sign: { side: "south", text: "GARE DE MONS" },
    walls: {
      north: [
        { at: -6, kind: "door" },
        { at: 0, kind: "window" },
        { at: 6, kind: "door" },
      ],
      south: [
        { at: -7, kind: "window" },
        { at: -3, kind: "window" },
        { at: 1.4, kind: "door", width: 2.4 },
        { at: 6.5, kind: "window" },
      ],
      west: [{ at: 1.5, kind: "door" }],
      east: [{ at: -1.5, kind: "door" }],
    },
    columns: [
      [-5, 0],
      [5, 0],
    ],
    furniture: [
      { feature: "counter", x: 0, z: -3, w: 4.4, d: 0.8, h: 1.1 },
      { feature: "stall", x: -7.6, z: -0.8, w: 0.6, d: 2.4, h: 0.95 },
      { feature: "stall", x: 7.6, z: 1.6, w: 0.6, d: 2.4, h: 0.95 },
      { feature: "table", x: -2.6, z: 2.6, w: 1.7, d: 0.9, h: 0.85 },
    ],
  });
  add("platform", S.station.x, -64.6, 42, 4.2, 0.2, "concrete", { landmark: "station", walkable: true, maxHp: 900 });
  for (const i of [0, 1, 2, 3])
    add(`carriage-${i}`, -78.2 + i * 11.8, -69.4, 10.8, 2.7, 3.3, "wood", {
      landmark: "station",
      maxHp: 500,
      architecture: {
        building: `carriage-${i}`,
        part: "wall",
        level: 0,
        style: "stable",
        exterior: 1,
        facade: { stories: 1, bays: 5, door: i },
      },
    });
  add("railway-wall", S.station.x, -76.6, 44, 0.5, 3, "masonry", { maxHp: 500 });
  for (const [i, x] of [-79.2, -41.8].entries())
    buildShells(map, { id: `station-side-${i}`, x, z: -54, baseY: bank, count: 1, turns: 2, variant: i });

  // The goods yard by the railway bridge: a shed, two vans left on the siding
  // and the signal box.
  yield "map";
  buildHall(map, {
    id: "goods-shed",
    name: "Goods shed",
    x: 61,
    z: -68,
    baseY: bank,
    w: 13,
    d: 15,
    h: 5,
    style: "stable",
    walls: {
      north: [{ at: 0, kind: "window" }],
      south: [{ at: 1.5, kind: "door", width: 2.4 }],
      west: [
        { at: -3, kind: "window" },
        { at: 3.4, kind: "door" },
      ],
      east: [
        { at: -3.5, kind: "door", width: 2.4 },
        { at: 3, kind: "window" },
      ],
    },
    columns: [
      [0, -2.6],
      [0, 2.6],
    ],
    furniture: [
      { feature: "stall", x: -3.4, z: 0.4, w: 1.5, d: 2.4, h: 1.4 },
      { feature: "workbench", x: 3.2, z: 0.2, w: 1.5, d: 1.8, h: 1 },
    ],
  });
  buildShells(map, { id: "quay-0", x: 74, z: -69.6, baseY: bank, count: 2, turns: 1, variant: 2 });
  for (const [i, x] of [56.6, 66.8].entries())
    add(`goods-van-${i}`, x, -52, 7.4, 2.6, 3, "wood", {
      landmark: "railway-bridge",
      maxHp: 400,
      architecture: { building: `van-${i}`, part: "detail", level: 0, feature: "carriage" },
    });

  // Barricades the townsmen and the Fusiliers threw across the streets: each
  // closes a little over half, high enough to break the view down the street,
  // with a lower piece to fire over.
  yield "map";
  const middle = (x: number) => [49.5, 9.5, -33.5].reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
  const barricade = (id: string, x: number, z: number, across: "x" | "z", side: -1 | 1, tall = 4.6) => {
    const low = 1.7,
      // Past the middle of the street, so nobody looks down its centre line.
      lap = 1.4,
      size = (n: number): readonly [number, number] => (across === "z" ? [1, n] : [n, 1]),
      place = (t: number): readonly [number, number] => (across === "z" ? [x, z + t] : [x + t, z]),
      arch = (n: string) => ({ building: `barricade-${id}-${n}`, part: "detail" as const, level: 0, feature: "street-barricade" as const });
    add(`barricade-${id}`, ...place(side * (tall / 2 - lap)), ...size(tall), 2, "wood", { maxHp: 220, architecture: arch("a") });
    add(`barricade-${id}-low`, ...place(-side * (low / 2 + lap)), ...size(low), 0.95, "wood", { maxHp: 120, architecture: arch("b") });
  };
  [62, 42, 34, 18, 0, -14, -27].forEach((x, i) => barricade(`main-${i}`, x, i % 2 ? 1 : -1, "z", i % 2 ? 1 : -1, 5.6));
  for (const [r, z] of [-41.5, 41.5].entries())
    [66, 30, -12, -70, -108].forEach((x, i) => barricade(`cross-${r}-${i}`, x, z, "z", (i + r) % 2 ? 1 : -1, 4.2));
  for (const [c, x] of [49.5, 9.5, -33.5].entries())
    [-62, -24, 22, 60].forEach((z, i) => barricade(`long-${c}-${i}`, x, z, "x", (i + c) % 2 ? 1 : -1, 4.2));

  // Ways round the barricades and through the alleys, which the map's own four
  // metre grid of waypoints steps over.
  const way = (x: number, z: number) => map.navigationPoints!.push({ x, z });
  for (const b of map.boxes.filter((b) => b.id!.startsWith("village-barricade-") && !b.id!.endsWith("-low"))) {
    const alongX = b.w < b.d;
    for (const across of [-5.4, -3.6, 3.6, 5.4])
      for (const along of [-2.4, 0, 2.4]) {
        const line = alongX ? { x: b.x + along, z: Math.round(b.z / 41.5) * 41.5 + across } : { x: middle(b.x) + across, z: b.z + along };
        if (!blocked(line.x, line.z, 0.6, map)) way(line.x, line.z);
      }
  }
  // An alley runs in from the street past either end of each side house.
  for (const b of map.boxes.filter((b) => /^shell-.*-(east|west)-1-back$/.test(b.id!)))
    for (const t of [-4.8, 4.8]) for (const u of [-1.6, 0, 2, 4, 6, 8, 10.4]) way(b.x + (b.id!.includes("-east-") ? 1 : -1) * u, b.z + t);

  // The Grand-Place on market day: rows of stalls, two trams stopped where the
  // current failed, and a mounted count over it all. Nowhere on it can a man
  // see from one side to the other.
  add("monument", C.square, 0, 4.6, 5.4, 6.4, "masonry", {
    maxHp: 900,
    architecture: { building: "monument", part: "detail", level: 0, feature: "monument" },
  });
  for (const [i, [x, z, turned]] of [
    [-70.5, -17, 1],
    [-49, 17, 1],
    [-60, 31, 0],
  ].entries())
    add(`tram-${i}`, x, z, turned ? 2.2 : 9.4, turned ? 9.4 : 2.2, 3.3, "wood", {
      maxHp: 420,
      architecture: { building: `tram-${i}`, part: "detail", level: 0, feature: "tram" },
    });
  [-26, -17, -8, 9, 18, 27].forEach((z, row) => {
    for (let i = 0; i < 6; i++) {
      const x = -78 + i * 7.2 + (row % 2) * 3.2;
      // Room for the trams, the monument and a way through.
      if (Math.abs(x + 70.5) < 4 && z < -10) continue;
      if (Math.abs(x + 49) < 4 && z > 8 && z < 25) continue;
      if (Math.abs(x - C.square) < 5.5 && (Math.abs(z) < 7 || z > 26)) continue;
      add(`stall-${row}-${i}`, x, z, 3.4, 1.7, 2.35, "wood", {
        maxHp: 90,
        architecture: { building: `stall-${row}-${i}`, part: "detail", level: 0, feature: "market-stall" },
      });
    }
  });
  for (const [i, [x, z, turned]] of [
    [-76, 2.5, 0],
    [-45, -4, 1],
    [-52, -31, 0],
    [-74, 32, 1],
  ].entries())
    add(`cart-${i}`, x, z, turned ? 1.5 : 2.8, turned ? 2.8 : 1.5, 1.1, "wood", { farmProp: "cart", maxHp: 140 });

  // Setts from wall to wall, and the yards behind the houses.
  const yards: NonNullable<MapDefinition["yards"]> = [{ x: -21.5, z: 0, w: 213, d: 158, surface: "paving" }];
  const yard = (x: number, z: number, count: number, n: number) =>
    yards.push({ x, z, w: count * 7 - 9, d: 12, surface: n % 3 === 1 ? "garden" : "gravel" });
  for (const [n, [x, z, count]] of [
    [C.quay, r1, 3],
    [C.quay, r2, 3],
    [C.quay, r3, 3],
    [C.middle, r1, 4],
    [C.middle, r3, 4],
    [C.market, r0, 4],
    [C.market, r1, 4],
    [C.market, r2, 4],
    [C.square, r3, 6],
    [C.west, r0, 2],
    [C.west, r1, 2],
    [C.west, r2, 2],
    [C.west, r3, 2],
  ].entries())
    yard(x, z, count, n);
  yards.push(
    { x: C.square, z: -70, w: 44, d: 9, surface: "gravel" },
    { x: 61, z: -52, w: 30, d: 8, surface: "gravel" },
    { x: 114, z: 0, w: 28, d: 156, surface: "gravel" },
  );
  map.yards = yards;
}
