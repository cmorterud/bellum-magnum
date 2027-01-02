import { AmmoPhysicsWorld, type Entity, Quat, Vec3, BODYGROUP_STATIC, BODYMASK_ALL, platform } from "playcanvas";
import { groundSheetSide } from "./ground-sheet";
import { terrainPatchSize, terrainResolution } from "./map";
import type { TerrainGeometry } from "./terrain-geometry";
import createAmmo from "ammojs-typed/wasm";

// Bullet, compiled to WebAssembly. A page has to fetch and compile it first:
// main.ts waits for loadPhysics before it makes a renderer. (The same library
// as plain JavaScript was ready at once, but took ten times as long over the
// first body to fall and twice as long over the rest.)
let Ammo: any;
let loading: Promise<void> | undefined;
/** `file` is the address of ammo.wasm.wasm; without one it is read from the package (tests, tools). `phone`: see `physicsMemory`. */
export const loadPhysics = (file?: string, phone = false) =>
  (loading ??= new Promise<any>((ready, failed) => {
    createAmmo.call(globalThis, file ? { instantiateWasm: roomy(file, physicsMemory(phone), failed) } : {}).then(ready, failed);
  }).then((ready) => {
    Ammo = ready;
    // PlayCanvas looks for it there.
    (globalThis as unknown as { Ammo: unknown }).Ammo = ready;
  }));

// The library starts with 16 MB and takes a fifth more each time it runs out.
// Every step hands the page all of its memory again as one new array, which can
// set off a clean-up of everything the page holds. Craters made it take a step
// in the middle of a battle, and on the graphics test machine one shelled patch
// in about one battle of three took 33 to 41 ms instead of 2 (2026-12-28). So it
// gets a long battle's memory at once, while loading. Untouched, it is only
// addresses. Spring Offensive has 48 MB in use at the start.
// Firefox on Windows pays for all of it at once, and its page ran out of memory
// there (December 2026). It takes a step in place, so it starts with less.
// A phone has little to spare, and its battles use 7 MB (Railhead) to 16 MB
// (Gallipoli), so it starts with twice the most of those.
export const physicsMemory = (phone: boolean) => (phone ? 32 : platform.browserName === "firefox" ? 64 : 128) * 1024 * 1024;
const page = 65536;

type Loader = (imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void) => object;
const roomy =
  (file: string, bytes: number, failed: (error: unknown) => void): Loader =>
  (imports, done) => {
    const whole = async () => WebAssembly.instantiate(await (await fetch(file)).arrayBuffer(), imports);
    // A server that names the file's type wrongly still gets it read, in one piece.
    void WebAssembly.instantiateStreaming(fetch(file), imports)
      .catch(whole)
      .then(({ instance }) => {
        const memory = Object.values(instance.exports).find((e) => e instanceof WebAssembly.Memory)!;
        try {
          memory.grow(Math.ceil((bytes - memory.buffer.byteLength) / page));
        } catch {
          // Then it grows in steps, as it would have.
        }
        done(instance);
      })
      .catch(failed);
    return {};
  };

export function createPhysicsWorld() {
  if (!Ammo) throw Error("The physics library is not loaded: await loadPhysics() first");
  // A standalone Application does not run the editor's library-loading lifecycle.
  return new AmmoPhysicsWorld();
}

// The ground is the engine's big tenant: some 82 bytes a collision triangle
// measured, 40 MB for Spring Offensive at load, and each shell crater adds
// about 370 triangles. The engine's memory grows as it fills; so that a long
// battle cannot take all the page has, the ground may take only `most`; past that a changed patch keeps its last
// collision shape (the drawn ground still changes) and ragdolls, debris and
// rays there meet the older surface.
export const terrainPhysicsRules = { bytesPerTriangle: 90, most: 192 * 1024 * 1024 };
export const terrainTriangleBudget = () => Math.floor(terrainPhysicsRules.most / terrainPhysicsRules.bytesPerTriangle);
type Ground = {
  body: ReturnType<AmmoPhysicsWorld["createBody"]>;
  shape: object;
  /** A surface of triangles, */
  triangles?: object;
  count: number;
  /** or a sheet of heights: where they lie, and the lowest and highest it may hold. */
  sheet?: { at: number; low: number; high: number };
};
// Metres the ground may sink or be thrown up before its shape is made anew.
const sheetRoom = { below: 3, above: 1 };
// Terrain changes replace geometry permanently. Own its native mesh data rather
// than putting each revision in the engine's lifetime geometry-source cache.
export class TerrainPhysics {
  world = createPhysicsWorld();
  private patches = new Map<string, Ground>();
  // Room in the engine's memory for a patch's heights. The library has no way to
  // hand such room back, so what a patch leaves is the next one's.
  private spare: number[] = [];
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
    if (old) this.drop(old);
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
  /**
   * The same for a patch without a sheer drop, whose heights on the terrain's
   * grid are its whole surface (src/ground-sheet.ts). A shell then only writes new
   * heights. Triangles took 2 to 10 ms a patch on the graphics test machine,
   * most of it sorting them into a tree, eight times a second (2026-12-28).
   */
  setHeights(key: string, heights: Float32Array, entity: Entity) {
    const old = this.patches.get(key);
    let low = Infinity,
      high = -Infinity;
    for (const y of heights) {
      if (y < low) low = y;
      if (y > high) high = y;
    }
    if (old?.sheet && low >= old.sheet.low && high <= old.sheet.high) {
      Ammo.HEAPF32.set(heights, old.sheet.at / 4);
      return;
    }
    if (old) {
      this.triangles -= old.count;
      this.drop(old);
    }
    const side = groundSheetSide,
      at = this.spare.pop() ?? (Ammo._malloc(side * side * 4) as number);
    low -= sheetRoom.below;
    high += sheetRoom.above;
    Ammo.HEAPF32.set(heights, at / 4);
    // Up along y, each square split as the drawn ground splits it.
    const shape = new Ammo.btHeightfieldTerrainShape(side, side, at, 1, low, high, 1, "PHY_FLOAT", true),
      scale = new Ammo.btVector3(terrainResolution, 1, terrainResolution);
    shape.setLocalScaling(scale);
    Ammo.destroy(scale);
    // Its middle is the middle of the room it was given.
    const [x, z] = key.split(",").map((n) => (Number(n) + 0.5) * terrainPatchSize),
      body = this.world.createBody({
        type: "static",
        mass: 0,
        shape,
        position: new Vec3(x, (low + high) / 2, z),
        rotation: new Quat(),
        entity,
      });
    this.world.addBody(body, BODYGROUP_STATIC, BODYMASK_ALL);
    this.patches.set(key, { body, shape, count: 0, sheet: { at, low, high } });
  }
  private drop({ body, shape, triangles, sheet }: Ground) {
    this.world.removeBody(body);
    this.world.destroyBody(body);
    Ammo.destroy(shape);
    if (triangles) Ammo.destroy(triangles);
    if (sheet) this.spare.push(sheet.at);
  }
  ray(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
    return (
      this.world.raycastFirst(new Vec3(a.x, a.y, a.z), new Vec3(b.x, b.y, b.z), { filterCollisionMask: BODYGROUP_STATIC })?.hitFraction ?? 1
    );
  }
  destroy() {
    for (const patch of this.patches.values()) this.drop(patch);
    this.patches.clear();
    this.triangles = 0;
    this.world.destroy();
  }
}
