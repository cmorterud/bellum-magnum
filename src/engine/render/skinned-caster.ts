import * as pc from "playcanvas";
import { coarseShape } from "./coarse-shape";

// A fallen man's shadow does not need his buttons: 15,000 triangles a body went
// into every shadow map near him, 350,000 a frame on Verdun for six bodies
// (M3 profile, 2026-12-28). Here he casts through a plainer mesh on the same
// bones, which is drawn into the shadow maps and nowhere else.

/** The shape of a skinned mesh as a shadow needs it, with corners closer together than `cell` metres drawn as one. */
export function castingSkin(device: pc.GraphicsDevice, from: pc.Mesh, cell: number) {
  const positions: number[] = [],
    indices: number[] = [],
    bones: number[] = [],
    weights: number[] = [];
  from.getPositions(positions);
  from.getIndices(indices);
  from.getVertexStream(pc.SEMANTIC_BLENDINDICES, bones);
  from.getVertexStream(pc.SEMANTIC_BLENDWEIGHT, weights);
  const plainer = coarseShape(positions, indices, cell),
    // One smaller than a cell from end to end has nothing left, and a mesh cannot be empty: it casts as it is.
    coarse = plainer.indices.length ? plainer : { corners: Array.from({ length: positions.length / 3 }, (_, i) => i), positions, indices },
    of = (values: number[]) => coarse.corners.flatMap((c) => values.slice(c * 4, c * 4 + 4)),
    mesh = new pc.Mesh(device);
  mesh.setPositions(coarse.positions);
  mesh.setVertexStream(pc.SEMANTIC_BLENDINDICES, of(bones), 4, undefined, pc.TYPE_UINT8);
  mesh.setVertexStream(pc.SEMANTIC_BLENDWEIGHT, of(weights), 4);
  mesh.setIndices(coarse.indices);
  mesh.skin = from.skin;
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  mesh.incRefCount();
  return mesh;
}

/** Lets `shape` cast for `body` until its entity is destroyed. */
export function castThrough(app: pc.AppBase, entity: pc.Entity, body: pc.MeshInstance, shape: pc.Mesh) {
  const layer = app.scene.layers.getLayerById(pc.LAYERID_WORLD)!,
    caster = new pc.MeshInstance(shape, body.material!, entity);
  layer.removeShadowCasters([body]);
  body.castShadow = false;
  // The same bones, sent to the graphics chip once.
  caster.skinInstance = body.skinInstance;
  caster.castShadow = true;
  caster.shadowCascadeMask = body.shadowCascadeMask;
  (caster as unknown as { _updateAabbFunc(box: pc.BoundingBox): pc.BoundingBox })._updateAabbFunc = (box) => {
    box.copy(body.aabb);
    return box;
  };
  // A body put out of sight casts nothing either.
  caster.isVisibleFunc = (camera: pc.Camera) => entity.enabled && camera.frustum.containsAabb(caster.aabb);
  layer.addShadowCasters([caster]);
  entity.once("destroy", () => {
    layer.removeShadowCasters([caster]);
    // The bones are the body's, and go with him.
    caster.skinInstance = null as unknown as pc.SkinInstance;
    caster.destroy();
  });
}
