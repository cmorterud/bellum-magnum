import { recordTerrainChange } from "./terrain-changes";
import { nearestBoxPoint } from "./box-geometry";
import { shapedBox } from "./box-shape";
import { settleBuildings } from "./building-destruction";
import { collapsedStructureParts, isStructure } from "./landmarks";
import { fallenTreeParts, timberSupport } from "./vegetation";
import type { MineTile } from "./mine-shape";
import { tileCells } from "./moment-ground";
import { craterShape, craterSampler, type CraterShape } from "./crater-shape";
import { breakWalls, orphanFragments, wallBreakAt, type WallBreak } from "./wall-holes";
import { notePreset, notePresets, settlePresets, type PresetState } from "./wall-presets";
import {
  cutCells,
  hillHeight,
  invalidateCoverLookup,
  neverCut,
  runtimeCutRelief,
  updateTerrainCutGrid,
  canalDepthInto,
  baseGroundHeight,
  vertexBaseHeight,
  groundHeight,
  terrainResolution,
  terrainPatchSize,
  type Box,
  type MapDefinition,
  type WireSegment,
} from "./map";
import type { Vec } from "./engine/vec";
import { heldGround, mineBlown } from "./standing-water";

export type Point = Vec & { y: number };
export interface ExplosionProfile {
  kind: string;
  radius: number;
  damage: number;
  partialCover?: boolean;
  structuralRadius: number;
  structuralDamage: number;
  craterRadius: number;
  craterDepth: number;
  terrainReach: number;
  bankDepth?: number;
  // A deep bite into a trench wall brings the bank down as a mound (D3 PR 2).
  slump?: boolean;
  craterVariation?: number;
  // A man lying flat takes this share of the damage, once the burst is well
  // clear of him (proneShare in this file).
  prone?: number;
  // Hurts the firer's own side too (trench mortar bombs).
  friendlyFire?: boolean;
  // What the casualty report names the blast, when not the profile's default.
  label?: string;
  // How far from the burst wire belts are cut, when not the default share of the radius (a sapper's charge).
  wireReach?: number;
}
export const grenadeExplosionProfile: ExplosionProfile = {
  kind: "grenade",
  radius: 7,
  damage: 140,
  structuralRadius: 4,
  structuralDamage: 100,
  craterRadius: 1.75,
  craterDepth: 0.55,
  terrainReach: 3,
  bankDepth: 1.05,
};
// Shells reach and dig 25% less than they once did: 12 m blast, 7 m structural
// reach, and a 2.5 m x 1.3 m bowl cutting 1.6 m into banks. Peak damage is unchanged.
const artilleryScale = 0.75;
export const artilleryExplosionProfile: ExplosionProfile = {
  kind: "artillery",
  radius: 12 * artilleryScale,
  damage: 240,
  partialCover: true,
  structuralRadius: 7 * artilleryScale,
  structuralDamage: 260,
  craterRadius: 2.5 * artilleryScale,
  craterDepth: 1.3 * artilleryScale,
  terrainReach: 3.5,
  bankDepth: 1.6 * artilleryScale,
  slump: true,
  craterVariation: 0.18,
  prone: 0.45,
};
// Lying flat is no help against a shell that lands on him: all of the damage
// within 2.5 m, easing to the profile's share at 4.5 m.
export const proneShare = (profile: Pick<ExplosionProfile, "prone">, distance: number) =>
  1 - (1 - (profile.prone ?? 1)) * Math.max(0, Math.min(1, (distance - 2.5) / 2));
// Polish D3 PR 2: when a shell cuts at least `minSamples` quarter-metre cells
// out of a trench wall, the earth it loosened slumps into the trench as a
// mound up to `height` above the floor and `radius` round, centred `out` from the cut
// toward the blast. It stays `clearance` below the bank top, so the trench is
// partly blocked but a soldier can still climb over it.
export const slumpRules = { minSamples: 20, height: 0.8, radius: 1.6, out: 0.7, clearance: 0.6, step: 0.18 };
// Shells for soldiers who leave the play area: an ordinary strike, credited to no one.
export const boundaryArtilleryExplosionProfile: ExplosionProfile = {
  ...artilleryExplosionProfile,
  kind: "artillery-boundary",
  prone: 1,
};
// A shell from a called strike: it wounds more than it kills (Cody 2026-12-24),
// but digs and breaks cover like any other.
export const calledShellProfile: ExplosionProfile = { ...artilleryExplosionProfile, damage: 150 };
// Zero hour's bombardment and creeping barrage: a field gun's shell.
export const barrageExplosionProfile: ExplosionProfile = {
  ...artilleryExplosionProfile,
  kind: "artillery-barrage",
  label: "Barrage",
};
// A heavy stray shell: its blast reaches twice as far, but it digs like any
// other shell (Cody, 2026-12-31). Twice the crater made it the slowest blast.
export const ambientArtilleryExplosionProfile: ExplosionProfile = {
  ...artilleryExplosionProfile,
  kind: "artillery-ambient",
  radius: artilleryExplosionProfile.radius * 2,
  structuralRadius: artilleryExplosionProfile.structuralRadius * 2,
};
export { terrainResolution, terrainPatchSize } from "./map";
// Structural artillery damage on buildings: full within a metre of contact,
// easing to a fifth at three metres, then the ordinary distance taper.
export const artilleryContact = 1;
// Kit furniture is timber cover that rifle and machine-gun fire can wear away.
export const furnitureRoundDamage = 10;
const kitFurniture = (b: Box) => b.kind === "wood" && !!b.architecture?.feature && b.maxHp !== undefined;
export const splashFloor = 0.25;
export const artillerySplash = (distance: number) =>
  distance <= artilleryContact ? 1 : distance >= 3 ? 0.2 : 1 - (0.8 * (distance - artilleryContact)) / 2;
export interface Destructible {
  id: string;
  original: Box;
  hp: number;
  maxHp: number;
  stage: 0 | 1 | 2;
  lining: boolean;
}
export interface Crater extends Point {
  id: number;
  radius: number;
  depth: number;
  shape?: CraterShape;
}
export interface DestructionState {
  revision: number;
  terrainRevision?: number;
  cuts: Record<string, number>;
  objects: Record<string, Destructible>;
  craters: Crater[];
  patches: Record<string, true>;
  // Kit pieces that lost their support, with the tick on which each falls.
  failing?: Record<string, number>;
  tick?: number;
  // Wire belt segments blown apart.
  wire?: Record<string, true>;
  // Those of them cut by hand, and for which side (src/engineer-works.ts).
  gaps?: Record<string, "blue" | "red">;
  // Canal swing spans swung shut (src/swing-bridge.ts).
  swings?: Record<string, true>;
  // The battlefield's great moment once it has happened, by its id (src/moments.ts).
  fell?: Record<string, true>;
  // Remnants of broken walls (src/wall-holes.ts), which fall when what holds them goes.
  fragments?: string[];
  // Brick bays break in ways made ahead, and those that have (src/wall-presets.ts, on trial).
  presetWalls?: boolean;
  presets?: Record<string, PresetState>;
  // Ground-floor blast holes (src/wall-holes.ts): the hole's middle on the
  // wall and the wall's normal, so bots can route through them (map.ts breachVault).
  breaches?: { x: number; z: number; nx: number; nz: number }[];
}
// Every destructible in insertion order, plus the supported roofs, cached so
// each blast doesn't rebuild these lists from the whole map. Add objects with
// addDestructible so the cache sees them; hp and stage are read live.
const destructibleLists = new WeakMap<object, { all: Destructible[]; roofs: Destructible[]; parts: Destructible[] }>();
export function destructibles(state: DestructionState) {
  let lists = destructibleLists.get(state.objects);
  if (!lists) {
    const all = Object.values(state.objects);
    lists = {
      all,
      roofs: all.filter((o) => o.original.supports && !o.original.architecture),
      parts: all.filter((o) => o.original.architecture),
    };
    destructibleLists.set(state.objects, lists);
  }
  return lists;
}
// The objects whose footprint (a pitched roof's reaching further along x)
// comes within `reach` of `at` horizontally, and maybe a few more, in the
// order of destructibles().all. A shell used to test every object on the map.
const destructibleCellSize = 8;
const destructibleCells = new WeakMap<Destructible[], { index: Map<Destructible, number>; cells: Map<number, Destructible[]> }>();
const destructibleCellKey = (x: number, z: number) => (x + 32768) * 65536 + (z + 32768);
export function destructiblesNear(state: DestructionState, at: { x: number; z: number }, reach: number): Destructible[] {
  return destructiblesWithin(state, at.x - reach, at.x + reach, at.z - reach, at.z + reach);
}
/** The same for a rectangle: every object whose footprint meets it, and maybe a few more, in the order of destructibles().all. */
function destructiblesWithin(state: DestructionState, x0: number, x1: number, z0: number, z1: number): Destructible[] {
  const { all } = destructibles(state),
    size = destructibleCellSize;
  let grid = destructibleCells.get(all);
  if (!grid) {
    grid = { index: new Map(), cells: new Map() };
    all.forEach((object, i) => gridAdd(grid!, object, i));
    destructibleCells.set(all, grid);
  }
  const found = new Set<Destructible>();
  for (let x = Math.floor(x0 / size); x <= Math.floor(x1 / size); x++)
    for (let z = Math.floor(z0 / size); z <= Math.floor(z1 / size); z++)
      for (const object of grid.cells.get(destructibleCellKey(x, z)) ?? []) found.add(object);
  return [...found].sort((a, b) => grid!.index.get(a)! - grid!.index.get(b)!);
}
function gridAdd(grid: { index: Map<Destructible, number>; cells: Map<number, Destructible[]> }, object: Destructible, i: number) {
  const size = destructibleCellSize;
  grid.index.set(object, i);
  const box = object.original,
    pitch = box.architecture?.roofPitch ?? 0;
  const halfX = (box.w / 2) * Math.abs(Math.cos(pitch)) + (box.h / 2) * Math.abs(Math.sin(pitch)) + 0.01,
    halfZ = box.d / 2 + 0.01;
  for (let x = Math.floor((box.x - halfX) / size); x <= Math.floor((box.x + halfX) / size); x++)
    for (let z = Math.floor((box.z - halfZ) / size); z <= Math.floor((box.z + halfZ) / size); z++) {
      const key = destructibleCellKey(x, z),
        list = grid.cells.get(key);
      if (list) list.push(object);
      else grid.cells.set(key, [object]);
    }
}
export function addDestructible(state: DestructionState, object: Destructible) {
  const lists = destructibleLists.get(state.objects),
    known = object.id in state.objects;
  state.objects[object.id] = object;
  // A new piece (a wall's remnant, a collapse's part) joins the cached lists
  // and grid where they stand, rather than every blast after rebuilding them.
  if (lists && !known) {
    lists.all.push(object);
    if (object.original.supports && !object.original.architecture) lists.roofs.push(object);
    if (object.original.architecture) lists.parts.push(object);
    const grid = destructibleCells.get(lists.all);
    if (grid) gridAdd(grid, object, lists.all.length - 1);
    return;
  }
  destructibleLists.delete(state.objects);
}
export interface DestructionChange {
  geometry?: boolean;
  collapses?: string[];
  // Kit pieces that started failing in this change; they fall after a warning.
  failing?: string[];
  wallSamples?: number;
  revision: number;
  kind: string;
  at: Point;
  crater: Crater | null;
  terrain: { key: string; depth: number }[];
  objects: { id: string; hp: number; stage: number }[];
  patches: string[];
  // Wire belt segments this explosion cut.
  wire?: string[];
  // The side whose man cut it by hand.
  gapFor?: "blue" | "red";
  // Wire a soldier laid (src/hold-works.ts).
  laid?: WireSegment[];
  // Canal swing spans this change swung shut.
  swings?: string[];
  // The great moment this change is the landing of (src/moments.ts).
  fell?: string;
  // The rake of wagons that came to rest (src/rolling-stock.ts).
  rolled?: string;
  // The round hole this blast broke through walls (src/wall-holes.ts).
  breaks?: WallBreak;
  // A tile of a mine's crater (src/mine-shape.ts). Its ground is worked out
  // again from this on every page, so its cells are left off the wire.
  mine?: MineTile;
  // Co-op only: where rubble, logs and stumps this change touched came to
  // rest on the server, so a replaying client places them exactly.
  shapes?: CoverShape[];
}
export type CoverShape = Pick<Box, "x" | "z" | "w" | "d" | "h" | "baseY" | "kind" | "walkable" | "rubbleStyle"> & {
  id: string;
  maxHp: number;
};
const settlingKinds: Box["kind"][] = ["rubble", "log", "stump"];
/** Records where the settling pieces a change touched lie now (see DestructionChange.shapes). */
export function recordShapes(map: MapDefinition, change: DestructionChange) {
  const objects = map.destruction?.objects;
  if (!objects) return;
  const shapes = change.objects.flatMap(({ id }) => {
    const o = objects[id],
      b = o?.original;
    // Footed cover settles onto craters too (footingVerdict).
    return b && (settlingKinds.includes(b.kind) || footed(o))
      ? [
          {
            id,
            kind: b.kind,
            walkable: b.walkable,
            maxHp: o.maxHp,
            x: b.x,
            z: b.z,
            w: b.w,
            d: b.d,
            h: b.h,
            baseY: b.baseY,
            ...(b.rubbleStyle ? { rubbleStyle: b.rubbleStyle } : {}),
          },
        ]
      : [];
  });
  if (shapes.length) change.shapes = shapes;
}
// The authored map each runtime copy was made from, so work that depends
// only on the untouched map can be shared between matches.
const runtimeSources = new WeakMap<MapDefinition, MapDefinition>();
export function runtimeSource(map: MapDefinition) {
  return runtimeSources.get(map);
}
const alone = new Set(["burst", "breach", "bombs"]);
/** A wagon, or a fort's roof, that no shell breaks and the battlefield's great moment does (src/moments.ts). */
export const fallsAlone = (map: MapDefinition, b: Box) =>
  !!map.moment?.pieces && alone.has(map.moment.fall.kind) && !!b.id?.startsWith(map.moment.pieces);
export function runtimeMap(source: MapDefinition, presetWalls?: boolean): MapDefinition {
  const map: MapDefinition = {
    ...source,
    vegetation: source.vegetation?.map((b) => ({ ...b })),
    // A kit house's rubble record is the match's own: on the authored map it
    // carried over to the next match (rubble a tier higher at the rematch) and
    // to every battlefield sharing the house (Ypres and Ypres at night).
    buildings: source.buildings?.map((b) => (b.kit ? { ...b, kit: { ...b.kit, fallen: {} } } : b)),
    boxes: source.boxes.map((box, i) => {
      const own = shapedBox(box);
      own.id ??= `cover-${i}`;
      return own;
    }),
    destruction: {
      revision: 0,
      terrainRevision: 0,
      cuts: {},
      objects: {},
      craters: [],
      patches: {},
      ...(presetWalls ? { presetWalls } : {}),
      // Old wire is cut through from the start.
      ...(source.wireBelts?.some((b) => b.broken)
        ? { wire: Object.fromEntries(source.wireBelts.filter((b) => b.broken).map((b) => [b.id, true])) }
        : {}),
    },
  };
  const add = (original: Box, lining = false) => {
    const id = original.id!;
    const maxHp =
      original.maxHp ??
      (
        {
          sandbag: 160,
          tree: 180,
          brush: 18,
          log: 90,
          stump: 60,
          masonry: 180,
          concrete: 340,
          gun: 210,
          rubble: 110,
        } as Partial<Record<Box["kind"], number>>
      )[original.kind] ??
      40;
    const hp = Math.min(maxHp, original.startHp ?? maxHp);
    addDestructible(map.destruction!, {
      id,
      original: shapedBox(original),
      hp,
      maxHp,
      stage: hp <= maxHp / 2 ? 1 : 0,
      lining,
    });
  };
  for (const box of map.boxes)
    if (
      ["sandbag", "wood", "tree", "brush", "log", "stump", "masonry", "concrete", "gun", "rubble"].includes(box.kind) ||
      fallsAlone(source, box)
    )
      add(box);
  for (const b of map.vegetation ?? []) {
    add(b);
    if (b.kind === "tree" && !map.boxes.some((q) => q.id === b.id)) map.boxes.push(shapedBox(b));
  }
  for (const [i, wall] of (source.terrain?.lining ?? []).entries()) {
    const segments = Math.ceil(wall.d);
    for (let j = 0; j < segments; j++) {
      const z = wall.z - wall.d / 2 + ((j + 0.5) * wall.d) / segments;
      const floorDirection = baseGroundHeight(wall.x - 0.2, z, source) < baseGroundHeight(wall.x + 0.2, z, source) ? -1 : 1;
      add(
        {
          id: `lining-${i}-${j}`,
          kind: "wood",
          x: wall.x + floorDirection * 0.04,
          z,
          w: wall.w,
          d: wall.d / segments,
          // At the foot of its bank, on a hillside as on the flat.
          baseY: hillHeight(wall.x + floorDirection * 0.2, z, source),
          h: source.terrain!.banks ? 0.45 : source.terrain!.bankHeight - 0.1,
        },
        true,
      );
    }
  }
  runtimeSources.set(map, source);
  return map;
}
// Integer grid coordinates as one number (|x|, |z| < 32768 samples).
const cellOffset = 32768,
  cellStride = 65536;
const cellKey = (x: number, z: number) => (x + cellOffset) * cellStride + z + cellOffset;
const sides = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const,
  selfAndSides = [[0, 0], ...sides] as const;
// A number per ground sample, NaN where none is set: a plain grid 24 m across
// the blast, and a table for the rare sample past it.
const sampleGridSize = 96;
class SampleGrid {
  private readonly near = new Float64Array(sampleGridSize * sampleGridSize).fill(NaN);
  private readonly far = new Map<number, number>();
  private readonly x0: number;
  private readonly z0: number;
  constructor(x: number, z: number) {
    this.x0 = x - sampleGridSize / 2;
    this.z0 = z - sampleGridSize / 2;
  }
  get(x: number, z: number): number {
    const col = x - this.x0,
      row = z - this.z0;
    if (col >= 0 && row >= 0 && col < sampleGridSize && row < sampleGridSize) return this.near[col * sampleGridSize + row];
    return this.far.get(cellKey(x, z)) ?? NaN;
  }
  set(x: number, z: number, value: number) {
    const col = x - this.x0,
      row = z - this.z0;
    if (col >= 0 && row >= 0 && col < sampleGridSize && row < sampleGridSize) this.near[col * sampleGridSize + row] = value;
    else this.far.set(cellKey(x, z), value);
  }
  clear() {
    this.near.fill(NaN);
    this.far.clear();
  }
}
export function deformExplosion(
  map: MapDefinition,
  at: Point,
  profile: ExplosionProfile,
  ray: (a: Point, b: Point) => number,
  settleLater?: (settle: () => DestructionChange | null) => void,
): DestructionChange | null {
  const state = map.destruction;
  if (!state) return null;
  const objects: DestructionChange["objects"] = [];
  // Fixed anchors are unchanged until cover application; avoid scanning every
  // small wall/floor panel for each quarter-meter excavation sample.
  const terrainAnchors = map.boxes.filter((b) => ["building", "bunker", "container", "barrier"].includes(b.kind));
  const maximumStructuralReach = Math.max(
    profile.structuralRadius,
    profile.kind === "artillery-ambient" ? artilleryExplosionProfile.structuralRadius : 0,
  );
  // Evaluate all cover against the world as it stood before this explosion.
  for (const object of destructiblesNear(state, at, maximumStructuralReach)) {
    // What is left of a wall broken in a way made ahead never breaks (src/wall-presets.ts).
    if (object.stage === 2 || object.original.architecture?.preset) continue;
    if (profile.kind === "flame" && !["wood", "tree", "brush", "log"].includes(object.original.kind)) continue;
    const box = object.original,
      base = box.baseY ?? 0;
    // The nearest point lies within this horizontal footprint (a pitched roof
    // reaches further along x), so most of the map is rejected without it.
    const pitch = box.architecture?.roofPitch ?? 0,
      halfX = (box.w / 2) * Math.abs(Math.cos(pitch)) + (box.h / 2) * Math.abs(Math.sin(pitch)) + 1e-6,
      outX = Math.max(0, Math.abs(at.x - box.x) - halfX),
      outZ = Math.max(0, Math.abs(at.z - box.z) - box.d / 2 - 1e-6);
    if (outX * outX + outZ * outZ >= maximumStructuralReach * maximumStructuralReach) continue;
    const nearest = nearestBoxPoint(at, { ...box, h: box.h * (object.stage === 1 && !box.architecture ? 0.6 : 1) });
    const distance = Math.hypot(nearest.x - at.x, nearest.y - at.y, nearest.z - at.z);
    const architectural = !!box.architecture || isStructure(box);
    // Stray shells keep their doubled craters, but buildings feel only an
    // ordinary shell's reach, so whole facades no longer wear down evenly.
    const structuralReach =
      profile.kind === "artillery-ambient" && box.architecture ? artilleryExplosionProfile.structuralRadius : profile.structuralRadius;
    if (distance >= structuralReach) continue;
    // Stop just short of its near surface, so the object doesn't shield itself.
    const f = Math.max(0, 1 - 0.04 / Math.max(distance, 0.04));
    const surface = {
      x: at.x + (nearest.x - at.x) * f,
      y: at.y + (nearest.y - at.y) * f,
      z: at.z + (nearest.z - at.z) * f,
    };
    if (ray(at, surface) < 0.995) continue;
    const artillery = profile.kind.startsWith("artillery");
    let hp = Math.max(
      0,
      object.hp -
        Math.ceil(
          profile.structuralDamage * (1 - distance / structuralReach) * (artillery && architectural ? artillerySplash(distance) : 1),
        ),
    );
    // Splash softens building masonry but cannot finish it: a direct hit or
    // grenades do. Timber is exempt, so shelling still strips roofs.
    if (artillery && distance > artilleryContact && box.architecture && (box.kind === "masonry" || box.kind === "concrete"))
      hp = Math.max(hp, Math.min(object.hp, Math.ceil(object.maxHp * splashFloor)));
    const stage = hp === 0 ? 2 : hp <= object.maxHp / 2 ? 1 : 0;
    objects.push({ id: object.id, hp, stage });
  }
  // Grid samples are keyed by number while carving; the stored "x,z" text
  // keys are written once at the end. Insertion order is the same either way.
  const edits = new Map<number, number>();
  // Authored ground height and depth so far per sample. A big crater asks for
  // each of its few thousand samples dozens of times, so those near the blast
  // are kept in plain grids (SampleGrid).
  const middleX = Math.round(at.x / terrainResolution),
    middleZ = Math.round(at.z / terrainResolution);
  const bases = new SampleGrid(middleX, middleZ),
    locals = new SampleGrid(middleX, middleZ),
    depths = new SampleGrid(middleX, middleZ);
  let dug = runtimeCutRelief(map)?.grid;
  const baseAt = (x: number, z: number) => {
    let base = bases.get(x, z);
    if (base !== base) {
      // baseGroundHeight, with the authored part remembered per vertex.
      base = map.sky
        ? baseGroundHeight(x * terrainResolution, z * terrainResolution, map)
        : vertexBaseHeight(x, z, map) + hillHeight(x * terrainResolution, z * terrainResolution, map);
      bases.set(x, z, base);
    }
    return base;
  };
  // The same height above the hillside (src/gallipoli-terrain.ts), equal to
  // the base on a map without one. The crater rules below shape the cut
  // relative to the slope it falls on; measured against absolute height, the
  // slope itself read as a ledge, and one bomb on a hillside cut a scar tens
  // of metres up it.
  const localAt = (x: number, z: number) => {
    let local = locals.get(x, z);
    if (local !== local) {
      local = baseAt(x, z) - hillHeight(x * terrainResolution, z * terrainResolution, map);
      locals.set(x, z, local);
    }
    return local;
  };
  const queue: { x: number; z: number }[] = [];
  const read = (x: number, z: number) => {
    let depth = depths.get(x, z);
    if (depth !== depth) {
      // Most ground has never been dug, and the grid says so without a text key.
      depth = neverCut(dug, x, z) ? 0 : (state.cuts[`${x},${z}`] ?? 0);
      depths.set(x, z, depth);
    }
    return depth;
  };
  const lower = (x: number, z: number, depth: number) => {
    const wx = x * terrainResolution,
      wz = z * terrainResolution;
    if (Math.abs(wx) >= map.width / 2 - 1 || Math.abs(wz) >= map.depth / 2 - 1) return;
    const base = baseAt(x, z);
    if (
      terrainAnchors.some((box) => Math.abs(wx - box.x) <= box.w / 2 && Math.abs(wz - box.z) <= box.d / 2 && (box.baseY ?? 0) <= base + 0.1)
    )
      return;
    // Never below 0.9 m under the hillside's own level.
    const limit = Math.max(0, localAt(x, z) + 0.9);
    const next = Math.min(limit, depth);
    if (next <= read(x, z) + 0.0001) return;
    edits.set(cellKey(x, z), next);
    depths.set(x, z, next);
    queue.push({ x, z });
  };
  const shape = profile.craterVariation
    ? craterShape(at, state.craters.length + 1, profile.craterRadius, profile.craterDepth, profile.craterVariation)
    : undefined;
  const r = shape?.reach ?? profile.craterRadius;
  const radial = shape ? craterSampler(shape) : (dx: number, dz: number) => Math.hypot(dx, dz) / r;
  if (r > 0 && profile.craterDepth > 0)
    for (let x = Math.ceil((at.x - r) / terrainResolution); x <= Math.floor((at.x + r) / terrainResolution); x++)
      for (let z = Math.ceil((at.z - r) / terrainResolution); z <= Math.floor((at.z + r) / terrainResolution); z++) {
        const wx = x * terrainResolution,
          wz = z * terrainResolution;
        const q = radial(wx - at.x, wz - at.z);
        if (q >= 1) continue;
        const surface = groundHeight(wx, wz, map);
        const standoff = Math.abs(at.y - surface);
        if (standoff >= profile.terrainReach || ray(at, { x: wx, y: surface + 0.025, z: wz }) < 0.995) continue;
        const depth = (shape?.depth ?? profile.craterDepth) * (1 - standoff / profile.terrainReach) * (1 - q ** 2) ** (shape ? 1.7 : 2);
        lower(x, z, read(x, z) + depth);
      }
  let wallSamples = 0,
    wallX = 0,
    wallZ = 0;
  if (r > 0 && profile.bankDepth && map.terrain) {
    // A ray's first contact lies between the blast and its sample, inside
    // this square: only boxes over it can be the roof or screen it struck.
    const over = map.boxes.filter((b) => Math.abs(at.x - b.x) <= b.w / 2 + 0.04 + r && Math.abs(at.z - b.z) <= b.d / 2 + 0.04 + r);
    for (let x = Math.ceil((at.x - r) / terrainResolution); x <= Math.floor((at.x + r) / terrainResolution); x++)
      for (let z = Math.ceil((at.z - r) / terrainResolution); z <= Math.floor((at.z + r) / terrainResolution); z++) {
        const wx = x * terrainResolution,
          wz = z * terrainResolution;
        const distance = Math.hypot(wx - at.x, wz - at.z);
        const q = radial(wx - at.x, wz - at.z);
        const top = groundHeight(wx, wz, map);
        if (distance < 0.05 || q >= 1 || top < at.y + 0.2) continue;
        const to = { x: wx, y: at.y, z: wz };
        const f = ray(at, to);
        if (f >= 0.999) continue;
        const dx = (wx - at.x) / distance,
          dz = (wz - at.z) / distance;
        const hit = { x: at.x + (wx - at.x) * f, z: at.z + (wz - at.z) * f };
        // First contact must be exposed earth (or its recessed lining), not a roof/screen.
        if (
          over.some(
            (b) =>
              Math.abs(hit.x - b.x) <= b.w / 2 + 0.04 &&
              Math.abs(hit.z - b.z) <= b.d / 2 + 0.04 &&
              at.y >= (b.baseY ?? 0) - 0.04 &&
              at.y <= (b.baseY ?? 0) + b.h + 0.04 &&
              !b.id?.startsWith("lining-"),
          )
        )
          continue;
        const before = groundHeight(hit.x - dx * 0.2, hit.z - dz * 0.2, map);
        const behind = groundHeight(hit.x + dx * 0.2, hit.z + dz * 0.2, map);
        if (before > at.y + 0.08 || behind < at.y + 0.15) continue;
        const amount = profile.bankDepth * Math.sqrt(Math.max(0, 1 - q ** 2));
        const previous = read(x, z);
        lower(x, z, previous + amount);
        if (read(x, z) > previous + 0.0001) {
          wallSamples++;
          wallX += wx;
          wallZ += wz;
        }
      }
  }
  // Blasts cut wire belt segments within reach (about 1.8 m for a shell, 1.4 m
  // for a grenade: shellfire was poor at clearing wire); flame does not.
  const cutReach = profile.kind === "flame" ? 0 : (profile.wireReach ?? Math.min(2.5, profile.radius * 0.2)),
    wire: string[] = [];
  for (const b of map.wireBelts ?? []) {
    if (state.wire?.[b.id]) continue;
    const dx = Math.max(0, Math.abs(at.x - b.x) - b.w / 2),
      dz = Math.max(0, Math.abs(at.z - b.z) - b.d / 2);
    if (Math.hypot(dx, dz) < cutReach) wire.push(b.id);
  }
  for (const id of wire) (state.wire ??= {})[id] = true;
  const directCuts = new Set(edits.keys());
  // This blast's own carve: still "this blast's cuts" to the traverse
  // collapse below when the settling runs a tick later (deferred, below).
  const carveCells = new Set(directCuts);
  // Relax the bowl outward as repeated hits deepen it. Preserve existing steep
  // trench walls, but don't introduce unwalkable slopes on one continuous surface.
  let relaxed = 0;
  const relax = () => {
    for (; relaxed < queue.length; relaxed++) {
      const { x, z } = queue[relaxed];
      const base = localAt(x, z);
      const height = base - read(x, z);
      for (const [dx, dz] of sides) {
        const nx = x + dx,
          nz = z + dz;
        const neighborBase = localAt(nx, nz);
        if (Math.abs(neighborBase - base) > 0.3) {
          const high = base > neighborBase ? { x, z, base } : { x: nx, z: nz, base: neighborBase };
          const low = Math.min(base, neighborBase);
          const touched = directCuts.has(cellKey(x, z)) || directCuts.has(cellKey(nx, nz));
          // Only an actual blast contact may crumble an authored ledge. Let a
          // struck firing step blend into its floor, but keep remote bank faces.
          const stepLip = !!shape && high.base <= 1.1 && low >= -0.1;
          // Preserve intact trench faces; smooth across a bank only after it is cut down.
          if (!touched || (!stepLip && (read(high.x, high.z) <= 0 || high.base - read(high.x, high.z) > low + 0.23))) continue;
          const lowHeight = Math.max(-0.9, base > neighborBase ? neighborBase - read(nx, nz) : base - read(x, z));
          // A column may collapse after its low neighbor was already processed.
          // Revisit the high side too, so the newly opened lip joins the floor.
          lower(high.x, high.z, high.base - (lowHeight + terrainResolution * 0.45));
        }
        const maxHeight = height + terrainResolution * 0.45;
        if (neighborBase - read(nx, nz) > maxHeight + 0.0001) lower(nx, nz, neighborBase - maxHeight);
      }
    }
  };
  const settle = () => {
    relax();
    if (shape && (edits.size || carveCells.size)) {
      // Blast-damaged, narrow earth traverses should slump, rather than leave a
      // tall sheet between two excavated sides. Freeze the eligible footprint:
      // collapse must never march along an untouched trench wall.
      const eligible: { x: number; z: number }[] = [],
        looked = new SampleGrid(middleX, middleZ);
      for (const { x, z } of queue)
        for (const [dx, dz] of selfAndSides) {
          const nx = x + dx,
            nz = z + dz;
          if (looked.get(nx, nz) === 1) continue;
          looked.set(nx, nz, 1);
          // Low ground is no traverse.
          if (localAt(nx, nz) >= 1.1) eligible.push({ x: nx, z: nz });
        }
      const surface = (x: number, z: number) => Math.max(-0.9, localAt(x, z) - read(x, z));
      // Five samples span 1.25 m on each side: a damaged strip narrower than
      // 2.5 m cannot keep a near-vertical crest > 0.75 m above both shoulders.
      for (let pass = 0; pass < 3; pass++) {
        let changed = false;
        for (const { x, z } of eligible) {
          const base = localAt(x, z);
          for (const [dx, dz] of [
            [5, 0],
            [0, 5],
          ]) {
            const shoulder = Math.max(surface(x - dx, z - dz), surface(x + dx, z + dz));
            if (surface(x, z) - shoulder <= 0.75) continue;
            // An untouched authored traverse is stable. Require erosion of this
            // sample or newly lost support on at least one sampled shoulder.
            if (
              read(x, z) < 0.15 &&
              !edits.has(cellKey(x - dx, z - dz)) &&
              !carveCells.has(cellKey(x - dx, z - dz)) &&
              !edits.has(cellKey(x + dx, z + dz)) &&
              !carveCells.has(cellKey(x + dx, z + dz))
            )
              continue;
            const before = read(x, z);
            lower(x, z, base - (shoulder + terrainResolution * 0.45));
            if (read(x, z) > before + 0.0001) {
              directCuts.add(cellKey(x, z));
              changed = true;
            }
          }
        }
        if (!changed) break;
        relax();
      }
    }
    if (profile.slump && map.terrain && wallSamples >= slumpRules.minSamples) {
      // From the middle of the bite, toward the blast: the foot of the wall.
      const cx = wallX / wallSamples,
        cz = wallZ / wallSamples;
      const away = Math.hypot(at.x - cx, at.z - cz) || 1;
      const fx = cx + ((at.x - cx) / away) * slumpRules.out,
        fz = cz + ((at.z - cz) / away) * slumpRules.out;
      const top = map.terrain.bankHeight - slumpRules.clearance,
        rad = slumpRules.radius;
      const cells: { x: number; z: number; q: number }[] = [];
      // The trench floor: the lowest authored ground under the mound.
      let floor = Infinity;
      for (let x = Math.ceil((fx - rad) / terrainResolution); x <= Math.floor((fx + rad) / terrainResolution); x++)
        for (let z = Math.ceil((fz - rad) / terrainResolution); z <= Math.floor((fz + rad) / terrainResolution); z++) {
          const wx = x * terrainResolution,
            wz = z * terrainResolution;
          if (Math.abs(wx) >= map.width / 2 - 1 || Math.abs(wz) >= map.depth / 2 - 1) continue;
          const q = Math.hypot(wx - fx, wz - fz) / rad;
          if (q >= 1) continue;
          cells.push({ x, z, q });
          floor = Math.min(floor, localAt(x, z));
        }
      const mound = new Map<number, { x: number; z: number; h: number }>();
      for (const { x, z, q } of cells) {
        // Only the trench floor fills; firing steps and bank tops stay put.
        if (localAt(x, z) > floor + 0.3) continue;
        const surface = localAt(x, z) - read(x, z);
        const target = Math.min(top, floor + slumpRules.height * (1 - q * q) ** 1.5);
        if (target > surface + 0.01) mound.set(cellKey(x, z), { x, z, h: target });
      }
      // Keep every edge of the mound walkable: no cell may stand more than
      // `step` above a neighbour. Loose earth runs down into a fresh crater or
      // cut beside it (filling it as a ramp, out to twice the mound's radius);
      // past that the mound is lowered instead.
      const height = (x: number, z: number) => mound.get(cellKey(x, z))?.h ?? localAt(x, z) - read(x, z);
      const spill = (rad * 2) ** 2;
      for (let pass = 0, changed = true; changed && pass < 16; pass++) {
        changed = false;
        for (const cell of [...mound.values()])
          for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const nx = cell.x + dx,
              nz = cell.z + dz,
              below = height(nx, nz);
            if (cell.h <= below + slumpRules.step + 1e-6) continue;
            const wx = nx * terrainResolution,
              wz = nz * terrainResolution;
            if ((wx - fx) ** 2 + (wz - fz) ** 2 < spill) {
              const fill = mound.get(cellKey(nx, nz));
              if (fill) fill.h = cell.h - slumpRules.step;
              else mound.set(cellKey(nx, nz), { x: nx, z: nz, h: cell.h - slumpRules.step });
            } else cell.h = below + slumpRules.step;
            changed = true;
          }
      }
      // Whatever spilling could not settle, lower.
      for (let pass = 0, changed = true; changed && pass < 16; pass++) {
        changed = false;
        for (const cell of mound.values()) {
          const low = Math.min(
            height(cell.x + 1, cell.z),
            height(cell.x - 1, cell.z),
            height(cell.x, cell.z + 1),
            height(cell.x, cell.z - 1),
          );
          if (cell.h > low + slumpRules.step + 1e-6) {
            cell.h = low + slumpRules.step;
            changed = true;
          }
        }
      }
      for (const { x, z, h } of mound.values()) if (h > localAt(x, z) - read(x, z) + 0.01) edits.set(cellKey(x, z), localAt(x, z) - h);
    }
  };
  // The banks that hold a flood in stay standing (src/standing-water.ts).
  const keepBanks = () => {
    const blown = mineBlown(map);
    for (const [cell, carved] of edits) {
      const x = Math.floor(cell / cellStride) - cellOffset,
        z = (cell % cellStride) - cellOffset,
        wx = x * terrainResolution,
        wz = z * terrainResolution,
        base = baseAt(x, z),
        was = state.cuts[`${x},${z}`] ?? 0,
        held = Math.min(base - was, heldGround(map, wx, wz, blown));
      if (base - carved >= held) continue;
      if (base - held <= was + 1e-6) edits.delete(cell);
      else edits.set(cell, base - held);
    }
  };
  const commit = (objects: DestructionChange["objects"], wire: string[], first: boolean): DestructionChange | null => {
    // A shell into the canal throws up water, not a crater: its bed and quay
    // edges stay as they are, so a swimmer can always reach the steps.
    if (map.canal)
      for (const cell of [...edits.keys()])
        if (
          canalDepthInto(
            (Math.floor(cell / cellStride) - cellOffset) * terrainResolution,
            ((cell % cellStride) - cellOffset) * terrainResolution,
            map,
          ) > -1.5
        )
          edits.delete(cell);
    if (map.flood) keepBanks();
    if (!edits.size && !objects.length && !wire.length) return null;
    const patches = new Set<string>(),
      patched = new Set<number>();
    const bounds: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
    let reach = r;
    const terrain: DestructionChange["terrain"] = [],
      cells: number[] = [];
    // In rows, not the order the slope gave way in, so that they travel as long runs.
    for (const [cell, carved] of [...edits].sort((a, b) => a[0] - b[0])) {
      const x = Math.floor(cell / cellStride) - cellOffset,
        z = (cell % cellStride) - cellOffset,
        key = `${x},${z}`,
        // To the millimetre, as it travels to co-op pages (src/coop/protocol.ts
        // wireChange): both ends stand on exactly the same ground.
        depth = Math.round(carved * 1000) / 1000 || 0;
      terrain.push({ key, depth });
      cells.push(x, z, depth);
      state.cuts[key] = depth;
      if (shape) reach = Math.max(reach, Math.hypot(x * terrainResolution - at.x, z * terrainResolution - at.z));
      bounds[0] = Math.min(bounds[0], x * terrainResolution);
      bounds[1] = Math.max(bounds[1], x * terrainResolution);
      bounds[2] = Math.min(bounds[2], z * terrainResolution);
      bounds[3] = Math.max(bounds[3], z * terrainResolution);
      for (let dx = -1; dx <= 1; dx += 2)
        for (let dz = -1; dz <= 1; dz += 2) {
          const px = Math.floor(((x + dx) * terrainResolution) / terrainPatchSize),
            pz = Math.floor(((z + dz) * terrainResolution) / terrainPatchSize),
            patch = cellKey(px, pz);
          if (patched.has(patch)) continue;
          patched.add(patch);
          patches.add(`${px},${pz}`);
        }
    }
    if (edits.size) {
      const previous = state.terrainRevision ?? state.revision;
      state.terrainRevision = previous + 1;
      recordTerrainChange(state, previous, bounds);
      updateTerrainCutGrid(map, previous, cells);
    }
    const failingBefore = new Set(Object.keys(state.failing ?? {}));
    // Walls this blast itself broke (not what fell after): a round hole through them.
    const breaks = first
      ? wallBreakAt(
          map,
          objects.filter((o) => o.stage === 2 && state.objects[o.id]?.stage !== 2).map((o) => o.id),
          at,
          profile,
        )
      : null;
    if (breaks) notePresets(map, breaks);
    const collapses = applyCoverChanges(map, objects, at, edits.size ? bounds : undefined);
    if (breaks) breakWalls(map, breaks, objects);
    const failing = Object.keys(state.failing ?? {}).filter((id) => !failingBefore.has(id));
    const crater =
      first && edits.size
        ? {
            id: state.craters.length + 1,
            ...at,
            radius: reach,
            depth: shape?.depth ?? profile.craterDepth,
            ...(shape ? { shape } : {}),
          }
        : null;
    if (crater) state.craters.push(crater);
    for (const key of patches) state.patches[key] = true;
    state.revision++;
    return {
      revision: state.revision,
      // "settle": the second half of a crater (below), with no blast of its own.
      kind: first ? profile.kind : "settle",
      wallSamples: first ? wallSamples : 0,
      ...(breaks ? { breaks } : {}),
      ...(collapses.length ? { collapses } : {}),
      ...(failing.length ? { failing } : {}),
      ...(wire.length ? { wire } : {}),
      // Cutting wire alone changes no collision geometry.
      geometry: edits.size > 0 || objects.length > 0,
      at: { ...at },
      crater,
      terrain,
      objects,
      patches: [...patches],
    };
  };
  // In a battle a shell's crater settles a tick after it is carved
  // (settleLater): the slope relaxing and traverse collapse are half the work
  // of a big crater, 20-70 ms for a stray shell's in all (2026-12-09), and
  // done on the impact tick together they were a server stall.
  if (settleLater && queue.length) {
    const carved = commit(objects, wire, true);
    edits.clear();
    depths.clear();
    settleLater(() => {
      relaxed = 0;
      dug = runtimeCutRelief(map)?.grid;
      settle();
      return commit([], [], false);
    });
    return carved;
  }
  settle();
  return commit(objects, wire, true);
}

const footedKinds: Box["kind"][] = ["sandbag", "wood", "gun", "masonry", "concrete"];
// Freestanding cover that was set on the ground when the map was made.
function footed(o: Destructible) {
  const b = o.original;
  return !o.lining && !b.architecture && !b.farmProp && !b.supports && !b.founded && !b.walkable && footedKinds.includes(b.kind);
}
// Points under a box's footprint: its centre, then both long edges every 1.5 m
// or less (corners included), inset a little from the faces.
function footprintSamples(b: Box) {
  const hx = (b.w / 2) * 0.85,
    hz = (b.d / 2) * 0.85,
    alongX = b.w >= b.d,
    length = alongX ? hx : hz;
  const steps = Math.max(1, Math.ceil((2 * length) / 1.5)),
    out = [{ x: b.x, z: b.z }];
  for (let i = 0; i <= steps; i++) {
    const t = -length + (2 * length * i) / steps;
    for (const side of [-1, 1]) out.push(alongX ? { x: b.x + t, z: b.z + side * hz } : { x: b.x + side * hx, z: b.z + t });
  }
  return out;
}
/** Whether a footed box still stands where it is, settles to a lower base, or goes. */
export function footingVerdict(map: MapDefinition, b: Box, gapLimit: number): "stands" | "gone" | number {
  const base = b.baseY ?? 0,
    samples = footprintSamples(b);
  // Raised on something else when the map was made (a firing step, another box): not ours to settle.
  if (base > Math.max(...samples.map((p) => baseGroundHeight(p.x, p.z, map))) + 0.2) return "stands";
  const ground = samples.map((p) => groundHeight(p.x, p.z, map));
  const open = ground.filter((g) => base - g > gapLimit).length;
  if (base - ground[0] > gapLimit || open * 2 > samples.length) return "gone";
  // An axis-aligned box can't tilt: it beds down to the mean of the ground
  // under it, dug in at the high side, and goes if that still leaves it
  // hanging well out over the hole.
  const bed = ground.reduce((n, g) => n + g, 0) / ground.length;
  if (bed >= base - 0.05) return "stands";
  return bed - Math.min(...ground) > gapLimit * 1.5 ? "gone" : bed;
}

export function setCoverDamage(map: MapDefinition, object: Destructible, change: DestructionChange["objects"][number]) {
  object.hp = change.hp;
  object.stage = change.stage as 0 | 1 | 2;
  const box = map.boxes.find((b) => b.id === object.id);
  if (box && object.stage === 1 && !box.architecture) {
    box.h = object.original.h * 0.6;
    invalidateCoverLookup(map);
  }
  if (object.stage === 2) map.boxes = map.boxes.filter((b) => b.id !== object.id);
}

/** So strong that only a script brings it down (src/phase-scenes.ts): no blast, and no hole dug under it. */
export const scriptedHp = 1e6;

export function applyCoverChanges(
  map: MapDefinition,
  changes: DestructionChange["objects"],
  at: Point,
  bounds?: [number, number, number, number],
  // Filled with the pieces a collapse or a felled tree left.
  raised: string[] = [],
  // A landmark's fall lays its own (src/lay-pieces.ts).
  rubble = true,
) {
  const state = map.destruction!;
  const collapses: string[] = [];
  const apply = (change: DestructionChange["objects"][number]) => {
    const object = state.objects[change.id];
    const was = object.stage;
    setCoverDamage(map, object, change);
    if (object.original.architecture && was !== 2 && object.stage === 2) {
      collapses.push(object.id);
      notePreset(map, object.id, at);
    }
    if (!object.original.architecture && isStructure(object.original) && was !== 2 && object.stage === 2) {
      collapses.push(object.id);
      for (const part of rubble ? collapsedStructureParts(map, object) : []) {
        const hp = 110;
        addDestructible(state, {
          id: part.id!,
          original: shapedBox(part),
          hp,
          maxHp: hp,
          stage: 0,
          lining: false,
        });
        map.boxes.push(shapedBox(part));
        changes.push({ id: part.id!, hp, stage: 0 });
        raised.push(part.id!);
      }
    }
    if (object.original.kind === "tree" && was !== 2 && object.stage === 2) {
      for (const part of fallenTreeParts(map, object, at)) {
        const hp = part.kind === "log" ? 90 : 60;
        addDestructible(state, {
          id: part.id!,
          original: shapedBox(part),
          hp,
          maxHp: hp,
          stage: 0,
          lining: false,
        });
        map.boxes.push(shapedBox(part));
        changes.push({ id: part.id!, hp, stage: 0 });
        raised.push(part.id!);
      }
    }
  };
  for (const change of changes.slice()) apply(change);
  const collapseUnsupportedRoofs = () => {
    for (const roof of destructibles(state).roofs) {
      if (roof.stage === 2) continue;
      const remaining = roof.original.supports!.filter((id) => {
        const support = state.objects[id];
        return (
          support &&
          support.stage !== 2 &&
          (support.original.baseY ?? 0) + support.original.h * (support.stage === 1 ? 0.6 : 1) >= (roof.original.baseY ?? 0) - 0.1
        );
      }).length;
      // A piece that only ever stood on one thing needs just that.
      if (remaining < Math.min(2, roof.original.supports!.length)) {
        const change = { id: roof.id, hp: 0, stage: 2 };
        changes.push(change);
        apply(change);
      }
    }
  };
  collapseUnsupportedRoofs();
  if (map.buildings) settleBuildings(map, changes, apply, rubble);
  const dropFragments = () => {
    for (const id of orphanFragments(map)) {
      const change = { id, hp: 0, stage: 2 };
      changes.push(change);
      apply(change);
    }
    settlePresets(map, changes, (piece) => {
      const id = piece.id!;
      addDestructible(state, { id, original: { ...piece, maxHp: scriptedHp }, hp: scriptedHp, maxHp: scriptedHp, stage: 0, lining: false });
      map.boxes.push({ ...piece });
      changes.push({ id, hp: scriptedHp, stage: 0 });
    });
  };
  if (!bounds) {
    dropFragments();
    return collapses;
  }
  // Only what stands on the dug ground, then the pieces that fell in the
  // meantime. (A crater used to look through every object on the map.)
  const { all } = destructibles(state),
    standing = all.length,
    near = destructiblesWithin(state, bounds[0] - 0.5, bounds[1] + 0.5, bounds[2] - 0.5, bounds[3] + 0.5);
  for (let i = 0; i < near.length + all.length - standing; i++) {
    const object = i < near.length ? near[i] : all[standing + i - near.length];
    if (object.stage === 2 || object.maxHp >= scriptedHp) continue;
    const b = object.original;
    if (
      b.x + b.w / 2 + 0.5 < bounds[0] ||
      b.x - b.w / 2 - 0.5 > bounds[1] ||
      b.z + b.d / 2 + 0.5 < bounds[2] ||
      b.z - b.d / 2 - 0.5 > bounds[3]
    )
      continue;
    if (b.architecture && !b.supports && groundHeight(b.x, b.z, map) < (b.baseY ?? 0) - 0.45) {
      const change = { id: object.id, hp: 0, stage: 2 };
      changes.push(change);
      apply(change);
      continue;
    }
    // A blast can excavate beneath cover that was shielded from its pressure.
    // Store the ground footing separately from raised fence rails so unsupported
    // farm props disappear with their colliders rather than hanging over holes.
    if (b.farmProp && groundHeight(b.x, b.z, map) < (b.footingY ?? b.baseY ?? 0) - 0.3) {
      const change = { id: object.id, hp: 0, stage: 2 as const };
      changes.push(change);
      apply(change);
      continue;
    }
    // Cover standing on the ground (sandbags, timber, a gun, a pillbox's
    // walls) settles onto what a crater left under it, or goes when the hole
    // takes the ground from under its middle or most of its footprint.
    if (footed(object)) {
      const verdict = footingVerdict(map, b, isStructure(b) ? 0.45 : 0.3);
      if (verdict === "gone") {
        const change = { id: object.id, hp: 0, stage: 2 };
        changes.push(change);
        apply(change);
        continue;
      }
      if (verdict !== "stands") {
        b.baseY = verdict;
        const box = map.boxes.find((q) => q.id === b.id);
        if (box) box.baseY = verdict;
        invalidateCoverLookup(map);
        if (!changes.some((q) => q.id === b.id)) changes.push({ id: object.id, hp: object.hp, stage: object.stage });
      }
      if (!isStructure(b)) continue;
    }
    // A fallen log or a pit prop beds down into the hole under it.
    if (b.kind === "log" && !b.supports && !b.architecture) {
      const verdict = footingVerdict(map, b, Infinity);
      if (typeof verdict === "number") {
        b.baseY = verdict;
        const box = map.boxes.find((q) => q.id === b.id);
        if (box) box.baseY = verdict;
        invalidateCoverLookup(map);
        if (!changes.some((q) => q.id === b.id)) changes.push({ id: object.id, hp: object.hp, stage: object.stage });
      }
      continue;
    }
    if (isStructure(b) || b.kind === "rubble") {
      const ground = groundHeight(b.x, b.z, map);
      if (isStructure(b) && !b.supports && ground < (b.baseY ?? 0) - 0.45) {
        const change = { id: object.id, hp: 0, stage: 2 };
        changes.push(change);
        apply(change);
      } else if (b.kind === "rubble") {
        const levels = [
          ground,
          groundHeight(b.x - b.w / 2, b.z, map),
          groundHeight(b.x + b.w / 2, b.z, map),
          groundHeight(b.x, b.z - b.d / 2, map),
          groundHeight(b.x, b.z + b.d / 2, map),
        ];
        if (Math.max(...levels) - Math.min(...levels) > 0.45) {
          const change = { id: object.id, hp: 0, stage: 2 };
          changes.push(change);
          apply(change);
        } else if (Math.abs((b.baseY ?? 0) - Math.min(...levels)) > 0.05) {
          b.baseY = Math.min(...levels) - 0.03;
          const box = map.boxes.find((q) => q.id === b.id);
          if (box) box.baseY = b.baseY;
          invalidateCoverLookup(map);
          if (!changes.some((q) => q.id === b.id)) changes.push({ id: object.id, hp: object.hp, stage: object.stage });
        }
      }
      continue;
    }
    if (object.lining) {
      const backingDirection = baseGroundHeight(b.x - 0.25, b.z, map) > baseGroundHeight(b.x + 0.25, b.z, map) ? -1 : 1;
      const x = b.x + backingDirection * 0.25;
      // Lining decorates the retaining earth; it is not a freestanding wall.
      // Remove a metre-wide panel once excavation removes its backing, even
      // when that backing shielded the wood from the initial blast damage.
      if (
        [-0.35, 0, 0.35].some((fraction) => {
          const z = b.z + b.d * fraction;
          return baseGroundHeight(x, z, map) - groundHeight(x, z, map) > 0.25;
        })
      ) {
        const change = { id: object.id, hp: 0, stage: 2 };
        const previous = changes.find((c) => c.id === object.id);
        if (previous) Object.assign(previous, change);
        else changes.push(change);
        apply(change);
        continue;
      }
    }
    if (!["tree", "brush", "log", "stump"].includes(b.kind)) continue;
    const ground = b.kind === "log" ? timberSupport(map, b) : groundHeight(b.x, b.z, map);
    if ((b.kind === "tree" && ground < (b.baseY ?? 0) - 0.45) || (b.kind === "brush" && ground < (b.baseY ?? 0) - 0.12)) {
      const change = { id: object.id, hp: 0, stage: 2 };
      changes.push(change);
      apply(change);
    } else if (["log", "stump"].includes(b.kind) && Math.abs((b.baseY ?? 0) - ground) > 0.02) {
      b.baseY = ground;
      const box = map.boxes.find((q) => q.id === object.id);
      if (box) box.baseY = ground;
      invalidateCoverLookup(map);
      if (!changes.some((c) => c.id === object.id)) changes.push({ id: object.id, hp: object.hp, stage: object.stage });
    }
  }
  collapseUnsupportedRoofs();
  if (map.buildings) settleBuildings(map, changes, apply);
  dropFragments();
  return collapses;
}

// A swing span swung shut across the canal: its deck becomes ground.
export function closeSwing(map: MapDefinition, id: string, at: Point): DestructionChange | null {
  const state = map.destruction;
  if (!state || state.swings?.[id]) return null;
  (state.swings ??= {})[id] = true;
  state.revision++;
  return { revision: state.revision, kind: "swing", at: { ...at }, crater: null, terrain: [], objects: [], patches: [], swings: [id] };
}
// A tank rolling over wire belt segments flattens them, or a sapper cuts one
// through ("cut"). Changes no collision.
export function crushWire(map: MapDefinition, ids: string[], at: Point, gapFor?: "blue" | "red"): DestructionChange | null {
  const state = map.destruction;
  if (!state || !ids.length) return null;
  markCut(state, ids, gapFor);
  state.revision++;
  return {
    revision: state.revision,
    kind: gapFor ? "cut" : "tank",
    geometry: false,
    at: { ...at },
    crater: null,
    terrain: [],
    objects: [],
    patches: [],
    wire: [...ids],
    ...(gapFor ? { gapFor } : {}),
  };
}
function markCut(state: DestructionState, ids: readonly string[], gapFor?: "blue" | "red") {
  for (const id of ids) {
    (state.wire ??= {})[id] = true;
    if (gapFor) (state.gaps ??= {})[id] = gapFor;
  }
}

/** A piece as it lies on the ground there now, or at the height it was given. */
export const laidPiece = (map: MapDefinition, box: Box): Box =>
  shapedBox({ ...box, baseY: box.baseY ?? groundHeight(box.x, box.z, map) - 0.05 });
/** Lays a piece of new cover down. */
export function layPiece(map: MapDefinition, box: Box, hp: number) {
  const original = laidPiece(map, box);
  addDestructible(map.destruction!, { id: box.id!, original, hp, maxHp: hp, stage: 0, lining: false });
  map.boxes.push(shapedBox(original));
}

/** New wire on the ground. Slows whoever crosses it and changes no collision. */
export function layWire(map: MapDefinition, laid: WireSegment[]) {
  map.wireBelts = [...(map.wireBelts ?? []), ...laid];
}

export function damageVegetation(map: MapDefinition, at: Point, damage = 4): DestructionChange | null {
  const state = map.destruction;
  if (!state) return null;
  const box = map.boxes.find(
    (b) =>
      (["tree", "log", "stump"].includes(b.kind) || kitFurniture(b)) &&
      Math.abs(at.x - b.x) <= b.w / 2 + 0.06 &&
      Math.abs(at.z - b.z) <= b.d / 2 + 0.06 &&
      at.y >= (b.baseY ?? 0) - 0.06 &&
      at.y <= (b.baseY ?? 0) + b.h + 0.06,
  );
  const object = box && state.objects[box.id!];
  if (!object || object.stage === 2) return null;
  const hp = Math.max(0, object.hp - (kitFurniture(box) ? furnitureRoundDamage : damage)),
    stage = hp === 0 ? 2 : hp <= object.maxHp / 2 ? 1 : 0;
  const geometry = stage !== object.stage;
  const objects = [{ id: object.id, hp, stage }];
  const failingBefore = new Set(Object.keys(state.failing ?? {}));
  applyCoverChanges(map, objects, at);
  const failing = Object.keys(state.failing ?? {}).filter((id) => !failingBefore.has(id));
  state.revision++;
  return {
    revision: state.revision,
    kind: "rifle",
    at: { ...at },
    crater: null,
    terrain: [],
    objects,
    patches: [],
    geometry,
    ...(failing.length ? { failing } : {}),
  };
}

// Kit pieces fall a short, visible moment after losing their support, lowest
// first and a bounded number per tick, so a collapse reads as a building
// giving way and its settling work is spread over several ticks.
export const failuresPerTick = 48;
export function advanceStructuralFailures(map: MapDefinition, tick: number): DestructionChange | null {
  const state = map.destruction;
  if (!state) return null;
  state.tick = tick;
  const failing = state.failing;
  if (!failing) return null;
  const due = Object.keys(failing).filter((id) => failing[id] <= tick);
  if (!due.length) return null;
  const height = (id: string) => state.objects[id]?.original.baseY ?? 0;
  due.sort((a, b) => height(a) - height(b) || (a < b ? -1 : 1));
  const batch = due.slice(0, failuresPerTick);
  for (const id of batch) delete failing[id];
  const objects = batch.filter((id) => state.objects[id] && state.objects[id].stage !== 2).map((id) => ({ id, hp: 0, stage: 2 }));
  if (!objects.length) return null;
  const fallen = objects.map((o) => state.objects[o.id].original);
  const at = {
    x: fallen.reduce((n, b) => n + b.x, 0) / fallen.length,
    y: fallen.reduce((n, b) => n + (b.baseY ?? 0) + b.h / 2, 0) / fallen.length,
    z: fallen.reduce((n, b) => n + b.z, 0) / fallen.length,
  };
  const failingBefore = new Set(Object.keys(failing));
  const collapses = applyCoverChanges(map, objects, at);
  const started = Object.keys(failing).filter((id) => !failingBefore.has(id));
  state.revision++;
  return {
    revision: state.revision,
    kind: "collapse",
    ...(collapses.length ? { collapses } : {}),
    ...(started.length ? { failing: started } : {}),
    geometry: true,
    at,
    crater: null,
    terrain: [],
    objects,
    patches: [],
  };
}

// Co-op clients (src/coop/client.ts) replay the server's changes on their own
// copy of the map, in order, so craters, cut wire, broken cover and collapsed
// buildings match the server's. The terrain edits are copied exactly; cover
// goes through the same rules the server ran (applyCoverChanges), so the parts
// a collapse or a felled tree leaves, and settled logs and rubble, come out the
// same on both sides from the same map.
export function replayDestruction(map: MapDefinition, change: DestructionChange, tick?: number) {
  const state = map.destruction;
  if (!state || change.revision <= state.revision) return false;
  if (tick !== undefined) state.tick = tick;
  // The ground here stands as it stood on the server, so this is the same earth.
  if (change.mine && !change.terrain.length) change.terrain = tileCells(map, change.mine);
  if (change.terrain.length) {
    const cells = cutCells(change.terrain);
    const bounds: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [i, { key, depth }] of change.terrain.entries()) {
      state.cuts[key] = depth;
      const x = cells[i * 3] * terrainResolution,
        z = cells[i * 3 + 1] * terrainResolution;
      bounds[0] = Math.min(bounds[0], x);
      bounds[1] = Math.max(bounds[1], x);
      bounds[2] = Math.min(bounds[2], z);
      bounds[3] = Math.max(bounds[3], z);
    }
    const previous = state.terrainRevision ?? state.revision;
    state.terrainRevision = previous + 1;
    recordTerrainChange(state, previous, bounds);
    updateTerrainCutGrid(map, previous, cells);
    replayCover(map, change, bounds);
  } else if (change.objects.length) replayCover(map, change);
  if (change.laid) layWire(map, change.laid);
  markCut(state, change.wire ?? [], change.gapFor);
  for (const id of change.swings ?? []) (state.swings ??= {})[id] = true;
  if (change.fell) (state.fell ??= {})[change.fell] = true;
  if (change.crater && !state.craters.some((c) => c.id === change.crater!.id)) state.craters.push({ ...change.crater });
  for (const key of change.patches) state.patches[key] = true;
  state.revision = change.revision;
  return true;
}

// Pieces the server's rules made during this change (a collapse's parts) are
// made again here by the same rules; then they take the server's values.
function replayCover(map: MapDefinition, change: DestructionChange, bounds?: [number, number, number, number]) {
  const objects = map.destruction!.objects;
  const known = change.objects.filter((o) => objects[o.id]);
  const raised: string[] = [];
  if (change.breaks) notePresets(map, change.breaks);
  // Only edges left of a bay are laid without a hit (src/wall-presets.ts).
  else if (change.objects.some((o) => o.id.endsWith("~0") && !objects[o.id])) map.destruction!.presetWalls = true;
  applyCoverChanges(
    map,
    known.map((o) => ({ ...o })),
    change.at,
    bounds,
    raised,
    change.kind !== "landmark",
  );
  // A heap the server's rules didn't raise, on a slope just too steep to hold one.
  const extra = raised.filter((id) => !change.objects.some((o) => o.id === id));
  if (extra.length) {
    for (const id of extra) delete objects[id];
    map.boxes = map.boxes.filter((b) => !b.id || !extra.includes(b.id));
    destructibleLists.delete(objects);
    invalidateCoverLookup(map);
  }
  if (change.breaks) breakWalls(map, change.breaks, []);
  // What a landmark leaves is in the map's own plan (src/lay-pieces.ts).
  if (change.fell)
    for (const { id, hp, stage } of change.objects) {
      const box = !objects[id] && stage < 2 ? map.moment?.leaves.find((b) => b.id === id) : undefined;
      if (box) layPiece(map, box, hp);
    }
  for (const o of change.objects) {
    const object = objects[o.id];
    if (!object || (object.hp === o.hp && object.stage === o.stage)) continue;
    const gone = object.stage === 2;
    setCoverDamage(map, object, o);
    // The rules here knocked down a piece the server's left standing: stand it up again.
    if (gone && object.stage !== 2 && !map.boxes.some((b) => b.id === o.id)) {
      const b = object.original;
      map.boxes.push({ ...b, h: object.stage === 1 && !b.architecture ? b.h * 0.6 : b.h });
    }
  }
  for (const { id, maxHp, ...shape } of change.shapes ?? []) {
    let object = objects[id];
    const values = change.objects.find((o) => o.id === id);
    // A heap of rubble the replayed rules didn't raise here is laid down as the server has it.
    if (!object && values && values.stage !== 2) {
      object = { id, original: { id, ...shape }, hp: values.hp, maxHp, stage: values.stage as 0 | 1, lining: false };
      addDestructible(map.destruction!, object);
      map.boxes.push({ id, ...shape });
    }
    if (!object) continue;
    const box = map.boxes.find((b) => b.id === id);
    const h = box && object.stage === 1 && !object.original.architecture ? shape.h * 0.6 : shape.h;
    Object.assign(object.original, shape);
    // Its footprint moved: the cells of destructiblesNear are stale.
    destructibleLists.delete(map.destruction!.objects);
    if (box) Object.assign(box, shape, { h });
  }
}
