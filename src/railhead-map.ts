import type { Box, MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { buildTrenchBanks } from "./trench-banks";
import type { MomentPlan } from "./moment-plan";
import type { RollingTrack } from "./rolling-stock";
import { lazyMap, onceWork } from "./lazy-map";
import { buildTrenchElevation, buildTrenchRelief } from "./terrain-relief";

// Railhead: a tiny, walled goods yard behind the lines, Bapaume, March 1918.
// Six a side in a 44 m square, so nobody is ever more than a few seconds from
// a fight: a small arena of hard cover, constant contact and three-second
// redeploys. Our own layout, not any other game's map.
//
// Two railway sidings cross the yard north to south, each carrying a rake: a
// shunting engine, a waist-high open wagon you can shoot over or climb onto, a
// tall covered van, and a flat wagon with a crated load. The gaps between
// wagons are the doors between three bands of ground: each side's home end
// (spawn, ration store, home flag) and the shell dump in the middle. The yard
// is at work: every so often the engine whistles and shoves its rake along the
// siding, so the doors move, and anyone on the rails had better be gone. The
// centre flag rides an ammunition trolley up and down the middle of the yard,
// and a footbridge crosses over it all (src/rolling-stock.ts).
//
// The yard is point-symmetric about its centre (turned half round, not
// mirrored), so each side has the same cover in the same order on its way to
// the same flag. Wagons, huts and the yard walls are solid; crates, barrels,
// timber and sandbags break under fire and grenades.
export const railheadRules = {
  // The fought square, wall face to wall face.
  yard: 44,
  // Ground level: the flat yard sits at bank height so craters can dig down.
  ground: 2.4,
  // The two sidings run along z at these x.
  sidings: [-7, 7] as const,
  wallHeight: 4.2,
  // The footbridge over the tracks, along x at z = 0: half the deck's length,
  // the underside and thickness of its deck, and the flight at each end.
  bridge: { reach: 10.3, width: 1.4, clear: 3.55, thick: 0.2, steps: 16, tread: 0.32 },
  // The middle track's trolley: its low deck and the shells stacked at both ends.
  trolley: { w: 2.3, d: 4.8, h: 0.2, stack: { w: 1.9, d: 0.9, h: 1.05, z: 1.85 } },
};
const width = 48,
  depth = 48,
  ground = railheadRules.ground,
  half = railheadRules.yard / 2;

// Spawns stand behind each side's ration store, at its home end.
const spawn = { blue: { x: -18.6, z: -5 }, red: { x: 18.6, z: 5 } };
// After the first muster a side comes back at whichever of these is furthest
// from the enemy: its spawn, or either corner of its home end. With one fixed
// spawn, half of all deaths in the yard were soldiers shot beside it.
const westSpots = [spawn.blue, { x: -20, z: -17 }, { x: -20, z: 19 }];
const respawnSpots = { blue: westSpots, red: westSpots.map(({ x, z }) => ({ x: -x, z: -z })) };
// Five flags, one in every corner the yard has: each side's home flag, the
// shell dump, and a gate at either end of the middle band. They run from the
// east end to the west: bots settle equal choices by this order, and listed
// from the west Germany won three matches in four (2026-12-23).
const sectors: MapDefinition["sectors"] = [
  { id: "A", name: "Goods platform", x: 15, z: -12, home: "red" },
  { id: "B", name: "South gate", x: 0, z: 17 },
  { id: "C", name: "Shell trolley", x: 0, z: 0 },
  { id: "D", name: "North gate", x: 0, z: -17 },
  { id: "E", name: "Coal stage", x: -15, z: 12, home: "blue" },
];

// The ration store stands right in front of the spawn. Each side looks past it
// down its own end to its home flag, the nearest one, with a clear run to it.
const firstLook = { blue: { x: -15, z: 12 }, red: { x: 15, z: -12 } };

type Piece = {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: Box["kind"];
  farmProp?: Box["farmProp"];
  baseY?: number;
  maxHp?: number;
};
// The west siding's rake, north to south: [kind, centre z, length, height].
// The east siding carries the same rake turned half round. The engine's
// chimney end stands lower than its cab.
export const railheadWagons = [
  { type: "engine", z: -15.5, length: 6.5, height: 3.3 },
  { type: "open", z: -6.5, length: 5.5, height: 1.45 },
  { type: "van", z: 3, length: 6.5, height: 3.3 },
  { type: "flat", z: 12.5, length: 5, height: 1.1 },
] as const;
export const engineBoiler = { length: 4.1, height: 2.5 };
export const wagonWidth = 2.5;
// The blue (west) half; the red half is the same pieces turned about the centre.
const westHalf: Piece[] = [
  // The ration store screens the spawn from the far siding's gaps.
  { id: "store", x: -13.5, z: -5, w: 3.2, d: 6.5, h: 3.2, kind: "container" },
  ...railheadWagons.map((wagon, i): Piece => {
    // The engine's cab; its boiler and tanks are a piece of their own.
    const boiler = wagon.type === "engine" ? engineBoiler.length : 0;
    return {
      id: `wagon-${i}`,
      x: railheadRules.sidings[0],
      z: wagon.z + boiler / 2,
      w: wagonWidth,
      d: wagon.length - boiler,
      h: wagon.height,
      kind: "container",
    };
  }),
  {
    id: "engine-boiler",
    x: -7,
    z: railheadWagons[0].z - (railheadWagons[0].length - engineBoiler.length) / 2,
    w: wagonWidth,
    d: engineBoiler.length,
    h: engineBoiler.height,
    kind: "container",
  },
  // The flat wagon's load: two crates chained to the deck, which no shell shifts.
  { id: "deck-crate-0", x: -7, z: 11.4, w: 1.5, d: 1.5, h: 1.2, kind: "container", baseY: ground + 1.1 },
  { id: "deck-crate-1", x: -7, z: 13.7, w: 1.4, d: 1.3, h: 0.95, kind: "container", baseY: ground + 1.1 },
  // The shell dump either side of the trolley's track: a pinwheel of shell-box stacks.
  { id: "dump-0", x: -3.2, z: 2.2, w: 1.2, d: 2.4, h: 1.3, kind: "wood", farmProp: "crate", maxHp: 120 },
  { id: "dump-1", x: 3.2, z: 3.6, w: 2.4, d: 1.2, h: 1.0, kind: "wood", farmProp: "crate", maxHp: 120 },
  // Sandbagged bays at the dump's ends, and a water crane by each siding end.
  { id: "dump-bags", x: 3.3, z: 9, w: 2.8, d: 0.8, h: 1.1, kind: "sandbag" },
  { id: "dump-barrels", x: -3, z: 12.5, w: 1.4, d: 1.4, h: 1.1, kind: "wood", farmProp: "barrels" },
  { id: "water-crane", x: 0, z: 16, w: 0.7, d: 0.7, h: 4.2, kind: "container" },
  // The coal stage (E): a sandbag bay, coal-bin crates and a barrel stand.
  { id: "coal-bags", x: -11.6, z: 12, w: 0.8, d: 3.2, h: 1.15, kind: "sandbag" },
  // Set to the inner corner: across the way from the spawn it stopped a newcomer 5 m short of his first flag.
  { id: "coal-bags-south", x: -13.2, z: 7.8, w: 3.2, d: 0.8, h: 1.1, kind: "sandbag" },
  { id: "coal-bin", x: -18.6, z: 15.4, w: 2, d: 2, h: 2.1, kind: "wood", farmProp: "crate", maxHp: 160 },
  { id: "coal-barrels", x: -19.6, z: 9.4, w: 1.4, d: 1.4, h: 1.1, kind: "wood", farmProp: "barrels" },
  { id: "coal-crate", x: -13.8, z: 18.6, w: 1.4, d: 1.2, h: 1.2, kind: "wood", farmProp: "crate" },
  // The home end's south corner: a timber stack, stores crates and a cart.
  { id: "timber", x: -16.2, z: -15.6, w: 3.6, d: 1.2, h: 1.2, kind: "wood", farmProp: "timber" },
  { id: "south-crate", x: -11.4, z: -19.4, w: 1.6, d: 1.6, h: 1.4, kind: "wood", farmProp: "crate" },
  { id: "cart", x: -12.4, z: -11.8, w: 1.3, d: 2.4, h: 0.95, kind: "wood", farmProp: "cart" },
  { id: "spawn-crate", x: -19.6, z: 2.6, w: 1.6, d: 1.2, h: 1.2, kind: "wood", farmProp: "crate" },
];
const turned = (p: Piece): Piece => ({ ...p, id: p.id + "-east", x: -p.x, z: -p.z });
const pieces = [...westHalf.map((p) => ({ ...p, id: p.id + "-west" })), ...westHalf.map(turned)];

// The yard at work. Each rake shuttles six metres between two stands, one a
// little over half a minute after the other; the trolley goes from the middle
// to one end of the dump, back, and on to the other.
const rake = (side: "west" | "east") =>
  [...railheadWagons.map((_, i) => `wagon-${i}`), "engine-boiler", "deck-crate-0", "deck-crate-1"].map((id) => `railhead-${id}-${side}`);
const shunt = { every: 75, move: 4, crushes: true };
const rollingStock: RollingTrack[] = [
  { id: "west", name: "West siding", boxes: rake("west"), stops: [0, 6], first: 45, ...shunt },
  { id: "east", name: "East siding", boxes: rake("east"), stops: [0, -6], first: 45 + shunt.every / 2, ...shunt },
  {
    id: "trolley",
    name: "Shell trolley",
    boxes: ["deck", "stack-north", "stack-south"].map((id) => `railhead-trolley-${id}`),
    stops: [0, 8, 0, -8],
    first: 30,
    every: 40,
    move: 7,
    flag: "C",
  },
];
function trolleyBoxes(): Box[] {
  const { w, d, h, stack } = railheadRules.trolley;
  return [
    { id: "railhead-trolley-deck", x: 0, z: 0, w, d, h, kind: "container", baseY: ground, walkable: true },
    ...(["north", "south"] as const).map(
      (end, i): Box => ({
        id: `railhead-trolley-stack-${end}`,
        x: 0,
        z: (i ? 1 : -1) * stack.z,
        w: stack.w,
        d: stack.d,
        h: stack.h,
        kind: "container",
        baseY: ground + h,
      }),
    ),
  ];
}
/** The footbridge: its deck on trestles, boarded sides over the sidings, and a flight of steps at each end. */
function bridgeBoxes(): Box[] {
  const { reach, width: w, clear, thick, steps, tread } = railheadRules.bridge,
    top = clear + thick;
  const part = (id: string, x: number, z: number, bw: number, d: number, h: number, up = 0, walkable = false): Box => ({
    id: `railhead-bridge-${id}`,
    x,
    z,
    w: bw,
    d,
    h,
    kind: "container",
    baseY: ground + up,
    ...(walkable ? { walkable } : {}),
  });
  const boxes = [part("deck", 0, 0, reach * 2, w, thick, clear, true)];
  for (const s of [-1, 1]) {
    const side = s < 0 ? "west" : "east";
    for (let i = 0; i < steps; i++)
      boxes.push(part(`step-${i}-${side}`, s * (reach + (steps - i - 0.5) * tread), 0, tread, w, (top * (i + 1)) / (steps + 1), 0, true));
    for (const e of [-1, 1]) {
      const end = e * s < 0 ? "left" : "right";
      for (const x of [5, 9.6]) boxes.push(part(`post-${x}-${end}-${side}`, s * x, e * (w / 2 - 0.12), 0.22, 0.22, clear));
      boxes.push(part(`screen-${end}-${side}`, s * 7, e * (w / 2 - 0.04), 2.8, 0.08, 0.95, top));
    }
  }
  return boxes;
}

// The great moment (src/moments.ts; Cody, 2027-01-01): the two tall vans carry
// powder. Each side lights the fuse on its own rake's van, and the one sets off
// the other across the shells on the trolley between, so that neither side is
// left the better yard. Where they stood the sidings lie open until the end.
const powderVan = railheadWagons.findIndex((w) => w.type === "van"),
  van = { x: railheadRules.sidings[0], z: railheadWagons[powderVan].z },
  // Out of a passing wagon's way, on the trolley's side of it.
  fuse = { x: van.x + wagonWidth / 2 + 0.9, z: van.z };
/** The powder van's box in a rake. */
export const powderVanBox = (turned: boolean) => `railhead-wagon-${powderVan}-${turned ? "east" : "west"}`;
const powder: MomentPlan = {
  id: "railhead-powder",
  by: "either",
  charge: fuse,
  redCharge: { x: -fuse.x, z: -fuse.z },
  rides: { blue: "west", red: "east" },
  // Half of all battles here are over in under five minutes, so it comes early.
  opens: 60,
  prompt: { alone: 30, player: 45 },
  light: 4,
  cut: 3,
  fuse: 15,
  pieces: `railhead-wagon-${powderVan}-`,
  drop: 0.1,
  fall: { kind: "burst" },
  leaves: [],
  danger: { a: van, b: { x: -van.x, z: -van.z }, r: 4.5, when: "bang" },
  middle: { x: 0, y: ground + 1, z: 0 },
  words: {
    name: "THE POWDER VANS",
    light: "BLOW UP THE POWDER VANS",
    under: "TOO NEAR THE POWDER",
    done: "THE POWDER VANS ARE GONE · THE SIDINGS ARE OPEN",
    weapon: "Powder van",
  },
};

// Capture the flag: three pickups along each home end and one drop point
// beside each spawn, so every carry crosses the whole yard.
const ctfLayout: MapDefinition["ctfLayout"] = {
  // From the east, as the flags are.
  pickups: [
    { id: "A", team: "red", name: "Timber stack", x: 18.5, z: 19 },
    { id: "B", team: "red", name: "Ration store", x: 11, z: -3.2 },
    { id: "C", team: "red", name: "Goods platform", x: 19.5, z: -18.5 },
    { id: "D", team: "blue", name: "Timber stack", x: -18.5, z: -19 },
    { id: "E", team: "blue", name: "Ration store", x: -11, z: 3.2 },
    { id: "F", team: "blue", name: "Coal stage", x: -19.5, z: 18.5 },
  ],
  drops: { blue: { name: "Yard office", x: -19, z: 6 }, red: { name: "Yard office", x: 19, z: -6 } },
};

const railhead = onceWork(function* () {
  const heights = new Float32Array(width * depth).fill(ground);
  const boxes: Box[] = pieces.map(({ id, baseY, ...p }) => ({ id: "railhead-" + id, ...p, baseY: baseY ?? ground }));
  boxes.push(...trolleyBoxes(), ...bridgeBoxes());
  // The yard walls: a brick goods shed along the north, timber fences
  // elsewhere. Solid and too tall to climb.
  const wall = railheadRules.wallHeight,
    t = 1;
  boxes.push(
    { id: "railhead-wall-north", x: 0, z: -(half + t / 2), w: railheadRules.yard + 2 * t, d: t, h: wall, kind: "building", baseY: ground },
    { id: "railhead-wall-south", x: 0, z: half + t / 2, w: railheadRules.yard + 2 * t, d: t, h: wall, kind: "building", baseY: ground },
    { id: "railhead-wall-west", x: -(half + t / 2), z: 0, w: t, d: railheadRules.yard, h: wall, kind: "building", baseY: ground },
    { id: "railhead-wall-east", x: half + t / 2, z: 0, w: t, d: railheadRules.yard, h: wall, kind: "building", baseY: ground },
  );
  const map: MapDefinition = {
    id: "railhead",
    name: "Railhead",
    width,
    depth,
    navSpacing: 1.5,
    defaultTeamSize: 6,
    maxTeamSize: 16,
    // Bot battles here lose about five soldiers per man in two minutes (the
    // open fronts one to three), so the final phase's pool is four a man.
    reinforcementsPerSoldier: 4,
    scoring: "domination",
    // A walled yard behind the lines: no fire missions, gas, mortars or flame
    // in a fight this close; grenades and rifles do the work.
    artillery: false,
    gas: false,
    flamethrower: false,
    playArea: { width: railheadRules.yard, depth: railheadRules.yard },
    spawn,
    respawnSpots,
    firstLook,
    sectors,
    ctfLayout,
    // Fine waypoints through every wagon gap and round each stack.
    navigationPoints: [],
    // No houses, but a yard on two levels: the footbridge has ground under it.
    buildings: [],
    rollingStock,
    moment: powder,
    boxes,
    terrain: {
      columns: width,
      rows: depth,
      cellSize: 1,
      heights,
      bankHeight: ground,
      rectangles: [],
      ramps: [],
      trenchLines: [],
      communicationRoutes: [],
      lining: [],
      craters: [],
      shellScars: [],
    },
  };
  // Ground a wagon stands on now is a way through once it has moved.
  const rolls = new Set(rollingStock.flatMap((t) => t.boxes)),
    fixed = boxes.filter((b) => !rolls.has(b.id!));
  for (let x = -half + 1; x <= half - 1; x += 1)
    for (let z = -half + 1; z <= half - 1; z += 1) {
      const clear = fixed.every(
        (b) => (b.baseY ?? 0) > ground + 0.5 || Math.abs(x - b.x) > b.w / 2 + 0.55 || Math.abs(z - b.z) > b.d / 2 + 0.55,
      );
      if (clear) map.navigationPoints!.push({ x, z });
    }
  const { reach, clear, thick, steps, tread } = railheadRules.bridge,
    deck = ground + clear + thick;
  for (let x = -Math.floor(reach); x <= reach; x += 1) map.navigationPoints!.push({ x, z: 0, y: deck });
  for (const s of [-1, 1])
    for (let i = 0; i < steps; i += 1)
      map.navigationPoints!.push({
        x: s * (reach + (steps - i - 0.5) * tread),
        z: 0,
        y: ground + ((clear + thick) * (i + 1)) / (steps + 1),
      });
  yield "map";
  const terrain = map.terrain!;
  terrain.banks = buildTrenchBanks(map);
  yield "map";
  terrain.elevation = buildTrenchElevation({ ...map, boxes: [] });
  yield "map";
  terrain.relief = buildTrenchRelief(map, []);
  return map;
});
export const railheadMap: MapDefinition = lazyMap({ id: "railhead", name: "Railhead" }, railhead);

/** The yard's dressing reads these: wagons and where each stands. */
export function railheadWagonPlacements(): (Vec & {
  type: "engine" | "van" | "open" | "flat";
  length: number;
  height: number;
  turned: boolean;
})[] {
  return railheadRules.sidings.flatMap((x, side) =>
    railheadWagons.map((w) => ({
      type: w.type,
      length: w.length,
      height: w.height,
      x,
      z: side ? -w.z : w.z,
      turned: side === 1,
    })),
  );
}
