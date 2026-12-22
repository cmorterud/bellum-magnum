import * as pc from "playcanvas";
import { mergeableCaster } from "./shadow-proxies";

// A moving thing made of several materials casts one shadow draw per material
// and cascade, though a shadow map only needs its shape. Here its plain opaque
// parts share one position-only mesh that is drawn into the shadow maps and
// nowhere else, as shadow-proxies.ts does for static batches.

type Part = { mesh: pc.Mesh; material: pc.Material };

// Culls back faces, as the materials it stands in for do.
const casts = (mi: pc.MeshInstance) => mergeableCaster(mi) && mi.material!.cull === pc.CULLFACE_BACK;

// The merged shape of the parts that `casts` allows, or undefined where merging saves nothing.
export function castingShape(device: pc.GraphicsDevice, parts: Part[]) {
  const node = new pc.GraphNode(),
    plain = parts.filter((p) => {
      const instance = new pc.MeshInstance(p.mesh, p.material, node);
      instance.castShadow = true;
      const ok = casts(instance);
      instance.destroy();
      return ok;
    });
  if (plain.length < 2) return undefined;
  const positions: number[] = [],
    indices: number[] = [];
  for (const { mesh } of plain) {
    const at: number[] = [],
      index: number[] = [],
      base = positions.length / 3;
    mesh.getPositions(at);
    mesh.getIndices(index);
    for (const n of at) positions.push(n);
    for (const i of index) indices.push(i + base);
  }
  const mesh = new pc.Mesh(device);
  mesh.setPositions(positions);
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  mesh.incRefCount();
  return mesh;
}

// Lets `shape` cast for the plain parts of `entity`, wherever it goes. Call the
// result with whether the entity is shown; destroying the entity ends it.
export function castAs(app: pc.AppBase, entity: pc.Entity, shape: pc.Mesh, material: pc.Material, cascades: number) {
  const layer = app.scene.layers.getLayerById(pc.LAYERID_WORLD)!,
    caster = new pc.MeshInstance(shape, material, entity);
  caster.castShadow = true;
  caster.shadowCascadeMask = cascades;
  const drawn = entity.render!.meshInstances.filter(casts);
  layer.removeShadowCasters(drawn);
  for (const mi of drawn) mi.castShadow = false;
  let on = false;
  const show = (shown: boolean) => {
    if (on === shown) return;
    on = shown;
    if (on) layer.addShadowCasters([caster]);
    else layer.removeShadowCasters([caster]);
  };
  entity.once("destroy", () => {
    show(false);
    caster.destroy();
  });
  return show;
}
