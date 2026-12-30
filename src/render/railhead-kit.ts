// The Railhead goods yard's models, fetched only when a match opens there
// (loadYardKit in yard-kits.ts).
import * as pc from "playcanvas";
import { railheadBackdrop, railheadSmokeColumns } from "../railhead-backdrop";
import { railheadTrains } from "../railhead-trains";
import { ballastBeds, railheadDrawsBox, railheadYard } from "../railhead-yard";
import type { Renderer } from "../rendering";
import type { CampMesh } from "../painted-builder";
import type { Work } from "../engine/sliced-work";
import { campSmokeRules } from "../camp-life";
import { bakedTextures } from "./baked-textures";
import type { YardKit } from "./yard-kits";

// The Railhead goods yard (src/railhead-yard.ts): one vertex-coloured mesh,
// and the town and railway outside its walls (src/railhead-backdrop.ts):
// one more that casts no shadow, with the burning town's smoke.
function* build(self: Renderer): Work {
  const upload = (data: CampMesh) => {
    const mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setColors(data.colors);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    return mesh;
  };
  const root = self.joint("railhead yard", self.mapRoot);
  root.addComponent("render", {
    meshInstances: [new pc.MeshInstance(upload(railheadYard(self.map)), self.paintedMaterial(), root)],
    castShadows: true,
    receiveShadows: true,
  });
  yield "ballast";
  const stone = new pc.StandardMaterial();
  yield* bakedTextures(self, "ballast", 512, { diffuse: "railway ballast" });
  stone.diffuseMap = self.textures.get("railway ballast")!;
  stone.diffuseMap.srgb = true;
  stone.gloss = 0.12;
  stone.update();
  self.materials.set("railway ballast", stone);
  const bed = self.joint("railway ballast", self.mapRoot);
  bed.addComponent("render", {
    meshInstances: [new pc.MeshInstance(self.modelMesh("railhead:ballast", ballastBeds), stone, bed)],
    castShadows: false,
    receiveShadows: true,
  });
  yield "town";
  const beyond = self.joint("railhead backdrop", self.mapRoot);
  beyond.addComponent("render", {
    meshInstances: [new pc.MeshInstance(upload(railheadBackdrop()), self.paintedMaterial(), beyond)],
    castShadows: false,
    receiveShadows: true,
  });
  const chimneys = railheadSmokeColumns();
  self.campSmoke = {
    chimneys,
    ...self.billboards("railhead town smoke", beyond, chimneys.length * campSmokeRules.puffs, "#3d3a37", 0.8),
  };
}

export const railheadKit: YardKit = { build, drawsBox: railheadDrawsBox, rolls: railheadTrains };
