import * as pc from "playcanvas";
import type { StillCasters, StillShape } from "./still-casters";

// The ground is built, reshaped and collided in 8 m patches, but drawing one
// mesh per patch made the ground the largest single source of draw calls:
// on Spring Offensive some 630 of 1,900 camera draws and about 1,000 shadow
// casters (2026-12-05 profile). The patches are drawn here merged into 32 m
// blocks of 4 x 4 patches instead. A block is re-merged from its patches'
// cached vertex arrays when one of them changes, at most once a frame.

export const terrainBlockPatches = 4;

export interface TerrainPatchArrays {
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  uvs: ArrayLike<number>;
  tangents?: ArrayLike<number>;
  colors: ArrayLike<number>;
  indices: ArrayLike<number>;
}

const floats = (values: ArrayLike<number>) => (values instanceof Float32Array ? values : Float32Array.from(values));

export function terrainBlockKey(patchKey: string) {
  const [x, z] = patchKey.split(",").map(Number);
  return `${Math.floor(x / terrainBlockPatches)},${Math.floor(z / terrainBlockPatches)}`;
}

// Concatenates patches into one set of vertex arrays, in key order so a
// rebuild of the same patches gives the same mesh.
export function mergeTerrainPatches(parts: Map<string, TerrainPatchArrays>) {
  const keys = [...parts.keys()].sort();
  let vertices = 0,
    indexCount = 0,
    tangents = true;
  for (const key of keys) {
    const p = parts.get(key)!;
    vertices += p.positions.length / 3;
    indexCount += p.indices.length;
    tangents &&= !!p.tangents;
  }
  const positions = new Float32Array(vertices * 3),
    normals = new Float32Array(vertices * 3);
  const uvs = new Float32Array(vertices * 2),
    colors = new Float32Array(vertices * 4);
  const tangentData = tangents ? new Float32Array(vertices * 4) : undefined;
  const indices = vertices > 0xffff ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  let v = 0,
    i = 0;
  for (const key of keys) {
    const p = parts.get(key)!,
      n = p.positions.length / 3;
    positions.set(p.positions, v * 3);
    normals.set(p.normals, v * 3);
    uvs.set(p.uvs, v * 2);
    colors.set(p.colors, v * 4);
    if (tangentData) tangentData.set(p.tangents!, v * 4);
    for (let k = 0; k < p.indices.length; k++) indices[i + k] = p.indices[k] + v;
    v += n;
    i += p.indices.length;
  }
  return { positions, normals, uvs, colors, tangents: tangentData, indices, vertices };
}

export class TerrainBlocks {
  private blocks = new Map<string, { entity: pc.Entity; mesh: pc.Mesh; shape?: StillShape; parts: Map<string, TerrainPatchArrays> }>();
  private dirty = new Set<string>();
  constructor(
    private device: pc.GraphicsDevice,
    private makeEntity: (name: string) => pc.Entity,
    private material: () => pc.Material,
    // Casts the blocks' shadows for them, with the other still scenery's.
    private casters?: StillCasters,
  ) {}
  get size() {
    return this.blocks.size;
  }
  // The block that draws a patch, for tests and review.
  blockOf(patchKey: string) {
    return this.blocks.get(terrainBlockKey(patchKey));
  }
  // Stores a patch's new vertex arrays; its block is re-merged at flush().
  set(patchKey: string, arrays: TerrainPatchArrays) {
    const key = terrainBlockKey(patchKey);
    let block = this.blocks.get(key);
    if (!block) {
      const entity = this.makeEntity(`terrain block ${key}`);
      block = { entity, mesh: new pc.Mesh(this.device), parts: new Map() };
      this.blocks.set(key, block);
    }
    // Kept as typed arrays: a block re-merges all its patches whenever one
    // changes, and copying typed arrays is a block move where plain arrays
    // convert number by number (the same Float32 values either way). Arrays
    // that already are Float32 are kept as they come: don't write to them after.
    block.parts.set(patchKey, {
      positions: floats(arrays.positions),
      normals: floats(arrays.normals),
      uvs: floats(arrays.uvs),
      tangents: arrays.tangents && floats(arrays.tangents),
      colors: floats(arrays.colors),
      indices: arrays.positions.length / 3 > 0xffff ? Uint32Array.from(arrays.indices) : Uint16Array.from(arrays.indices),
    });
    this.dirty.add(key);
  }
  // Re-merges blocks with a changed patch, up to `limit`. Returns how many it rebuilt.
  flush(limit = Infinity) {
    if (!this.dirty.size) return 0;
    let rebuilt = 0;
    for (const key of this.dirty) {
      if (rebuilt >= limit) break;
      this.dirty.delete(key);
      const block = this.blocks.get(key);
      if (!block) continue;
      const merged = mergeTerrainPatches(block.parts),
        mesh = block.mesh;
      mesh.setPositions(merged.positions);
      mesh.setNormals(merged.normals);
      mesh.setUvs(0, merged.uvs);
      if (merged.tangents) mesh.setVertexStream(pc.SEMANTIC_TANGENT, merged.tangents, 4);
      mesh.setColors(merged.colors);
      mesh.setIndices(merged.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      if (!block.entity.render) {
        const instance = new pc.MeshInstance(mesh, this.material(), block.entity);
        instance.castShadow = !this.casters;
        block.entity.addComponent("render", { meshInstances: [instance], castShadows: instance.castShadow });
      }
      if (this.casters) {
        block.shape ??= this.casters.add({
          cull: block.entity.render!.meshInstances[0].material!.cull,
          cascades: pc.SHADOW_CASCADE_ALL,
          layers: block.entity.render!.layers,
        });
        block.shape.set(merged.positions, merged.indices, mesh.aabb);
      }
      rebuilt++;
    }
    return rebuilt;
  }
  destroy() {
    for (const block of this.blocks.values()) {
      block.shape?.remove();
      block.entity.destroy();
      block.mesh.destroy();
    }
    this.blocks.clear();
    this.dirty.clear();
  }
}

// Unit boxes (the engine's box: 1 m, centred) placed by each transform, as one
// mesh's arrays. Normals follow each box's rotation; scales are positive.
const boxFaces: [number[], number[], number[]][] = [
  // normal, u axis, v axis
  [
    [1, 0, 0],
    [0, 0, -1],
    [0, 1, 0],
  ],
  [
    [-1, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, -1],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [0, 0, -1],
    [-1, 0, 0],
    [0, 1, 0],
  ],
];
export function boxesGeometry(transforms: pc.Mat4[]) {
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const p = new pc.Vec3(),
    n = new pc.Vec3();
  for (const m of transforms) {
    for (const [normal, u, v] of boxFaces) {
      const base = positions.length / 3;
      m.transformVector(n.set(normal[0], normal[1], normal[2]), n).normalize();
      for (const [su, sv] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        p.set((normal[0] + u[0] * su + v[0] * sv) / 2, (normal[1] + u[1] * su + v[1] * sv) / 2, (normal[2] + u[2] * su + v[2] * sv) / 2);
        m.transformPoint(p, p);
        positions.push(p.x, p.y, p.z);
        normals.push(n.x, n.y, n.z);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return { positions, normals, indices };
}
