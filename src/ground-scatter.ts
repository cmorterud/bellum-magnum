// Ground scatter: a ring of small instanced detail around the camera, refilled
// as it moves. Grass tufts, stones, spent brass, ration tins, broken picket
// stakes, shell fragments and what grows under trees, chosen per map (at most
// `scatterRules.kinds` kinds), each drawn
// as one instanced mesh and culled past `scatterRules.radius` metres.
//
// Presentation only. Placement is a pure function of the map, the chunk and a
// hash: it never reads or advances the simulation's random stream, never adds
// a collider, and only reads ground queries the renderer already makes. The
// seeded battle hash is unchanged by construction.
import { streamDistance } from "./streams";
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
import { mapScenes } from "./maps/scenes";
import { boulderMesh, fernMesh, leafLitterMesh, sprigMesh, type PlantMesh } from "./undergrowth";
import { foliageGeometry } from "./foliage";
import { flat, type ScatterKind, type ScatterSample, type ScatterShape } from "./scatter-kinds";
export type { ScatterKind, ScatterSample, ScatterShape };

export const scatterRules = {
  // Kinds a map may pick: each is one draw call.
  kinds: 9,
  // Metres from a trunk that count as under the trees, thinning outward.
  shade: 6.5,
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
  // Chunks this far past the ring are laid out before anyone walks up to them.
  ahead: 5,
  // New chunks come in together, or after this many frames, so the ring isn't
  // rebuilt and sent to the graphics chip for each.
  gather: 5,
  // Low quality keeps the ring but places half as many pieces.
  lowDensity: 0.5,
  mediumDensity: 0.8,
  // Blades kept in a clump of grass at each level; the rest grow wider to
  // cover the same ground.
  blades: { low: 0.4, medium: 0.65, high: 1 },
  // A fresh shell cut deeper than this keeps only kinds that survive a blast.
  cutDepth: 0.15,
};

// The kinds a map picked (src/maps/<id>/scene.ts). The order is the draw
// order; it does not matter for the look.
export function scatterKindsFor(map: Pick<MapDefinition, "id" | "sky">): ScatterKind[] {
  if (map.sky) return [];
  return mapScenes[map.id]?.scatter ?? [];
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

// Fills `out` with the places along the feet of a chunk's walls and cover where
// something may grow: x, z and a number of their own.
function wallFeet(near: Box[], x0: number, z0: number, size: number, perMetre: number, out: number[]) {
  for (const b of near) {
    if (b.h < 0.7 || b.walkable || b.y !== undefined) continue;
    const around = 2 * (b.w + b.d),
      n = Math.round(around * perMetre),
      own = Math.round(b.x * 20),
      own2 = Math.round(b.z * 20);
    for (let i = 0; i < n; i++) {
      let t = scatterHash(own, own2, i, 91) * around;
      const off = 0.04 + scatterHash(own, own2, i, 92) ** 2 * 0.4,
        side = scatterHash(own, own2, i, 93) < 0.5 ? -1 : 1;
      t /= 2;
      const x = t < b.w ? b.x - b.w / 2 + t : b.x + side * (b.w / 2 + off),
        z = t < b.w ? b.z + side * (b.d / 2 + off) : b.z - b.d / 2 + (t - b.w);
      if (x < x0 || z < z0 || x >= x0 + size || z >= z0 + size) continue;
      out.push(x, z, b.baseY ?? NaN);
    }
  }
}

// Where the ground breaks off within reach of (x, z): the edge, which way it
// falls and how steeply. Nothing on open ground or a gentle slope.
const lipReach = 0.45;
function edgeNear(map: MapDefinition, x: number, z: number, y: number, turn: number) {
  for (let i = 0; i < 4; i++) {
    const a = ((i + turn) * Math.PI) / 2,
      dx = Math.round(Math.cos(a)),
      dz = Math.round(Math.sin(a));
    if (y - groundHeight(x + dx * lipReach, z + dz * lipReach, map) < 0.3) continue;
    let near = 0,
      far = lipReach;
    for (let k = 0; k < 5; k++) {
      const mid = (near + far) / 2;
      if (y - groundHeight(x + dx * mid, z + dz * mid, map) > 0.04) far = mid;
      else near = mid;
    }
    const run = 0.3,
      fall = y - groundHeight(x + dx * (near + run), z + dz * (near + run), map);
    if (fall > 0.3) return { x: x + dx * near, z: z + dz * near, dx, dz, down: Math.atan2(fall, run) };
  }
}

const builtKinds = new Set<Box["kind"]>(["building", "masonry", "concrete", "rubble"]);

export interface ScatterChunk {
  // Per kind: world matrices (16 floats each, column-major) and centres.
  matrices: Float32Array[];
  centres: Float32Array[];
  counts: number[];
  // Per kind: how low and how high its pieces stand.
  lows: number[];
  highs: number[];
}

// Places scatter for whole chunks and keeps them until told the ground moved.
export class ScatterField {
  readonly kinds: ScatterKind[];
  private boxes: BoxIndex;
  private trees?: BoxIndex;
  private chunks = new Map<string, ScatterChunk>();
  // Laid out on ground that has changed since; shown until laid out again.
  private stale = new Set<string>();
  private fieldless: boolean;
  constructor(
    readonly map: MapDefinition,
    readonly density = 1,
    kinds = scatterKindsFor(map),
  ) {
    this.kinds = kinds.slice(0, scatterRules.kinds);
    this.boxes = new BoxIndex(
      [...map.boxes, ...(map.buildings ?? []).map((b) => ({ ...b, h: 1, kind: "building" as const }))],
      scatterRules.chunk,
    );
    // Only the kinds that grow in shade ask how near the trees are.
    if (this.kinds.some((k) => k.shade))
      this.trees = new BoxIndex(
        (map.vegetation ?? []).filter((b) => b.kind === "tree"),
        scatterRules.chunk,
      );
    // groundField reads the terrain's routes; maps without terrain get a plain field.
    this.fieldless = !map.terrain;
  }
  has(key: string) {
    return this.chunks.has(key) && !this.stale.has(key);
  }
  get(key: string) {
    return this.chunks.get(key);
  }
  // Marks chunks (terrain patch keys) whose ground changed; they refill later.
  invalidate(keys: Iterable<string>) {
    let n = 0;
    for (const key of keys)
      if (this.has(key)) {
        this.stale.add(key);
        n++;
      }
    return n;
  }
  // Drops cached chunks further than `keep` metres from (x, z).
  evict(x: number, z: number, keep: number) {
    const size = scatterRules.chunk;
    for (const key of this.chunks.keys()) {
      const [ix, iz] = key.split(",").map(Number);
      if (chunkDistance(ix, iz, x, z, size) <= keep) continue;
      this.chunks.delete(key);
      this.stale.delete(key);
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
      s = { grass: map.fort ? 0 : flat((n - 0.45) * 2.5), wet: 0, dry: 0.5, wear: 0.5, litter: 0, gravel: 0, trench: 0, built: 0, wood: 0 };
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
        wood: 0,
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
    const work = this.building(ix, iz);
    for (;;) {
      const { done, value } = work.next();
      if (done) return value;
    }
  }
  // The same a piece at a time: a whole chunk takes several milliseconds.
  *building(ix: number, iz: number): Generator<void, ScatterChunk, void> {
    const map = this.map,
      size = scatterRules.chunk,
      x0 = ix * size,
      z0 = iz * size;
    // The field is smooth, so sample it on a 2 m lattice and interpolate.
    const step = 2,
      n = size / step + 1,
      lattice: ScatterSample[] = [];
    const near = this.boxes.near(ix, iz),
      trees = this.trees?.near(ix, iz) ?? [];
    for (let j = 0; j < n; j++) {
      yield;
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
        // Two trunks near by shade more than one.
        let open = 1;
        for (const t of trees) open *= 1 - 0.8 * flat(1 - Math.hypot(x - t.x, z - t.z) / scatterRules.shade);
        s.wood = 1 - open;
        lattice.push(s);
      }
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
        wood: mix("wood"),
      };
    };
    const halfW = map.width / 2,
      halfD = map.depth / 2;
    const chunk: ScatterChunk = { matrices: [], centres: [], counts: [], lows: [], highs: [] };
    for (const [k, kind] of this.kinds.entries()) {
      const feet: number[] = [];
      if (kind.foot) wallFeet(near, x0, z0, size, kind.foot * this.density, feet);
      const candidates = kind.foot ? feet.length / 3 : Math.round(kind.density * this.density * size * size);
      const matrices = new Float32Array(candidates * 16),
        centres = new Float32Array(candidates * 3);
      let count = 0;
      for (let c = 0; c < candidates; c++) {
        if (c % 24 === 0) yield;
        let x = kind.foot ? feet[c * 3] : x0 + scatterHash(ix, iz, k, c * 7) * size,
          z = kind.foot ? feet[c * 3 + 1] : z0 + scatterHash(ix, iz, k, c * 7 + 1) * size;
        if (Math.abs(x) > halfW - 0.5 || Math.abs(z) > halfD - 0.5) continue;
        let w = kind.weight(at(x, z));
        if (kind.clump) w *= 1 - kind.clump + kind.clump * 2 * flat((lookNoise(x * 0.33 + k * 17, z * 0.33 - k * 9) - 0.25) / 0.6);
        if (scatterHash(ix, iz, k, c * 7 + 2) >= w) continue;
        if (map.coast && coastDistance(x, z, map) < 1.5) continue;
        if (map.streams && kind.rooted && streamDistance(x, z, map) < 1.7) continue;
        const clear = kind.foot ? 0.02 : 0.15;
        if (near.some((b) => Math.abs(x - b.x) < b.w / 2 + clear && Math.abs(z - b.z) < b.d / 2 + clear)) continue;
        // The field is sampled every two metres; a road's edge is sharper.
        if (kind.rooted && !kind.foot && villageRoad(map, x, z) > 0.25) continue;
        if (!kind.blastProof && terrainCut(x, z, map) > scatterRules.cutDepth) continue;
        let y = groundHeight(x, z, map);
        if (kind.lip) {
          const edge = edgeNear(map, x, z, y, Math.floor(scatterHash(ix, iz, k, c * 7 + 3) * 4));
          if (!edge) continue;
          ({ x, z } = edge);
          y = groundHeight(x, z, map);
          const scale = kind.size[0] + (kind.size[1] - kind.size[0]) * scatterHash(ix, iz, k, c * 7 + 5),
            cos = Math.cos(edge.down) * scale,
            sin = Math.sin(edge.down) * scale;
          // Its length runs down the face, its thickness off it.
          matrices.set(
            [
              ...[edge.dx * cos, -sin, edge.dz * cos, 0],
              ...[edge.dx * sin, cos, edge.dz * sin, 0],
              ...[-edge.dz * scale, 0, edge.dx * scale, 0],
              ...[x, y, z, 1],
            ],
            count * 16,
          );
          centres.set([x, y, z], count * 3);
          count++;
          continue;
        }
        // An upper storey or a wall sunk in a bank has no foot here.
        if (kind.foot && Math.abs(feet[c * 3 + 2] - y) > 0.4) continue;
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
      let low = Infinity,
        high = -Infinity;
      for (let i = 0; i < count; i++) {
        low = Math.min(low, centres[i * 3 + 1]);
        high = Math.max(high, centres[i * 3 + 1]);
      }
      chunk.lows.push(low);
      chunk.highs.push(high);
    }
    const key = `${ix},${iz}`;
    this.chunks.set(key, chunk);
    this.stale.delete(key);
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

// No piece of this kind in the chunk is farther from the eye than this. Turf hangs up to a
// step outside its chunk (`lipReach`).
function farthest(ix: number, iz: number, chunk: ScatterChunk, k: number, x: number, y: number, z: number) {
  const half = scatterRules.chunk / 2,
    dx = Math.abs((ix + 0.5) * scatterRules.chunk - x) + half + lipReach,
    dz = Math.abs((iz + 0.5) * scatterRules.chunk - z) + half + lipReach,
    dy = Math.max(Math.abs(chunk.lows[k] - y), Math.abs(chunk.highs[k] - y));
  return Math.hypot(dx, dy, dz);
}

// The ring the renderer draws: per kind, the instance matrices of every piece
// within the radius of the eye, faded toward the edge.
export class ScatterRing {
  readonly data: Float32Array[];
  readonly counts: number[];
  // Where the eye was when the ring was last rebuilt, and when the chunks round it were last looked over.
  private last = { x: Infinity, y: Infinity, z: Infinity };
  private looked = { x: Infinity, z: Infinity };
  // Chunks still to lay out, the nearest last, and the one in hand.
  private missing: { ix: number; iz: number; d: number }[] = [];
  private work?: { ix: number; iz: number; steps: Generator<void, ScatterChunk, void> };
  // A chunk in reach was laid out and is not in the ring yet, for so many frames.
  private fresh = false;
  private waited = 0;
  readonly capacity: number[];
  constructor(readonly field: ScatterField) {
    this.capacity = field.kinds.map((k) => (k.shape === "tuft" ? scatterRules.grassCapacity : scatterRules.capacity));
    this.data = this.capacity.map((n) => new Float32Array(n * 16));
    this.counts = field.kinds.map(() => 0);
  }
  invalidate(keys: Iterable<string>) {
    const changed = [...keys];
    // The one in hand was begun on the old ground.
    const inHand = !!this.work && changed.includes(`${this.work.ix},${this.work.iz}`);
    if (inHand) this.work = undefined;
    if (this.field.invalidate(changed) || inHand) this.looked.x = Infinity;
  }
  // Lays out missing chunks nearest first while the budget lasts, at least a
  // step of one a call, then rebuilds the instance data if the eye moved or
  // chunks in reach came in. Returns true when `data`/`counts` changed.
  update(eyeX: number, eyeY: number, eyeZ: number, budgetMs = 1.5, now: () => number = () => performance.now()) {
    if (!this.field.kinds.length) return false;
    const { radius, step, gather } = scatterRules;
    if (Math.hypot(eyeX - this.looked.x, eyeZ - this.looked.z) >= step) this.look(eyeX, eyeZ);
    if (this.work || this.missing.length) this.layOut(eyeX, eyeZ, budgetMs, now);
    const moved = Math.hypot(eyeX - this.last.x, eyeY - this.last.y, eyeZ - this.last.z);
    if (moved < step) {
      if (!this.fresh) return false;
      const more = this.missing.length > 0 && this.missing[this.missing.length - 1].d <= radius;
      if (more && ++this.waited < gather) return false;
    }
    this.field.evict(eyeX, eyeZ, radius + scatterRules.chunk * 2);
    this.last = { x: eyeX, y: eyeY, z: eyeZ };
    this.fresh = false;
    this.waited = 0;
    this.rebuild(eyeX, eyeY, eyeZ);
    return true;
  }
  // Which chunks in reach, and a little past it, are not laid out.
  private look(eyeX: number, eyeZ: number) {
    const { radius, chunk: size, ahead } = scatterRules,
      reach = radius + ahead;
    this.looked = { x: eyeX, z: eyeZ };
    this.missing = [];
    for (let ix = Math.floor((eyeX - reach) / size); ix <= Math.floor((eyeX + reach) / size); ix++)
      for (let iz = Math.floor((eyeZ - reach) / size); iz <= Math.floor((eyeZ + reach) / size); iz++) {
        const d = chunkDistance(ix, iz, eyeX, eyeZ, size);
        if (d > reach || (this.work?.ix === ix && this.work.iz === iz) || this.field.has(`${ix},${iz}`)) continue;
        this.missing.push({ ix, iz, d });
      }
    this.missing.sort((a, b) => b.d - a.d);
  }
  private layOut(eyeX: number, eyeZ: number, budgetMs: number, now: () => number) {
    const start = now();
    do {
      if (!this.work) {
        const next = this.missing.pop();
        if (!next) return;
        this.work = { ix: next.ix, iz: next.iz, steps: this.field.building(next.ix, next.iz) };
      }
      const { ix, iz, steps } = this.work;
      if (!steps.next().done) continue;
      this.work = undefined;
      if (chunkDistance(ix, iz, eyeX, eyeZ) <= scatterRules.radius) this.fresh = true;
    } while (now() - start < budgetMs);
  }
  private rebuild(eyeX: number, eyeY: number, eyeZ: number) {
    const { radius, chunk: size, fade } = scatterRules;
    this.counts.fill(0);
    for (let ix = Math.floor((eyeX - radius) / size); ix <= Math.floor((eyeX + radius) / size); ix++)
      for (let iz = Math.floor((eyeZ - radius) / size); iz <= Math.floor((eyeZ + radius) / size); iz++) {
        if (chunkDistance(ix, iz, eyeX, eyeZ, size) > radius) continue;
        const chunk = this.field.get(`${ix},${iz}`);
        if (!chunk) continue;
        for (let k = 0; k < chunk.counts.length; k++) {
          const src = chunk.matrices[k],
            centres = chunk.centres[k],
            out = this.data[k],
            // Small things are lost in the ground long before the ring's edge.
            reach = Math.min(radius, this.field.kinds[k].reach ?? radius),
            inner = reach - fade;
          let count = this.counts[k];
          const pieces = chunk.counts[k];
          // Most chunks lie wholly inside the edge, where every piece is full size.
          if (pieces && count + pieces <= this.capacity[k] && farthest(ix, iz, chunk, k, eyeX, eyeY, eyeZ) <= inner) {
            out.set(chunk.matrices[k], count * 16);
            this.counts[k] = count + pieces;
            continue;
          }
          for (let i = 0; i < chunk.counts[k] && count < this.capacity[k]; i++) {
            const dx = centres[i * 3] - eyeX,
              dy = centres[i * 3 + 1] - eyeY,
              dz = centres[i * 3 + 2] - eyeZ;
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (d >= reach) continue;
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
  /** Into the leaf texture (src/foliage.ts), for a kind built from its sprays. */
  uvs?: number[];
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
  // A plant of single sheets (src/undergrowth.ts) in the kind's two colours.
  plant(data: PlantMesh, main: number[], accent: number[]) {
    const first = this.positions.length / 3;
    this.positions.push(...data.positions);
    this.normals.push(...data.normals);
    for (const [i, shade] of data.shades.entries())
      this.colors.push(...(data.accents[i] ? accent : main).map((v) => Math.min(1, v * shade)), 1);
    for (const i of data.indices) this.indices.push(first + i);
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
    case "weed": {
      // Stalks with leaves in pairs, blades of grass between them, and crumbs of
      // mortar and brick at the foot.
      const stalks = Math.max(3, Math.round(5 * detail));
      for (let i = 0; i < stalks; i++) {
        const around = i * 2.39996 + 0.7,
          out = 0.16 * Math.sqrt((i + 0.2) / stalks),
          x = Math.cos(around) * out,
          z = Math.sin(around) * out,
          h = 0.16 + scatterHash(i, 31, 2, 3) * 0.22,
          shade = 0.8 + scatterHash(i, 32, 2, 3) * 0.4,
          leaf = linear(main, shade),
          tip = linear(main, shade * 1.45),
          tiers = 3;
        for (let t = 0; t < tiers; t++)
          for (const s of [0, Math.PI]) {
            const turn = around + s + t * 1.5,
              y = h * (0.25 + (0.75 * (t + 0.6)) / tiers),
              long = 0.095 * (1.15 - t * 0.17),
              cx = Math.cos(turn),
              cz = Math.sin(turn);
            const root = m.vertex(x, y, z, up, leaf),
              left = m.vertex(x + cx * long * 0.5 - cz * long * 0.3, y + 0.012, z + cz * long * 0.5 + cx * long * 0.3, up, leaf),
              right = m.vertex(x + cx * long * 0.5 + cz * long * 0.3, y + 0.012, z + cz * long * 0.5 - cx * long * 0.3, up, tip),
              end = m.vertex(x + cx * long, y - 0.02, z + cz * long, up, tip);
            m.tri(root, left, end);
            m.tri(root, end, right);
          }
        const s0 = m.vertex(x - 0.004, -0.02, z, up, leaf),
          s1 = m.vertex(x + 0.004, -0.02, z, up, leaf),
          s2 = m.vertex(x, h, z, up, leaf);
        m.tri(s0, s1, s2);
      }
      for (let i = 0; i < 8; i++) {
        const around = i * 2.39996,
          out = 0.09 + scatterHash(i, 33, 2, 3) * 0.14,
          x = Math.cos(around) * out,
          z = Math.sin(around) * out,
          h = 0.1 + scatterHash(i, 34, 2, 3) * 0.16,
          foot = linear(main, 0.8);
        const a0 = m.vertex(x - 0.007, -0.02, z, up, foot),
          a1 = m.vertex(x + 0.007, -0.02, z + 0.004, up, foot),
          a2 = m.vertex(x + Math.cos(around) * 0.07, h, z + Math.sin(around) * 0.07, up, linear(main, 1.35));
        m.tri(a0, a1, a2);
      }
      for (let i = 0; i < 3; i++) {
        const t = 2 + i * 2.1;
        m.rock(Math.cos(t) * 0.17, Math.sin(t) * 0.15, 0.022 + i * 0.008, 0.02 + i * 0.007, 40 + i, a, 0.2);
      }
      break;
    }
    case "wisps":
      // Lying flat: straws crossed anyhow, and curled leaves.
      for (let i = 0; i < 18; i++) {
        const turn = scatterHash(i, 35, 2, 3) * Math.PI,
          around = i * 2.39996,
          out = 0.3 * Math.sqrt(i / 18),
          x = Math.cos(around) * out,
          z = Math.sin(around) * out,
          long = 0.05 + scatterHash(i, 36, 2, 3) * 0.07,
          dx = Math.cos(turn) * long,
          dz = Math.sin(turn) * long,
          y = 0.014 + (i % 4) * 0.004,
          straw = i % 3 !== 0,
          wide = straw ? 0.035 : 0.4,
          shade = linear(straw ? main : accent, 0.75 + scatterHash(i, 37, 2, 3) * 0.5),
          k = straw ? 1 : 0.42;
        const p0 = m.vertex(x - dx * k, y, z - dz * k, up, shade),
          p1 = m.vertex(x - dz * wide * k, y + (straw ? 0 : 0.012), z + dx * wide * k, up, shade),
          p2 = m.vertex(x + dx * k, y + 0.006, z + dz * k, up, shade),
          p3 = m.vertex(x + dz * wide * k, y + (straw ? 0 : 0.012), z - dx * wide * k, up, shade);
        m.tri(p0, p1, p2);
        m.tri(p0, p2, p3);
      }
      break;
    case "scrap": {
      // Two slats and the bearer they were nailed to, and a burst sandbag.
      const pale = linear(main, 1.2),
        sack = linear(accent, 1.15);
      m.box(0, 0.03, 0, 0.3, 0.014, 0.045, 0.15, c, pale, 0.05);
      m.box(0.05, 0.028, 0.14, 0.24, 0.013, 0.045, 0.32, linear(main, 0.8), c, -0.06);
      m.box(0.1, 0.012, 0.06, 0.03, 0.018, 0.17, 0.2, linear(main, 0.7));
      const ring = 9,
        centre = m.vertex(-0.22, 0.07, -0.2, up, sack);
      const edge = Array.from({ length: ring }, (_, i) => {
        const t = (i / ring) * Math.PI * 2,
          r = 0.12 + scatterHash(i, 38, 2, 3) * 0.09;
        return m.vertex(
          -0.22 + Math.cos(t) * r * 1.5,
          0.004 + (i % 3) * 0.008,
          -0.2 + Math.sin(t) * r,
          up,
          linear(accent, 0.7 + (i % 3) * 0.2),
        );
      });
      edge.forEach((v, i) => m.tri(centre, v, edge[(i + 1) % ring]));
      break;
    }
    case "lip": {
      // Laid down the face: x runs down it, y stands off it, z along the edge.
      const blades = Math.round(24 * detail);
      for (let i = 0; i < blades; i++) {
        const z = ((i + scatterHash(i, 41, 2, 3)) / blades - 0.5) * 0.7,
          long = 0.1 + scatterHash(i, 42, 2, 3) ** 2 * 0.26,
          off = 0.025 + scatterHash(i, 43, 2, 3) * 0.045,
          sway = (scatterHash(i, 44, 2, 3) - 0.5) * 0.12,
          wide = 0.007 / Math.sqrt(detail),
          shade = 0.75 + scatterHash(i, 45, 2, 3) * 0.5,
          root = linear(main, shade * 0.8),
          tip = linear(main, shade * 1.35);
        const v0 = m.vertex(-0.07, 0, z - wide, up, root),
          v1 = m.vertex(-0.07, 0, z + wide, up, root),
          v2 = m.vertex(long * 0.45, off, z + sway * 0.4 - wide, up, root),
          v3 = m.vertex(long * 0.45, off, z + sway * 0.4 + wide, up, root),
          v4 = m.vertex(long, off * 0.6, z + sway, up, tip);
        m.tri(v0, v1, v3);
        m.tri(v0, v3, v2);
        m.tri(v2, v3, v4);
      }
      for (let i = 0; i < 6; i++) {
        const z = (scatterHash(i, 46, 2, 3) - 0.5) * 0.6,
          long = 0.2 + scatterHash(i, 47, 2, 3) * 0.4,
          bend = (scatterHash(i, 48, 2, 3) - 0.5) * 0.16;
        const v0 = m.vertex(0.04, 0.006, z - 0.005, up, a),
          v1 = m.vertex(0.04, 0.006, z + 0.005, up, a),
          v2 = m.vertex(long * 0.6, 0.022, z + bend - 0.003, up, a),
          v3 = m.vertex(long * 0.6, 0.022, z + bend + 0.003, up, a),
          v4 = m.vertex(long, 0.012, z + bend * 0.4, up, a);
        m.tri(v0, v1, v3);
        m.tri(v0, v3, v2);
        m.tri(v2, v3, v4);
      }
      break;
    }
    case "fern":
      m.plant(fernMesh(1, Math.round(4 + 3 * detail), Math.round(3 + 4 * detail)), c, a);
      break;
    case "sprig":
      m.plant(sprigMesh(2, Math.round(2 + 2 * detail)), c, a);
      break;
    case "leaves":
      m.plant(leafLitterMesh(3, Math.round(18 * detail)), c, a);
      break;
    case "cushion": {
      const leaves = foliageGeometry("cushion", 0, main);
      return { ...leaves, positions: leaves.positions.map((v) => v * 0.5) };
    }
    case "boulder":
      m.plant(boulderMesh(), c, a);
      break;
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
