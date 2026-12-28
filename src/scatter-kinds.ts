// The small things that lie about on open ground, by kind; each battlefield
// picks its own in src/maps/<id>/scene.ts, and src/ground-scatter.ts places them.

export type ScatterShape =
  | "tuft"
  | "flower"
  | "stone"
  | "chalkFlint"
  | "brass"
  | "tin"
  | "stake"
  | "fragment"
  | "clod"
  | "brick"
  | "splinter"
  | "weed"
  | "wisps"
  | "scrap"
  | "lip"
  | "fern"
  | "sprig"
  | "leaves"
  | "cushion"
  | "boulder";

// What the ground is like at a point, from the same field that paints the
// ground texture (src/ground-surface.ts) plus a few things it does not know.
export interface ScatterSample {
  grass: number;
  wet: number;
  dry: number;
  wear: number;
  litter: number;
  gravel: number;
  // 1 on a trench floor or firing step, 0 on open ground.
  trench: number;
  // 1 beside a building or a street front, fading to 0 by 8 m.
  built: number;
  // 1 close under trees, 0 in the open. Only maps with a `shade` kind measure it.
  wood: number;
}

export interface ScatterKind {
  id: string;
  shape: ScatterShape;
  // sRGB hex: [main, accent]. The mesh is vertex coloured from these.
  colors: [string, string];
  // Candidate pieces per square metre; each survives with weight(sample).
  density: number;
  weight: (s: ScatterSample) => number;
  // Uniform scale range applied to the unit mesh.
  size: [number, number];
  // Largest height change across the piece's footprint (metres per 0.3 m)
  // it may sit on; larger kinds want flatter ground.
  slope: number;
  // Random tilt in radians, for pieces lying anyhow or stakes leaning.
  tilt: number;
  // Whether it stays in a fresh shell cut (stones, fragments, clods).
  blastProof?: boolean;
  // Grown from the ground: stands upright and follows its slope, not laid on it.
  rooted?: boolean;
  // Patchiness: 0 spreads evenly, 1 gathers pieces in clumps.
  clump?: number;
  // Grows along the foot of walls and cover instead: pieces per metre of wall.
  foot?: number;
  // Hangs over the edge of a trench or a bank, down its face.
  lip?: boolean;
  // Grows or lies under trees: weighs `wood`, which is measured only for these.
  shade?: boolean;
  // Metres from the eye it is drawn to, where that is nearer than the ring's edge.
  reach?: number;
}

export const flat = (n: number) => Math.max(0, Math.min(1, n));
// Kinds shared between maps; colours vary per map.
export const tuft = (main: string, tip: string, density = 3.2, size: [number, number] = [0.75, 1.25], clump = 0.8): ScatterKind => ({
  id: "grass",
  shape: "tuft",
  colors: [main, tip],
  density,
  size,
  slope: 0.22,
  tilt: 0,
  rooted: true,
  clump,
  weight: (s) => flat(s.grass * 1.15) * (1 - s.trench),
});
// Poppies and cornflowers standing in drifts through the grass.
export const flowers = (petal: string, second: string, density = 0.7): ScatterKind => ({
  id: "wild flowers",
  shape: "flower",
  colors: [petal, second],
  density,
  size: [0.8, 1.25],
  slope: 0.2,
  tilt: 0,
  rooted: true,
  clump: 1,
  weight: (s) => flat(s.grass * 1.4 - 0.5) * (1 - s.trench) * (1 - s.built * 0.5),
});
export const stones = (main: string, accent: string, shape: ScatterShape = "stone", density = 0.22): ScatterKind => ({
  id: shape === "chalkFlint" ? "chalk and flint" : "stones",
  shape,
  colors: [main, accent],
  density,
  size: [0.9, 2.1],
  slope: 0.2,
  tilt: 0.5,
  blastProof: true,
  clump: 0.45,
  weight: (s) => 0.25 + s.wear * 0.45 + s.dry * 0.25 + s.gravel * 0.5,
});
export const brass = (density = 0.08): ScatterKind => ({
  // Five-round chargers and loose cases: thickest where men fired from.
  id: "spent brass",
  shape: "brass",
  reach: 18,
  colors: ["#a8823f", "#6f5a35"],
  density,
  size: [1.2, 1.5],
  slope: 0.12,
  tilt: 0.25,
  clump: 0.3,
  weight: (s) => 0.12 + s.trench * 0.85 + s.wear * 0.25,
});
export const tins = (main = "#6c665a", accent = "#7a5034", density = 0.025): ScatterKind => ({
  id: "ration tins",
  shape: "tin",
  reach: 26,
  colors: [main, accent],
  density,
  size: [1, 1.3],
  slope: 0.12,
  tilt: 0.2,
  weight: (s) => 0.1 + s.trench * 0.9 + s.wear * 0.2,
});
export const stakes = (density = 0.018): ScatterKind => ({
  // Broken screw pickets and wooden stakes left from old wire.
  id: "picket stakes",
  shape: "stake",
  colors: ["#5a4a36", "#3f3a33"],
  density,
  size: [0.8, 1.3],
  slope: 0.25,
  tilt: 0.45,
  weight: (s) => 0.15 + s.wear * 0.6 + s.wet * 0.2 - s.trench * 0.3,
});
export const fragments = (density = 0.08): ScatterKind => ({
  id: "shell fragments",
  shape: "fragment",
  colors: ["#4a4038", "#6b4a32"],
  density,
  size: [0.7, 1.5],
  slope: 0.25,
  tilt: 0.4,
  blastProof: true,
  weight: (s) => 0.2 + s.wear * 0.6 + s.wet * 0.2,
});
export const clods = (main: string, accent: string, density = 0.5): ScatterKind => ({
  id: "clods",
  shape: "clod",
  colors: [main, accent],
  density,
  size: [0.7, 1.7],
  slope: 0.25,
  tilt: 0.6,
  blastProof: true,
  clump: 0.5,
  weight: (s) => 0.1 + s.wear * 0.6 + s.wet * 0.45,
});
export const bricks = (density = 0.14): ScatterKind => ({
  id: "brick and tile",
  shape: "brick",
  colors: ["#8a4a36", "#9b8a72"],
  density,
  size: [0.8, 1.3],
  slope: 0.2,
  tilt: 0.5,
  blastProof: true,
  clump: 0.4,
  weight: (s) => s.built * 0.9 + s.gravel * 0.3,
});
export const splinters = (main: string, density = 0.12): ScatterKind => ({
  id: "splinters",
  shape: "splinter",
  colors: [main, "#3e3326"],
  density,
  size: [0.7, 1.4],
  slope: 0.25,
  tilt: 0.3,
  blastProof: true,
  clump: 0.5,
  weight: (s) => 0.15 + s.litter * 0.8 + s.wear * 0.2,
});
// Nettles, dock and grass where no boot or scythe reaches, with the crumbs
// that fall from the wall they stand against.
export const weeds = (leaf: string, crumb: string, foot = 1.5, size: [number, number] = [0.6, 1.3]): ScatterKind => ({
  id: "weeds at the wall",
  shape: "weed",
  colors: [leaf, crumb],
  density: 0,
  foot,
  size,
  slope: 0.3,
  tilt: 0,
  rooted: true,
  clump: 0.6,
  weight: (s) => 0.75 + s.grass * 0.4 - s.trench * 0.3,
});
// Straw off the carts, dead leaves and torn paper, thickest about houses.
export const wisps = (straw: string, leaf: string, density = 0.5): ScatterKind => ({
  id: "straw and leaves",
  shape: "wisps",
  colors: [straw, leaf],
  density,
  size: [0.8, 1.8],
  slope: 0.16,
  tilt: 0.05,
  clump: 0.8,
  weight: (s) => 0.12 + s.built * 0.6 + s.litter * 0.4 - s.trench * 0.1,
});
// Broken duckboard and torn sandbags trodden into the mud.
export const scrap = (board: string, sacking: string, density = 0.09): ScatterKind => ({
  id: "boards and sacking",
  shape: "scrap",
  colors: [board, sacking],
  density,
  size: [0.75, 1.35],
  slope: 0.2,
  tilt: 0.12,
  clump: 0.5,
  weight: (s) => 0.25 + s.trench * 0.5 + s.wear * 0.4 + s.built * 0.3,
});
// Turf broken over the edge of a trench, with its roots hanging down the face.
export const lips = (blade: string, root: string, density = 5): ScatterKind => ({
  id: "turf at the edge",
  shape: "lip",
  colors: [blade, root],
  density,
  size: [0.75, 1.45],
  slope: Infinity,
  tilt: 0,
  rooted: true,
  lip: true,
  clump: 0.45,
  weight: () => 0.9,
});
// Under the trees (src/undergrowth.ts): bracken in stands, leafy sprigs, and the drifts of last year's leaf.
export const ferns = (main: string, dry: string, density = 0.5): ScatterKind => ({
  id: "ferns",
  shape: "fern",
  colors: [main, dry],
  density,
  size: [0.55, 1.05],
  slope: 0.24,
  tilt: 0,
  rooted: true,
  clump: 0.95,
  shade: true,
  weight: (s) => flat(s.wood * 1.3 - 0.15) * (1 - s.trench) * (0.45 + 0.55 * flat(s.grass * 1.6)),
});
export const sprigs = (main: string, dry: string, density = 0.7): ScatterKind => ({
  id: "leafy sprigs",
  shape: "sprig",
  reach: 30,
  colors: [main, dry],
  density,
  size: [0.7, 1.35],
  slope: 0.24,
  tilt: 0,
  rooted: true,
  clump: 0.8,
  shade: true,
  weight: (s) => flat(s.wood * 1.1) * (1 - s.trench) * (0.3 + 0.7 * flat(s.grass * 1.5)),
});
export const leafLitter = (main: string, accent: string, density = 1.1): ScatterKind => ({
  id: "fallen leaves",
  shape: "leaves",
  reach: 20,
  colors: [main, accent],
  density,
  size: [0.8, 1.4],
  slope: 0.16,
  tilt: 0,
  rooted: true,
  clump: 0.5,
  shade: true,
  weight: (s) => flat(s.wood * 1.5 - 0.1) * (1 - s.trench * 0.5),
});
// On dry hills: thyme and thorny burnet in tight cushions, and boulders weathered out of the slope.
export const cushions = (main: string, dry: string, density = 0.5): ScatterKind => ({
  id: "thorn cushions",
  shape: "cushion",
  colors: [main, dry],
  density,
  size: [0.7, 1.7],
  slope: 0.36,
  tilt: 0,
  rooted: true,
  clump: 0.85,
  weight: (s) => flat(0.35 + s.dry * 0.5 + s.grass * 0.3 - s.wear * 0.8) * (1 - s.trench),
});
export const rocks = (main: string, accent: string, density = 0.03): ScatterKind => ({
  id: "weathered rocks",
  shape: "boulder",
  colors: [main, accent],
  density,
  size: [1, 3.6],
  slope: 0.4,
  tilt: 0.35,
  blastProof: true,
  clump: 0.8,
  weight: (s) => flat(0.7 - s.wear * 0.7) * (1 - s.trench) * (1 - s.built),
});
