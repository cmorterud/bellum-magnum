import type { Box, MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, onceWork } from "./lazy-map";
import { buildTrenchElevation, buildTrenchRelief } from "./terrain-relief";

// Railhead: a tiny, walled goods yard behind the lines, Bapaume, March 1918.
// Six a side in a 44 m square, so nobody is ever more than a few seconds from
// a fight: a small arena of hard cover, constant contact and three-second
// redeploys. Our own layout, not any other game's map.
//
// Two railway sidings cross the yard north to south, each carrying a broken
// rake of wagons: tall covered vans, a waist-high open wagon you can shoot
// over or climb onto, and a flat wagon with a crated load. The gaps between
// wagons are the doors between three bands of ground: each side's home end
// (spawn, ration store, home flag) and the shell dump in the middle, where
// the centre flag stands among stacks of shell boxes.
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
// shell dump, and a gate at either end of the middle band.
const sectors: MapDefinition["sectors"] = [
  { id: "A", name: "Coal stage", x: -15, z: 12, home: "blue" },
  { id: "B", name: "North gate", x: 0, z: -17 },
  { id: "C", name: "Shell dump", x: 0, z: 0 },
  { id: "D", name: "South gate", x: 0, z: 17 },
  { id: "E", name: "Goods platform", x: 15, z: -12, home: "red" },
];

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
// Wagons on the west siding, south to north: [kind, centre z, length, height].
// The east siding carries the same rake turned half round.
export const railheadWagons = [
  { type: "van", z: -15.5, length: 6.5, height: 3.3 },
  { type: "open", z: -6.5, length: 5.5, height: 1.45 },
  { type: "van", z: 3, length: 6.5, height: 3.3 },
  { type: "flat", z: 12.5, length: 5, height: 1.1 },
] as const;
export const wagonWidth = 2.5;
// The blue (west) half; the red half is the same pieces turned about the centre.
const westHalf: Piece[] = [
  // The ration store screens the spawn from the far siding's gaps.
  { id: "store", x: -13.5, z: -5, w: 3.2, d: 6.5, h: 3.2, kind: "container" },
  ...railheadWagons.map(
    (wagon, i): Piece => ({
      id: `wagon-${i}`,
      x: railheadRules.sidings[0],
      z: wagon.z,
      w: wagonWidth,
      d: wagon.length,
      h: wagon.height,
      kind: "container",
    }),
  ),
  // The flat wagon's load: two crates lashed on the deck.
  { id: "deck-crate-0", x: -7, z: 11.4, w: 1.5, d: 1.5, h: 1.2, kind: "wood", farmProp: "crate", baseY: ground + 1.1 },
  { id: "deck-crate-1", x: -7, z: 13.7, w: 1.4, d: 1.3, h: 0.95, kind: "wood", farmProp: "crate", baseY: ground + 1.1 },
  // The shell dump round the centre flag: a pinwheel of shell-box stacks.
  { id: "dump-0", x: -3.2, z: 2.2, w: 1.2, d: 2.4, h: 1.3, kind: "wood", farmProp: "crate", maxHp: 120 },
  { id: "dump-1", x: 1.8, z: 3.6, w: 2.4, d: 1.2, h: 1.0, kind: "wood", farmProp: "crate", maxHp: 120 },
  // Sandbagged bays at the dump's ends, and a water crane by each siding end.
  { id: "dump-bags", x: 2.5, z: 9, w: 3.4, d: 0.8, h: 1.1, kind: "sandbag" },
  { id: "dump-barrels", x: -3, z: 12.5, w: 1.4, d: 1.4, h: 1.1, kind: "wood", farmProp: "barrels" },
  { id: "water-crane", x: 0, z: 16, w: 0.7, d: 0.7, h: 4.2, kind: "container" },
  // The coal stage (A): a sandbag bay, coal-bin crates and a barrel stand.
  { id: "coal-bags", x: -11.6, z: 12, w: 0.8, d: 3.2, h: 1.15, kind: "sandbag" },
  { id: "coal-bags-south", x: -15.5, z: 7.8, w: 3.2, d: 0.8, h: 1.1, kind: "sandbag" },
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

// Capture the flag: three pickups along each home end and one drop point
// beside each spawn, so every carry crosses the whole yard.
const ctfLayout: MapDefinition["ctfLayout"] = {
  pickups: [
    { id: "A", team: "blue", name: "Coal stage", x: -19.5, z: 18.5 },
    { id: "B", team: "blue", name: "Ration store", x: -11, z: -1 },
    { id: "C", team: "blue", name: "Timber stack", x: -18.5, z: -19 },
    { id: "D", team: "red", name: "Goods platform", x: 19.5, z: -18.5 },
    { id: "E", team: "red", name: "Ration store", x: 11, z: 1 },
    { id: "F", team: "red", name: "Timber stack", x: 18.5, z: 19 },
  ],
  drops: { blue: { name: "Yard office", x: -19, z: 6 }, red: { name: "Yard office", x: 19, z: -6 } },
};

const railhead = onceWork(function* () {
  const heights = new Float32Array(width * depth).fill(ground);
  const boxes: Box[] = pieces.map(({ id, baseY, ...p }) => ({ id: "railhead-" + id, ...p, baseY: baseY ?? ground }));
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
    sectors,
    ctfLayout,
    // Fine waypoints through every wagon gap and round each stack.
    navigationPoints: [],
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
  for (let x = -half + 1; x <= half - 1; x += 1)
    for (let z = -half + 1; z <= half - 1; z += 1) {
      const clear = boxes.every(
        (b) => (b.baseY ?? 0) > ground + 0.5 || Math.abs(x - b.x) > b.w / 2 + 0.55 || Math.abs(z - b.z) > b.d / 2 + 0.55,
      );
      if (clear) map.navigationPoints!.push({ x, z });
    }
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
export function railheadWagonPlacements(): (Vec & { type: "van" | "open" | "flat"; length: number; height: number; turned: boolean })[] {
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
