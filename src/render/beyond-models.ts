// Fetches the models of the scenery past a battlefield's edge (art/far_*.py)
// and says which came in time. As with the props on the field, a battle waits
// up to five seconds for them, and what is missing then is drawn as the shape
// made in code for good: nothing is swapped under a player's eyes.
import * as pc from "playcanvas";
import { addBoxes, type BoxMesh, emptyBoxMesh, type FieldScenery, type KiteBalloon, packedBoxes } from "../backdrop";
import { type BeyondFile, type BeyondPiece, layBeyond } from "../beyond-models";
import type { Work } from "../engine/sliced-work";
import { fieldScenery } from "../field-scenery";
import { harvestCountry } from "../field-dressing";
import { isFarCrown } from "../foliage";
import { heatAndSeaOn } from "../heat-and-sea";
import { inGoodTime } from "../in-good-time";
import type { MapDefinition } from "../map";
import { dressed, mapTraits } from "../map-traits";
import { mapScenes } from "../maps/scenes";
import { askForModel, blenderShown, modelHere } from "../model-files";
import type { Renderer } from "../rendering";
import { skylineModel } from "../skylines";

/** The files this battlefield can show. */
export function beyondFiles(map: MapDefinition): BeyondFile[] {
  // The yards and the camp lay their own surroundings.
  if (dressed(map, "railhead-yard")) return ["far_railway", "far_ruins", "far_balloons"];
  if (dressed(map, "training-camp")) return ["far_country"];
  if (map.fort) return ["far_stumps"];
  if (!map.backdrop) return [];
  const files = new Set<BeyondFile>(fieldScenery(map).models.map((m) => m.file));
  if (dressed(map, "beersheba-town")) files.add("far_desert");
  files.add("far_guns");
  if (heatAndSeaOn(map)) files.add("far_sea");
  if (harvestCountry(map)) files.add("far_country");
  const horizon = mapScenes[map.id]?.skyline,
    skyline = horizon && skylineModel[horizon];
  if (skyline) files.add(skyline);
  if (!mapTraits(map).flight) files.add("far_balloons");
  return [...files];
}
let settled: ReadonlySet<BeyondFile> = new Set();
export function askForBeyond(map: MapDefinition) {
  if (blenderShown("beyond")) for (const file of beyondFiles(map)) void askForModel(file);
}
export function* awaitBeyond(map: MapDefinition): Work {
  const files = blenderShown("beyond") ? beyondFiles(map) : [];
  if (!files.every(modelHere)) yield inGoodTime(Promise.all(files.map(askForModel)));
  settled = new Set(files.filter(modelHere));
}
/** A file's parts, if this battle is drawn with it. */
export const beyondModel = (file: BeyondFile) => (settled.has(file) ? modelHere(file) : undefined);

/** One model at the origin as a mesh of its own, or nothing if it has not come. */
export function farModel(file: BeyondFile, name: string, paint?: BeyondPiece["paint"]) {
  if (!beyondModel(file)) return undefined;
  const mesh = emptyBoxMesh();
  layBeyond(mesh, beyondModel, { file, name, x: 0, y: 0, z: 0, paint });
  return mesh;
}

/** All that stands on the land beyond as one mesh: the models, and boxes for what has none. `leafless`: its living trees are drawn elsewhere. */
export function* solidScenery({ boxes, models }: FieldScenery, leafless: boolean): Work<ReturnType<typeof packedBoxes>> {
  const mesh = emptyBoxMesh();
  addBoxes(
    mesh,
    boxes.filter((b) => !(leafless && isFarCrown(b)) && !(b.standsFor && settled.has(b.standsFor))),
  );
  yield "backdrop";
  for (const [i, piece] of models.entries()) {
    layBeyond(mesh, beyondModel, piece);
    if (i % 16 === 15) yield "backdrop";
  }
  return packedBoxes(mesh);
}

export function uploadPainted(device: pc.GraphicsDevice, { positions, normals, colors, indices }: BoxMesh) {
  const mesh = new pc.Mesh(device);
  mesh.setPositions(positions);
  mesh.setNormals(normals);
  mesh.setColors(colors);
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}

/** A kite balloon and its cable to the ground, under `root`; false while there is no model. */
export function kiteBalloon(self: Renderer, root: pc.Entity, { y, sausage }: KiteBalloon) {
  if (!beyondModel("far_balloons")) return false;
  const mesh = emptyBoxMesh(),
    at: Pick<BeyondPiece, "file" | "x" | "y" | "z" | "yaw" | "paint"> = {
      file: "far_balloons",
      x: 0,
      y: 0,
      z: 0,
      // Its nose is to the wind along +z, as the shape made in code has it.
      yaw: Math.PI,
      paint: { cloth: sausage ? "#a08f66" : "#9d9784", wood: "#4a3f31" },
    };
  layBeyond(mesh, beyondModel, { ...at, name: sausage ? "sausage" : "caquot" });
  addBoxes(mesh, [{ x: 0, y: -y - 5, z: -0.6, w: 0.06, h: y - 4, d: 0.06, color: "#2b2824" }]);
  root.addComponent("render", {
    meshInstances: [new pc.MeshInstance(uploadPainted(self.app.graphicsDevice, mesh), self.paintedMaterial(), root)],
    castShadows: false,
    receiveShadows: false,
  });
  return true;
}
