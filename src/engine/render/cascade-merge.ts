import * as pc from "playcanvas";
import type { MovedBatch } from "./buffer-pages";
import type { TrimmedBatch } from "./kept-batches";
import { mergeableCaster } from "./shadow-proxies";

// The batcher keeps meshes that cast into different shadow cascades apart, so
// a cell of forest was two draws in the view and in each near cascade: trunks,
// which cast in all of them, and limbs, which cast near the eye only
// (src/detail-budget.ts). Batches that differ in nothing but their cascades
// become one here, with the triangles that cast everywhere first in its index
// buffer. It casts whole into the cascades both parts share; a second caster on
// the same buffers draws only that first stretch into the others. Every cascade
// gets the triangles it had, and nothing is stored twice.
//
// Only for casters the shadow proxies (shadow-proxies.ts) leave alone, such as
// plants that sway: plain ones already share a depth mesh.

type Batch = TrimmedBatch &
  MovedBatch & {
    meshInstance: pc.MeshInstance | null;
    addToLayers(scene: pc.Scene, layers: number[]): void;
    removeFromLayers(scene: pc.Scene, layers: number[]): void;
    destroy(scene: pc.Scene, layers: number[]): void;
  };
type Internals = {
  prepare(instances: pc.MeshInstance[], dynamic: boolean, maxAabbSize?: number, translucent?: boolean): pc.MeshInstance[][];
  create(instances: pc.MeshInstance[], dynamic: boolean, groupId: number): Batch | null;
};
type Split = { wide: pc.MeshInstance[]; wideMask: number; narrowMask: number };

const formatOf = (mi: pc.MeshInstance) => (mi.mesh!.vertexBuffer!.format as unknown as { batchingHash: number }).batchingHash;
const definesOf = (mi: pc.MeshInstance) => (mi as unknown as { _shaderDefs: number })._shaderDefs;
const layerOf = (mi: pc.MeshInstance) => (mi as unknown as { layer: number }).layer;
const signOf = (mi: pc.MeshInstance) => (mi.node.getWorldTransform() as unknown as { scaleSign: number }).scaleSign;
const plain = (mi: pc.MeshInstance) => !mi.stencilFront && !mi.stencilBack && !(mi.parameters as unknown as Map<string, unknown>).size;
const vertices = (list: pc.MeshInstance[]) => list.reduce((n, mi) => n + mi.mesh!.vertexBuffer!.numVertices, 0);

// Whether `narrow` can join `wide`: alike in all else the batcher compares, and
// casting into some of the same cascades but no others, or not casting at all.
function joins(wide: pc.MeshInstance, narrow: pc.MeshInstance) {
  return (
    wide.shadowCascadeMask !== narrow.shadowCascadeMask &&
    wide.castShadow === narrow.castShadow &&
    (!wide.castShadow || ((wide.shadowCascadeMask & narrow.shadowCascadeMask) === narrow.shadowCascadeMask && !mergeableCaster(wide))) &&
    wide.material === narrow.material &&
    layerOf(wide) === layerOf(narrow) &&
    plain(wide) &&
    plain(narrow) &&
    wide.drawOrder === narrow.drawOrder &&
    definesOf(wide) === definesOf(narrow) &&
    formatOf(wide) === formatOf(narrow) &&
    !!wide.mesh!.primitive[0].indexed &&
    !!narrow.mesh!.primitive[0].indexed &&
    signOf(wide) === signOf(narrow)
  );
}

function boundsOf(list: pc.MeshInstance[]) {
  const box = list[0].aabb.clone();
  for (const mi of list) box.add(mi.aabb);
  return box;
}

export function installCascadeMerge(device: pc.GraphicsDevice, batcher: pc.BatchManager) {
  const internals = batcher as unknown as Internals,
    { prepare, create } = internals,
    splits = new WeakMap<pc.MeshInstance[], Split>();

  internals.prepare = function (instances, dynamic, maxAabbSize = Number.POSITIVE_INFINITY, translucent) {
    const lists = prepare.call(this, instances, dynamic, maxAabbSize, translucent);
    if (dynamic || translucent) return lists;
    const out: pc.MeshInstance[][] = [],
      joined = new Set<pc.MeshInstance[]>();
    for (const wide of lists) {
      if (joined.has(wide)) continue;
      const narrow = lists.find((l) => l !== wide && !joined.has(l) && !splits.has(l) && joins(wide[0], l[0]));
      const box = narrow && boundsOf([...wide, ...narrow]).halfExtents;
      if (!narrow || Math.max(box!.x, box!.y, box!.z) > maxAabbSize / 2 || vertices(wide) + vertices(narrow) > 0xffffff) {
        out.push(wide);
        continue;
      }
      const both = [...wide, ...narrow];
      splits.set(both, { wide, wideMask: wide[0].shadowCascadeMask, narrowMask: narrow[0].shadowCascadeMask });
      joined.add(wide).add(narrow);
      out.push(both);
    }
    return out.filter((l) => !joined.has(l));
  };

  internals.create = function (instances, dynamic, groupId) {
    const batch = create.call(this, instances, dynamic, groupId),
      split = splits.get(instances);
    if (batch?.meshInstance?.castShadow && split) addFarCaster(device, batch, split);
    return batch;
  };
}

// One for all, so that draw-runs.ts may draw them together.
const farNode = new pc.GraphNode("far shadows");

function addFarCaster(device: pc.GraphicsDevice, batch: Batch, split: Split) {
  const whole = batch.meshInstance!,
    source = whole.mesh!,
    wide = split.wide.filter((mi) => mi.visible);
  whole.shadowCascadeMask = split.narrowMask;
  if (!wide.length) return;
  const mesh = new pc.Mesh(device);
  mesh.vertexBuffer = source.vertexBuffer;
  mesh.indexBuffer[0] = source.indexBuffer[0];
  const indices = (parts: pc.MeshInstance[]) => parts.reduce((n, mi) => n + mi.mesh!.primitive[0].count, 0);
  mesh.primitive[0] = { ...source.primitive[0], count: indices(wide) };
  batch.moved = () => {
    mesh.vertexBuffer = source.vertexBuffer;
    mesh.indexBuffer[0] = source.indexBuffer[0];
    mesh.primitive[0].base = source.primitive[0].base;
  };
  // The wide parts stay first in the list.
  batch.trimmed = (kept) => {
    mesh.primitive[0].count = indices(wide.filter((mi) => kept.has(mi)));
  };
  mesh.aabb = source.aabb;
  const far = new pc.MeshInstance(mesh, whole.material!, farNode);
  (far as unknown as { _shaderDefs: number })._shaderDefs = definesOf(whole);
  far.flipFacesFactor = whole.flipFacesFactor;
  far.castShadow = true;
  far.shadowCascadeMask = split.wideMask & ~split.narrowMask;
  far.aabb = boundsOf(wide);
  (far as unknown as { _updateAabb: boolean })._updateAabb = false;

  const { addToLayers, removeFromLayers, destroy } = batch,
    each = (scene: pc.Scene, layers: number[], run: (layer: pc.Layer) => void) => {
      for (const id of layers) {
        const layer = scene.layers.getLayerById(id);
        if (layer) run(layer);
      }
    };
  batch.addToLayers = function (scene, layers) {
    addToLayers.call(this, scene, layers);
    each(scene, layers, (l) => l.addShadowCasters([far]));
  };
  batch.removeFromLayers = function (scene, layers) {
    removeFromLayers.call(this, scene, layers);
    each(scene, layers, (l) => l.removeShadowCasters([far]));
  };
  batch.destroy = function (scene, layers) {
    const alive = !!this.meshInstance;
    destroy.call(this, scene, layers);
    if (!alive) return;
    // The buffers belonged to the batch's own mesh, and went with it.
    mesh.vertexBuffer = null as unknown as pc.VertexBuffer;
    mesh.indexBuffer.length = 0;
    far.destroy();
  };
}
