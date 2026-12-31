// Draws what src/painted-parts.ts laid together from Blender pieces.
import * as pc from "playcanvas";
import { seenFromAfar } from "../engine/render/far-shapes";
import type { CampMesh } from "../painted-builder";
import type { Renderer } from "../rendering";

/** `far`: how many of its indices, from the first, are drawn when it is batched and seen from far off (src/engine/render/far-shapes.ts). */
export function uploadPainted(self: Renderer, data: CampMesh, far?: number) {
  const mesh = new pc.Mesh(self.app.graphicsDevice);
  mesh.setPositions(data.positions);
  mesh.setNormals(data.normals);
  mesh.setColors(data.colors);
  mesh.setIndices(data.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  if (far !== undefined) seenFromAfar(mesh, data.indices.slice(0, far));
  return mesh;
}
/** A mesh that several things share, or that is asked for again, made once. */
export function paintedMesh(self: Renderer, key: string, build: () => { data: CampMesh; far?: number }) {
  self.kitMeshes ??= new Map();
  let mesh = self.kitMeshes.get(key);
  if (!mesh) {
    const { data, far } = build();
    mesh = uploadPainted(self, data, far);
    mesh.incRefCount();
    self.kitMeshes.set(key, mesh);
  }
  return mesh;
}
export function showPainted(self: Renderer, name: string, parent: pc.Entity, data: CampMesh, material: pc.Material, castShadows: boolean) {
  if (!data.indices.length) return;
  const e = self.joint(name, parent);
  e.addComponent("render", {
    meshInstances: [new pc.MeshInstance(uploadPainted(self, data), material, e)],
    castShadows,
    receiveShadows: true,
  });
}
