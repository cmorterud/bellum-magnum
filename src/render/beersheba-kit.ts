// Beersheba's houses, mosque, wells and palms (src/beersheba-town.ts), fetched
// only when the charge is ridden there (loadYardKit in yard-kits.ts).
import * as pc from "playcanvas";
import { drawnByKit } from "../beersheba-map";
import { beershebaTown } from "../beersheba-town";
import type { Renderer } from "../rendering";
import type { CampMesh } from "../training-camp";
import type { YardKit } from "./yard-kits";

function build(self: Renderer) {
  const root = self.joint("beersheba", self.mapRoot),
    show = (name: string, data: CampMesh, shadows: boolean) => {
      const mesh = new pc.Mesh(self.app.graphicsDevice);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setColors(data.colors);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const part = self.joint(name, root);
      part.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mesh, self.paintedMaterial(), part)],
        castShadows: shadows,
        receiveShadows: true,
      });
    },
    { near, far } = beershebaTown();
  show("beersheba town", near, true);
  show("beersheba beyond", far, false);
}
export const beershebaKit: YardKit = { build, drawsBox: drawnByKit };
