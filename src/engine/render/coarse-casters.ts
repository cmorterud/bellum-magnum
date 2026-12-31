import * as pc from "playcanvas";
import { type Internals, type Lists, OtherTriangles, type Part, type Place } from "./other-triangles";
import { mergeableCaster } from "./shadow-proxies";

// A tree's shadow was drawn with every triangle of the tree: 700, most of them
// in round twigs a few centimetres thick, in two or three cascades. On Verdun
// that was 635,000 triangles a frame of 3.6 million, on a laptop whose graphics
// chip was held up by triangles (2026-12-28). A mesh may name fewer triangles
// between the same corners here, and a batch of such meshes casts with those.
// They sway as the tree does: corners, material and shader are the batch's own.
//
// Only for casters the shadow proxies (shadow-proxies.ts) leave alone.

const coarse = new WeakMap<pc.Mesh, readonly number[]>();
/** Has a mesh cast with these triangles, each three corners of its own. */
export const castCoarsely = (mesh: pc.Mesh, triangles: readonly number[]) => void coarse.set(mesh, triangles);
/** Has a mesh with the corners of another cast as that one does. */
export function castAlike(as: pc.Mesh, mesh: pc.Mesh) {
  const triangles = coarse.get(as);
  if (triangles) coarse.set(mesh, triangles);
}

// One for all, so that draw-runs.ts may draw them together.
const shadows: Place = {
  node: new pc.GraphNode("coarse shadows"),
  add: (layer, instances) => layer.addShadowCasters(instances),
  remove: (layer, instances) => layer.removeShadowCasters(instances),
};

export function installCoarseCasters(device: pc.GraphicsDevice, batcher: pc.BatchManager) {
  const internals = batcher as unknown as Internals,
    { create } = internals,
    lists: Lists = new Map();
  internals.create = function (instances, dynamic, groupId) {
    const batch = create.call(this, instances, dynamic, groupId),
      whole = batch?.meshInstance;
    if (dynamic || !whole?.castShadow || mergeableCaster(whole)) return batch;
    const parts = instances.filter((mi) => mi.visible);
    if (!parts.length || !parts.every((mi) => coarse.has(mi.mesh!))) return batch;
    // The parts for each set of cascades cast by themselves (cascade-merge.ts puts trunks and limbs together).
    const byMask = new Map<number, Part[]>();
    let corner = 0;
    for (const mi of parts) {
      const part = { mi, corner, triangles: coarse.get(mi.mesh!)! },
        alike = byMask.get(mi.shadowCascadeMask);
      if (alike) alike.push(part);
      else byMask.set(mi.shadowCascadeMask, [part]);
      corner += mi.mesh!.vertexBuffer.numVertices;
    }
    const masks = [...byMask.keys()];
    new OtherTriangles(device, lists, batch!, shadows, [...byMask.values()], (instance, i) => {
      instance.castShadow = true;
      instance.shadowCascadeMask = masks[i];
    });
    whole.castShadow = false;
    return batch;
  };
}
