// What a round or a blast struck, as far as its look is concerned: the dust,
// chips and sparks it throws. Presentation only; nothing here feeds the sim.
import { floodSurface } from "./standing-water";
import { streamWater } from "./streams";
import { craterPonds } from "./no-mans-land";
import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import type { DebrisKind } from "./environment-effects";
import { mapTraits } from "./map-traits";

export type ImpactMaterial =
  "earth" | "mud" | "chalk" | "sand" | "stone" | "brick" | "concrete" | "wood" | "leaf" | "sandbag" | "metal" | "water" | "cloth";

// The ground each battlefield is fought over. Spring Offensive is Picardy
// chalk, Gallipoli's ridges sandy clay, Ypres wet Flanders clay; the forts
// and the airship have no open ground of their own.
export function groundMaterial(map: Pick<MapDefinition, "id">): ImpactMaterial {
  return mapTraits(map).ground ?? "earth";
}

// Flemish and Picardy farms were brick; Verdun's and the coast's stone.
const brickCountry = (map: Pick<MapDefinition, "id">) => !!mapTraits(map).brick;
export function boxMaterial(box: Box, map: Pick<MapDefinition, "id">): ImpactMaterial {
  switch (box.kind) {
    case "wood":
    case "tree":
    case "log":
    case "stump":
      return "wood";
    case "brush":
      return "leaf";
    case "sandbag":
      return "sandbag";
    case "wire":
    case "gun":
    case "container":
      return "metal";
    case "concrete":
    case "barrier":
    case "building":
      return "concrete";
    case "bunker": {
      const ground = mapTraits(map).ground;
      return ground === "metal" || ground === "stone" ? ground : "concrete";
    }
    case "rubble":
      if (mapTraits(map).ground === "chalk" && box.id?.startsWith("so-quarry")) return "chalk";
      return brickCountry(map) ? "brick" : "stone";
    case "masonry":
      return brickCountry(map) ? "brick" : "stone";
  }
}

// The chips a struck material throws, if any. Water, cloth and sandbags only
// puff; sand only throws clods under a blast (impactStyles gives it no chips).
export function impactDebris(material: ImpactMaterial): DebrisKind | null {
  switch (material) {
    case "earth":
    case "mud":
      return "earth";
    case "chalk":
      return "chalk";
    case "sand":
      return "sand";
    case "stone":
      return "stone";
    case "brick":
      return "brick";
    case "concrete":
      return "concrete";
    case "wood":
      return "wood";
    case "leaf":
      return "leaf";
    case "metal":
      return "metal";
    default:
      return null;
  }
}

// A 4 m grid over the boxes, rebuilt when the box list or the destruction
// revision changes, so a burst of machine-gun fire costs a few cells each.
const cellSize = 4,
  tolerance = 0.15;
const grids = new WeakMap<MapDefinition, { boxes: Box[]; length: number; revision: number; cells: Map<number, Box[]> }>();
const cellKey = (ix: number, iz: number) => (ix + 2048) * 4096 + iz + 2048;
function boxGrid(map: MapDefinition) {
  const revision = map.destruction?.revision ?? 0;
  let grid = grids.get(map);
  if (!grid || grid.boxes !== map.boxes || grid.length !== map.boxes.length || grid.revision !== revision) {
    const cells = new Map<number, Box[]>();
    for (const b of map.boxes)
      for (let ix = Math.floor((b.x - b.w / 2 - tolerance) / cellSize); ix <= Math.floor((b.x + b.w / 2 + tolerance) / cellSize); ix++)
        for (let iz = Math.floor((b.z - b.d / 2 - tolerance) / cellSize); iz <= Math.floor((b.z + b.d / 2 + tolerance) / cellSize); iz++) {
          const key = cellKey(ix, iz),
            bucket = cells.get(key);
          if (bucket) bucket.push(b);
          else cells.set(key, [b]);
        }
    grid = { boxes: map.boxes, length: map.boxes.length, revision, cells };
    grids.set(map, grid);
  }
  return grid;
}

// The box whose surface lies nearest the point, among those it touches.
export function struckBox(map: MapDefinition, at: Vec & { y: number }): Box | null {
  const cell = boxGrid(map).cells.get(cellKey(Math.floor(at.x / cellSize), Math.floor(at.z / cellSize)));
  let best: Box | null = null,
    bestGap = Infinity;
  for (const b of cell ?? []) {
    if (b.kind === "building" && b.model) continue;
    const base = b.baseY ?? 0;
    const dx = Math.abs(at.x - b.x) - b.w / 2,
      dz = Math.abs(at.z - b.z) - b.d / 2;
    const dy = Math.max(base - at.y, at.y - (base + b.h));
    if (dx > tolerance || dz > tolerance || dy > tolerance) continue;
    // Inside: how close to a face. Outside: how far from the box.
    const gap = dx <= 0 && dz <= 0 && dy <= 0 ? -Math.max(dx, dz, dy) : Math.max(dx, dz, dy);
    if (gap < bestGap) {
      best = b;
      bestGap = gap;
    }
  }
  return best;
}

export interface ImpactContext {
  // A soldier the round struck, or a tank's plates.
  soldier?: boolean;
  tank?: boolean;
}
export function impactSurface(map: MapDefinition, at: Vec & { y: number }, context: ImpactContext = {}): ImpactMaterial {
  if (context.tank) return "metal";
  if (context.soldier) return "cloth";
  const box = struckBox(map, at);
  if (box) return boxMaterial(box, map);
  const ground = groundHeight(at.x, at.z, map);
  if (Math.abs(at.y - ground) < 0.4)
    for (const pond of craterPonds(map))
      if (Math.hypot(at.x - pond.x, at.z - pond.z) < pond.radius * 0.8 && Math.abs(at.y - pond.y) < 0.25) return "water";
  if (map.flood) {
    const water = floodSurface(at.x, at.z, map);
    if (water !== undefined && water > ground && Math.abs(at.y - water) < 0.4) return "water";
  }
  if (map.streams) {
    const water = streamWater(at.x, at.z, map);
    if (water !== undefined && Math.abs(at.y - water) < 0.3) return "water";
  }
  return groundMaterial(map);
}

// How a struck surface puffs: dust colour and weight, and whether it sparks.
// Speeds are metres per second back out of the face; lift is the vertical
// acceleration (negative falls, as sand and mud do).
export interface ImpactStyle {
  color: [number, number, number];
  alpha: number;
  puffs: number;
  size: number;
  grow: number;
  life: number;
  speed: number;
  rise: number;
  lift: number;
  chips: number;
  spark?: boolean;
}
export const impactStyles: Record<ImpactMaterial, ImpactStyle> = {
  earth: {
    color: [0.45, 0.38, 0.29],
    alpha: 0.55,
    puffs: 2,
    size: 0.12,
    grow: 0.5,
    life: 0.9,
    speed: 1.6,
    rise: 1.2,
    lift: -0.4,
    chips: 1,
  },
  mud: { color: [0.3, 0.26, 0.2], alpha: 0.65, puffs: 2, size: 0.1, grow: 0.25, life: 0.6, speed: 1.4, rise: 1.6, lift: -3, chips: 1 },
  chalk: {
    color: [0.86, 0.84, 0.78],
    alpha: 0.6,
    puffs: 3,
    size: 0.14,
    grow: 0.65,
    life: 1.2,
    speed: 1.6,
    rise: 1.1,
    lift: -0.2,
    chips: 2,
  },
  sand: { color: [0.74, 0.64, 0.47], alpha: 0.5, puffs: 2, size: 0.12, grow: 0.6, life: 1, speed: 1.5, rise: 1.2, lift: -0.8, chips: 0 },
  stone: { color: [0.66, 0.63, 0.58], alpha: 0.55, puffs: 2, size: 0.1, grow: 0.45, life: 1, speed: 1.8, rise: 0.6, lift: -0.2, chips: 2 },
  brick: { color: [0.62, 0.42, 0.34], alpha: 0.6, puffs: 2, size: 0.1, grow: 0.5, life: 1.1, speed: 1.8, rise: 0.6, lift: -0.2, chips: 2 },
  concrete: {
    color: [0.72, 0.71, 0.68],
    alpha: 0.55,
    puffs: 2,
    size: 0.1,
    grow: 0.45,
    life: 1,
    speed: 1.8,
    rise: 0.6,
    lift: -0.2,
    chips: 1,
    spark: true,
  },
  wood: { color: [0.62, 0.52, 0.38], alpha: 0.35, puffs: 1, size: 0.08, grow: 0.3, life: 0.6, speed: 1.4, rise: 0.5, lift: -0.3, chips: 2 },
  leaf: { color: [0.45, 0.48, 0.32], alpha: 0.3, puffs: 1, size: 0.1, grow: 0.3, life: 0.7, speed: 1, rise: 0.4, lift: -0.5, chips: 2 },
  sandbag: { color: [0.7, 0.62, 0.47], alpha: 0.5, puffs: 2, size: 0.08, grow: 0.3, life: 1, speed: 0.4, rise: 0.1, lift: -1.4, chips: 0 },
  metal: {
    color: [0.4, 0.39, 0.37],
    alpha: 0.25,
    puffs: 1,
    size: 0.06,
    grow: 0.25,
    life: 0.5,
    speed: 1.2,
    rise: 0.4,
    lift: 0,
    chips: 0,
    spark: true,
  },
  water: { color: [0.82, 0.86, 0.88], alpha: 0.55, puffs: 3, size: 0.08, grow: 0.3, life: 0.5, speed: 0.4, rise: 2.6, lift: -6, chips: 0 },
  cloth: {
    color: [0.45, 0.42, 0.36],
    alpha: 0.3,
    puffs: 1,
    size: 0.08,
    grow: 0.25,
    life: 0.5,
    speed: 0.8,
    rise: 0.3,
    lift: -0.2,
    chips: 0,
  },
};

// Polish E1 PR 2: the wall faces a blast at `at` faces within `reach`, the
// nearest first: where on each face it is nearest (at blast height, kept on
// the face), the face's outward normal, and its material. Soft and loose
// things (wire, brush, trees, rubble heaps, logs) take no marks.
const unmarked = new Set<Box["kind"]>(["wire", "brush", "tree", "log", "stump", "rubble"]);
export function blastFaces(map: MapDefinition, at: Vec & { y: number }, reach: number, max = 4) {
  const grid = boxGrid(map),
    seen = new Set<Box>();
  const out: { on: Vec & { y: number }; normal: Vec & { y: number }; distance: number; material: ImpactMaterial }[] = [];
  for (let ix = Math.floor((at.x - reach) / cellSize); ix <= Math.floor((at.x + reach) / cellSize); ix++)
    for (let iz = Math.floor((at.z - reach) / cellSize); iz <= Math.floor((at.z + reach) / cellSize); iz++)
      for (const b of grid.cells.get(cellKey(ix, iz)) ?? []) {
        if (seen.has(b)) continue;
        seen.add(b);
        if (unmarked.has(b.kind) || (b.kind === "building" && b.model) || b.h < 0.35) continue;
        const base = b.baseY ?? 0;
        if (at.y > base + b.h + 0.5 || at.y < base - 1) continue;
        const px = Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, at.x)),
          pz = Math.max(b.z - b.d / 2, Math.min(b.z + b.d / 2, at.z));
        const dx = at.x - px,
          dz = at.z - pz,
          distance = Math.hypot(dx, dz);
        // Inside the footprint (a blast on a roof or floor) or out of reach.
        if (distance < 0.01 || distance > reach) continue;
        const alongX = Math.abs(dx) >= Math.abs(dz);
        const normal = alongX ? { x: Math.sign(dx), y: 0, z: 0 } : { x: 0, y: 0, z: Math.sign(dz) };
        // Keep the mark's centre in from the face's edges and its top.
        const inside = (v: number, mid: number, half: number) => Math.min(mid + half - 0.15, Math.max(mid - half + 0.15, v));
        const y = Math.max(base + 0.2, Math.min(base + b.h - 0.2, at.y + 0.5));
        const on = alongX
          ? { x: b.x + (normal.x * b.w) / 2, y, z: b.d > 0.3 ? inside(pz, b.z, b.d / 2) : b.z }
          : { x: b.w > 0.3 ? inside(px, b.x, b.w / 2) : b.x, y, z: b.z + (normal.z * b.d) / 2 };
        out.push({ on, normal, distance, material: boxMaterial(b, map) });
      }
  return out.sort((a, b) => a.distance - b.distance).slice(0, max);
}
// The face of `box` nearest a point on or near it: the point moved onto that
// face (kept `margin` in from its edges) and the face's outward normal.
export function nearestFace(box: Box, at: Vec & { y: number }, margin = 0.04) {
  const base = box.baseY ?? 0,
    faces = [
      { d: Math.abs(at.x - (box.x + box.w / 2)), n: { x: 1, y: 0, z: 0 } },
      { d: Math.abs(at.x - (box.x - box.w / 2)), n: { x: -1, y: 0, z: 0 } },
      { d: Math.abs(at.z - (box.z + box.d / 2)), n: { x: 0, y: 0, z: 1 } },
      { d: Math.abs(at.z - (box.z - box.d / 2)), n: { x: 0, y: 0, z: -1 } },
      { d: Math.abs(at.y - (base + box.h)), n: { x: 0, y: 1, z: 0 } },
    ];
  const face = faces.reduce((a, b) => (b.d < a.d ? b : a));
  const inside = (v: number, mid: number, half: number) => Math.min(mid + half - margin, Math.max(mid - half + margin, v));
  const on = {
    x: face.n.x ? box.x + (face.n.x * box.w) / 2 : inside(at.x, box.x, box.w / 2),
    y: face.n.y ? base + box.h : inside(at.y, base + box.h / 2, box.h / 2),
    z: face.n.z ? box.z + (face.n.z * box.d) / 2 : inside(at.z, box.z, box.d / 2),
  };
  return { on, normal: face.n, distance: face.d };
}
