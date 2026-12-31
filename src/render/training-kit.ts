// The Training Grounds' models, fetched only when somebody goes there
// (loadYardKit in yard-kits.ts).
import type { Work } from "../engine/sliced-work";
import { awaitBeyond, beyondModel } from "./beyond-models";
import * as pc from "playcanvas";
import { figureArt } from "../figure-art";
import { flagCloth } from "../flag";
import { grainOf, Joinery } from "../joinery";
import { campBuildings } from "../camp-buildings";
import { campPlanting } from "../camp-grounds";
import { campStandIn } from "../camp-signs";
import { campStores } from "../camp-stores";
import { finiteTangents } from "../engine/render/mesh-math";
import { meshCells } from "../engine/render/mesh-cells";
import type { Renderer } from "../rendering";
import { houseDraws, shootHouseLook } from "../shoot-house-look";
import type { CampMesh } from "../painted-builder";
import { campChimneys, campSmokeRules } from "../camp-life";
import { campFlagPixels, trainingCamp } from "../training-camp";
import { clothSway, flagDroop } from "../wind";
import { windSemantic } from "./shared";
import type { YardKit } from "./yard-kits";

type Surfaces = Parameters<YardKit["build"]>[1];
/** Hangs a piece of carpentry on an entity, one mesh to a surface. */
function hang(self: Renderer, work: Joinery, name: string, root: pc.Entity, material: Surfaces) {
  root.addComponent("render", {
    meshInstances: work.meshes().map(
      (sheet) =>
        new pc.MeshInstance(
          self.modelMesh(`${name} ${sheet.surface}`, () => sheet),
          material(sheet.surface),
          root,
        ),
    ),
    castShadows: true,
    receiveShadows: true,
  });
}

/** Hangs carpentry that stands all over the camp, cut into squares so that what is behind the player is not drawn. */
function* spread(self: Renderer, work: Joinery, name: string, material: Surfaces): Generator<string> {
  const root = self.joint(name, self.mapRoot),
    instances: pc.MeshInstance[] = [];
  for (const sheet of work.meshes()) {
    yield name;
    const whole = new pc.Mesh(self.app.graphicsDevice);
    whole.setPositions(sheet.positions);
    whole.setNormals(sheet.normals);
    whole.setUvs(0, sheet.uvs);
    whole.setColors(sheet.colors);
    whole.setVertexStream(pc.SEMANTIC_TANGENT, finiteTangents(sheet.positions, sheet.normals, sheet.uvs, sheet.indices), 4);
    whole.update(pc.PRIMITIVE_TRIANGLES);
    for (const cell of meshCells(whole, sheet.positions, sheet.indices, 3, 45))
      instances.push(new pc.MeshInstance(cell, material(sheet.surface), root));
  }
  root.addComponent("render", { meshInstances: instances, castShadows: true, receiveShadows: true });
}

// The hedge, the trees and the rough grass, from the battlefields' own plants.
function* plant(self: Renderer): Generator<string> {
  const previous = self.batchGroup;
  for (const [i, p] of campPlanting(self.map).entries()) {
    if (i % 60 === 0) yield "camp planting";
    self.batchGroup = self.worldBatch(self.boardBatch, p.x, p.z, 64);
    const root = self.joint(`camp ${p.shape}`, self.mapRoot, p.x, p.y, p.z);
    root.setLocalEulerAngles(0, grainOf(i) * 360, 0);
    const part = self.forestPart(`camp ${p.shape}`, p.shape, i % 4, 0, 0, 0, ...p.size, p.tint, root).render!;
    part.castShadows = p.near && !p.low;
    if (p.low) self.groundDecor.push({ root, x: p.x, z: p.z, radius: 0.6, batched: true });
  }
  self.batchGroup = previous;
}

// The Training Grounds' depot (src/training-camp.ts): one painted mesh for
// the ground, the horses and the railway; carpentry for the rest; and the flags.
function* build(self: Renderer, material: Surfaces): Work {
  yield* awaitBeyond(self.map);
  const device = self.app.graphicsDevice,
    root = self.joint("training camp", self.mapRoot);
  const camp = trainingCamp(self.map, beyondModel);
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
  root.addComponent("render", { meshInstances: instances, castShadows: true, receiveShadows: true });
  yield "camp buildings";
  const buildings = new Joinery();
  yield* campBuildings(buildings, self.map);
  yield* spread(self, buildings, "camp buildings", material);
  const stores = new Joinery();
  yield* campStores(stores, self.map);
  yield* spread(self, stores, "camp stores", material);
  yield* plant(self);
  yield "shoot house";
  yield* spread(self, shootHouseLook(self.map), "shoot house", material);
  const art = [figureArt(false), figureArt(true)];
  self.practiceFigure = (friend, base, board) => {
    const { board: man, trough } = art[+friend],
      name = friend ? "bearer figure" : "figure";
    hang(self, man, name, board, material);
    hang(self, trough, "figure trough", base, material);
  };
  yield "flags";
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

export const trainingKit: YardKit = { build, drawsBox: (b) => houseDraws(b.id), standIn: campStandIn };
