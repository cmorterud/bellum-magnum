import * as pc from "playcanvas";
import { installCoarseCasters } from "./coarse-casters";
import { indicesOf } from "./kept-batches";
import { type Internals, type Lists, OtherTriangles, type Part, type Place } from "./other-triangles";
import { smallest, pixelsAcross } from "./too-small";

// Scenery is batched by material and 32 m cell, so a sandbag wall across the
// field cost as much as one at arm's length. A mesh may name fewer triangles
// between its own corners here, for when it is seen from far off: a batch
// holding any such mesh changes to them as a whole, by how far its box is from
// the eye. What names none is drawn in full.
//
// The view only: shadows are a matter for shadow-proxies.ts and
// coarse-casters.ts, and a shadow's camera always gets the whole.

export const farShapeRules = {
  /** Metres from the eye to a batch's box at which it changes, for a view 70 degrees high. */
  from: 22,
  /** A batch keeps one set of triangles unless the other has fewer than this share of them. */
  worth: 0.75,
};

const far = new WeakMap<pc.Mesh, readonly number[]>();
/** Has a mesh drawn with these triangles from far off, each three corners of its own. */
export const seenFromAfar = (mesh: pc.Mesh, triangles: readonly number[]) => void far.set(mesh, triangles);

const straight = Math.tan((70 * Math.PI) / 360);
type Seen = pc.Camera & { _node?: pc.GraphNode };
/** Whether this camera sees a box from far off. A narrow view, as through a scope, brings it nearer. */
export function afar(camera: pc.Camera, { center, halfExtents }: pc.BoundingBox, from = farShapeRules.from) {
  if (camera.projection === pc.PROJECTION_ORTHOGRAPHIC) return false;
  const eye = (camera as Seen)._node!.getPosition(),
    x = Math.max(0, Math.abs(eye.x - center.x) - halfExtents.x),
    y = Math.max(0, Math.abs(eye.y - center.y) - halfExtents.y),
    z = Math.max(0, Math.abs(eye.z - center.z) - halfExtents.z),
    reach = (from * straight) / Math.tan((camera.fov * Math.PI) / 360);
  return x * x + y * y + z * z > reach * reach;
}

// One for all, so that draw-runs.ts may draw them together.
const view: Place = {
  node: new pc.GraphNode("seen from afar"),
  add: (layer, instances) => layer.addMeshInstances(instances, true),
  remove: (layer, instances) => layer.removeMeshInstances(instances, true),
};

export function installFarShapes(device: pc.GraphicsDevice, batcher: pc.BatchManager, screen: () => number) {
  const internals = batcher as unknown as Internals,
    { create } = internals,
    lists: Lists = new Map();
  internals.create = function (instances, dynamic, groupId) {
    const batch = create.call(this, instances, dynamic, groupId),
      whole = batch?.meshInstance;
    if (dynamic || !whole) return batch;
    const shown = instances.filter((mi) => mi.visible);
    if (!shown.some((mi) => far.has(mi.mesh!))) return batch;
    const parts: Part[] = [];
    let corner = 0,
      full = 0,
      fewer = 0;
    for (const mi of shown) {
      const mesh = mi.mesh!,
        { count, indexed } = mesh.primitive[0];
      if (!indexed) return batch;
      const triangles = far.get(mesh) ?? indicesOf(mesh)!.slice(0, count);
      parts.push({ mi, corner, triangles });
      corner += mesh.vertexBuffer.numVertices;
      full += count;
      fewer += triangles.length;
    }
    if (fewer > full * farShapeRules.worth) return batch;
    const box = shown[0].aabb.clone();
    for (const mi of shown) box.add(mi.aabb);
    const { x, y, z } = box.halfExtents,
      radius = Math.hypot(x, y, z),
      inView = (camera: pc.Camera) => {
        const height = (camera.renderTarget?.height ?? screen()) * camera.rect.w;
        return (
          (camera.frustum as pc.Frustum & { containsAabb(b: pc.BoundingBox): boolean }).containsAabb(box) &&
          pixelsAcross(camera, box.center.x, box.center.y, box.center.z, radius, height) >= smallest
        );
      };
    new OtherTriangles(device, lists, batch!, view, [parts], (instance) => {
      instance.castShadow = false;
      instance.isVisibleFunc = (camera: pc.Camera) => afar(camera, box) && inView(camera);
    });
    whole.isVisibleFunc = (camera: pc.Camera) => !afar(camera, box) && inView(camera);
    return batch;
  };
}

/** Both uses of fewer triangles: shadows (coarse-casters.ts) and the view. */
export function installPlainerShapes(app: pc.AppBase, on: (name: string) => boolean) {
  const { graphicsDevice: device, batcher } = app;
  if (on("coarseshadows")) installCoarseCasters(device, batcher!);
  if (on("farshapes")) installFarShapes(device, batcher!, () => device.height);
}
