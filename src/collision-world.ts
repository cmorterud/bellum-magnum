import { pitchedBoxRay } from "./box-geometry";
import type { DestructionChange } from "./destruction";
import type { Vec, V3 } from "./engine/vec";
import { type MapDefinition, industrialMap, invalidateCoverLookup, moveOnMap, blocked, groundHeight } from "./map";
import type { CollisionWorld } from "./sim-types";
import { terrainRayCeiling } from "./terrain-ray-bounds";

export class WorldCollision implements CollisionWorld {
  private boxBuckets?: {
    boxes: MapDefinition["boxes"];
    length: number;
    cells: Map<string, MapDefinition["boxes"]>;
  };
  constructor(public map: MapDefinition = industrialMap) {}
  setMap(map: MapDefinition) {
    this.map = map;
    this.boxBuckets = undefined;
    invalidateCoverLookup(map);
  }
  updateWorld(change: DestructionChange) {
    if (change.geometry !== false) {
      this.boxBuckets = undefined;
      invalidateCoverLookup(this.map);
    }
  }
  // Broad phase only: retain the exact existing slab and terrain intersections.
  // Most projectile/grenade sweeps touch one eight-meter cell, not every lining.
  // A long diagonal walks only the cells its line crosses, column by column
  // (a box is listed in every cell it overlaps, so none on the line is missed).
  private rayBoxes(a: V3, b: V3, minX: number, maxX: number, minZ: number, maxZ: number) {
    const x0 = Math.floor(minX / 8),
      x1 = Math.floor(maxX / 8),
      z0 = Math.floor(minZ / 8),
      z1 = Math.floor(maxZ / 8);
    const long = (x1 - x0 + 1) * (z1 - z0 + 1) > 16;
    if (long && this.map.boxes.length < 64) return this.map.boxes;
    let index = this.boxBuckets;
    if (!index || index.boxes !== this.map.boxes || index.length !== this.map.boxes.length) {
      const cells = new Map<string, MapDefinition["boxes"]>();
      for (const box of this.map.boxes) {
        for (let x = Math.floor((box.x - box.w / 2) / 8); x <= Math.floor((box.x + box.w / 2) / 8); x++)
          for (let z = Math.floor((box.z - box.d / 2) / 8); z <= Math.floor((box.z + box.d / 2) / 8); z++) {
            const key = `${x},${z}`,
              bucket = cells.get(key);
            if (bucket) bucket.push(box);
            else cells.set(key, [box]);
          }
      }
      index = { boxes: this.map.boxes, length: this.map.boxes.length, cells };
      this.boxBuckets = index;
    }
    if (x0 === x1 && z0 === z1) return index.cells.get(`${x0},${z0}`) ?? [];
    const boxes = new Set<MapDefinition["boxes"][number]>();
    if (long) {
      const dx = b.x - a.x,
        dz = b.z - a.z;
      for (let x = x0; x <= x1; x++) {
        // The line's z span inside this column (all of it when it runs along z).
        let zLow = minZ,
          zHigh = maxZ;
        if (Math.abs(dx) > 1e-9) {
          const t1 = Math.max(0, Math.min(1, (x * 8 - a.x) / dx)),
            t2 = Math.max(0, Math.min(1, ((x + 1) * 8 - a.x) / dx));
          zLow = a.z + dz * Math.min(t1, t2);
          zHigh = a.z + dz * Math.max(t1, t2);
          if (zLow > zHigh) [zLow, zHigh] = [zHigh, zLow];
        }
        for (let z = Math.floor(zLow / 8 - 1e-6); z <= Math.floor(zHigh / 8 + 1e-6); z++)
          for (const box of index.cells.get(`${x},${z}`) ?? []) boxes.add(box);
      }
      return boxes;
    }
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (const box of index.cells.get(`${x},${z}`) ?? []) boxes.add(box);
    return boxes;
  }
  move(p: Vec, d: Vec): Vec {
    // Decks stacked in the air need the support-aware walk the renderer uses.
    if (this.map.terrain || this.map.sky || this.map.fort) return moveOnMap(p, d, this.map);
    let x = p.x,
      z = p.z;
    if (!blocked(x + d.x, z, 0.5, this.map)) x += d.x;
    if (!blocked(x, z + d.z, 0.5, this.map)) z += d.z;
    return { x, z };
  }
  ray(a: V3, b: V3): number {
    let nearest = 1;
    const minX = Math.min(a.x, b.x),
      maxX = Math.max(a.x, b.x),
      minY = Math.min(a.y, b.y),
      maxY = Math.max(a.y, b.y),
      minZ = Math.min(a.z, b.z),
      maxZ = Math.max(a.z, b.z);
    // Exact slabs matter for short grenade sweeps and very thin timber panels.
    for (const box of this.rayBoxes(a, b, minX, maxX, minZ, maxZ)) {
      if (box.architecture?.roofPitch) {
        nearest = Math.min(nearest, pitchedBoxRay(a, b, box));
        continue;
      }
      // Most bullet/near-miss/canister sweeps are short. Reject distant boxes
      // before allocating slab endpoints and testing all three axes.
      if (
        maxX < box.x - box.w / 2 ||
        minX > box.x + box.w / 2 ||
        maxZ < box.z - box.d / 2 ||
        minZ > box.z + box.d / 2 ||
        maxY < (box.baseY ?? 0) ||
        minY > (box.baseY ?? 0) + box.h
      )
        continue;
      let entry = 0,
        exit = 1;
      const low = {
        x: box.x - box.w / 2,
        y: box.baseY ?? 0,
        z: box.z - box.d / 2,
      };
      const high = {
        x: box.x + box.w / 2,
        y: (box.baseY ?? 0) + box.h,
        z: box.z + box.d / 2,
      };
      for (const axis of ["x", "y", "z"] as const) {
        const delta = b[axis] - a[axis];
        if (Math.abs(delta) < 1e-10) {
          if (a[axis] < low[axis] || a[axis] > high[axis]) {
            entry = 2;
            break;
          }
        } else {
          const t1 = (low[axis] - a[axis]) / delta,
            t2 = (high[axis] - a[axis]) / delta;
          entry = Math.max(entry, Math.min(t1, t2));
          exit = Math.min(exit, Math.max(t1, t2));
        }
      }
      if (entry <= exit) nearest = Math.min(nearest, entry);
    }
    if (
      minX > -this.map.width / 2 + 0.5 &&
      maxX < this.map.width / 2 - 0.5 &&
      minZ > -this.map.depth / 2 + 0.5 &&
      maxZ < this.map.depth / 2 - 0.5 &&
      minY > terrainRayCeiling(this.map, minX, maxX, minZ, maxZ)
    )
      return nearest;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 5));
    const terrainHit = (t: number) => {
      const x = a.x + (b.x - a.x) * t,
        y = a.y + (b.y - a.y) * t,
        z = a.z + (b.z - a.z) * t;
      return (
        y < groundHeight(x, z, this.map) || (y < 4 && (Math.abs(x) > this.map.width / 2 - 0.5 || Math.abs(z) > this.map.depth / 2 - 0.5))
      );
    };
    for (let i = 1; i <= n; i++) {
      if (terrainHit(i / n)) {
        let low = (i - 1) / n,
          high = i / n;
        for (let j = 0; j < 12; j++) {
          const middle = (low + high) / 2;
          if (terrainHit(middle)) high = middle;
          else low = middle;
        }
        return Math.min(nearest, high);
      }
    }
    return nearest;
  }
}

/**
 * The world every host's match collides with: the box and terrain world above,
 * whose map and destruction changes also reach listeners such as the renderer.
 * The browser game, the co-op server and the tests then trace the same sight
 * lines and bullets; the renderer only draws.
 */
export class ListenedCollision implements CollisionWorld {
  readonly world: WorldCollision;
  constructor(
    map: MapDefinition,
    private readonly listeners: readonly Pick<CollisionWorld, "setMap" | "updateWorld">[],
  ) {
    this.world = new WorldCollision(map);
  }
  setMap(map: MapDefinition) {
    this.world.setMap(map);
    for (const listener of this.listeners) listener.setMap?.(map);
  }
  updateWorld(change: DestructionChange) {
    this.world.updateWorld(change);
    for (const listener of this.listeners) listener.updateWorld?.(change);
  }
  move(from: Vec, delta: Vec) {
    return this.world.move(from, delta);
  }
  ray(from: V3, to: V3) {
    return this.world.ray(from, to);
  }
}
