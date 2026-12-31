// Beersheba's houses, mosque, wells and palms (src/beersheba-town.ts), fetched
// only when the charge is ridden there (loadYardKit in yard-kits.ts).
import { awaitBeyond, beyondModel } from "./beyond-models";
import * as pc from "playcanvas";
import { drawnByKit } from "../beersheba-map";
import { beershebaTown } from "../beersheba-town";
import type { Renderer } from "../rendering";
import type { CampMesh } from "../painted-builder";
import type { YardKit } from "./yard-kits";

/** Metres a tile of plaster covers. */
const tile = 2.4;
/** Mud plaster in the paint's own colours: its grain and trowel marks are the regular houses'. */
function plaster(self: Renderer) {
  const m = self.surfaceMaterial("plaster", "#ffffff").clone() as pc.StandardMaterial;
  m.name = "mud plaster";
  m.diffuseVertexColor = true;
  // The baked plaster is a mid grey: the paint is to come out as bright as it was mixed.
  m.diffuse = new pc.Color(1.24, 1.24, 1.24);
  m.update();
  return m;
}
/** Texture coordinates laid flat on whichever way each face looks. */
function flatUvs(data: CampMesh) {
  const out = new Float32Array((data.positions.length / 3) * 2);
  for (let i = 0; i < out.length / 2; i++) {
    const [x, y, z] = [data.positions[i * 3], data.positions[i * 3 + 1], data.positions[i * 3 + 2]],
      nx = Math.abs(data.normals[i * 3]),
      ny = Math.abs(data.normals[i * 3 + 1]),
      nz = Math.abs(data.normals[i * 3 + 2]);
    out[i * 2] = (nx > nz && nx > ny ? z : x) / tile;
    out[i * 2 + 1] = (ny > nx && ny > nz ? z : y) / tile;
  }
  return out;
}

function* build(self: Renderer) {
  yield* awaitBeyond(self.map);
  const root = self.joint("beersheba", self.mapRoot),
    walls = plaster(self),
    show = (name: string, data: CampMesh, shadows: boolean) => {
      const mesh = new pc.Mesh(self.app.graphicsDevice),
        uvs = flatUvs(data);
      mesh.setUvs(0, uvs);
      mesh.setVertexStream(pc.SEMANTIC_TANGENT, pc.calculateTangents(data.positions, data.normals, uvs, data.indices), 4);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setColors(data.colors);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const part = self.joint(name, root);
      part.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mesh, walls, part)],
        castShadows: shadows,
        receiveShadows: true,
      });
    },
    { near, far } = yield* beershebaTown(beyondModel);
  show("beersheba town", near, true);
  yield "town";
  show("beersheba beyond", far, false);
}
export const beershebaKit: YardKit = { build, drawsBox: drawnByKit };
