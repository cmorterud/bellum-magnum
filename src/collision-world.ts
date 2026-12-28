import { pitchedBoxRay } from "./box-geometry";
import { BoxGrid } from "./box-grid";
import type { DestructionChange } from "./destruction";
import type { Vec, V3 } from "./engine/vec";
import { type MapDefinition, testYard, invalidateCoverLookup, moveOnMap, blocked, groundHeight, raisedGround } from "./map";
import type { CollisionWorld } from "./sim-types";
import { ceilingAt, type TerrainCeilings, terrainCeilings, terrainRayCeiling } from "./terrain-ray-bounds";

export class WorldCollision implements CollisionWorld {
  private grid?: BoxGrid;
  // Boxes came, went or moved since the grid was read.
  private stale = false;
  private met: Met = { seen: new Uint32Array(0), found: new Uint32Array(0), pass: 0 };
  constructor(public map: MapDefinition = testYard) {}
  setMap(map: MapDefinition) {
    this.map = map;
    this.grid = undefined;
    invalidateCoverLookup(map);
  }
  boxesMoved() {
    this.stale = true;
  }
  updateWorld(change: DestructionChange) {
    if (change.geometry !== false) {
      this.stale = true;
      invalidateCoverLookup(this.map);
    }
  }
  // Broad phase only: retain the exact existing slab and terrain intersections.
  // Most projectile/grenade sweeps touch one eight-meter cell, not every lining.
  // A long diagonal walks only the cells its line crosses, column by column
  // (a box is listed in every cell it overlaps, so none on the line is missed).
  // Gathers the numbers of the boxes to test into `found`, each once.
  private rayBoxes(grid: BoxGrid, a: V3, b: V3, minX: number, maxX: number, minZ: number, maxZ: number): number {
    const x0 = Math.floor(minX / 8),
      x1 = Math.floor(maxX / 8),
      z0 = Math.floor(minZ / 8),
      z1 = Math.floor(maxZ / 8);
    const long = (x1 - x0 + 1) * (z1 - z0 + 1) > 16,
      dx = b.x - a.x,
      dz = b.z - a.z;
    const { met } = this,
      { seen, found } = met,
      pass = ++met.pass;
    let count = 0;
    for (let x = Math.max(x0, grid.c0); x <= x1 && x < grid.c0 + grid.columns; x++) {
      let zFrom = z0,
        zTo = z1;
      if (long) {
        // The line's z span inside this column (all of it when it runs along z).
        let zLow = minZ,
          zHigh = maxZ;
        if (Math.abs(dx) > 1e-9) {
          const t1 = Math.max(0, Math.min(1, (x * 8 - a.x) / dx)),
            t2 = Math.max(0, Math.min(1, ((x + 1) * 8 - a.x) / dx)),
            from = a.z + dz * Math.min(t1, t2),
            to = a.z + dz * Math.max(t1, t2);
          zLow = Math.min(from, to);
          zHigh = Math.max(from, to);
        }
        zFrom = Math.floor(zLow / 8 - 1e-6);
        zTo = Math.floor(zHigh / 8 + 1e-6);
      }
      for (let z = Math.max(zFrom, grid.r0); z <= zTo && z < grid.r0 + grid.rows; z++) {
        const cell = grid.places[(z - grid.r0) * grid.columns + (x - grid.c0)];
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) {
          const k = cell[i];
          if (seen[k] === pass) continue;
          seen[k] = pass;
          found[count++] = k;
        }
      }
    }
    return count;
  }
  private boxGrid(): BoxGrid {
    const { boxes } = this.map;
    if (!this.grid || ((this.stale || !this.grid.holds(boxes)) && !this.grid.refresh(boxes))) this.grid = new BoxGrid(boxes, 8);
    this.stale = false;
    if (this.met.seen.length < this.grid.room)
      this.met = { seen: new Uint32Array(this.grid.room), found: new Uint32Array(this.grid.room), pass: 0 };
    return this.grid;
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
  // This runs hundreds of times a tick (every bot's sight lines) and
  // allocates nothing: no closures, sets or corner objects.
  ray(a: V3, b: V3): number {
    let nearest = 1;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z;
    const minX = Math.min(a.x, b.x),
      maxX = Math.max(a.x, b.x),
      minY = Math.min(a.y, b.y),
      maxY = Math.max(a.y, b.y),
      minZ = Math.min(a.z, b.z),
      maxZ = Math.max(a.z, b.z);
    // Exact slabs matter for short grenade sweeps and very thin timber panels.
    const grid = this.boxGrid(),
      { found } = this.met,
      count = this.rayBoxes(grid, a, b, minX, maxX, minZ, maxZ);
    for (let k = 0; k < count; k++) {
      const box = grid.boxes[found[k]]!;
      if (box.architecture?.roofPitch) {
        nearest = Math.min(nearest, pitchedBoxRay(a, b, box));
        continue;
      }
      const lowX = box.x - box.w / 2,
        highX = box.x + box.w / 2,
        lowZ = box.z - box.d / 2,
        highZ = box.z + box.d / 2,
        lowY = box.baseY ?? 0,
        highY = lowY + box.h;
      // Most bullet/near-miss/canister sweeps are short. Reject distant boxes
      // before testing all three axes.
      if (maxX < lowX || minX > highX || maxZ < lowZ || minZ > highZ || maxY < lowY || minY > highY) continue;
      let entry = 0,
        exit = 1;
      if (Math.abs(dx) < 1e-10) {
        if (a.x < lowX || a.x > highX) continue;
      } else {
        const t1 = (lowX - a.x) / dx,
          t2 = (highX - a.x) / dx;
        entry = Math.max(entry, Math.min(t1, t2));
        exit = Math.min(exit, Math.max(t1, t2));
      }
      if (Math.abs(dy) < 1e-10) {
        if (a.y < lowY || a.y > highY) continue;
      } else {
        const t1 = (lowY - a.y) / dy,
          t2 = (highY - a.y) / dy;
        entry = Math.max(entry, Math.min(t1, t2));
        exit = Math.min(exit, Math.max(t1, t2));
      }
      if (Math.abs(dz) < 1e-10) {
        if (a.z < lowZ || a.z > highZ) continue;
      } else {
        const t1 = (lowZ - a.z) / dz,
          t2 = (highZ - a.z) / dz;
        entry = Math.max(entry, Math.min(t1, t2));
        exit = Math.min(exit, Math.max(t1, t2));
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
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) * 5)),
      ceilings = terrainCeilings(this.map);
    for (let i = 1; i <= n; i++) {
      // Ground met past the nearest box can't be the first thing hit.
      if ((i - 1) / n >= nearest) return nearest;
      if (this.underground(a, dx, dy, dz, i / n, ceilings)) {
        let low = (i - 1) / n,
          high = i / n;
        for (let j = 0; j < 12; j++) {
          const middle = (low + high) / 2;
          if (this.underground(a, dx, dy, dz, middle, ceilings)) high = middle;
          else low = middle;
        }
        return Math.min(nearest, high);
      }
    }
    return nearest;
  }
  // Whether the point at t along a ray is under the ground or the map's edge.
  private underground(a: V3, dx: number, dy: number, dz: number, t: number, ceilings: TerrainCeilings | undefined): boolean {
    const x = a.x + dx * t,
      y = a.y + dy * t,
      z = a.z + dz * t;
    if (Math.abs(x) > this.map.width / 2 - 0.5 || Math.abs(z) > this.map.depth / 2 - 0.5) {
      if (this.map.open) return y < groundHeight(x, z, this.map);
      if (y < 4) return true;
    }
    // Most samples of a sight line pass over all the ground of their cell.
    if (ceilings && y > ceilingAt(ceilings, x, z) && !raisedGround(x, z, this.map)) return false;
    return y < groundHeight(x, z, this.map);
  }
}

// Scratch of one query, by box: which this pass has met, and their list.
interface Met {
  seen: Uint32Array;
  found: Uint32Array;
  pass: number;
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
  boxesMoved() {
    this.world.boxesMoved();
  }
  move(from: Vec, delta: Vec) {
    return this.world.move(from, delta);
  }
  ray(from: V3, to: V3) {
    return this.world.ray(from, to);
  }
}
