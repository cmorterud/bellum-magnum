// Battlefields laid out as one place, whose floor, walls and surroundings a kit
// draws as a few painted meshes: the Training Grounds' depot and the Railhead
// goods yard. A map asks for one on its card (traits.dressing); a new kit is a
// row in `kits`.
import * as pc from "playcanvas";
import { flagCloth } from "../flag";
import type { Box, MapDefinition } from "../map";
import { mapTraits, type Dressing } from "../map-traits";
import { railheadBackdrop, railheadSmokeColumns } from "../railhead-backdrop";
import { railheadDrawsBox, railheadYard } from "../railhead-yard";
import { railheadTrains } from "../railhead-trains";
import type { Renderer } from "../rendering";
import { campChimneys, campFlagPixels, campSmokeRules, trainingCamp, type CampMesh } from "../training-camp";
import { clothSway, flagDroop } from "../wind";
import type { RollingModel } from "./rolling-stock";
import { windSemantic } from "./shared";

interface YardKit {
  build(self: Renderer): void;
  /** Solid boxes the kit's own mesh stands for, so they are not drawn again. */
  drawsBox?(box: Pick<Box, "kind" | "id">): boolean;
  /** The yard's wagons that move, each its own mesh (src/render/rolling-stock.ts). */
  rolls?(): RollingModel[];
}
const kits: Partial<Record<Dressing, YardKit>> = {
  "training-camp": { build: buildTrainingCamp },
  "railhead-yard": { build: buildRailheadYard, drawsBox: railheadDrawsBox, rolls: railheadTrains },
};
/** The kit that draws this whole battlefield, if it is laid out as one place. */
export const yardKit = (map: Pick<MapDefinition, "id">) =>
  mapTraits(map)
    .dressing?.map((kit) => kits[kit])
    .find(Boolean);

// The Training Grounds' depot (src/training-camp.ts): one painted mesh for
// everything solid, one swaying mesh for hedges and trees, and the flags.
function buildTrainingCamp(self: Renderer) {
  const device = self.app.graphicsDevice,
    root = self.joint("training camp", self.mapRoot);
  const camp = trainingCamp(self.map);
  const upload = (data: CampMesh) => {
    const mesh = new pc.Mesh(device);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setColors(data.colors);
    if (data.sway) mesh.setVertexStream(windSemantic, data.sway, 4);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    return mesh;
  };
  const instances = [new pc.MeshInstance(upload(camp.solid), self.paintedMaterial(), root)];
  if (camp.foliage.indices.length)
    instances.push(new pc.MeshInstance(upload(camp.foliage), self.windMaterial(self.paintedMaterial(), "crown", "camp foliage"), root));
  root.addComponent("render", { meshInstances: instances, castShadows: true, receiveShadows: true });
  const chimneys = campChimneys(self.map);
  self.campSmoke = { chimneys, ...self.billboards("camp chimney smoke", root, chimneys.length * campSmokeRules.puffs, "#77756f", 0.5) };
  for (const f of camp.flags) {
    const key = `camp flag ${f.kind}`;
    let cloth = self.materials.get(key) as pc.StandardMaterial | undefined;
    if (!cloth) {
      const base = new pc.StandardMaterial();
      base.diffuseMap = self.texture(key, 64, 32, () => campFlagPixels(f.kind), false);
      base.diffuseMap.srgb = true;
      base.cull = pc.CULLFACE_NONE;
      base.gloss = 0.05;
      base.update();
      cloth = self.wind.strength > 0 ? self.windMaterial(base, "flag", key) : base;
      self.materials.set(key, cloth);
    }
    // The sector flag's cloth (src/flag.ts) with a picture on it: its
    // vertices run pole to fly in 11 columns of 5, once per side.
    const shape = flagCloth(f.length, f.height, flagDroop(self.wind)),
      mesh = new pc.Mesh(device),
      uvs: number[] = [];
    for (let side = 0; side < 2; side++) for (let c = 0; c <= 10; c++) for (let r = 0; r <= 4; r++) uvs.push(c / 10, 1 - r / 4);
    mesh.setPositions(shape.positions);
    mesh.setNormals(shape.normals);
    mesh.setUvs(0, uvs);
    mesh.setVertexStream(windSemantic, clothSway(shape.positions, f.length), 4);
    mesh.setIndices(shape.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const flag = self.joint("camp flag", root, f.x + 0.06, f.y, f.z);
    flag.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, cloth, flag)], castShadows: false });
    flag.setLocalEulerAngles(0, self.downwindYaw, 0);
  }
}

// The Railhead goods yard (src/railhead-yard.ts): one vertex-coloured mesh,
// and the town and railway outside its walls (src/railhead-backdrop.ts):
// one more that casts no shadow, with the burning town's smoke.
function buildRailheadYard(self: Renderer) {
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
