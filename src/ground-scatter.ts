// Ground scatter: a ring of small instanced detail around the camera, refilled
// as it moves. Grass tufts, stones, spent brass, ration tins, broken picket
// stakes and shell fragments, chosen per map (at most six kinds), each drawn
// as one instanced mesh and culled past `scatterRules.radius` metres.
//
// Presentation only. Placement is a pure function of the map, the chunk and a
// hash: it never reads or advances the simulation's random stream, never adds
// a collider, and only reads ground queries the renderer already makes. The
// seeded battle hash is unchanged by construction.
import {
  baseGroundHeight,
  coastDistance,
  groundElevation,
  groundHeight,
  hillHeight,
  terrainCut,
  type Box,
  type MapDefinition,
} from "./map";
import { groundField, villageRoad } from "./ground-surface";
import { lookNoise } from "./battlefield-look";

export const scatterRules = {
  // Metres from the eye: nothing is drawn past this.
  radius: 35,
  // Over the outer metres of the ring each piece shrinks to nothing, so the
  // edge grows and recedes instead of popping.
  fade: 6,
  // Square chunks of placement, the same grid as the terrain patches
  // (terrainPatchSize), so a crater's patch list names the chunks to refill.
  chunk: 8,
  // Instances per kind; the buffer is sized for this and never grows. Grass
  // tufts get twice as many.
  capacity: 4096,
  grassCapacity: 8192,
  // The ring is rebuilt after the eye moves this far, or when a chunk changes.
  step: 0.75,
  // Low quality keeps the ring but places half as many pieces.
  lowDensity: 0.5,
  mediumDensity: 0.8,
  // Blades kept in a clump of grass at each level; the rest grow wider to
  // cover the same ground.
  blades: { low: 0.4, medium: 0.65, high: 1 },
  // A fresh shell cut deeper than this keeps only kinds that survive a blast.
  cutDepth: 0.15,
};

export type ScatterShape =
  "tuft" | "flower" | "stone" | "chalkFlint" | "brass" | "tin" | "stake" | "fragment" | "clod" | "brick" | "splinter";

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
}

const flat = (n: number) => Math.max(0, Math.min(1, n));
// Kinds shared between maps; colours vary per map.
const tuft = (main: string, tip: string, density = 3.2, size: [number, number] = [0.75, 1.25], clump = 0.8): ScatterKind => ({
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
const flowers = (petal: string, second: string, density = 0.7): ScatterKind => ({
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
const stones = (main: string, accent: string, shape: ScatterShape = "stone", density = 0.22): ScatterKind => ({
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
const brass = (density = 0.08): ScatterKind => ({
  // Five-round chargers and loose cases: thickest where men fired from.
  id: "spent brass",
  shape: "brass",
  colors: ["#a8823f", "#6f5a35"],
  density,
  size: [1.2, 1.5],
  slope: 0.12,
  tilt: 0.25,
  clump: 0.3,
  weight: (s) => 0.12 + s.trench * 0.85 + s.wear * 0.25,
});
const tins = (main = "#6c665a", accent = "#7a5034", density = 0.025): ScatterKind => ({
  id: "ration tins",
  shape: "tin",
  colors: [main, accent],
  density,
  size: [1, 1.3],
  slope: 0.12,
  tilt: 0.2,
  weight: (s) => 0.1 + s.trench * 0.9 + s.wear * 0.2,
});
const stakes = (density = 0.018): ScatterKind => ({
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
const fragments = (density = 0.08): ScatterKind => ({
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
const clods = (main: string, accent: string, density = 0.5): ScatterKind => ({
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
const bricks = (density = 0.14): ScatterKind => ({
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
const splinters = (main: string, density = 0.12): ScatterKind => ({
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

// Up to six kinds per map, following each map's date and place. The order is
// the draw order; it does not matter for the look.
export function scatterKindsFor(map: Pick<MapDefinition, "id" | "sky">): ScatterKind[] {
  if (map.sky) return [];
  switch (map.id) {
    // Frezenberg, 1917: trodden Flanders clay; grass only on the rear ground.
    case "trenches":
    case "night-raid":
      return [tuft("#4d5536", "#7a7c4f", 1.1), clods("#3b3228", "#463b2e"), fragments(), brass(), tins(), stakes(0.022)];
    // St Quentin, March 1918: a year-old British zone on chalk downland.
    case "spring-offensive":
      return [
        tuft("#6d7345", "#b0a46f", 3.4, [0.7, 1.15], 0.45),
        stones("#cdc8b8", "#3f4248", "chalkFlint", 0.32),
        brass(),
        tins(),
        stakes(),
        fragments(0.04),
      ];
    // Fleury, June 1916: limestone, splintered wood and iron everywhere.
    case "verdun":
      return [
        tuft("#5c6a3a", "#8f8755", 2.2),
        stones("#968e7b", "#7d7566"),
        splinters("#7a6449"),
        fragments(0.08),
        brass(),
        tins("#6c6a60", "#7a5a3c"),
      ];
    // Anzac, August 1915: dry sandstone ridges, bleached grass, jam tins.
    case "gallipoli":
      return [
        tuft("#8c7d4c", "#c2ad72", 0.9),
        stones("#b39a72", "#8c7556"),
        brass(),
        tins("#7c7466", "#9a6b3a", 0.035),
        fragments(0.03),
        splinters("#7d6a4c", 0.05),
      ];
    case "village":
      return [
        tuft("#5c7637", "#a79f5c", 3.6, [0.85, 1.45], 0.35),
        flowers("#b3261c", "#46589f"),
        bricks(),
        stones("#8e8b82", "#6d6a63"),
        brass(0.05),
        fragments(0.03),
      ];
    case "headland":
      return [tuft("#5a6e45", "#97a96e", 1.6), stones("#9a978c", "#77746c"), bricks(0.08), brass(0.04), tins(), fragments(0.025)];
    // The Vosges valley: thick summer turf, granite stones, sawdust and chips by the mill.
    case "sawmill":
      return [
        tuft("#5d7a3a", "#9f9c58", 3.4, [0.85, 1.5], 0.35),
        flowers("#d9d3c0", "#8a62a8", 0.6),
        stones("#a29d92", "#7b776d"),
        splinters("#a08155", 0.05),
        brass(0.03),
        fragments(0.01),
      ];
    case "training":
      return [tuft("#5b6c42", "#95a066"), stones("#9a9384", "#77705f"), brass(0.05), stakes(0.012)];
    // Inside Fort Vaux there is no open ground; its few yards get rubble.
    case "fort-vaux":
      return [stones("#b3ab98", "#8f8878", "stone", 0.3), brass(0.06), tins("#66625a", "#6e4c32"), fragments(0.06)];
    // A goods yard: cinders, coal, spent cases and broken box lids.
    case "railhead":
      return [
        stones("#4a4744", "#2f2d2b", "stone", 0.5),
        splinters("#7a6449", 0.08),
        brass(0.08),
        tins("#5f5d58", "#6e4c32"),
        fragments(0.04),
      ];
    case "industrial":
      return [bricks(0.2), stones("#8c8a84", "#6c6a64"), brass(0.04), tins()];
  }
  return [];
}

// --- placement ---------------------------------------------------------------

// Integer hash to [0, 1). Presentation only.
export function scatterHash(a: number, b: number, c: number, d: number) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1) ^ Math.imul(d | 0, 0x85ebca77);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// Boxes bucketed by chunk, with a margin, so a candidate tests only the boxes
// near it. Village and Headland carry over two thousand.
class BoxIndex {
  private cells = new Map<string, Box[]>();
  constructor(
    boxes: Box[],
    private size: number,
  ) {
    for (const b of boxes) {
      const x0 = Math.floor((b.x - b.w / 2 - 8) / size),
        x1 = Math.floor((b.x + b.w / 2 + 8) / size);
      const z0 = Math.floor((b.z - b.d / 2 - 8) / size),
        z1 = Math.floor((b.z + b.d / 2 + 8) / size);
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const key = `${x},${z}`,
            list = this.cells.get(key);
          if (list) list.push(b);
          else this.cells.set(key, [b]);
        }
    }
  }
  near(ix: number, iz: number) {
    return this.cells.get(`${ix},${iz}`) ?? [];
  }
}

const builtKinds = new Set<Box["kind"]>(["building", "masonry", "concrete", "rubble"]);

export interface ScatterChunk {
  // Per kind: world matrices (16 floats each, column-major) and centres.
  matrices: Float32Array[];
  centres: Float32Array[];
  counts: number[];
}

// Places scatter for whole chunks and keeps them until told the ground moved.
export class ScatterField {
  readonly kinds: ScatterKind[];
  private boxes: BoxIndex;
  private chunks = new Map<string, ScatterChunk>();
  private fieldless: boolean;
  constructor(
    readonly map: MapDefinition,
    readonly density = 1,
    kinds = scatterKindsFor(map),
  ) {
    this.kinds = kinds.slice(0, 6);
    this.boxes = new BoxIndex(
      [...map.boxes, ...(map.buildings ?? []).map((b) => ({ ...b, h: 1, kind: "building" as const }))],
      scatterRules.chunk,
    );
    // groundField reads the terrain's routes; maps without terrain get a plain field.
    this.fieldless = !map.terrain;
  }
  has(key: string) {
    return this.chunks.has(key);
  }
  get(key: string) {
    return this.chunks.get(key);
  }
  // Drops chunks (terrain patch keys) whose ground changed; they refill later.
  invalidate(keys: Iterable<string>) {
    let n = 0;
    for (const key of keys) if (this.chunks.delete(key)) n++;
    return n;
  }
  // Drops cached chunks further than `keep` metres from (x, z).
  evict(x: number, z: number, keep: number) {
    const size = scatterRules.chunk;
    for (const key of this.chunks.keys()) {
      const [ix, iz] = key.split(",").map(Number);
      if (chunkDistance(ix, iz, x, z, size) > keep) this.chunks.delete(key);
    }
  }
  cached() {
    return this.chunks.size;
  }
  private sample(x: number, z: number): ScatterSample {
    const map = this.map;
    let s: ScatterSample;
    if (this.fieldless) {
      const n = lookNoise(x * 0.06 + 11, z * 0.06 - 7);
      s = { grass: map.fort ? 0 : flat((n - 0.45) * 2.5), wet: 0, dry: 0.5, wear: 0.5, litter: 0, gravel: 0, trench: 0, built: 0 };
    } else {
      const f = groundField(map, x, z);
      s = {
        grass: f.grass + f.garden * 0.6,
        wet: f.wet,
        dry: f.dry,
        wear: f.wear,
        litter: f.litter,
        gravel: f.gravel,
        trench: 0,
        built: 0,
      };
      const bank = map.terrain!.bankHeight;
      if (bank > 0) {
        const top = hillHeight(x, z, map) + groundElevation(x, z, map) + bank;
        s.trench = flat((top - baseGroundHeight(x, z, map) - 0.6) / 0.8);
      }
    }
    return s;
  }
  // Fills one chunk. Deterministic: the same chunk on the same ground always
  // gets the same pieces.
  build(ix: number, iz: number): ScatterChunk {
    const map = this.map,
      size = scatterRules.chunk,
      x0 = ix * size,
      z0 = iz * size;
    // The field is smooth, so sample it on a 2 m lattice and interpolate.
    const step = 2,
      n = size / step + 1,
      lattice: ScatterSample[] = [];
    const near = this.boxes.near(ix, iz);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = x0 + i * step,
          z = z0 + j * step,
          s = this.sample(x, z);
        let built = 0;
        for (const b of near)
          if (builtKinds.has(b.kind)) {
            const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2),
              dz = Math.max(0, Math.abs(z - b.z) - b.d / 2);
            built = Math.max(built, 1 - Math.hypot(dx, dz) / 8);
          }
        s.built = flat(built);
        lattice.push(s);
      }
    const at = (x: number, z: number): ScatterSample => {
      const gx = Math.min(n - 1.0001, Math.max(0, (x - x0) / step)),
        gz = Math.min(n - 1.0001, Math.max(0, (z - z0) / step));
      const i = Math.floor(gx),
        j = Math.floor(gz),
        u = gx - i,
        v = gz - j;
      const a = lattice[j * n + i],
        b = lattice[j * n + i + 1],
        c = lattice[(j + 1) * n + i],
        d = lattice[(j + 1) * n + i + 1];
      const mix = (k: keyof ScatterSample) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (c[k] * (1 - u) + d[k] * u) * v;
      return {
        grass: mix("grass"),
        wet: mix("wet"),
        dry: mix("dry"),
        wear: mix("wear"),
        litter: mix("litter"),
        gravel: mix("gravel"),
        trench: mix("trench"),
        built: mix("built"),
      };
    };
    const halfW = map.width / 2,
      halfD = map.depth / 2;
    const chunk: ScatterChunk = { matrices: [], centres: [], counts: [] };
    for (const [k, kind] of this.kinds.entries()) {
      const candidates = Math.round(kind.density * this.density * size * size);
      const matrices = new Float32Array(candidates * 16),
        centres = new Float32Array(candidates * 3);
      let count = 0;
      for (let c = 0; c < candidates; c++) {
        const x = x0 + scatterHash(ix, iz, k, c * 7) * size,
          z = z0 + scatterHash(ix, iz, k, c * 7 + 1) * size;
        if (Math.abs(x) > halfW - 0.5 || Math.abs(z) > halfD - 0.5) continue;
        let w = kind.weight(at(x, z));
        if (kind.clump) w *= 1 - kind.clump + kind.clump * 2 * flat((lookNoise(x * 0.33 + k * 17, z * 0.33 - k * 9) - 0.25) / 0.6);
        if (scatterHash(ix, iz, k, c * 7 + 2) >= w) continue;
        if (map.coast && coastDistance(x, z, map) < 1.5) continue;
        if (near.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.15 && Math.abs(z - b.z) < b.d / 2 + 0.15)) continue;
        // The field is sampled every two metres; a road's edge is sharper.
        if (kind.rooted && villageRoad(map, x, z) > 0.25) continue;
        if (!kind.blastProof && terrainCut(x, z, map) > scatterRules.cutDepth) continue;
        const y = groundHeight(x, z, map);
        const r = 0.3,
          slope = Math.max(
            Math.abs(groundHeight(x + r, z, map) - y),
            Math.abs(groundHeight(x - r, z, map) - y),
            Math.abs(groundHeight(x, z + r, map) - y),
            Math.abs(groundHeight(x, z - r, map) - y),
          );
        if (slope > kind.slope) continue;
        const yaw = scatterHash(ix, iz, k, c * 7 + 3) * Math.PI * 2;
        const tilt = (scatterHash(ix, iz, k, c * 7 + 4) - 0.5) * 2 * kind.tilt;
        const scale = kind.size[0] + (kind.size[1] - kind.size[0]) * scatterHash(ix, iz, k, c * 7 + 5);
        // Sink a little so nothing hovers where the ground curves under it.
        if (kind.rooted) {
          // Upright, sheared to the ground so every blade starts on it.
          const gx = (groundHeight(x + r, z, map) - groundHeight(x - r, z, map)) / (2 * r),
            gz = (groundHeight(x, z + r, map) - groundHeight(x, z - r, map)) / (2 * r),
            o = count * 16;
          writeMatrix(matrices, o, x, y - 0.01, z, yaw, 0, scale);
          matrices[o + 1] = matrices[o] * gx + matrices[o + 2] * gz;
          matrices[o + 9] = matrices[o + 8] * gx + matrices[o + 10] * gz;
        } else writeMatrix(matrices, count * 16, x, y - 0.01 - slope * 0.5, z, yaw, tilt, scale);
        centres[count * 3] = x;
        centres[count * 3 + 1] = y;
        centres[count * 3 + 2] = z;
        count++;
      }
      chunk.matrices.push(matrices.subarray(0, count * 16));
      chunk.centres.push(centres.subarray(0, count * 3));
      chunk.counts.push(count);
    }
    this.chunks.set(`${ix},${iz}`, chunk);
    return chunk;
  }
}

// Column-major T * Ry(yaw) * Rx(tilt) * S(scale).
export function writeMatrix(out: Float32Array, o: number, x: number, y: number, z: number, yaw: number, tilt: number, scale: number) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    ct = Math.cos(tilt),
    st = Math.sin(tilt);
  // Ry * Rx columns.
  out[o] = cy * scale;
  out[o + 1] = 0;
  out[o + 2] = -sy * scale;
  out[o + 3] = 0;
  out[o + 4] = sy * st * scale;
  out[o + 5] = ct * scale;
  out[o + 6] = cy * st * scale;
  out[o + 7] = 0;
  out[o + 8] = sy * ct * scale;
  out[o + 9] = -st * scale;
  out[o + 10] = cy * ct * scale;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

export function chunkDistance(ix: number, iz: number, x: number, z: number, size = scatterRules.chunk) {
  const dx = Math.max(0, ix * size - x, x - (ix + 1) * size),
    dz = Math.max(0, iz * size - z, z - (iz + 1) * size);
  return Math.hypot(dx, dz);
}

// The ring the renderer draws: per kind, the instance matrices of every piece
// within the radius of the eye, faded toward the edge.
export class ScatterRing {
  readonly data: Float32Array[];
  readonly counts: number[];
  private last = { x: Infinity, y: Infinity, z: Infinity };
  private dirty = true;
  readonly capacity: number[];
  constructor(readonly field: ScatterField) {
    this.capacity = field.kinds.map((k) => (k.shape === "tuft" ? scatterRules.grassCapacity : scatterRules.capacity));
    this.data = this.capacity.map((n) => new Float32Array(n * 16));
    this.counts = field.kinds.map(() => 0);
  }
  invalidate(keys: Iterable<string>) {
    if (this.field.invalidate(keys)) this.dirty = true;
  }
  // Fills missing chunks nearest first, at least one a call and more while
  // the budget lasts, then rebuilds the instance data if anything changed.
  // Returns true when `data`/`counts` changed.
  update(eyeX: number, eyeY: number, eyeZ: number, budgetMs = 1.5, now: () => number = () => performance.now()) {
    if (!this.field.kinds.length) return false;
    const { radius, chunk: size, step } = scatterRules,
      start = now();
    const missing: { ix: number; iz: number; d: number }[] = [];
    for (let ix = Math.floor((eyeX - radius) / size); ix <= Math.floor((eyeX + radius) / size); ix++)
      for (let iz = Math.floor((eyeZ - radius) / size); iz <= Math.floor((eyeZ + radius) / size); iz++) {
        const d = chunkDistance(ix, iz, eyeX, eyeZ, size);
        if (d <= radius && !this.field.has(`${ix},${iz}`)) missing.push({ ix, iz, d });
      }
    missing.sort((a, b) => a.d - b.d);
    let built = 0;
    for (const m of missing) {
      if (built && now() - start >= budgetMs) break;
      this.field.build(m.ix, m.iz);
      built++;
    }
    const moved = Math.hypot(eyeX - this.last.x, eyeY - this.last.y, eyeZ - this.last.z);
    if (!built && !this.dirty && moved < step) return false;
    this.field.evict(eyeX, eyeZ, radius + size * 2);
    this.last = { x: eyeX, y: eyeY, z: eyeZ };
    this.dirty = false;
    this.rebuild(eyeX, eyeY, eyeZ);
    return true;
  }
  private rebuild(eyeX: number, eyeY: number, eyeZ: number) {
    const { radius, chunk: size, fade } = scatterRules,
      inner = radius - fade;
    this.counts.fill(0);
    for (let ix = Math.floor((eyeX - radius) / size); ix <= Math.floor((eyeX + radius) / size); ix++)
      for (let iz = Math.floor((eyeZ - radius) / size); iz <= Math.floor((eyeZ + radius) / size); iz++) {
        if (chunkDistance(ix, iz, eyeX, eyeZ, size) > radius) continue;
        const chunk = this.field.get(`${ix},${iz}`);
        if (!chunk) continue;
        for (let k = 0; k < chunk.counts.length; k++) {
          const src = chunk.matrices[k],
            centres = chunk.centres[k],
            out = this.data[k];
          let count = this.counts[k];
          for (let i = 0; i < chunk.counts[k] && count < this.capacity[k]; i++) {
            const dx = centres[i * 3] - eyeX,
              dy = centres[i * 3 + 1] - eyeY,
              dz = centres[i * 3 + 2] - eyeZ;
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (d >= radius) continue;
            const f = d <= inner ? 1 : 1 - (d - inner) / fade,
              o = count * 16,
              s = i * 16;
            for (let j = 0; j < 12; j++) out[o + j] = src[s + j] * f;
            out[o + 12] = src[s + 12];
            out[o + 13] = src[s + 13];
            out[o + 14] = src[s + 14];
            out[o + 15] = 1;
            count++;
          }
          this.counts[k] = count;
        }
      }
  }
  total() {
    return this.counts.reduce((a, b) => a + b, 0);
  }
}

// --- meshes -----------------------------------------------------------------

export interface ScatterMesh {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}

const linear = (hex: string, shade = 1) => [1, 3, 5].map((i) => Math.min(1, (parseInt(hex.slice(i, i + 2), 16) / 255) * shade) ** 2.2);

class MeshBuilder {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  indices: number[] = [];
  vertex(x: number, y: number, z: number, n: [number, number, number], c: number[]) {
    this.positions.push(x, y, z);
    this.normals.push(...n);
    this.colors.push(c[0], c[1], c[2], 1);
    return this.positions.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) {
    this.indices.push(a, b, c);
  }
  // An oriented box: centre, half sizes, yaw (radians) about Y, flat shaded.
  box(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw: number, c: number[], top = c, pitch = 0) {
    const cyw = Math.cos(yaw),
      syw = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const tf = (x: number, y: number, z: number): [number, number, number] => {
      // pitch about local X, then yaw about Y
      const y1 = y * cp - z * sp,
        z1 = y * sp + z * cp;
      return [x * cyw + z1 * syw, y1, -x * syw + z1 * cyw];
    };
    const faces: [number[], [number, number, number]][] = [
      [
        [-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1],
        [0, 0, 1],
      ],
      [
        [1, -1, -1, -1, -1, -1, -1, 1, -1, 1, 1, -1],
        [0, 0, -1],
      ],
      [
        [1, -1, 1, 1, -1, -1, 1, 1, -1, 1, 1, 1],
        [1, 0, 0],
      ],
      [
        [-1, -1, -1, -1, -1, 1, -1, 1, 1, -1, 1, -1],
        [-1, 0, 0],
      ],
      [
        [-1, 1, 1, 1, 1, 1, 1, 1, -1, -1, 1, -1],
        [0, 1, 0],
      ],
    ];
    for (const [q, n] of faces) {
      const nn = tf(...n),
        col = n[1] > 0 ? top : c;
      const v = [0, 1, 2, 3].map((i) => {
        const p = tf(q[i * 3] * hx, q[i * 3 + 1] * hy, q[i * 3 + 2] * hz);
        return this.vertex(cx + p[0], cy + p[1], cz + p[2], nn, col);
      });
      this.tri(v[0], v[1], v[2]);
      this.tri(v[0], v[2], v[3]);
    }
  }
  // A lumpy rock: a jittered, flat-shaded octahedron-ish hull, squashed.
  rock(cx: number, cz: number, r: number, h: number, seed: number, colour: number[], shade = 0.12) {
    // Upward faces catch the full sky; keep stones a little under their colour.
    const c = colour.map((v) => v * 0.7);
    const ring = 6;
    const pts: [number, number, number][] = [];
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2 + scatterHash(seed, i, 1, 0) * 0.5,
        rr = r * (0.7 + scatterHash(seed, i, 2, 0) * 0.5);
      pts.push([cx + Math.cos(a) * rr, h * (0.25 + scatterHash(seed, i, 3, 0) * 0.3), cz + Math.sin(a) * rr]);
    }
    const apex: [number, number, number] = [
      cx + (scatterHash(seed, 9, 4, 0) - 0.5) * r * 0.5,
      h,
      cz + (scatterHash(seed, 9, 5, 0) - 0.5) * r * 0.5,
    ];
    const foot = (p: [number, number, number]): [number, number, number] => [cx + (p[0] - cx) * 0.85, -0.02, cz + (p[2] - cz) * 0.85];
    const face = (a: [number, number, number], b: [number, number, number], d: [number, number, number], s: number) => {
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = b[2] - a[2],
        vx = d[0] - a[0],
        vy = d[1] - a[1],
        vz = d[2] - a[2];
      let nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      if (ny < -0.2) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      const col = c.map((v) => v * (1 - shade + s * shade * 2));
      const i0 = this.vertex(...a, [nx, ny, nz], col),
        i1 = this.vertex(...b, [nx, ny, nz], col),
        i2 = this.vertex(...d, [nx, ny, nz], col);
      this.tri(i0, i1, i2);
    };
    for (let i = 0; i < ring; i++) {
      const a = pts[i],
        b = pts[(i + 1) % ring];
      face(a, apex, b, scatterHash(seed, i, 6, 0));
      face(foot(a), a, b, 0.2);
      face(foot(a), b, foot(b), 0.2);
    }
  }
  mesh(): ScatterMesh {
    return { positions: this.positions, normals: this.normals, colors: this.colors, indices: this.indices };
  }
}

// The unit mesh of a kind: about the size of the real thing at scale 1.
// The scatter material draws both sides, so thin pieces are single sheets.
export function scatterMesh(kind: Pick<ScatterKind, "shape" | "colors">, detail = 1): ScatterMesh {
  const m = new MeshBuilder(),
    [main, accent] = kind.colors,
    c = linear(main),
    a = linear(accent);
  const up: [number, number, number] = [0, 1, 0];
  switch (kind.shape) {
    case "tuft": {
      // A patch of sward: single-sheet blades rooted across half a metre, each
      // bowing its own way, darker at the foot where they shade each other.
      // Normals point up so grass takes the light the way the turf under it does.
      const blades = Math.round(26 * detail),
        wide = 0.0075 / Math.sqrt(detail);
      for (let i = 0; i < blades; i++) {
        const around = i * 2.39996 + scatterHash(i, 1, 2, 3),
          out = 0.34 * Math.sqrt((i + 0.5) / blades),
          ox = Math.cos(around) * out,
          oz = Math.sin(around) * out;
        const face = scatterHash(i, 3, 5, 7) * Math.PI * 2,
          lean = 0.03 + scatterHash(i, 4, 5, 6) * 0.11,
          h = 0.1 + scatterHash(i, 7, 8, 9) ** 2 * 0.17 + (1 - out / 0.34) * 0.03,
          px = -Math.sin(face) * wide,
          pz = Math.cos(face) * wide;
        const dry = scatterHash(i, 11, 12, 13) < 0.38,
          shade = 0.9 + scatterHash(i, 14, 15, 16) * 0.25;
        const tip = linear(dry ? accent : main, shade * 1.3),
          foot = linear(dry ? accent : main, shade * 0.92);
        const v0 = m.vertex(ox - px, -0.02, oz - pz, up, foot),
          v1 = m.vertex(ox + px, -0.02, oz + pz, up, foot),
          v2 = m.vertex(ox + Math.cos(face) * lean, h, oz + Math.sin(face) * lean, up, tip);
        m.tri(v0, v1, v2);
      }
      break;
    }
    case "flower": {
      const heads = Math.max(3, Math.round(7 * detail)),
        stem = linear("#4f6a34"),
        heart = linear("#241d1a");
      for (let i = 0; i < heads; i++) {
        const around = i * 2.39996,
          out = 0.4 * Math.sqrt((i + 0.3) / heads),
          x = Math.cos(around) * out,
          z = Math.sin(around) * out,
          h = 0.2 + scatterHash(i, 21, 2, 3) * 0.14;
        const s0 = m.vertex(x - 0.004, 0, z, up, stem),
          s1 = m.vertex(x + 0.004, 0, z, up, stem),
          s2 = m.vertex(x + 0.02, h, z, up, stem);
        m.tri(s0, s1, s2);
        // Four cupped petals round a dark heart.
        const petal = i % 4 === 3 ? a : c,
          size = i % 4 === 3 ? 0.018 : 0.028;
        const centre = m.vertex(x + 0.02, h, z, up, heart);
        for (let k = 0; k < 4; k++) {
          const t = around + (k * Math.PI) / 2,
            light = petal.map((v) => v * (0.85 + (k % 2) * 0.3));
          const p = m.vertex(x + 0.02 + Math.cos(t) * size, h + size * 0.55, z + Math.sin(t) * size, up, light),
            q = m.vertex(x + 0.02 + Math.cos(t + 1.35) * size, h + size * 0.55, z + Math.sin(t + 1.35) * size, up, light);
          m.tri(centre, p, q);
        }
      }
      break;
    }
    case "stone":
      m.rock(0, 0, 0.07, 0.06, 1, c, 0.18);
      m.rock(0.11, 0.05, 0.035, 0.03, 2, a, 0.18);
      break;
    case "clod":
      m.rock(0, 0, 0.09, 0.06, 3, c, 0.25);
      m.rock(-0.1, 0.07, 0.05, 0.04, 4, a, 0.25);
      m.rock(0.09, -0.08, 0.04, 0.03, 5, c, 0.25);
      break;
    case "chalkFlint":
      // A lump of chalk and a dark nodule of flint beside it.
      m.rock(0, 0, 0.08, 0.06, 6, c, 0.1);
      m.rock(0.12, -0.04, 0.035, 0.035, 7, a, 0.3);
      break;
    case "brass": {
      // A five-round charger lying on its side, and two loose cases.
      m.box(0, 0.004, 0, 0.032, 0.004, 0.006, 0, a);
      for (let i = 0; i < 5; i++) m.box(-0.026 + i * 0.013, 0.012, 0, 0.0055, 0.0055, 0.028, 0, c, linear(main, 1.25));
      m.box(0.08, 0.005, 0.05, 0.005, 0.005, 0.03, 0.9, c, linear(main, 1.25));
      m.box(0.05, 0.005, -0.07, 0.005, 0.005, 0.03, 2.2, c, linear(main, 1.25));
      break;
    }
    case "tin": {
      // A bully-beef or jam tin lying on its side, lid bent up.
      const sides = 8,
        r = 0.045,
        half = 0.06,
        dark = linear(main, 0.8);
      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2,
          a1 = ((i + 1) / sides) * Math.PI * 2,
          am = (a0 + a1) / 2;
        const n: [number, number, number] = [0, Math.sin(am), Math.cos(am)];
        const col = i % 2 ? c : a;
        const y0 = r + Math.sin(a0) * r,
          z0 = Math.cos(a0) * r,
          y1 = r + Math.sin(a1) * r,
          z1 = Math.cos(a1) * r;
        const p = m.vertex(-half, y0, z0, n, col),
          q = m.vertex(half, y0, z0, n, col),
          s = m.vertex(half, y1, z1, n, col),
          t = m.vertex(-half, y1, z1, n, col);
        m.tri(p, s, q);
        m.tri(p, t, s);
        const e = m.vertex(-half, r, 0, [-1, 0, 0], dark),
          f = m.vertex(-half, y0, z0, [-1, 0, 0], dark),
          g = m.vertex(-half, y1, z1, [-1, 0, 0], dark);
        m.tri(e, f, g);
      }
      m.box(half + 0.02, r + 0.02, 0, 0.002, 0.04, 0.04, 0, linear(main, 1.15), linear(main, 1.15), 0);
      break;
    }
    case "stake": {
      // A broken wooden stake, splintered top, leaning out of the mud, and a
      // short length of rusted screw picket fallen beside it.
      m.box(0, 0.2, 0, 0.025, 0.2, 0.025, 0.3, c, linear(main, 1.2));
      m.box(0.012, 0.42, 0.005, 0.01, 0.03, 0.012, 0.3, linear(main, 1.2));
      m.box(0.18, 0.012, 0.06, 0.25, 0.01, 0.012, 0.6, a);
      break;
    }
    case "fragment": {
      // Jagged curved shards of shell casing.
      for (let s = 0; s < 3; s++) {
        const cx = [0, 0.09, -0.07][s],
          cz = [0, 0.05, 0.08][s],
          r = [0.06, 0.04, 0.03][s],
          col = s === 1 ? a : c;
        const pts: number[] = [];
        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * Math.PI * 2,
            rr = r * (0.45 + scatterHash(s, i, 11, 0) * 0.8);
          pts.push(m.vertex(cx + Math.cos(ang) * rr, 0.006 + scatterHash(s, i, 12, 0) * 0.02, cz + Math.sin(ang) * rr, up, col));
        }
        const centre = m.vertex(cx, 0.012, cz, up, linear(s === 1 ? accent : main, 1.15));
        for (let i = 0; i < 7; i++) m.tri(centre, pts[i], pts[(i + 1) % 7]);
      }
      break;
    }
    case "brick":
      // Half a brick and a broken roof tile.
      m.box(0, 0.032, 0, 0.055, 0.032, 0.05, 0.2, c, linear(main, 1.1));
      m.box(0.12, 0.008, 0.05, 0.06, 0.008, 0.045, 1.1, a, linear(accent, 1.08), 0.15);
      m.box(-0.1, 0.02, 0.06, 0.03, 0.02, 0.025, 2.4, linear(main, 0.9));
      break;
    case "splinter":
      // Splintered wood: a broken branch and shards torn from a trunk.
      m.box(0, 0.015, 0, 0.18, 0.012, 0.014, 0.2, c, linear(main, 1.15), 0.05);
      m.box(0.02, 0.012, 0.08, 0.1, 0.008, 0.02, 1.4, linear(main, 1.25), linear(main, 1.3));
      m.box(-0.1, 0.01, -0.06, 0.06, 0.008, 0.012, 2.6, a);
      break;
  }
  return m.mesh();
}
