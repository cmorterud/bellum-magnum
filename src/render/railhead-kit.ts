// The Railhead goods yard's models, fetched only when a match opens there
// (loadYardKit in yard-kits.ts).
import { beyondModel } from "./beyond-models";
import * as pc from "playcanvas";
import { railheadBackdrop, railheadSmokeColumns } from "../railhead-backdrop";
import { railheadTrains } from "../railhead-trains";
import { ballastBeds, behindModels, railheadDrawsBox, railheadYard } from "../railhead-yard";
import { joined } from "../painted-parts";
import { modelledTrains, modelledYard, railwayModel } from "../railway-models";
import type { Renderer } from "../rendering";
import type { CampMesh } from "../painted-builder";
import type { Work } from "../engine/sliced-work";
import { campSmokeRules } from "../camp-life";
import { bakedTextures } from "./baked-textures";
import { propModel } from "./blender-props";
import { paintedSquares } from "./painted-show";
import type { RollingModel } from "./rolling-stock";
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
  const { solid, fine } = yard(self);
  yield "yard";
  const root = self.joint("railhead yard", self.mapRoot);
  root.addComponent("render", {
    meshInstances: [new pc.MeshInstance(upload(solid), self.paintedMaterial(), root)],
    castShadows: true,
    receiveShadows: true,
  });
  if (fine) {
    yield "fittings";
    const fittings = self.joint("railhead yard fittings", self.mapRoot);
    fittings.addComponent("render", {
      meshInstances: paintedSquares(self, fine, self.paintedMaterial(), fittings),
      castShadows: false,
      receiveShadows: true,
    });
  }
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
    meshInstances: paintedSquares(self, railheadBackdrop(beyondModel), self.paintedMaterial(), beyond, 32),
    castShadows: false,
    receiveShadows: true,
  });
  const chimneys = railheadSmokeColumns();
  self.campSmoke = {
    chimneys,
    ...self.billboards("railhead town smoke", beyond, chimneys.length * campSmokeRules.puffs, "#3d3a37", 0.8),
  };
}

/** From the models made in Blender where they came, or the shapes made in code. */
function yard(self: Renderer): { solid: CampMesh; fine?: CampMesh } {
  const parts = propModel(railwayModel);
  if (!parts) return { solid: railheadYard(self.map, beyondModel) };
  const models = modelledYard(parts, self.map),
    behind = behindModels(beyondModel);
  return { solid: joined(models.solid, behind.solid), fine: joined(models.fine, behind.low) };
}
function trains(): RollingModel[] {
  const parts = propModel(railwayModel);
  return parts
    ? modelledTrains(parts).map(({ mesh, wagon, ...rest }) => ({
        ...rest,
        mesh: mesh.solid,
        fine: mesh.fine,
        wagon: wagon && { ...wagon, mesh: wagon.mesh.solid, fine: wagon.mesh.fine },
      }))
    : railheadTrains();
}

export const railheadKit: YardKit = { build, drawsBox: railheadDrawsBox, rolls: trains };
