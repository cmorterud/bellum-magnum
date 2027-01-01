import { groundHeight, terrainResolution, type MapDefinition } from "./map";
import type { DestructionChange } from "./destruction";
import type { TerrainGeometry } from "./terrain-geometry";

// Normals are kept by exact ground point between rebuilds. Points are found
// through a numeric hash of x and z (1/64 m) then compared exactly; buckets of
// 4 m list the hashes so an edit can drop the normals it can reach. No string
// keys: those were most of the cost of a patch's normals.
type NormalEntry = { x: number; y: number; z: number; normal: number[] };
type NormalCache = { revision: number; entries: Map<number, NormalEntry[]>; buckets: Map<number, Set<number>>; added: number };
/** Kept normals, some 25 fully dug patches of them, before all are let go: a long battle digs hundreds. */
export const keptNormals = 30_000;
const normalCaches = new WeakMap<MapDefinition, NormalCache>();
const revisionOf = (map: MapDefinition) => map.destruction?.terrainRevision ?? map.destruction?.revision ?? 0;
const pointHash = (x: number, z: number) => Math.round(x * 64) * 1048576 + Math.round(z * 64);
const bucketOf = (x: number, z: number) => (Math.floor(x / 4) + 4096) * 8192 + Math.floor(z / 4) + 4096;
function normalCache(map: MapDefinition) {
  const revision = revisionOf(map);
  let cache = normalCaches.get(map);
  if (!cache || cache.revision !== revision) {
    cache = { revision, entries: new Map(), buckets: new Map(), added: 0 };
    normalCaches.set(map, cache);
  }
  return cache;
}
/** Drops the kept normals: once a worker lights the ground the page has no use for them. */
export const forgetTerrainNormals = (map: MapDefinition) => void normalCaches.delete(map);
// Official changes retain normals outside the cut's sampling footprint. A caller
// that changes revision without this notification safely gets a cold cache.
export function invalidateTerrainNormals(map: MapDefinition, change: Pick<DestructionChange, "terrain">) {
  const cache = normalCaches.get(map),
    revision = revisionOf(map);
  if (!cache || cache.revision === revision) return;
  if (cache.revision !== revision - 1 || !change.terrain.length) {
    normalCaches.delete(map);
    return;
  }
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const edit of change.terrain) {
    const comma = edit.key.indexOf(","),
      x = Number(edit.key.slice(0, comma)) * terrainResolution,
      z = Number(edit.key.slice(comma + 1)) * terrainResolution;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const padding = terrainResolution * 2 + 0.004;
  minX -= padding;
  maxX += padding;
  minZ -= padding;
  maxZ += padding;
  for (let x = Math.floor(minX / 4); x <= Math.floor(maxX / 4); x++)
    for (let z = Math.floor(minZ / 4); z <= Math.floor(maxZ / 4); z++) {
      const bucketKey = (x + 4096) * 8192 + z + 4096,
        bucket = cache.buckets.get(bucketKey);
      if (!bucket) continue;
      for (const hash of bucket) {
        const list = cache.entries.get(hash);
        if (!list) {
          bucket.delete(hash);
          continue;
        }
        let kept = 0;
        for (const entry of list) if (!(entry.x >= minX && entry.x <= maxX && entry.z >= minZ && entry.z <= maxZ)) list[kept++] = entry;
        list.length = kept;
        if (!kept) {
          cache.entries.delete(hash);
          bucket.delete(hash);
        }
      }
      if (!bucket.size) cache.buckets.delete(bucketKey);
    }
  cache.revision = revision;
}

// Lighting follows the same world-space height field on both sides of UV,
// quad and patch seams. Rendering keeps the exact existing collision vertices.
// Allocates little per vertex: this runs for every vertex of every rebuilt patch.
// `keep`: the patch may be shaped again after a blast.
export function terrainNormals(map: MapDefinition, data: TerrainGeometry, faceNormals: number[], keep = true): number[] {
  if (!map.terrain) return faceNormals;
  const normals = faceNormals.slice();
  // This build's normals by point and height to the millimetre.
  const local = new Map<number, { x: number; level: number; z: number; normal: number[] }[]>();
  const shared = keep ? normalCache(map) : undefined;
  if (shared && shared.added > keptNormals) {
    shared.entries.clear();
    shared.buckets.clear();
    shared.added = 0;
  }
  const probe = 0.001;
  const step = terrainResolution;
  const positions = data.positions,
    length = positions.length;
  // Each new normal asks for the ground at its point and at the grid points a
  // step either side, so a patch asked for every grid point's height four or
  // five times over. Those (exact multiples of the step) are kept for this
  // build; the millimetre probes around a point are asked for as before.
  const gridHeights = new Map<number, number>();
  const ground = (x: number, z: number) => {
    const ix = x / step,
      iz = z / step;
    if (!Number.isInteger(ix) || !Number.isInteger(iz)) return groundHeight(x, z, map);
    const key = (ix + 32768) * 65536 + (iz + 32768);
    let height = gridHeights.get(key);
    if (height === undefined) gridHeights.set(key, (height = groundHeight(x, z, map)));
    return height;
  };
  const slope = (px: number, pz: number, height: number, dx: number, dz: number) => {
    const low = ground(px - dx * probe, pz - dz * probe);
    const high = ground(px + dx * probe, pz + dz * probe);
    const left = Math.abs(low - height) < 0.03;
    const right = Math.abs(high - height) < 0.03;
    const before = ground(px - dx * step, pz - dz * step);
    const after = ground(px + dx * step, pz + dz * step);
    if (left && right) return (after - before) / (step * 2);
    if (right) return (after - height) / step;
    if (left) return (height - before) / step;
    return 0;
  };
  for (let i = 0; i < length; i += 3) {
    let fx = faceNormals[i],
      fy = faceNormals[i + 1],
      fz = faceNormals[i + 2];
    if (Math.hypot(fx, fy, fz) < 0.5) {
      // A collapsed end of a vertical side can belong only to its degenerate
      // triangle. Borrow the other end's face normal instead of normalizing zero.
      const start = Math.floor(i / 12) * 12;
      let found = false;
      for (let j = start; j < start + 12 && j < faceNormals.length; j += 3)
        if (Math.hypot(faceNormals[j], faceNormals[j + 1], faceNormals[j + 2]) > 0.5) {
          fx = faceNormals[j];
          fy = faceNormals[j + 1];
          fz = faceNormals[j + 2];
          found = true;
          break;
        }
      if (!found && Math.hypot(fx, fy, fz) < 0.5) {
        fx = 0;
        fy = 1;
        fz = 0;
      }
      normals[i] = fx;
      normals[i + 1] = fy;
      normals[i + 2] = fz;
    }
    // Explicit vertical retaining cuts keep their hard silhouette/edge normals.
    if (Math.abs(fy) < 0.01) continue;
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2];
    const hash = pointHash(x, z),
      level = Math.round(y * 1000);
    let near = local.get(hash),
      normal: number[] | undefined;
    if (near) {
      for (const n of near)
        if (n.x === x && n.z === z && n.level === level) {
          normal = n.normal;
          break;
        }
    }
    if (!normal) {
      const kept = shared?.entries.get(hash);
      if (kept)
        for (const entry of kept)
          if (entry.x === x && entry.y === y && entry.z === z) {
            normal = entry.normal;
            break;
          }
      if (!normal) {
        // At a real authored cliff, sample the connected side rather than
        // blending a flat floor into the unrelated top of the bank. Corners in
        // the order (-,-), (-,+), (+,-), (+,+); the first closest one wins.
        let px = x,
          pz = z,
          best = Infinity,
          bestX = x,
          bestZ = z,
          discontinuous = false;
        for (let a = -1; a <= 1; a += 2)
          for (let b = -1; b <= 1; b += 2) {
            const cx = x + a * probe,
              cz = z + b * probe,
              error = Math.abs(ground(cx, cz) - y);
            if (error > 0.03) discontinuous = true;
            if (error < best) {
              best = error;
              bestX = cx;
              bestZ = cz;
            }
          }
        if (discontinuous) {
          px = bestX;
          pz = bestZ;
        }
        const height = ground(px, pz);
        const dx = slope(px, pz, height, 1, 0),
          dz = slope(px, pz, height, 0, 1);
        const length = Math.hypot(dx, 1, dz);
        normal = [-dx / length, 1 / length, -dz / length];
        if (shared) {
          const entry = { x, y, z, normal };
          shared.added++;
          if (kept) kept.push(entry);
          else shared.entries.set(hash, [entry]);
          const bucketKey = bucketOf(x, z);
          let bucket = shared.buckets.get(bucketKey);
          if (!bucket) {
            bucket = new Set();
            shared.buckets.set(bucketKey, bucket);
          }
          bucket.add(hash);
        }
      }
      const record = { x, level, z, normal };
      if (near) near.push(record);
      else local.set(hash, [record]);
    }
    normals[i] = normal[0];
    normals[i + 1] = normal[1];
    normals[i + 2] = normal[2];
  }
  return normals;
}
