// Trench walls and duckboards made in Blender (src/trench-walls.ts), drawn in
// the place of the plain boxes of buildDestructible and battlefield.ts while
// `?blender` is a trial. Panels much alike share a mesh.
import * as pc from "playcanvas";
import { bagModel } from "../bag-walls";
import type { Destructible } from "../destruction";
import { germanConcrete } from "../german-line";
import { scatterHash } from "../ground-scatter";
import { factionFor } from "../loadouts";
import { baseGroundHeight, groundHeight } from "../map";
import { emptyProp, layPart, linear } from "../prop-build";
import type { Renderer } from "../rendering";
import { panelSeed } from "../revetment-damage";
import { revetmentStyle } from "../trench-dressing";
import { bankBehind, trenchModel, trenchWallMeshes, trenchWallRules, type TrenchSurface } from "../trench-walls";
import { propModel } from "./blender-props";
import { paleRevetment, paleWood, sandbagMaterial } from "./pale-materials";

const surfaces = new Map<string, TrenchSurface[]>();
type Laid = { object: Destructible; key: string };
const laid = new WeakMap<object, Map<string, Laid>>();
/** Panels of one shape and slope come in this many kinds. */
const kinds = 5;

function shapeOf(self: Renderer, { id, original: b, stage }: Destructible) {
  const { map } = self,
    base = b.baseY ?? 0,
    floorSide = baseGroundHeight(b.x - 0.3, b.z, map) < baseGroundHeight(b.x + 0.3, b.z, map) ? -1 : (1 as 1 | -1),
    // The bank as shells have left it.
    bank = bankBehind(
      (behind) => Math.min(...[-0.35, 0, 0.35].map((dz) => groundHeight(b.x - floorSide * behind, b.z + dz * b.d, map))) - base,
    ),
    [, wall, at] = id.split("-"),
    style = map.backdrop ? revetmentStyle(Number(wall), b.x, factionFor(map, "blue"), germanConcrete(map)) : "timber",
    last = !map.destruction!.objects[`lining-${wall}-${Number(at) + 1}`],
    long = Math.round(b.d * 20) / 20,
    seed = panelSeed(id) % kinds,
    // Rounded to where two banks look the same.
    slope = bank.map((v) => Math.round(v * 20) / 20);
  return {
    base,
    panel: { style, long, seed, floorSide, bank: slope, last },
    key: [trenchModel, style, stage, long, seed, last ? 1 : 0, ...slope.map((v) => Math.round(v * 20))].join("-"),
  };
}

/** Draws a panel of trench wall, whole or broken; false while there is no model for it. */
export function drawTrenchPanel(self: Renderer, object: Destructible, batch: number) {
  const parts = propModel(trenchModel),
    bags = propModel(bagModel);
  if (!parts || !bags || !object.lining) return false;
  const { base, panel, key } = shapeOf(self, object),
    b = object.original,
    previous = self.batchGroup;
  let all = laid.get(self.map);
  if (!all) laid.set(self.map, (all = new Map()));
  all.set(object.id, { object, key });
  // Too low a bank to line: the plain box, or its wreckage.
  if (object.stage < 2 && panel.bank.length < trenchWallRules.least * 10) return false;
  self.batchGroup = batch;
  const root = self.joint(object.id, self.mapRoot, b.x, base, b.z);
  root.setLocalEulerAngles(0, panel.floorSide * 90, 0);
  let made: ReturnType<typeof trenchWallMeshes> | undefined;
  if (!surfaces.has(key)) {
    made = trenchWallMeshes(parts, bags, panel, object.stage as 0 | 1 | 2);
    surfaces.set(key, Object.keys(made) as TrenchSurface[]);
  }
  for (const surface of surfaces.get(key)!) {
    const mesh = self.modelMesh(`${key}-${surface}`, () => ({
        ...(made ??= trenchWallMeshes(parts, bags, panel, object.stage as 0 | 1 | 2))[surface]!,
        // One batch with the posts and planks there are.
        likeCube: surface === "wood",
        // Sheets and slabs are plain enough as they are: a draw more would cost more than it saved.
        ...(surface === "wood" || surface === "bags" ? {} : { far: undefined }),
      })),
      part = new pc.Entity(`trench ${surface}`);
    part.addComponent("render", {
      meshInstances: [new pc.MeshInstance(mesh, materialOf(self, surface), part)],
      castShadows: true,
      receiveShadows: true,
      batchGroupId: batch,
    });
    root.addChild(part);
  }
  self.objectVisuals.set(object.id, root);
  self.batchGroup = previous;
  return true;
}

// The sheets have ribs of their own: the picture's lie on top of them, and in a trench's shade both together turn black.
const dressed: { [surface: string]: ((m: pc.StandardMaterial) => void) | undefined } = {
  corrugated: (m) => {
    m.bumpiness = 0.25;
    m.diffuse = new pc.Color(1.9, 1.9, 1.9);
  },
};
const materialOf = (self: Renderer, surface: TrenchSurface) =>
  surface === "wood"
    ? paleWood(self)
    : surface === "bags"
      ? sandbagMaterial(self)
      : paleRevetment(self, `pale ${surface}`, surface, dressed[surface]);

/** The panels near ground that has just changed whose bank is no longer what they were laid on. */
export function* unsettledPanels(self: Renderer, near: (x: number, z: number) => boolean) {
  for (const { object, key } of laid.get(self.map)?.values() ?? [])
    if (near(object.original.x, object.original.z) && shapeOf(self, object).key !== key) yield object;
}

const boardTints = ["#8a795e", "#7d6c53", "#94836a"].map(linear);
function boardPart(self: Renderer, group: string, tint: number, batch: number, root: pc.Entity) {
  const mesh = self.modelMesh(`${trenchModel}-${group}-${tint}`, () => {
      const out = emptyProp();
      layPart(out, propModel(trenchModel)!.get(group), { at: [0, 0, 0], tint: boardTints[tint] });
      return { ...out, likeCube: true };
    }),
    part = new pc.Entity("duckboard");
  part.addComponent("render", {
    meshInstances: [new pc.MeshInstance(mesh, paleWood(self), part)],
    // Low on the trench floor: no shadow worth a draw.
    castShadows: false,
    receiveShadows: true,
    batchGroupId: batch,
  });
  root.addChild(part);
  return part;
}
const boardChance = (b: { x: number; z: number }, salt: number) => scatterHash(Math.round(b.x * 10), Math.round(b.z * 10), salt, 29);

/** Lays a duckboard under `root`, its middle; false while there is no model for it. */
export function drawDuckboard(self: Renderer, root: pc.Entity, b: { x: number; z: number }) {
  if (!propModel(trenchModel)) return false;
  const part = boardPart(self, `walk_${boardChance(b, 1) < 0.5 ? 0 : 1}`, Math.floor(boardChance(b, 2) * 3), self.batchGroup, root);
  part.setLocalEulerAngles(0, (boardChance(b, 3) < 0.5 ? 0 : 180) + (boardChance(b, 4) - 0.5) * 3, 0);
  return true;
}

/** The two halves of a blown one, lying on the ground that is left; undefined while there is no model for it. */
export function drawBrokenDuckboard(self: Renderer, b: { x: number; z: number }, batch: number) {
  if (!propModel(trenchModel)) return undefined;
  const root = self.joint("broken duckboard", self.mapRoot),
    ground = (x: number, z: number) => groundHeight(x, z, self.map);
  for (const half of [0, 1]) {
    const way = half * 2 - 1,
      z = b.z + way * 0.5,
      x = b.x + (boardChance(b, 5 + half) - 0.5) * 0.4,
      part = boardPart(self, `half_${half}`, Math.floor(boardChance(b, 2) * 3), batch, root),
      degrees = 180 / Math.PI;
    // Its own middle is the whole board's: the half lies half a metre along.
    const pitch = Math.atan2(ground(x, z + 0.35) - ground(x, z - 0.35), 0.7),
      roll = Math.atan2(ground(x + 0.5, z) - ground(x - 0.5, z), 1),
      yaw = (boardChance(b, 8 + half) - 0.5) * 0.6,
      turn = new pc.Quat().setFromEulerAngles(-pitch * degrees, yaw * degrees, roll * degrees),
      middle = turn.transformVector(new pc.Vec3(0, 0, way * 0.5));
    part.setLocalRotation(turn);
    part.setLocalPosition(x - middle.x, ground(x, z) + 0.01 - middle.y, z - middle.z);
  }
  return root;
}
