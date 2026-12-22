import { AmmoPhysicsWorld, type Entity, Quat, Vec3, BODYGROUP_STATIC, BODYMASK_ALL } from "playcanvas";
import type { TerrainGeometry } from "./terrain-geometry";
import Ammo from "sync-ammo/dist/ammo.module.js";

export function createPhysicsWorld() {
  (globalThis as unknown as { Ammo: unknown }).Ammo = Ammo;
  // A standalone Application does not run the editor's library-loading lifecycle.
  return new AmmoPhysicsWorld();
}

// The physics engine's heap cannot grow (tools/physics-heap-plugin.ts sets its
// size at build time), and running out aborts the whole engine for good: the
// game loop then dies with "Aborted(OOM)". The ground is its big tenant: some
// 82 bytes a collision triangle measured, 40 MB for Spring Offensive at load,
// and each shell crater adds about 370 triangles. So the ground may take only
// `share` of the heap; past that a changed patch keeps its last collision
// shape (the drawn ground still changes) and ragdolls, debris and rays there
// meet the older surface.
export const terrainPhysicsRules = { bytesPerTriangle: 90, share: 0.75 };
export function terrainTriangleBudget(heapBytes: number = Ammo.HEAP8.length) {
  return Math.floor((heapBytes * terrainPhysicsRules.share) / terrainPhysicsRules.bytesPerTriangle);
}
// Terrain changes replace geometry permanently. Own its native mesh data rather
// than putting each revision in the engine's lifetime geometry-source cache.
export class TerrainPhysics {
  world = createPhysicsWorld();
  private patches = new Map<
    string,
    {
      body: ReturnType<AmmoPhysicsWorld["createBody"]>;
      shape: object;
      triangles: object;
      count: number;
    }
  >();
  /** Collision triangles held now, and patch changes refused for want of room. */
  triangles = 0;
  refused = 0;
  budget = terrainTriangleBudget();
  /** False when the patch kept its last shape because the heap has no room for the new one. */
  setPatch(key: string, data: TerrainGeometry | { positions: ArrayLike<number>; indices: ArrayLike<number> }, entity: Entity): boolean {
    const old = this.patches.get(key),
      count = data.indices.length / 3;
    if (this.triangles - (old?.count ?? 0) + count > this.budget && count > (old?.count ?? 0)) {
      if (this.refused++ === 0)
        console.warn(`Ground collision is full (${this.triangles} triangles): new craters keep their old collision shape`);
      return false;
    }
    this.triangles += count - (old?.count ?? 0);
    if (old) {
      this.world.removeBody(old.body);
      this.world.destroyBody(old.body);
      Ammo.destroy(old.shape);
      Ammo.destroy(old.triangles);
    }
    const triangles = new Ammo.btTriangleMesh();
    const point = new Ammo.btVector3();
    const positions = data.positions,
      count3 = positions.length;
    // Quads repeat their corners: each distinct point goes to the engine once.
    // Points are found by exact x, y and z through a numeric hash of x and z
    // (no string per vertex: those keys were most of a patch's collision cost).
    const indices = new Int32Array(count3 / 3);
    const firstAt = new Map<number, number>(),
      nextAt = new Int32Array(count3 / 3).fill(-1);
    try {
      for (let v = 0, i = 0; i < count3; v++, i += 3) {
        const x = positions[i],
          y = positions[i + 1],
          z = positions[i + 2];
        const hash = Math.round(x * 64) * 1048576 + Math.round(z * 64);
        let seen = firstAt.get(hash) ?? -1,
          last = -1;
        while (seen >= 0) {
          const j = seen * 3;
          if (positions[j] === x && positions[j + 1] === y && positions[j + 2] === z) break;
          last = seen;
          seen = nextAt[seen];
        }
        if (seen >= 0) {
          indices[v] = indices[seen];
          continue;
        }
        point.setValue(x, y, z);
        indices[v] = triangles.findOrAddVertex(point, false) as number;
        if (last >= 0) nextAt[last] = v;
        else firstAt.set(hash, v);
      }
      triangles.getIndexedMeshArray().at(0).m_numTriangles = data.indices.length / 3;
      for (let i = 0; i < data.indices.length; i++) triangles.addIndex(indices[data.indices[i]]);
    } finally {
      Ammo.destroy(point);
    }
    const shape = new Ammo.btBvhTriangleMeshShape(triangles, true);
    const body = this.world.createBody({
      type: "static",
      mass: 0,
      shape,
      position: new Vec3(),
      rotation: new Quat(),
      entity,
    });
    this.world.addBody(body, BODYGROUP_STATIC, BODYMASK_ALL);
    this.patches.set(key, { body, shape, triangles, count });
    return true;
  }
  ray(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
    return (
      this.world.raycastFirst(new Vec3(a.x, a.y, a.z), new Vec3(b.x, b.y, b.z), { filterCollisionMask: BODYGROUP_STATIC })?.hitFraction ?? 1
    );
  }
  destroy() {
    for (const { body, shape, triangles } of this.patches.values()) {
      this.world.removeBody(body);
      this.world.destroyBody(body);
      Ammo.destroy(shape);
      Ammo.destroy(triangles);
    }
    this.patches.clear();
    this.triangles = 0;
    this.world.destroy();
  }
}
