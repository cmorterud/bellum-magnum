// Draws what src/painted-parts.ts laid together from Blender pieces.
import * as pc from "playcanvas";
import { seenFromAfar } from "../engine/render/far-shapes";
import { meshCells } from "../engine/render/mesh-cells";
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

type Numbers = number[] | Float32Array;
type Sheet = { positions: Numbers; normals: Numbers; colors: Numbers; indices: number[] | Uint32Array };

/** Metres across a square of things that stand all over a map. */
export const squareSize = 12;

/**
 * Things that stand all over a map, a square at a time (src/engine/render/mesh-cells.ts). As one mesh they were always
 * in view, and every handle and bolt of the goods yard was worked out for every picture: a fifth of its triangles.
 */
export function paintedSquares(self: Renderer, data: Sheet, material: pc.Material, node: pc.GraphNode, size = squareSize) {
  const whole = new pc.Mesh(self.app.graphicsDevice);
  whole.setPositions(data.positions);
  whole.setNormals(data.normals);
  whole.setColors(data.colors);
  whole.update(pc.PRIMITIVE_TRIANGLES);
  return meshCells(whole, data.positions, data.indices, 3, size).map((square) => new pc.MeshInstance(square, material, node));
}

/** `spread`: it stands all over the map and goes up a square at a time. */
export function showPainted(
  self: Renderer,
  name: string,
  parent: pc.Entity,
  data: CampMesh,
  material: pc.Material,
  castShadows: boolean,
  spread = false,
) {
  if (!data.indices.length) return;
  const e = self.joint(name, parent);
  e.addComponent("render", {
    meshInstances: spread ? paintedSquares(self, data, material, e) : [new pc.MeshInstance(uploadPainted(self, data), material, e)],
    castShadows,
    receiveShadows: true,
  });
}
