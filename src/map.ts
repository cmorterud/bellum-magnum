import type { MapId } from "./maps/cards";
import type { ScenePlan } from "./phase-scenes";
import type { FarmFront } from "./farm-front";
import type { Woodland } from "./verdun-forest";
import type { Landmark } from "./landmarks";
import type { DestructionState } from "./destruction";
import type { FortLayout } from "./fort-vaux-map";
import type { ZeppelinLayout } from "./zeppelin-map";
import type { MapNest, MapPickup } from "./map-armoury";
import type { MapMotorcycle } from "./sidecar";
import type { Flood } from "./standing-water";
import { dist, type V3, type Vec } from "./engine/vec";
import { dressed } from "./map-traits";
export const terrainResolution = 0.25;
export const terrainPatchSize = 8;
export type Box = Vec & {
  id?: string;
  w: number;
  d: number;
  h: number;
  kind:
    | "building"
    | "container"
    | "barrier"
    | "sandbag"
    | "wire"
    | "bunker"
    | "wood"
    | "tree"
    | "brush"
    | "log"
    | "stump"
    | "masonry"
    | "concrete"
    | "gun"
    | "rubble";
  landmark?: string;
  supports?: string[];
  // Poured on a foundation of its own (a closed pillbox, src/pillbox.ts): it
  // never beds down as the ground round it is dug.
  founded?: boolean;
  // Kit floors and roofs can rest on a neighbouring bay along their joists,
  // but only when that neighbour is carried directly by a wall.
  spanSupports?: string[];
  // Overrides the per-kind hit points; kit pieces set these by structural role.
  maxHp?: number;
  // Starting hit points when below maxHp: a ruin's walls begin the match cracked.
  startHp?: number;
  baseY?: number;
  farmProp?:
    | "crate"
    | "cart"
    | "fence"
    | "relayMast"
    | "radio"
    | "bench"
    | "planter"
    | "fountain"
    | "timber"
    | "worktable"
    | "trough"
    | "barrels";
  footingY?: number;
  // A house's rubble heap (src/kit-ruin.ts): the palette of the house it fell
  // from, so the heap is drawn as its brick, plaster and tile. Looks only.
  rubbleStyle?: string;
  architecture?: {
    building: string;
    part: "wall" | "floor" | "roof" | "stair" | "ceiling" | "detail";
    level: number;
    bearing?: boolean;
    tint?: string;
    roofPitch?: number;
    opening?: "window" | "door";
    corner?: -1 | 1;
    sign?: string;
    signBothSides?: boolean;
    exterior?: -1 | 1;
    wallRow?: number;
    gableSlope?: number;
    ridge?: number;
    eave?: -1 | 1;
    feature?:
      | "bookcase"
      | "desk"
      | "table"
      | "chair"
      | "bed"
      | "oven"
      | "hearth"
      | "counter"
      | "stall"
      | "cupboard"
      | "workbench"
      | "bell"
      | "clock"
      | "barricade"
      | "street-barricade"
      | "tricolour"
      // A town's (src/city-dressing.ts).
      | "spire"
      | "bulbs"
      | "tram"
      | "carriage"
      | "market-stall"
      | "monument";
    // A steep slate mansard slope standing in for the top story's facade.
    mansard?: boolean;
    // Palette name when it differs from the building id (kit buildings).
    style?: string;
    // Width of a half-bay window or door, for its sill, head and surround.
    openingWidth?: number;
    // A solid terrace front drawn with its windows and door (src/village-terraces.ts):
    // `bays` windows on each of `stories`, the door in bay `door` downstairs.
    facade?: { stories: number; bays: number; door?: number; back?: boolean; arched?: boolean };
    // A piece of a house left as a ruin (src/kit-ruin.ts): drawn lived-in and
    // wrecked (wallpaper, clutter, plaster on the furniture). Looks only.
    ruin?: boolean;
    // A ruined wall whose courses above are gone: drawn with a jagged top.
    brokenTop?: boolean;
    // Round, ragged blast holes through this wall (src/wall-holes.ts), centred
    // u along the wall from its middle and v up from its base; r its radius, s
    // the seed of its ragged edge. Drawn only: collision stays the box.
    holes?: { u: number; v: number; r: number; s: number }[];
    // What a blast left of a broken wall panel (src/wall-holes.ts).
    fragment?: boolean;
  };
  walkable?: boolean;
  // A loaded exterior model drawn in place of the plain box, which remains
  // the collision shape. Position defaults to the box center.
  model?: { name: "church"; yaw?: number; x?: number; z?: number };
  treeStyle?: "bare" | "snapped" | "sparse" | "pine";
};
export const sectors = [
  { id: "A", x: -28, z: -16 },
  { id: "B", x: 0, z: 8 },
  { id: "C", x: 28, z: 16 },
];
export const spawn = { blue: { x: -42, z: 40 }, red: { x: 42, z: -40 } };
export const boxes: Box[] = [
  { x: -23, z: 21, w: 16, d: 10, h: 9, kind: "building" },
  { x: 23, z: -21, w: 16, d: 10, h: 11, kind: "building" },
  { x: -25, z: -37, w: 19, d: 10, h: 12, kind: "building" },
  { x: 25, z: 37, w: 19, d: 10, h: 8, kind: "building" },
  { x: 0, z: -23, w: 11, d: 12, h: 8, kind: "building" },
  { x: -43, z: 0, w: 9, d: 17, h: 10, kind: "building" },
  { x: 43, z: 0, w: 9, d: 17, h: 10, kind: "building" },
  { x: 0, z: 36, w: 10, d: 8, h: 7, kind: "building" },
  { x: -14, z: -7, w: 3, d: 10, h: 3, kind: "container" },
  { x: 15, z: 16, w: 3, d: 10, h: 3, kind: "container" },
  { x: -30, z: 2, w: 9, d: 2, h: 1.4, kind: "barrier" },
  { x: 30, z: -2, w: 9, d: 2, h: 1.4, kind: "barrier" },
  { x: -7, z: 15, w: 5, d: 2, h: 1.4, kind: "barrier" },
  { x: 7, z: 0, w: 5, d: 2, h: 1.4, kind: "barrier" },
  { x: -38, z: -23, w: 4, d: 3, h: 2, kind: "container" },
  { x: 38, z: 23, w: 4, d: 3, h: 2, kind: "container" },
];
export type Ramp = Vec & {
  w: number;
  d: number;
  low: number;
  high: number;
  direction: 1 | -1;
  // Slopes along x unless "z" (rising toward +z for direction 1).
  axis?: "z";
};
export type TerrainRect = Vec & { w: number; d: number; h: number };
export interface TerrainElevation {
  originX: number;
  originZ: number;
  spacing: number;
  columns: number;
  rows: number;
  values: Float32Array;
}
export interface TrenchBanks extends TerrainElevation {
  cellColumns: number;
  cells: Uint8Array;
}
export interface TerrainRelief {
  grid?: {
    originX: number;
    originZ: number;
    columns: number;
    rows: number;
    values: Float32Array;
    /** 1 where `cuts` holds a sample at all (even a zero one); runtime grids only. */
    present?: Uint8Array;
    /**
     * Once a bank slumps, blocks of `raisedBlock` samples: 1 where the ground
     * may stand above the authored ground (a negative cut, the earth that
     * fell into a trench). Unset while none does; runtime grids only.
     */
    raised?: Uint8Array;
  };
  cuts: Record<string, number>;
  patches: Record<string, true>;
}
export type Depression = Vec & {
  radiusX: number;
  radiusZ: number;
  depth: number;
  rotation?: number;
  irregularity?: number;
  phase?: number;
};
export interface TrenchLine {
  team: "blue" | "red";
  role: "front" | "rear";
  sections: (Vec & { length: number; stepZ?: number })[];
  // The floor's centre, as an offset from each section's x toward the enemy,
  // and its half width. By default front lines are Ypres's firing-step
  // lines (1 m toward the enemy, 2 m half width) and rear lines are centred, 1 m.
  floor?: { offset: number; half: number };
}
export interface CommunicationRoute {
  team: "blue" | "red";
  entrance: Vec;
  points: Vec[];
}
// Structural bookkeeping for a building assembled from the house kit.
export interface KitRuntime {
  plan: string;
  parts: string[];
  wings: { id: string; bearing: string[]; parts: string[] }[];
  // routes[level]: alternative stairs up to that level from the one below,
  // each listing the pieces it needs; the level is reachable while one is whole.
  routes: string[][][];
  // floors[level]: the floor bays of each upper level (index 0 is empty).
  floors: string[][];
  // Corner piers, chimneys and walls another building rests on; wing failure leaves them standing.
  survivors: string[];
  // Both sides of every door, in pairs, at that door's floor height.
  doorways: Vec[];
  // Just outside each ground-floor exterior door, for paths to the street.
  entrances: Vec[];
  // A firing post a pace inside each facade window, with the yaw that looks
  // out through it. Upper-floor posts carry their floor height.
  windows: (Vec & { yaw: number; level: number })[];
  // Fallen upper levels per 4 m rubble cell, which sets the rubble height there.
  fallen: Record<string, number[]>;
}
/** Where a side comes back in a phase: along its whole front, or only `half` metres either side of here. */
export type PhaseSpawn = Vec & { half?: number };

export interface OffensivePlan {
  attacker: "blue" | "red";
  // Soldiers a side in the attack, where it differs from defaultTeamSize: only
  // two or three flags are open at once, so the same men stand closer together.
  teamSize?: number;
  // Each phase's flags, opened together. A spawn listed on a phase is where
  // that side deploys while the phase is open; otherwise the last one listed
  // before it, or the map's spawn.
  // A phase falls only once the attacker holds every one of its flags.
  // `counterattack`: the defender's one rush at the attack as it first reaches
  // the phase's flags (src/counterattack.ts), and how long its men keep coming.
  phases: { flags: string[]; spawn?: Partial<Record<"blue" | "red", PhaseSpawn>>; counterattack?: { seconds: number } }[];
  // The attack's men gather on a line and go over together on the whistle
  // rather than one by one as they come back (src/ai/wave.ts).
  waves?: true;
  // The defence takes a line at each flag it holds, and stands to at the
  // attack's whistle (src/ai/stand.ts).
  // A number is the most men in a line, where a full one is too strong.
  stand?: true | number;
  // Lanes that advance apart (src/offensive-lanes.ts): each a file of flags,
  // the first to fall first. The phases then only say how deep each flag lies,
  // for the spawns and the opening barrage.
  lanes?: { name: string; flags: string[] }[];
  // With lanes: some of a fallen flag's defenders lie in wait in the houses on
  // the way to the next (src/ambush.ts).
  ambush?: true;
  // The attacker's respawns: perSoldier for each man at the start, perPhase
  // more for each man as each phase falls. The defender's are unlimited.
  pool: { perSoldier: number; perPhase: number };
  // Seconds on the clock at the start, and added as each phase falls.
  clock: { start: number; perPhase: number };
  // False where only the attack has tanks (Ypres: Germany had none in 1917).
  defenderTanks?: false;
  // Flags behind the attacker's own start line: the attacker holds them from
  // the start and they stay locked, so the whole attack is fought for the rest.
  held?: string[];
  // Zero hour (src/zero-hour.ts): the attack opens with a bombardment of the
  // first line while the attacker waits in its jump-off trench, then whistles
  // along the line and over the top. With `creep`, the guns then walk a
  // barrage ahead of the attack in lifts, and walk one onto each later phase.
  zeroHour?: {
    bombardSeconds: number;
    creep?: { liftMetres: number; liftSeconds: number };
    // No shell falls this close to a side's spawn line; zeroHourRules'
    // when unset. Lower where a defender's support trench stands close
    // behind the line under bombardment.
    spawnClearance?: number;
    // A box barrage: once the attack reaches each line, the guns shell the
    // trench either side of the flags under attack for this many seconds,
    // so the defenders along it can't close in on them.
    box?: number;
    // The weight of the barrage against zeroHourRules' spacing: 0.5 fires
    // half as many shells over the same ground and time. Unset is 1.
    rate?: number;
    // A barrage shell's peak damage, where it is lighter than a called
    // strike's (240, lethal to an exposed man within 5.25 m).
    shellDamage?: number;
    // Without a creeping barrage: when a phase falls, the guns bombard the
    // next phase's flags for this many seconds while the attack forms up,
    // then lift and the whistles blow.
    phaseBombard?: number;
    // Grey columns (src/grey-columns.ts): for this many seconds after the
    // whistle the attackers march in close-order columns (Mons, 1914).
    columns?: { seconds: number };
    // The bombardment opens this many seconds into the match rather than at
    // once (Nimy: the church bells ring for Sunday mass until the first shell).
    quietSeconds?: number;
  };
  // The battlefield's even layout, for domination and capture the flag, where
  // the attack is fought over different ground (the Spring Offensive's
  // assault opens from further east). Built on first use.
  even?: () => MapDefinition;
  // Short scenes as its lines fall (src/phase-scenes.ts).
  scenes?: ScenePlan[];
}

export interface MapDefinition {
  id: MapId;
  // A night map (src/night.ts): an unlit soldier is seen only within `sight`
  // metres. Light from lamps, flares and bursts restores the usual range.
  // `flares`: how many each side has for the whole match; as many as it likes when unset.
  night?: { sight: number; flares?: number };
  // Nobody is told who holds a flag: each side knows only what its own men
  // last saw there (src/flag-reports.ts).
  reports?: true;
  name: string;
  width: number;
  depth: number;
  navSpacing: number;
  defaultTeamSize?: number;
  // The largest roster this map allows a side; 50 when unset.
  maxTeamSize?: number;
  // Respawns per soldier in the final phase of domination and capture the
  // flag (src/reinforcements.ts); reinforcementRules.perSoldier when unset. A
  // tiny arena spends lives several times faster than an open front.
  reinforcementsPerSoldier?: number;
  // Forward deployment points. While a side holds the named home flag, its
  // soldiers may deploy here instead of at the main spawn (src/deployment.ts).
  deployments?: { sector: string; x: number; z: number }[];
  // Where each side's tank arrives, when not beside its infantry spawn (src/tanks.ts).
  tankDepot?: Record<"blue" | "red", Vec>;
  // Capture the flag pickups and drop points, for maps not listed in src/ctf.ts.
  ctfLayout?: {
    pickups: (Vec & { id: string; team: "blue" | "red"; name: string })[];
    drops: Record<"blue" | "red", Vec & { name: string }>;
  };
  // Captures that win a capture the flag match here, when not ctfRules.captureLimit.
  ctfCaptureLimit?: number;
  // Shallow streams soldiers wade (src/streams.ts): water stands in the
  // channel the map cut along `points`, except within `gap` metres of the
  // map's centre where a bridge carries the ground over it.
  streams?: { points: Vec[]; gap?: number }[];
  // A flooded valley across the field (src/standing-water.ts).
  flood?: Flood;
  // Weapons waiting at fixed spots and machine guns in fixed nests either side
  // can man (src/map-armoury.ts).
  weaponPickups?: MapPickup[];
  nests?: MapNest[];
  // Log tracks a soldier rides down on a sledge (src/timber-slides.ts).
  slides?: import("./timber-slides").TimberSlide[];
  // Closed concrete pillboxes and the flag each guards (src/pillbox.ts).
  pillboxes?: { id: string; flag: string; x: number; z: number; facing: 1 | -1 }[];
  // Each side's sidecar motorcycle and where its shed stands (src/sidecar.ts).
  motorcycles?: MapMotorcycle[];
  // Where each side's anti-tank field guns stand, exactly, on a tank map
  // (src/field-guns.ts). Unset: the guns find level open ground near the
  // map's planned points. Set by a layout patch from the map editor.
  fieldGuns?: { team: "blue" | "red"; x: number; z: number; yaw: number }[];
  artillery?: false;
  // One side's artillery is its warships offshore (src/naval-gunfire.ts):
  // their guns fire from these points and cannot reach dead ground.
  navalGunfire?: { team: "blue" | "red"; guns: (Vec & { y: number })[] };
  // No gas shells (and no mask) on a front where gas was never used.
  gas?: false;
  // No flame kits at the trench ends.
  flamethrower?: false;
  // A battle of August 1914, before the war dug in: soldiers in caps and the
  // Pickelhaube, no light machine guns or trench mortars, and the Maxim on
  // its tripod or sled (src/soldier-kit.ts, src/loadouts.ts).
  era?: 1914;
  // A church tower whose bells ring a peal when the match opens, and fall
  // silent for good at the first shell (src/battlefield.ts, Nimy's Sunday).
  bells?: Vec & { y: number };
  fort?: FortLayout;
  // A battlefield in the air. There is no ground: every height query off the
  // decks returns `floor`, far below, and a soldier who falls past `fallLimit`
  // dies. Each team spawns inside its own area, however large the roster.
  sky?: {
    floor: number;
    fallLimit: number;
    // How high rounds still matter, where aeroplanes fight (spentRound in src/combat-rules.ts).
    ceiling?: number;
    spawnAreas: Record<"blue" | "red", { x0: number; x1: number; z0: number; z1: number }>;
  };
  zeppelin?: ZeppelinLayout;
  navigationPoints?: Vec[];
  buildings?: {
    id: string;
    name: string;
    x: number;
    z: number;
    w: number;
    d: number;
    stories: number;
    baseY: number;
    flag?: string;
    // The flag inside is taken and held from any room or floor of the building.
    held?: true;
    posts: Vec[];
    kit?: KitRuntime;
  }[];
  streets?: { points: Vec[]; width: number }[];
  // A town's paving, and the gravel yards and gardens cut out of it
  // (src/village-outdoors.ts).
  yards?: { x: number; z: number; w: number; d: number; surface: "paving" | "gravel" | "garden" }[];
  // Closed outline of the playable land. Ground beyond it is sea: authored
  // below the land and closed to movement, navigation and deployment.
  coast?: Vec[];
  // A canal across the field (src/village-map.ts, the Mons–Condé canal at
  // Nimy): `width` metres of water along `points`, its bed `bed` and surface
  // `water` metres above the map's zero. Soldiers swim it slowly; the
  // crossings (bridges and lock gates) keep the ground at bank height.
  canal?: Canal;
  // The ground goes on past the laid-out terrain, over the same `terrain.hill`:
  // rounds fly over it and men and horses may cross it (src/beersheba-map.ts).
  open?: true;
  // The fought-over rectangle, centred like the map. The terrain may extend
  // past it as a dead zone that bots never use and humans are shelled in.
  playArea?: { width: number; depth: number };
  // A barbed-wire belt this deep lines the play area just outside its edge.
  // A soldier outside the play area for warningTicks draws a lethal salvo.
  // `gaps`: where something else closes the edge (a fort's wall) and no wire is strung.
  boundary?: { warningTicks: number; wireDepth: number; gaps?: Pick<Box, "x" | "z" | "w" | "d">[] };
  // Belts of barbed wire in no-man's land, each owned by the side that laid it.
  // Its own soldiers know the lanes through it; the enemy walks through slowly.
  // Explosions cut segments away (destruction.wire).
  wireBelts?: WireSegment[];
  // No-man's land dressing beyond the trench maps (src/no-mans-land.ts): how
  // wide a band across x its debris covers, and whether water stands in its
  // shell scars as well as its authored craters.
  noMansLand?: { width: number; scarPonds?: boolean };
  // Draw distant land, the continuing front and its life past the terrain edge
  // (src/backdrop.ts) instead of a perimeter wall.
  backdrop?: boolean;
  // Ypres: how far its trench lines stand out from the coordinates the layout
  // was authored in (src/ypres-layout.ts).
  layoutWiden?: number;
  // Ypres: metres of ground added behind each side's lines (src/ypres-layout.ts).
  layoutRear?: number;
  // Domination starts with each side holding its own (home) flags instead of
  // all flags neutral: on Ypres the home flags stand deep in each side's
  // rear, and the match is fought for the middle and the other side's depth.
  homesHeld?: boolean;
  // Knocked-out tanks lying where they bogged long before the match (Ypres's
  // no man's land, src/ypres-field.ts). Drawn as charred hulls; each has a
  // solid "derelict-<i>" barrier box as its collider.
  derelicts?: (Vec & { model: "mark-iv" | "a7v" | "saint-chamond"; yaw: number; pitch: number; roll: number; sink: number })[];
  // Great guns standing on the field and firing over it (src/siege-guns.ts),
  // each with solid "siege-gun-<i>" barrier boxes as its colliders.
  siegeGuns?: import("./siege-guns").SiegeGun[];
  // Wagons that shunt along their rails during a match (src/rolling-stock.ts).
  rollingStock?: import("./rolling-stock").RollingTrack[];
  // A mine dug under the field, and how long after the whistle it goes up (src/mine.ts).
  mine?: Vec & { seconds: number };
  // Ticks one man needs to swing a flag from nobody's to his side's, when not dominationRules.captureTicks.
  captureTicks?: number;
  scoring?: "sectors" | "eliminations" | "domination" | "ctf";
  // Attack and defend (src/offensive.ts): the flags fall in order, phase by
  // phase, to an attacker with a limited pool and a clock. Flag capture works
  // as in domination; ?mode=domination plays the map without it.
  offensive?: OffensivePlan;
  // Hold the Line (src/hold-line.ts): waves against one flag of each phase.
  hold?: import("./hold-line").HoldPlan;
  // Changing Orders (src/orders.ts): how the battlefield lays it out, and set once it is being played.
  ordersLayout?: import("./orders").OrdersLayout;
  orders?: import("./orders").OrdersLayout;
  // A co-op mission (src/missions/).
  mission?: import("./missions/types").MissionPlan;
  spawn: Record<"blue" | "red", Vec>;
  // Hidden ways across the map: for a bot bringing a flag home
  // (src/covered-ways.ts) and a squad going round a flag (src/ai/section.ts).
  coveredWays?: Vec[][];
  // Places a side may come back at instead of its one spawn: the one furthest
  // from the enemy is used (src/respawn-spots.ts).
  respawnSpots?: Record<"blue" | "red", Vec[]>;
  // Observation posts named by hand (src/observation-posts.ts finds them otherwise).
  observationPosts?: (Vec & { team: "blue" | "red"; name?: string })[];
  landmarks?: Landmark[];
  farmland?: FarmFront;
  woodland?: Woodland;
  // `draw`: metres nearer than it is that bots count this flag while the other side holds it.
  sectors: (Vec & { id: string; name?: string; home?: "blue" | "red"; draw?: number })[];
  boxes: Box[];
  vegetation?: Box[];
  destruction?: DestructionState;
  /** Electric light off one generator: its bulbs and its searchlight (src/night.ts). */
  power?: { lamps: V3[]; searchlight: V3 };
  terrain?: {
    bankHeight: number;
    firingPositions?: (Vec & { team: "blue" | "red" })[];
    trenchLines?: TrenchLine[];
    communicationRoutes?: CommunicationRoute[];
    /** Paths worn to bare earth, on the look of the ground only. */
    trodden?: { points: Vec[]; width: number }[];
    branchRoutes?: CommunicationRoute[];
    shelterBays?: (Vec & { team: "blue" | "red" })[];
    cellSize: number;
    columns: number;
    rows: number;
    heights: Float32Array;
    rectangles: TerrainRect[];
    ramps: Ramp[];
    lining: (Vec & { w: number; d: number })[];
    craters: (Vec & { radius: number; depth?: number })[];
    depressions?: Depression[];
    shellScars?: Depression[];
    elevation?: TerrainElevation;
    // A large-scale height field under everything else: a hillside the
    // trenches, ramps and banks are dug into (Gallipoli's 45 m climb from the
    // beach). Everything authored above stays relative to the local ground, so
    // a trench floor follows the slope. Same 2 m triangles as `elevation`;
    // sampled at the nearest edge outside its grid.
    hill?: TerrainElevation;
    banks?: TrenchBanks;
    relief?: TerrainRelief;
  };
}
// A plain yard for unit tests and the default for calls that name no map. It
// is not a battlefield: nothing in the game or its URLs opens it.
export const testYard: MapDefinition = {
  id: "test-yard",
  name: "Test yard",
  width: 100,
  depth: 100,
  navSpacing: 5,
  spawn,
  sectors,
  boxes,
};
// Ramps bucketed into four-metre cells, so a height query tests only the
// ramps whose footprint touches its cell instead of every ramp on the map.
// Each cell keeps the ramps in authored order, so the first ramp that
// contains a point is the same one a scan of the whole list finds.
const rampCell = 4;
const noRamps: Ramp[] = [];
const rampKey = (col: number, row: number) => (col + 32768) * 65536 + (row + 32768);
// A dense array over the cells the ramps cover: a Map keyed by numbers past
// the small-integer range hashed every query, and ground height asks here for
// every sample (tank hull checks, walk checks, shell rays).
interface RampGrid {
  length: number;
  c0: number;
  r0: number;
  columns: number;
  rows: number;
  cells: (Ramp[] | undefined)[];
}
const rampGrids = new WeakMap<Ramp[], RampGrid>();
let lastRamps: Ramp[] | undefined, lastRampGrid: RampGrid | undefined;
export function rampsNear(ramps: Ramp[], x: number, z: number): Ramp[] {
  if (ramps.length < 8) return ramps;
  let grid = ramps === lastRamps ? lastRampGrid : rampGrids.get(ramps);
  if (!grid || grid.length !== ramps.length) {
    const span = ramps.map((ramp) => [
      Math.floor((ramp.x - ramp.w / 2 - 1e-6) / rampCell),
      Math.floor((ramp.x + ramp.w / 2 + 1e-6) / rampCell),
      Math.floor((ramp.z - ramp.d / 2 - 1e-6) / rampCell),
      Math.floor((ramp.z + ramp.d / 2 + 1e-6) / rampCell),
    ]);
    const c0 = Math.min(...span.map((s) => s[0])),
      r0 = Math.min(...span.map((s) => s[2]));
    const columns = Math.max(...span.map((s) => s[1])) - c0 + 1,
      rows = Math.max(...span.map((s) => s[3])) - r0 + 1;
    grid = { length: ramps.length, c0, r0, columns, rows, cells: new Array(columns * rows) };
    ramps.forEach((ramp, k) => {
      for (let c = span[k][0]; c <= span[k][1]; c++)
        for (let r = span[k][2]; r <= span[k][3]; r++) {
          const at = (r - r0) * columns + (c - c0),
            list = grid!.cells[at];
          if (list) list.push(ramp);
          else grid!.cells[at] = [ramp];
        }
    });
    rampGrids.set(ramps, grid);
  }
  lastRamps = ramps;
  lastRampGrid = grid;
  const col = Math.floor(x / rampCell) - grid.c0,
    row = Math.floor(z / rampCell) - grid.r0;
  if (col < 0 || row < 0 || col >= grid.columns || row >= grid.rows) return noRamps;
  return grid.cells[row * grid.columns + col] ?? noRamps;
}
export const rampAlong = (ramp: Ramp, x: number, z: number) => (ramp.axis === "z" ? (z - ramp.z) / ramp.d : (x - ramp.x) / ramp.w);
function authoredMapHeight(x: number, z: number, map: MapDefinition = testYard): number {
  const terrain = map.terrain;
  if (!terrain) return 0;
  const near = rampsNear(terrain.ramps, x, z);
  for (let i = 0; i < near.length; i++) {
    const ramp = near[i];
    if (Math.abs(x - ramp.x) <= ramp.w / 2 && Math.abs(z - ramp.z) < ramp.d / 2) {
      const t = Math.max(0, Math.min(1, 0.5 + rampAlong(ramp, x, z) * ramp.direction));
      return ramp.low + (ramp.high - ramp.low) * t;
    }
  }
  const gx = (x + map.width / 2) / terrain.cellSize,
    gz = (z + map.depth / 2) / terrain.cellSize,
    col = Math.floor(gx),
    row = Math.floor(gz);
  if (col < 0 || col >= terrain.columns || row < 0 || row >= terrain.rows) return terrain.bankHeight;
  const height = terrain.heights[row * terrain.columns + col];
  // The authored lane/step stays flat. Most soldier queries never need the
  // denser shoulder field; ramps already returned their exact height above.
  if (height < terrain.bankHeight - 0.01) return height;
  const banks = terrain.banks;
  if (banks?.cells[Math.floor(row / 2) * banks.cellColumns + Math.floor(col / 2)]) {
    const rounded = groundElevationField(x, z, banks);
    if (Math.abs(rounded) < 1e-8) return 0;
    return rounded + (rounded >= terrain.bankHeight - 0.01 ? groundElevation(x, z, map) : 0);
  }
  // Floors, steps and ramps are protected from elevation. Reuse the authored
  // cell lookup for open ground instead of doing a second grid lookup per ray.
  return (
    height +
    (terrain.elevation && height >= terrain.bankHeight - 0.01
      ? terrain.elevation.spacing === terrain.cellSize
        ? elevationCell(terrain.elevation, col, row, gx - col, gz - row)
        : groundElevation(x, z, map)
      : 0)
  );
}
// Which terrain cells need none of the ramp, bank and authored-crater tables:
// 0, unsure (ask them all); plainFloor, its flat height as it is (a trench
// floor, or open ground on a map without rolling ground); plainOpen, that plus
// the rolling ground. Kept per terrain; one edited in place (ramps added, as
// tests do) starts afresh.
const plainFloor = 1,
  plainOpen = 2;
type Terrain = NonNullable<MapDefinition["terrain"]>;
interface PlainCells {
  width: number;
  depth: number;
  ramps: number;
  heights: unknown;
  elevation: unknown;
  banks: unknown;
  relief: unknown;
  kinds: Uint8Array;
}
const plainTerrains = new WeakMap<Terrain, PlainCells>();
let lastPlainTerrain: Terrain | undefined, lastPlain: PlainCells | undefined;
// Off, every query asks all the tables (tests compare the two).
export const plainGround = { on: true };
function plainCells(map: MapDefinition, terrain: Terrain): Uint8Array {
  let plain = terrain === lastPlainTerrain ? lastPlain : plainTerrains.get(terrain);
  if (
    !plain ||
    plain.width !== map.width ||
    plain.depth !== map.depth ||
    plain.ramps !== terrain.ramps.length ||
    plain.heights !== terrain.heights ||
    plain.elevation !== terrain.elevation ||
    plain.banks !== terrain.banks ||
    plain.relief !== terrain.relief
  )
    plainTerrains.set(terrain, (plain = findPlainCells(map, terrain)));
  lastPlainTerrain = terrain;
  lastPlain = plain;
  return plain.kinds;
}
function findPlainCells(map: MapDefinition, terrain: Terrain): PlainCells {
  const { columns, rows, cellSize, heights, banks, elevation, relief } = terrain,
    kinds = new Uint8Array(columns * rows),
    x0 = -map.width / 2,
    z0 = -map.depth / 2,
    margin = 0.001;
  const grid = relief?.grid;
  // Cuts kept only as a sparse table are not worth looking through here.
  if (!relief || grid) {
    const rolling = elevation && elevation.spacing === cellSize;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < columns; col++) {
        const at = row * columns + col,
          low = heights[at] < terrain.bankHeight - 0.01;
        if (!low && ((elevation && !rolling) || banks?.cells[Math.floor(row / 2) * banks.cellColumns + Math.floor(col / 2)])) continue;
        // An authored cut anywhere in the cell or on its edges.
        if (grid) {
          const c0 = Math.max(0, Math.floor((x0 + col * cellSize - margin) / terrainResolution) - grid.originX),
            c1 = Math.min(grid.columns - 1, Math.ceil((x0 + (col + 1) * cellSize + margin) / terrainResolution) - grid.originX),
            r0 = Math.max(0, Math.floor((z0 + row * cellSize - margin) / terrainResolution) - grid.originZ),
            r1 = Math.min(grid.rows - 1, Math.ceil((z0 + (row + 1) * cellSize + margin) / terrainResolution) - grid.originZ);
          let cut = false;
          for (let r = r0; r <= r1 && !cut; r++) for (let c = c0; c <= c1 && !cut; c++) cut = grid.values[r * grid.columns + c] !== 0;
          if (cut) continue;
        }
        kinds[at] = low || !elevation ? plainFloor : plainOpen;
      }
    for (const ramp of terrain.ramps) {
      const c1 = Math.min(columns - 1, Math.floor((ramp.x + ramp.w / 2 + margin - x0) / cellSize)),
        r1 = Math.min(rows - 1, Math.floor((ramp.z + ramp.d / 2 + margin - z0) / cellSize));
      for (let r = Math.max(0, Math.floor((ramp.z - ramp.d / 2 - margin - z0) / cellSize)); r <= r1; r++)
        for (let c = Math.max(0, Math.floor((ramp.x - ramp.w / 2 - margin - x0) / cellSize)); c <= c1; c++) kinds[r * columns + c] = 0;
    }
  }
  return { width: map.width, depth: map.depth, ramps: terrain.ramps.length, heights, elevation, banks, relief, kinds };
}
// The authored ground before blasts, measured from the hillside under it
// (`terrain.hill`): what a flat map's ground height has always been.
function localBaseHeight(x: number, z: number, map: MapDefinition): number {
  const terrain = map.terrain;
  if (!terrain) return 0;
  // Most ground is plain: no ramp, rounded bank or authored crater touches its
  // cell. Two lookups give its height, where the full answer goes through
  // every one of those tables.
  const cells = plainCells(map, terrain),
    gx = (x + map.width / 2) / terrain.cellSize,
    gz = (z + map.depth / 2) / terrain.cellSize,
    col = Math.floor(gx),
    row = Math.floor(gz);
  if (plainGround.on && col >= 0 && row >= 0 && col < terrain.columns && row < terrain.rows) {
    const at = row * terrain.columns + col,
      kind = cells[at];
    if (kind === plainFloor) return terrain.heights[at];
    if (kind === plainOpen) return terrain.heights[at] + elevationCell(terrain.elevation!, col, row, gx - col, gz - row);
  }
  return authoredMapHeight(x, z, map) - authoredTerrainCut(x, z, map);
}
// localBaseHeight at a cut-grid vertex (ix, iz: quarter metres), remembered.
// The authored ground never changes in a battle, yet every ground sample in a
// cratered cell (walks, tank hull checks, shell rays) and every crater's
// carve asked for its four corners afresh. Kept in 64x64-vertex blocks per
// terrain, filled as asked; a terrain edited in place (ramps added, as tests
// do) starts afresh. Per map: authored height depends on its width and depth.
const vertexBlock = 64;
const vertexBases = new WeakMap<MapDefinition, { terrain: object; ramps: number; heights: unknown; blocks: Map<number, Float64Array> }>();
export function vertexBaseHeight(ix: number, iz: number, map: MapDefinition): number {
  const terrain = map.terrain;
  if (!terrain) return localBaseHeight(ix * terrainResolution, iz * terrainResolution, map);
  let cache = vertexBases.get(map);
  if (!cache || cache.terrain !== terrain || cache.ramps !== terrain.ramps.length || cache.heights !== terrain.heights)
    vertexBases.set(map, (cache = { terrain, ramps: terrain.ramps.length, heights: terrain.heights, blocks: new Map() }));
  const bx = Math.floor(ix / vertexBlock),
    bz = Math.floor(iz / vertexBlock),
    key = (bx + 4096) * 8192 + bz + 4096;
  let block = cache.blocks.get(key);
  if (!block) cache.blocks.set(key, (block = new Float64Array(vertexBlock * vertexBlock).fill(NaN)));
  const at = (ix - bx * vertexBlock) * vertexBlock + (iz - bz * vertexBlock);
  let value = block[at];
  if (value !== value) block[at] = value = localBaseHeight(ix * terrainResolution, iz * terrainResolution, map);
  return value;
}
export function baseGroundHeight(x: number, z: number, map: MapDefinition = testYard): number {
  if (map.sky) return map.sky.floor;
  return localBaseHeight(x, z, map) + hillHeight(x, z, map);
}
// The hillside under the authored ground, 0 on a map without one. Trench and
// bank tests compare a height with `bankHeight` after taking this away.
export function hillHeight(x: number, z: number, map: Pick<MapDefinition, "terrain">): number {
  const field = map.terrain?.hill;
  if (!field) return 0;
  const gx = Math.max(0, Math.min(field.columns - 1, (x - field.originX) / field.spacing)),
    gz = Math.max(0, Math.min(field.rows - 1, (z - field.originZ) / field.spacing));
  const ix = Math.min(field.columns - 2, Math.floor(gx)),
    iz = Math.min(field.rows - 2, Math.floor(gz));
  return elevationCell(field, ix, iz, gx - ix, gz - iz);
}
// The same diagonal as terrainGeometry's two-meter surface quads. Interpolating
// this cached field keeps movement, ray queries and the coarse mesh in agreement.
export function groundElevation(x: number, z: number, map: MapDefinition): number {
  const field = map.terrain?.elevation;
  if (!field) return 0;
  return groundElevationField(x, z, field);
}
function groundElevationField(x: number, z: number, field: TerrainElevation) {
  const gx = (x - field.originX) / field.spacing,
    gz = (z - field.originZ) / field.spacing;
  if (gx < 0 || gz < 0 || gx > field.columns - 1 || gz > field.rows - 1) return 0;
  const ix = Math.min(field.columns - 2, Math.floor(gx)),
    iz = Math.min(field.rows - 2, Math.floor(gz)),
    tx = gx - ix,
    tz = gz - iz;
  return elevationCell(field, ix, iz, tx, tz);
}
function elevationCell(field: TerrainElevation, ix: number, iz: number, tx: number, tz: number) {
  const i = iz * field.columns + ix,
    a = field.values[i],
    b = field.values[i + 1],
    c = field.values[i + field.columns],
    d = field.values[i + field.columns + 1];
  return tx <= tz ? a + (d - c) * tx + (c - a) * tz : a + (b - a) * tx + (d - b) * tz;
}
export function authoredTerrainCut(x: number, z: number, map: MapDefinition): number {
  return sampleTerrainCuts(x, z, map.terrain?.relief);
}
export function groundHeight(x: number, z: number, map: MapDefinition = testYard): number {
  if (map.sky) return map.sky.floor;
  if (map.canal && swingDeck(x, z, map)) return map.terrain!.bankHeight;
  return Math.max(-0.9, localBaseHeight(x, z, map) - terrainCut(x, z, map)) + hillHeight(x, z, map);
}
/** A change's cuts as updateTerrainCutGrid takes them: x, z, depth, x, z, depth... */
export function cutCells(terrain: readonly { key: string; depth: number }[]): number[] {
  const cells: number[] = [];
  for (const { key, depth } of terrain) {
    const comma = key.indexOf(",");
    cells.push(Number(key.slice(0, comma)), Number(key.slice(comma + 1)), depth);
  }
  return cells;
}
// Numeric lookup keeps repeated movement/ray queries cheap after large barrages.
// Sparse, serializable cuts remain authoritative; the cache expires per revision.
const runtimeCutGrids = new WeakMap<DestructionState, { revision: number; relief: TerrainRelief }>();
// The last one asked for: nearly every query of a tick is about one map.
let lastCutState: DestructionState | undefined, lastCutGrid: { revision: number; relief: TerrainRelief } | undefined;
// Official explosion edits can patch the existing numeric grid. Rebuilding it
// from every accumulated sparse sample for each shell grows with match age.
export function updateTerrainCutGrid(map: MapDefinition, previous: number, cells: readonly number[]) {
  const state = map.destruction;
  const cached = state && runtimeCutGrids.get(state);
  if (!state || !cached || cached.revision !== previous || !cached.relief.grid) return;
  const grid = cached.relief.grid;
  for (let i = 0; i < cells.length; i += 3) {
    const col = cells[i] - grid.originX,
      row = cells[i + 1] - grid.originZ,
      depth = cells[i + 2];
    if (col >= 0 && row >= 0 && col < grid.columns && row < grid.rows) {
      grid.values[row * grid.columns + col] = depth;
      if (grid.present) grid.present[row * grid.columns + col] = 1;
      if (depth < 0) markRaised(grid, col, row);
    }
  }
  cached.revision = state.terrainRevision ?? state.revision;
}
type CutGrid = NonNullable<TerrainRelief["grid"]>;
const raisedBlock = 8;
const raisedColumns = (grid: CutGrid) => Math.ceil(grid.columns / raisedBlock);
// A sample shapes the four cells around it.
function markRaised(grid: CutGrid, col: number, row: number) {
  const columns = raisedColumns(grid);
  grid.raised ??= new Uint8Array(columns * Math.ceil(grid.rows / raisedBlock));
  for (const c of [Math.max(0, col - 1), col])
    for (const r of [Math.max(0, row - 1), row]) grid.raised[Math.floor(r / raisedBlock) * columns + Math.floor(c / raisedBlock)] = 1;
}
/** Whether slumped earth may stand above the authored ground at a point. */
export function raisedGround(x: number, z: number, map: MapDefinition): boolean {
  const grid = runtimeCutRelief(map)?.grid,
    raised = grid?.raised;
  if (!raised) return false;
  const col = Math.floor(x / terrainResolution) - grid.originX,
    row = Math.floor(z / terrainResolution) - grid.originZ;
  if (col < 0 || row < 0 || col >= grid.columns || row >= grid.rows) return false;
  return raised[Math.floor(row / raisedBlock) * raisedColumns(grid) + Math.floor(col / raisedBlock)] === 1;
}
export function terrainCut(x: number, z: number, map: MapDefinition): number {
  const relief = runtimeCutRelief(map);
  return relief ? sampleTerrainCuts(x, z, relief, map) : 0;
}
/** Whether the grid shows that no blast has ever dug this sample (false when there is no grid to ask). */
export function neverCut(grid: CutGrid | undefined, ix: number, iz: number): boolean {
  if (!grid?.present) return false;
  const col = ix - grid.originX,
    row = iz - grid.originZ;
  return col >= 0 && row >= 0 && col < grid.columns && row < grid.rows && grid.present[row * grid.columns + col] === 0;
}
// The shell cuts as a numeric grid for the current terrain revision (undefined
// before the first cut), with which samples exist: terrain meshes ask that of
// every vertex of a rebuilt patch.
export function runtimeCutRelief(map: MapDefinition): TerrainRelief | undefined {
  const state = map.destruction;
  const revision = state?.terrainRevision ?? state?.revision ?? 0;
  if (!state || !revision) return undefined;
  let cached = state === lastCutState ? lastCutGrid : runtimeCutGrids.get(state);
  if (!cached || cached.revision !== revision) {
    const originX = Math.floor(-map.width / 2 / terrainResolution) - 1;
    const originZ = Math.floor(-map.depth / 2 / terrainResolution) - 1;
    const columns = Math.ceil(map.width / terrainResolution) + 3;
    const rows = Math.ceil(map.depth / terrainResolution) + 3;
    const values = new Float32Array(columns * rows),
      present = new Uint8Array(columns * rows);
    const grid: CutGrid = { originX, originZ, columns, rows, values, present };
    for (const [key, depth] of Object.entries(state.cuts)) {
      const [ix, iz] = key.split(",").map(Number);
      const col = ix - originX,
        row = iz - originZ;
      if (col >= 0 && col < columns && row >= 0 && row < rows) {
        values[row * columns + col] = depth;
        present[row * columns + col] = 1;
        if (depth < 0) markRaised(grid, col, row);
      }
    }
    cached = {
      revision,
      relief: {
        cuts: state.cuts,
        patches: state.patches,
        grid,
      },
    };
    runtimeCutGrids.set(state, cached);
  }
  lastCutState = state;
  lastCutGrid = cached;
  return cached.relief;
}
function sampleTerrainCuts(x: number, z: number, state?: TerrainRelief, runtimeMap?: MapDefinition): number {
  if (!state) return 0;
  const gx = x / terrainResolution,
    gz = z / terrainResolution;
  const ix = Math.floor(gx),
    iz = Math.floor(gz);
  const tx = gx - ix,
    tz = gz - iz;
  let a: number, b: number, c: number, d: number;
  if (state.grid) {
    const grid = state.grid,
      col = ix - grid.originX,
      row = iz - grid.originZ;
    if (col < 0 || row < 0 || col + 1 >= grid.columns || row + 1 >= grid.rows) return 0;
    const i = row * grid.columns + col;
    a = grid.values[i];
    b = grid.values[i + 1];
    c = grid.values[i + grid.columns];
    d = grid.values[i + grid.columns + 1];
  } else {
    if (!state.patches[`${Math.floor(x / terrainPatchSize)},${Math.floor(z / terrainPatchSize)}`]) return 0;
    a = state.cuts[`${ix},${iz}`] ?? 0;
    b = state.cuts[`${ix + 1},${iz}`] ?? 0;
    c = state.cuts[`${ix},${iz + 1}`] ?? 0;
    d = state.cuts[`${ix + 1},${iz + 1}`] ?? 0;
  }
  // Untouched cells cannot need the eroded-cliff correction below. Most floor
  // and movement probes still land on four zero cuts, even late in a match.
  if (a === 0 && b === 0 && c === 0 && d === 0) return 0;
  // Keep intact authored cliffs vertical. Once their upper samples erode,
  // interpolate final heights rather than cuts measured from different bases.
  // Otherwise a collapsed sample can have a 2.4 m lip a few microns beside it.
  // This runs for every ground probe (movement, bots, rays), so it allocates
  // nothing: no closures, arrays or spreads (they fed long GC pauses).
  const terrain = runtimeMap?.terrain;
  const cliffCell =
    terrain &&
    (((ix + 1) * terrainResolution + runtimeMap.width / 2) % terrain.cellSize === 0 ||
      ((iz + 1) * terrainResolution + runtimeMap.depth / 2) % terrain.cellSize === 0);
  if (runtimeMap && (Math.max(a, b, c, d) - Math.min(a, b, c, d) > 0.3 || (cliffCell && Math.max(a, b, c, d) > 0.15))) {
    const x0 = ix * terrainResolution,
      x1 = (ix + 1) * terrainResolution,
      z0 = iz * terrainResolution,
      z1 = (iz + 1) * terrainResolution;
    const base0 = vertexBaseHeight(ix, iz, runtimeMap),
      base1 = vertexBaseHeight(ix + 1, iz, runtimeMap),
      base2 = vertexBaseHeight(ix, iz + 1, runtimeMap),
      base3 = vertexBaseHeight(ix + 1, iz + 1, runtimeMap);
    const low = Math.min(base0, base1, base2, base3);
    if (Math.max(base0, base1, base2, base3) - low > 0.3) {
      // A partly cut bank can still stand above its neighboring floor/ramp.
      // Cap each shared sample to this cell's side of the authored cliff;
      // otherwise interpolation tries to raise the floor, then a query-time
      // clamp creates a curved lip that disagrees with the mesh triangles.
      const h0 = cliffSide(x0 + 0.00001, z0 + 0.00001, base0, a, runtimeMap),
        h1 = cliffSide(x1 - 0.00001, z0 + 0.00001, base1, b, runtimeMap),
        h2 = cliffSide(x0 + 0.00001, z1 - 0.00001, base2, c, runtimeMap),
        h3 = cliffSide(x1 - 0.00001, z1 - 0.00001, base3, d, runtimeMap);
      if (
        (base0 > low + 0.3 && h0 < base0 - 0.15) ||
        (base1 > low + 0.3 && h1 < base1 - 0.15) ||
        (base2 > low + 0.3 && h2 < base2 - 0.15) ||
        (base3 > low + 0.3 && h3 < base3 - 0.15)
      )
        return Math.max(0, localBaseHeight(x, z, runtimeMap) - interpolateCell(tx, tz, h0, h1, h2, h3));
    }
  }
  return interpolateCell(tx, tz, a, b, c, d);
}
function interpolateCell(tx: number, tz: number, a: number, b: number, c: number, d: number) {
  return tx <= tz ? a + (d - c) * tx + (c - a) * tz : a + (b - a) * tx + (d - b) * tz;
}
function cliffSide(x: number, z: number, base: number, cut: number, map: MapDefinition) {
  return Math.max(-0.9, Math.min(localBaseHeight(x, z, map), base - cut));
}
interface CoverLookup {
  boxes: Box[];
  length: number;
  revision: number;
  c0: number;
  r0: number;
  columns: number;
  rows: number;
  // Boxes by cell, dense over the cells they cover, in the map's order: the
  // boxes themselves, and their places in the arrays below.
  cells: (Box[] | undefined)[];
  places: (number[] | undefined)[];
  // Each box's own numbers side by side. The map's boxes have some twenty
  // shapes (each builder adds its own fields), so reading them field by field
  // was the dearest part of a walk check. Whatever moves or resizes a box in
  // place calls invalidateCoverLookup.
  x: Float64Array;
  z: Float64Array;
  halfW: Float64Array;
  halfD: Float64Array;
  base: Float64Array;
  top: Float64Array;
  flags: Uint8Array;
}
const coverCellSize = 4;
const coverStands = 1, // supportHeight counts its top
  coverWalkable = 2,
  coverRests = 4; // it rests on others (`supports`)
const coverLookup = new WeakMap<MapDefinition, CoverLookup>();
let lastCoverMap: MapDefinition | undefined, lastCover: CoverLookup | undefined;
const noCover: Box[] = [];
const noPlaces: number[] = [];
export function invalidateCoverLookup(map: MapDefinition): void {
  coverLookup.delete(map);
  if (map === lastCoverMap) lastCoverMap = lastCover = undefined;
}
function buildCoverLookup(map: MapDefinition, revision: number): CoverLookup {
  const reach = 0.75,
    n = map.boxes.length,
    // Each box's cells: first and last column, first and last row. (Built
    // again after every shell, so no array per box.)
    span = new Int32Array(n * 4);
  // No boxes: one empty cell.
  let c0 = n ? Infinity : 0,
    c1 = n ? -Infinity : 0,
    r0 = c0,
    r1 = c1;
  for (let k = 0; k < n; k++) {
    const b = map.boxes[k];
    c0 = Math.min(c0, (span[k * 4] = Math.floor((b.x - b.w / 2 - reach) / coverCellSize)));
    c1 = Math.max(c1, (span[k * 4 + 1] = Math.floor((b.x + b.w / 2 + reach) / coverCellSize)));
    r0 = Math.min(r0, (span[k * 4 + 2] = Math.floor((b.z - b.d / 2 - reach) / coverCellSize)));
    r1 = Math.max(r1, (span[k * 4 + 3] = Math.floor((b.z + b.d / 2 + reach) / coverCellSize)));
  }
  const columns = c1 - c0 + 1,
    rows = r1 - r0 + 1,
    cells: (Box[] | undefined)[] = new Array(columns * rows),
    places: (number[] | undefined)[] = new Array(columns * rows);
  const x = new Float64Array(n),
    z = new Float64Array(n),
    halfW = new Float64Array(n),
    halfD = new Float64Array(n),
    base = new Float64Array(n),
    top = new Float64Array(n),
    flags = new Uint8Array(n);
  map.boxes.forEach((b, k) => {
    x[k] = b.x;
    z[k] = b.z;
    halfW[k] = b.w / 2;
    halfD[k] = b.d / 2;
    base[k] = b.baseY ?? 0;
    top[k] = (b.baseY ?? 0) + b.h;
    flags[k] =
      (b.walkable || (solidTopKinds.has(b.kind) && b.architecture?.part !== "roof") ? coverStands : 0) |
      (b.walkable ? coverWalkable : 0) |
      (b.supports ? coverRests : 0);
    for (let c = span[k * 4]; c <= span[k * 4 + 1]; c++)
      for (let r = span[k * 4 + 2]; r <= span[k * 4 + 3]; r++) {
        const at = (r - r0) * columns + (c - c0),
          bucket = cells[at];
        if (bucket) {
          bucket.push(b);
          places[at]!.push(k);
        } else {
          cells[at] = [b];
          places[at] = [k];
        }
      }
  });
  return { boxes: map.boxes, length: n, revision, c0, r0, columns, rows, cells, places, x, z, halfW, halfD, base, top, flags };
}
// Broad phase only. Expand cell membership by the largest ordinary movement
// radius so a point query needs no temporary set or neighboring-cell scans.
// Every candidate still goes through the original exact collision predicates.
function nearbyCover(x: number, z: number, radius: number, map: MapDefinition): Box[] {
  if (radius > 0.75 || map.boxes.length < 32) return map.boxes;
  const lookup = currentCover(map),
    at = coverCell(lookup, Math.floor(x / coverCellSize), Math.floor(z / coverCellSize));
  return (at < 0 ? undefined : lookup.cells[at]) ?? noCover;
}
function currentCover(map: MapDefinition): CoverLookup {
  const revision = map.destruction?.revision ?? 0;
  // A bare yard (tests move its few boxes about in place) is read afresh.
  if (map.boxes.length < 32) return buildCoverLookup(map, revision);
  let lookup = map === lastCoverMap ? lastCover : coverLookup.get(map);
  if (!lookup || lookup.boxes !== map.boxes || lookup.length !== map.boxes.length || lookup.revision !== revision)
    coverLookup.set(map, (lookup = buildCoverLookup(map, revision)));
  lastCoverMap = map;
  lastCover = lookup;
  return lookup;
}
// Where a cell lies in the lookup's `cells`, or -1 past every box.
function coverCell(lookup: CoverLookup, cellX: number, cellZ: number): number {
  const col = cellX - lookup.c0,
    row = cellZ - lookup.r0;
  return col >= 0 && row >= 0 && col < lookup.columns && row < lookup.rows ? row * lookup.columns + col : -1;
}
// Floors and stair treads are explicit solids, separate from the height field.
// Select only support reachable from the actor's current height: the same x/z
// can be a downstairs room or an upstairs landing, without snapping between.
// Box kinds whose tops a soldier can stand on (unless a roof).
const solidTopKinds = new Set<string>(["masonry", "wood", "sandbag", "barrier", "rubble", "concrete", "container", "log"]);
/** Whether a soldier can stand on the box's top (src/roof-climb.ts). */
export const standable = (b: Box) =>
  !!b.walkable || ((solidTopKinds.has(b.kind) || b.kind === "bunker") && b.architecture?.part !== "roof");
export function supportHeight(x: number, z: number, map: MapDefinition, maxY = Infinity, radius = 0): number {
  return supportOver(groundHeight(x, z, map), x, z, map, maxY, radius);
}
// supportHeight over a ground height the caller already has for (x, z).
export function supportOver(ground: number, x: number, z: number, map: MapDefinition, maxY = Infinity, radius = 0): number {
  let height = ground;
  if (!map.buildings) return height;
  for (const b of nearbyCover(x, z, radius, map)) {
    const top = (b.baseY ?? 0) + b.h;
    // Cheap numeric tests first; the kind test only for a box that would lift the height.
    if (top > maxY + 0.001 || top <= height || Math.abs(x - b.x) > b.w / 2 + radius + 0.001 || Math.abs(z - b.z) > b.d / 2 + radius + 0.001)
      continue;
    if (b.walkable || (solidTopKinds.has(b.kind) && b.architecture?.part !== "roof")) height = top;
  }
  return height;
}
// The highest surface a soldier can stand on at a point, on any map: a roof
// slab or a blockhouse top over the floor below it. Where a map places a gun
// "on top" (MapNest.onTop, src/map-armoury.ts). Pitched kit roofs don't count.
export function topSurface(x: number, z: number, map: MapDefinition): number {
  let height = groundHeight(x, z, map);
  for (const b of nearbyCover(x, z, 0, map)) {
    const top = (b.baseY ?? 0) + b.h;
    if (top <= height || Math.abs(x - b.x) > b.w / 2 || Math.abs(z - b.z) > b.d / 2) continue;
    if (standable(b)) height = top;
  }
  return height;
}
// The highest ground or solid cover top at a point, up to maxY, on any map
// (supportHeight counts cover only where buildings stand): what a gunner
// could rest a bipod on (src/lmg-handling.ts).
export function restHeight(x: number, z: number, map: MapDefinition, maxY: number): number {
  let height = groundHeight(x, z, map);
  for (const b of nearbyCover(x, z, 0, map)) {
    const top = (b.baseY ?? 0) + b.h;
    if (top > maxY + 0.001 || top <= height || Math.abs(x - b.x) > b.w / 2 || Math.abs(z - b.z) > b.d / 2) continue;
    if (solidTopKinds.has(b.kind) || b.kind === "bunker") height = top;
  }
  return height;
}
const coastFields = new WeakMap<Vec[], { columns: number; rows: number; values: Float32Array }>();
// Signed distance to the coastline in meters, positive on land. Baked once
// at half-meter resolution so movement queries stay a single array lookup.
export function coastDistance(x: number, z: number, map: MapDefinition): number {
  const coast = map.coast;
  if (!coast) return Infinity;
  let field = coastFields.get(coast);
  if (!field) {
    const columns = map.width * 2,
      rows = map.depth * 2,
      values = new Float32Array(columns * rows);
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < columns; col++) {
        const px = -map.width / 2 + (col + 0.5) / 2,
          pz = -map.depth / 2 + (row + 0.5) / 2;
        let inside = false,
          nearest = Infinity;
        for (let i = 0, j = coast.length - 1; i < coast.length; j = i++) {
          const a = coast[i],
            b = coast[j];
          if (a.z > pz !== b.z > pz && px < ((b.x - a.x) * (pz - a.z)) / (b.z - a.z) + a.x) inside = !inside;
          const dx = b.x - a.x,
            dz = b.z - a.z;
          const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1)));
          nearest = Math.min(nearest, Math.hypot(px - a.x - dx * t, pz - a.z - dz * t));
        }
        values[row * columns + col] = inside ? nearest : -nearest;
      }
    coastFields.set(coast, (field = { columns, rows, values }));
  }
  const col = Math.floor((x + map.width / 2) * 2),
    row = Math.floor((z + map.depth / 2) * 2);
  if (col < 0 || row < 0 || col >= field.columns || row >= field.rows) return -Infinity;
  return field.values[row * field.columns + col];
}
export interface CanalCrossing extends Vec {
  id: string;
  w: number;
  d: number;
  // A swing span: its ground is canal water while the span stands open along
  // the bank and bank-height deck once it is swung shut (map.destruction
  // .swings, set by src/swing-bridge.ts). `winch` is the gear that closes it.
  swing?: { start: "open" | "closed"; winch: Vec; pivot: Vec };
}
export interface Canal {
  points: Vec[];
  width: number;
  bed: number;
  water: number;
  crossings: CanalCrossing[];
}
const canalFields = new WeakMap<Canal, { columns: number; rows: number; values: Float32Array }>();
const inside = (c: Vec & { w: number; d: number }, x: number, z: number) =>
  Math.max(Math.abs(x - c.x) - c.w / 2, Math.abs(z - c.z) - c.d / 2);
export function swingClosed(c: CanalCrossing, map: Pick<MapDefinition, "destruction">) {
  return !!c.swing && (c.swing.start === "closed" || !!map.destruction?.swings?.[c.id]);
}
// How far a point lies inside the canal's water, in metres: positive over the
// water (its distance from the nearer bank), negative on land. Fixed
// crossings count as land, and so does a swing span once it is shut. Baked
// once at half-metre resolution like the coast.
export function canalDepthInto(x: number, z: number, map: Pick<MapDefinition, "canal" | "width" | "depth" | "destruction">): number {
  const canal = map.canal;
  if (!canal) return -Infinity;
  let field = canalFields.get(canal);
  if (!field) {
    const columns = map.width * 2,
      rows = map.depth * 2,
      values = new Float32Array(columns * rows),
      half = canal.width / 2;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < columns; col++) {
        const px = -map.width / 2 + (col + 0.5) / 2,
          pz = -map.depth / 2 + (row + 0.5) / 2;
        let nearest = Infinity;
        for (let i = 1; i < canal.points.length; i++) {
          const a = canal.points[i - 1],
            b = canal.points[i],
            dx = b.x - a.x,
            dz = b.z - a.z;
          const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1)));
          nearest = Math.min(nearest, Math.hypot(px - a.x - dx * t, pz - a.z - dz * t));
        }
        let into = half - nearest;
        for (const c of canal.crossings) {
          if (c.swing) continue;
          const gap = inside(c, px, pz);
          if (gap < 0) into = Math.min(into, gap);
        }
        values[row * columns + col] = into;
      }
    canalFields.set(canal, (field = { columns, rows, values }));
  }
  const col = Math.floor((x + map.width / 2) * 2),
    row = Math.floor((z + map.depth / 2) * 2);
  if (col < 0 || row < 0 || col >= field.columns || row >= field.rows) return -Infinity;
  let into = field.values[row * field.columns + col];
  if (into > -4)
    for (const c of canal.crossings) {
      if (!c.swing || !swingClosed(c, map)) continue;
      const gap = inside(c, x, z);
      if (gap < 0) into = Math.min(into, gap);
    }
  return into;
}
// The deck of a shut swing span, where the ground stands at bank height.
function swingDeck(x: number, z: number, map: MapDefinition) {
  for (const c of map.canal!.crossings)
    if (c.swing && Math.abs(x - c.x) <= c.w / 2 && Math.abs(z - c.z) <= c.d / 2 && swingClosed(c, map)) return true;
  return false;
}
// In the canal's water up to the chest: slow, no weapon up (src/swimming.ts).
export function swimmingAt(x: number, z: number, feet: number, map: MapDefinition) {
  return !!map.canal && feet < map.canal.water - 0.25 && canalDepthInto(x, z, map) > -0.5;
}
// The rectangular map edge and, where authored, the coastline. The canal is
// not out of bounds: soldiers swim it, and climb out only where the quays
// give way to landing steps (src/village-map.ts).
export function outOfBounds(x: number, z: number, margin: number, map: MapDefinition): boolean {
  if (map.open) return false;
  return Math.abs(x) > map.width / 2 - margin || Math.abs(z) > map.depth / 2 - margin || (!!map.coast && coastDistance(x, z, map) < margin);
}
// Nowhere to deploy: out of bounds or in the canal.
export function offLand(x: number, z: number, margin: number, map: MapDefinition): boolean {
  return outOfBounds(x, z, margin, map) || (!!map.canal && canalDepthInto(x, z, map) > -margin);
}
export const playArea = (map: Pick<MapDefinition, "width" | "depth" | "playArea">) =>
  map.playArea ?? { width: map.width, depth: map.depth };
// How far a point lies outside the play area; negative inside it.
export function beyondPlayArea(x: number, z: number, map: Pick<MapDefinition, "width" | "depth" | "playArea">) {
  const area = playArea(map);
  return Math.max(Math.abs(x) - area.width / 2, Math.abs(z) - area.depth / 2);
}
export function inBoundaryWire(x: number, z: number, map: MapDefinition) {
  if (!map.boundary) return false;
  const beyond = beyondPlayArea(x, z, map);
  return beyond > 0 && beyond < map.boundary.wireDepth;
}
// `broken`: old wire left from earlier fighting, already cut through when the
// match begins (it starts in destruction.wire; src/destruction.ts runtimeMap).
export type WireSegment = { id: string; team: "blue" | "red"; x: number; z: number; w: number; d: number; broken?: boolean };
// Inside the boundary belt, or an intact segment of the enemy's belt.
export function inWire(x: number, z: number, map: MapDefinition, team?: "blue" | "red") {
  if (inBoundaryWire(x, z, map)) return true;
  const cut = map.destruction?.wire;
  return !!map.wireBelts?.some((b) => b.team !== team && !cut?.[b.id] && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);
}
export function bodyBlocked(x: number, z: number, feet: number, r: number, map: MapDefinition, bodyHeight = 1.8): boolean {
  return bodyBlocker(x, z, feet, r, map, bodyHeight) !== undefined;
}
/** What bodyBlocked runs into: the map's edge or the first box, skipping those in `ignore`. */
export function bodyBlocker(
  x: number,
  z: number,
  feet: number,
  r: number,
  map: MapDefinition,
  bodyHeight = 1.8,
  ignore?: ReadonlySet<unknown>,
): Box | "bounds" | undefined {
  if (outOfBounds(x, z, 1 + r, map)) return "bounds";
  const cover = nearbyCover(x, z, r, map);
  for (let i = 0; i < cover.length; i++) {
    const b = cover[i];
    if (
      Math.abs(x - b.x) < b.w / 2 + r &&
      Math.abs(z - b.z) < b.d / 2 + r &&
      (b.baseY ?? 0) + b.h > feet + (b.walkable ? 0.23 : 0.025) &&
      (b.baseY ?? 0) < feet + bodyHeight - 0.025 &&
      !ignore?.has(b)
    )
      return b;
  }
  return undefined;
}
/** The box whose top makes supportHeight's answer at a point (undefined: the ground). */
export function supportBox(x: number, z: number, map: MapDefinition, top: number, radius = 0): Box | undefined {
  return nearbyCover(x, z, radius, map).find(
    (b) =>
      Math.abs((b.baseY ?? 0) + b.h - top) < 0.002 &&
      Math.abs(x - b.x) <= b.w / 2 + radius + 0.001 &&
      Math.abs(z - b.z) <= b.d / 2 + radius + 0.001,
  );
}
export function blocked(x: number, z: number, r = 0.5, map: MapDefinition = testYard): boolean {
  if (map.buildings) return bodyBlocked(x, z, groundHeight(x, z, map), r, map);
  return outOfBounds(x, z, 1 + r, map) || flatCoverBlocks(nearbyCover(x, z, r, map), x, z, r, map);
}
// Plain loops, no closures: walk checks run these for every sample, and the
// closures' captured numbers were a third of all the garbage bots made.
function flatCoverBlocks(cover: Box[], x: number, z: number, r: number, map: MapDefinition): boolean {
  for (let i = 0; i < cover.length; i++) {
    const b = cover[i];
    if (
      Math.abs(x - b.x) < b.w / 2 + r &&
      Math.abs(z - b.z) < b.d / 2 + r &&
      (!b.supports || (b.baseY ?? 0) <= groundHeight(x, z, map) + 1.8)
    )
      return true;
  }
  return false;
}
// Keep the actor's actual vertical position when a tread/floor ends. Only
// small grounded steps can adjust it immediately; larger drops enter gravity.
function moveAcrossSupports(
  p: Vec & { fall?: unknown; hop?: unknown; crouched?: boolean; prone?: boolean },
  d: Vec,
  map: MapDefinition,
): Vec {
  let x = p.x,
    z = p.z,
    feet = p.y ?? groundHeight(x, z, map);
  const floor = supportHeight(x, z, map, feet + 0.23, 0.45);
  let airborne = !!(p.hop || p.fall) || feet - floor > 0.23;
  if (!airborne) feet = floor;
  const n = Math.max(1, Math.ceil(Math.hypot(d.x, d.z) / 0.15));
  const area = (b: Box, nx: number, nz: number) =>
    Math.max(0, b.w / 2 + 0.45 - Math.abs(nx - b.x)) * Math.max(0, b.d / 2 + 0.45 - Math.abs(nz - b.z));
  const advance = (nx: number, nz: number) => {
    const next = supportHeight(nx, nz, map, feet + (airborne ? 0 : 0.23), 0.45);
    const targetFeet = !airborne && next >= feet - 0.23 ? next : feet;
    if (outOfBounds(nx, nz, 1.45, map)) return;
    // Nobody walks off a quay into the canal by mistake: they go in by the
    // landing steps, or jump (src/swimming.ts).
    if (map.canal && !airborne && next < feet - 0.23 && canalDepthInto(nx, nz, map) > -1) return;
    if (
      map.terrain?.banks &&
      !airborne &&
      next > feet + 0.00001 &&
      groundHeight(x + Math.sign(nx - x) * 0.15, z + Math.sign(nz - z) * 0.15, map) - feet > 0.23
    )
      return;
    const collision = nearbyCover(nx, nz, 0.45, map).some((b) => {
      const overlap = area(b, nx, nz);
      if (
        !overlap ||
        (b.baseY ?? 0) + b.h <= targetFeet + 0.025 ||
        (b.baseY ?? 0) >= targetFeet + (p.prone ? 0.55 : p.crouched ? 1.25 : 1.8) - 0.025
      )
        return false;
      if (b.walkable && (b.baseY ?? 0) + b.h <= targetFeet + 0.23) return false;
      // A survivor of a previously embedded state may move OUT of a tread;
      // this never permits entry into another solid or through a brick wall.
      return !(b.walkable && area(b, x, z) > 0 && overlap < area(b, x, z) - 0.000001);
    });
    if (collision) return;
    x = nx;
    z = nz;
    if (!airborne && next < feet - 0.23) airborne = true;
    feet = targetFeet;
  };
  for (let i = 0; i < n; i++) {
    advance(x + d.x / n, z);
    advance(x, z + d.z / n);
  }
  return { x, z, y: feet };
}
export function moveOnMap(
  p: Vec & { y?: number; fall?: unknown; hop?: { velocity: number } | null; crouched?: boolean; prone?: boolean },
  d: Vec,
  map: MapDefinition = testYard,
): Vec {
  if (map.buildings) return moveAcrossSupports(p, d, map);
  const steps = Math.max(1, Math.ceil(Math.hypot(d.x, d.z) / 0.15));
  let x = p.x,
    z = p.z;
  let support = supportHeight(x, z, map, (p.y ?? groundHeight(x, z, map)) + 0.23);
  const airborne = p.y !== undefined && p.y > support + 0.23;
  const canMove = (nx: number, nz: number) => {
    const ground = support,
      next = supportHeight(nx, nz, map, (airborne ? p.y! : ground) + 0.23);
    const feet = airborne ? p.y! : ground;
    // A rounded bank is continuous: checking only this frame's small delta
    // would let a slow soldier creep up a wall that stops a sprinting one.
    // Keep the same 15 cm step budget at every movement speed.
    const uphill =
      map.terrain?.banks &&
      !airborne &&
      next > ground + 0.00001 &&
      groundHeight(x + Math.sign(nx - x) * 0.15, z + Math.sign(nz - z) * 0.15, map) - ground > 0.23;
    // A hopping soldier may step up onto ground it nearly clears, but not
    // onto a bank face that keeps rising past that point: a hop backed into
    // a trench wall would otherwise perch the soldier partway up it.
    const ontoFace =
      map.terrain?.banks &&
      airborne &&
      !!p.hop &&
      next > feet + 0.00001 &&
      groundHeight(nx + Math.sign(nx - x) * 0.15, nz + Math.sign(nz - z) * 0.15, map) - next > 0.23;
    if (uphill || ontoFace || next - feet > 0.23 || outOfBounds(nx, nz, 1.45, map)) return false;
    return !nearbyCover(nx, nz, 0.45, map).some((b) => {
      if (Math.abs(nx - b.x) >= b.w / 2 + 0.45 || Math.abs(nz - b.z) >= b.d / 2 + 0.45) return false;
      if (b.supports && feet + 1.8 < (b.baseY ?? 0)) return false;
      if (b.id?.startsWith("lining-")) {
        // Step over the recessed timber crest, then fall beside its earth face.
        if ((p.y ?? ground) >= (b.baseY ?? 0) + b.h - 0.01) return false;
        if ((p.fall || (p.hop && p.hop.velocity < 0)) && (p.y ?? ground) > next + 0.23) return false;
        const overlapping = Math.abs(x - b.x) < b.w / 2 + 0.45 && Math.abs(z - b.z) < b.d / 2 + 0.45;
        if (overlapping && Math.hypot(nx - b.x, nz - b.z) > Math.hypot(x - b.x, z - b.z)) return false;
      }
      return true;
    });
  };
  for (let i = 0; i < steps; i++) {
    const nx = x + d.x / steps;
    if (canMove(nx, z)) {
      x = nx;
      support = supportHeight(x, z, map, (airborne ? p.y! : support) + 0.23);
    }
    const nz = z + d.z / steps;
    if (canMove(x, nz)) {
      z = nz;
      support = supportHeight(x, z, map, (airborne ? p.y! : support) + 0.23);
    }
  }
  return { x, z };
}
// Ground samples every walk check has taken, ever: per-tick budgets of route
// planning read it before and after (src/village-tactics.ts).
export const walkWork = { samples: 0 };
export function walkSegment(a: Vec, b: Vec, map: MapDefinition = testYard): boolean {
  const n = Math.max(1, Math.ceil(dist(a, b) / 0.25));
  // Each 0.25 m sample may climb or drop at most 0.23 m, so a larger height
  // difference can never pass (for example, between floors of a building).
  if (map.buildings && a.y !== undefined && b.y !== undefined && Math.abs(b.y - a.y) >= 0.23 * (n + 2)) return false;
  let height = map.buildings ? (a.y ?? groundHeight(a.x, a.z, map)) : groundHeight(a.x, a.z, map);
  const sx = Math.sign(b.x - a.x) * 0.15,
    sz = Math.sign(b.z - a.z) * 0.15;
  let px = a.x,
    pz = a.z,
    steep = false;
  // Each sample is supportHeight (0.45 m footprint) and bodyBlocked (0.6 m)
  // where buildings stand, or groundHeight and blocked on open maps, written
  // out here: bots take some ten thousand samples a tick, and the calls cost
  // more than the sums. src/bot-cost-exact.test.ts holds them to the functions.
  const buildings = !!map.buildings,
    lookup = currentCover(map),
    { x: boxX, z: boxZ, halfW, halfD, base, top, flags } = lookup,
    edgeX = map.width / 2 - 1.6,
    edgeZ = map.depth / 2 - 1.6;
  let cover = noPlaces,
    cellX = NaN,
    cellZ = NaN;
  for (let i = 0; i <= n; i++) {
    walkWork.samples++;
    const x = a.x + ((b.x - a.x) * i) / n,
      z = a.z + ((b.z - a.z) * i) / n;
    const cx = Math.floor(x / coverCellSize),
      cz = Math.floor(z / coverCellSize);
    if (cx !== cellX || cz !== cellZ) {
      const at = coverCell(lookup, (cellX = cx), (cellZ = cz));
      cover = (at < 0 ? undefined : lookup.places[at]) ?? noPlaces;
    }
    const ground = groundHeight(x, z, map);
    let next = ground;
    if (buildings)
      for (let k = 0; k < cover.length; k++) {
        const box = cover[k];
        if (
          flags[box] & coverStands &&
          top[box] <= height + 0.23 + 0.001 &&
          top[box] > next &&
          Math.abs(x - boxX[box]) <= halfW[box] + 0.45 + 0.001 &&
          Math.abs(z - boxZ[box]) <= halfD[box] + 0.45 + 0.001
        )
          next = top[box];
      }
    if (Math.abs(next - height) > 0.23) return false;
    if (Math.abs(x) > edgeX || Math.abs(z) > edgeZ || (map.coast && coastDistance(x, z, map) < 1.6)) return false;
    for (let k = 0; k < cover.length; k++) {
      const box = cover[k];
      if (Math.abs(x - boxX[box]) >= halfW[box] + 0.6 || Math.abs(z - boxZ[box]) >= halfD[box] + 0.6) continue;
      if (
        buildings
          ? top[box] > next + (flags[box] & coverWalkable ? 0.23 : 0.025) && base[box] < next + 1.8 - 0.025
          : !(flags[box] & coverRests) || base[box] <= ground + 1.8
      )
        return false;
    }
    // moveOnMap moves along x and z separately and refuses either step where
    // a rounded bank rises more than 0.23 m within 15 cm on that axis. A long
    // slanting segment can pass the check above while climbing such a face a
    // little at a time; note it and walk it the way a soldier would.
    steep ||=
      !!map.terrain?.banks &&
      next > height + 0.00001 &&
      ((!!sx && groundHeight(px + sx, pz, map) - height > 0.23) || (!!sz && groundHeight(px, pz + sz, map) - height > 0.23));
    height = next;
    px = x;
    pz = z;
  }
  if (steep && !walksUpBank(a, b, map)) return false;
  return !map.buildings || Math.abs(height - (b.y ?? groundHeight(b.x, b.z, map))) < 0.23;
}
// Steer a soldier from a to b with moveOnMap, the movement the simulation
// uses, re-aiming at every step. A slanting route up a steep bank fails here:
// the bank stops the climbing axis and the soldier only slides along its foot,
// as bots did in Spring Offensive's railway cutting. A small sideways
// component that the bank stops (a route brushing a trench wall) still
// arrives.
function walksUpBank(a: Vec, b: Vec, map: MapDefinition) {
  const length = dist(a, b),
    stride = 0.2;
  let at = { x: a.x, z: a.z, y: groundHeight(a.x, a.z, map) };
  for (let i = 0, limit = Math.ceil(length / stride) * 2 + 8; i < limit; i++) {
    const left = dist(at, b);
    if (left < 0.5) return Math.abs(at.y - groundHeight(b.x, b.z, map)) < 0.5;
    const step = Math.min(stride, left);
    const next = moveOnMap(at, { x: ((b.x - at.x) / left) * step, z: ((b.z - at.z) / left) * step }, map);
    if (dist(next, at) < 0.01) return false;
    at = { ...next, y: supportHeight(next.x, next.z, map, at.y + 0.23) };
  }
  return false;
}
export { dist };
// A climb from a through a blast hole (src/wall-holes.ts) that lands at b:
// a bot's way through a wall a shell or grenade opened. Only near a recorded
// hole, so windows and intact walls route as before.
export function breachVault(a: Vec, b: Vec, map: MapDefinition) {
  const holes = map.destruction?.breaches;
  if (!holes?.length) return false;
  const d = dist(a, b);
  if (d < 0.6 || d > 3.2) return false;
  const mx = (a.x + b.x) / 2,
    mz = (a.z + b.z) / 2;
  if (!holes.some((h) => Math.abs(mx - h.x) < 1.6 && Math.abs(mz - h.z) < 1.6)) return false;
  const route = mantleRoute(a, { x: b.x - a.x, z: b.z - a.z }, map);
  if (!route?.vault || dist(route.landing, b) > 1.1) return false;
  return b.y === undefined || Math.abs((route.landing.y ?? 0) - b.y) < 0.3;
}
/** A step a bot's route may take: a walk, or a climb through a blast hole. */
export const navigationStep = (a: Vec, b: Vec, map: MapDefinition) => walkSegment(a, b, map) || breachVault(a, b, map);

const vaultIgnoredKinds = new Set<string>(["tree", "brush", "wire"]);
// Low solid cover uses a vault with an explicitly clear far-side landing.
function coverVaultRoute(p: Vec, direction: Vec, map: MapDefinition): { landing: Vec; edge: Vec; vault: true } | null {
  const length = Math.hypot(direction.x, direction.z);
  if (length < 0.1) return null;
  const dx = direction.x / length,
    dz = direction.z / length,
    from = p.y ?? groundHeight(p.x, p.z, map);
  const hits: { b: Box; near: number; far: number }[] = [];
  const { x: boxX, z: boxZ, halfW, halfD } = currentCover(map);
  for (let k = 0; k < boxX.length; k++) {
    // A hit needs an entry point within 1.5 m of p (near <= 1.5 below), so a
    // box farther than that on either axis can never count: skip it before
    // the slab test. This looks at every box on the map.
    if (Math.abs(p.x - boxX[k]) > halfW[k] + 1.6 || Math.abs(p.z - boxZ[k]) > halfD[k] + 1.6) continue;
    const b = map.boxes[k];
    if (vaultIgnoredKinds.has(b.kind) || (b.baseY ?? 0) > from + 1.8 || (b.baseY ?? 0) + b.h < from + 0.26) continue;
    let near = -Infinity,
      far = Infinity;
    for (let axis = 0; axis < 2; axis++) {
      const a = axis ? p.z : p.x,
        c = axis ? b.z : b.x,
        half = axis ? b.d / 2 : b.w / 2,
        v = axis ? dz : dx;
      if (Math.abs(v) < 0.0001) {
        if (Math.abs(a - c) > half) {
          near = Infinity;
          break;
        }
        continue;
      }
      const t1 = (c - half - a) / v,
        t2 = (c + half - a) / v;
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
    }
    if (near <= far && near >= -0.1 && near <= 1.5 && far > 0) hits.push({ b, near, far });
  }
  hits.sort((a, b) => a.near - b.near);
  const first = hits[0];
  if (!first) return null;
  // The face met first may be several boxes stacked (a wall's courses, or
  // the brick a blast left under a hole, src/wall-holes.ts): climb onto the
  // top of the stack that rises from the lowest of them, not whichever box
  // happened to sort first, and pass through the gap above it.
  const layer = hits
    .filter((h) => h.near <= first.near + 0.12)
    .map((h) => h.b)
    .sort((a, b) => (a.baseY ?? 0) - (b.baseY ?? 0));
  let top = (layer[0].baseY ?? 0) + layer[0].h;
  for (const b of layer) if ((b.baseY ?? 0) <= top + 0.05) top = Math.max(top, (b.baseY ?? 0) + b.h);
  if (top - from > 1.6) return null;
  for (let distance = Math.max(first.far + 0.8, first.near + 1); distance <= 3.6; distance += 0.15) {
    const x = p.x + dx * distance,
      z = p.z + dz * distance;
    const y = supportHeight(x, z, map, top + 0.05);
    if (y - from > 1.6 || from - y > 1 || bodyBlocked(x, z, y, 0.45, map, 1.98)) continue;
    if (
      [
        [0, 0],
        [-0.45, 0],
        [0.45, 0],
        [0, -0.45],
        [0, 0.45],
      ].some(([ox, oz]) => Math.abs(supportHeight(x + ox, z + oz, map, y + 0.23) - y) > 0.23)
    )
      continue;
    return { landing: { x, z, y }, edge: { x: p.x + dx * first.near, z: p.z + dz * first.near, y: top }, vault: true };
  }
  return null;
}

// Preserve the terrain ledge route, with a separate checked route for low cover.
export function mantleRoute(p: Vec, direction: Vec, map: MapDefinition): { landing: Vec; edge: Vec; vault?: boolean } | null {
  const cover = coverVaultRoute(p, direction, map);
  if (cover) return cover;
  if (!map.terrain || (p.y !== undefined && Math.abs(p.y - groundHeight(p.x, p.z, map)) > 0.24)) return null;
  const length = Math.hypot(direction.x, direction.z);
  if (length < 0.1) return null;
  const dx = direction.x / length,
    dz = direction.z / length;
  const fromHeight = groundHeight(p.x, p.z, map);
  let previousHeight = fromHeight;
  for (let distance = 0.15; distance <= 1.35; distance += 0.15) {
    const x = p.x + dx * distance,
      z = p.z + dz * distance;
    if (blocked(x, z, 0.45, map)) return null;
    const nextHeight = groundHeight(x, z, map);
    const step = nextHeight - previousHeight;
    previousHeight = nextHeight;
    const rise = nextHeight - fromHeight;
    // Walkable slopes are not ledges; Space on a ramp should hop normally.
    if (Math.abs(step) < 0.3) continue;
    if (rise <= 0 || rise > 2.5) return null;
    const landingReach = map.terrain.banks ? 1.35 : 0.85;
    const landing = { x: x + dx * landingReach, z: z + dz * landingReach };
    const height = groundHeight(landing.x, landing.z, map);
    if (map.terrain.banks ? height - fromHeight <= 0 || height - fromHeight > 2.5 : Math.abs(height - fromHeight - rise) > 0.12)
      return null;
    // Leave a full soldier footprint on a stable landing surface.
    for (const [ox, oz] of [
      [0, 0],
      [-0.45, 0],
      [0.45, 0],
      [0, -0.45],
      [0, 0.45],
    ])
      if (blocked(landing.x + ox, landing.z + oz, 0.45, map) || Math.abs(groundHeight(landing.x + ox, landing.z + oz, map) - height) > 0.12)
        return null;
    return { landing, edge: { x, z } };
  }
  return null;
}

export function mantleLanding(p: Vec, direction: Vec, map: MapDefinition): Vec | null {
  return mantleRoute(p, direction, map)?.landing ?? null;
}

// Ypres's ground, by day or by night: the same trenches, wire and churned mud.
export const trenchGround = (map: Pick<MapDefinition, "id">) => dressed(map, "ypres-ground");
