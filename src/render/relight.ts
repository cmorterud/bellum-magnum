// Kit buildings bake the light of their rooms into their pieces' vertex
// colours. A breach lets daylight in, so the whole building is lit again once
// the shelling there pauses.
import * as pc from "playcanvas";
import { architectureKey } from "../architecture-geometry";
import { pieceSheets, type PieceMakings, type PiecePlan } from "../built-pieces";
import { openEdges } from "../broken-boards";
import { wallEnds } from "../broken-masonry";
import type { Destructible, DestructionChange } from "../destruction";
import { battlePerformance } from "../engine/battle-performance";
import type { Renderer } from "../rendering";
import type { Work } from "../engine/sliced-work";
import { landmarkMeshes } from "../landmark-shapes";
import type { Box } from "../map";
import { breaches, breachKey } from "../room-light";
import type { SurfaceBaker } from "../surface-bake";
import { crownLevel } from "../vegetation";
import { relightRules } from "./shared";

// Kit pieces bake the room light, which their building's breaches change.
export function litBuilding(self: Renderer, object: Destructible) {
  const a = object.original.architecture;
  return a && !a.roofPitch && object.stage < 2 ? self.map.buildings?.find((x) => x.kit && x.id === a.building) : undefined;
}

// What a piece is drawn from: drawn again when any of it changes.
export function pieceSignature(object: Destructible, light: number) {
  const b = object.original;
  return JSON.stringify([
    object.stage,
    // Crowns thin before trunks break (crownLevel), so a torn crown rebuilds too.
    crownLevel(b, object),
    b.baseY,
    b.w,
    b.h,
    b.d,
    b.treeStyle,
    light,
    // A wall bitten by a blast's hole (src/wall-holes.ts) is drawn again.
    b.architecture?.holes?.length ?? 0,
    // And one whose hole has run on (src/wall-presets.ts).
    b.architecture?.preset?.form,
  ]);
}
const lightSlot = 7;

// The piece stands as it is drawn, only its room's light has changed.
export function onlyLightChanged(self: Renderer, object: Destructible) {
  const building = litBuilding(self, object),
    drawn = building && self.objectStates.get(object.id);
  if (!building || !drawn) return false;
  const light = (JSON.parse(drawn) as number[])[lightSlot];
  return light !== breachKey(self.map.destruction, building) && drawn === pieceSignature(object, light);
}

/** How high it still stands: what a blast has halved without a break of its own is drawn lower. */
export const standingHeight = ({ original, stage }: Destructible) => original.h * (stage === 1 && !original.architecture ? 0.6 : 1);

/** Drawn as a piece of a building: neither gone nor a trench lining that broke. */
const drawnAsPiece = ({ original, stage, lining }: Destructible) => isArchitecture(original) && (lining ? !stage : stage < 2);

/** What a worker needs to make this piece of a building (src/built-pieces.ts); undefined for anything else. */
function piecePlan(self: Renderer, object: Destructible): PiecePlan | undefined {
  const h = standingHeight(object);
  if (!drawnAsPiece(object) || landmarkMeshes(object.original, h, object.stage)) return undefined;
  const light = breachKeyOf(self, object);
  return { key: pieceShape(self, object, h, light).key, ...pieceMakings(self, object, h, light) };
}
/** Has the workers make the buildings while the page lays out the rest. */
export function askForPieces(self: Renderer, baker: SurfaceBaker) {
  // The airship's are plates of her own.
  if (self.map.zeppelin) return;
  const plans = new Map<string, PiecePlan>();
  for (const object of Object.values(self.map.destruction!.objects)) {
    const plan = piecePlan(self, object);
    // Pieces of one shape share the first one's meshes.
    if (plan && !plans.has(plan.key)) plans.set(plan.key, plan);
  }
  baker.build([...plans.values()]);
}
/** The piece the build comes to next, when a worker is making it. */
export function* awaitPiece(self: Renderer, baker: SurfaceBaker, object: Destructible): Work {
  if (!drawnAsPiece(object)) return;
  yield* baker.awaitPiece(pieceShape(self, object, standingHeight(object), breachKeyOf(self, object)).key);
}
const breachKeyOf = (self: Renderer, object: Destructible) => {
  const building = litBuilding(self, object);
  return building ? breachKey(self.map.destruction, building) : 0;
};
export const isArchitecture = (b: Box) =>
  !!b.architecture || (b.kind === "rubble" && !!(b.id?.startsWith("village-rubble-") || b.rubbleStyle));

/** What a piece is made from. */
function pieceMakings(self: Renderer, object: Destructible, h: number, light: number): PieceMakings {
  const b = object.original,
    building = litBuilding(self, object),
    part = b.architecture?.ruin ? b.architecture.part : undefined,
    ends =
      part === "wall"
        ? wallEnds(self.map, b)
        : b.kind === "wood" && (part === "floor" || part === "ceiling")
          ? { open: openEdges(self.map, b) }
          : undefined;
  return {
    shape: { ...b, h },
    stage: object.stage,
    ends,
    room: building && { building, breaches: light ? breaches(self.map.destruction, building) : [] },
  };
}

/** The shape of a piece of architecture, `h` high: its key, and what bakes its meshes with their light. */
export function pieceShape(self: Renderer, object: Destructible, h: number, light: number) {
  const b = object.original,
    building = litBuilding(self, object);
  // Kit-building pieces carry their own baked room light, so they don't share meshes.
  // The room light includes the building's breaches (src/room-light.ts):
  // its key changes as they open, and the piece is baked again.
  const key = architectureKey({ ...b, h }, object.stage) + (building ? "@" + b.id + (light ? "#" + light : "") : "");
  return { key, bake: () => pieceSheets(pieceMakings(self, object, h, light)) };
}
export const pieceMeshKey = (key: string, surface: string) => `architecture-${key}-${surface}`;

type Stream = { name: string; offset: number; stride: number; size: number };
// The page's copy of one of a mesh's vertex streams, if it lies by itself as floats.
function floats(mesh: pc.Mesh, semantic: string, components: number) {
  const buffer = mesh.vertexBuffer,
    stream = (buffer?.format.elements as unknown as Stream[] | undefined)?.find((e) => e.name === semantic);
  if (!stream || stream.size !== components * 4 || stream.stride !== stream.size) return undefined;
  return new Float32Array(buffer.lock() as ArrayBuffer, stream.offset, buffer.numVertices * components);
}
const alike = (a: Float32Array | undefined, b: ArrayLike<number>) => {
  if (a?.length !== b.length) return false;
  for (let i = 0; i < b.length; i++) if (a[i] !== Math.fround(b[i])) return false;
  return true;
};

/**
 * Gives a piece the light its room has now. Only its colours change, so they
 * are written over the old ones, in its meshes and in the batches that draw
 * them. (Making the piece and its cell's batches again took 2 ms a frame in a
 * shelled Mons.) False when more than the light is new: build it again.
 */
export function repaintPiece(self: Renderer, object: Destructible) {
  if (!onlyLightChanged(self, object)) return false;
  const building = litBuilding(self, object)!,
    light = breachKey(self.map.destruction, building),
    was = self.pieceModelKeys?.get(object.id),
    models = was === undefined ? undefined : self.architecturalModels?.get(was),
    root = self.objectVisuals.get(object.id);
  if (!models || !root) return false;
  const { key, bake } = pieceShape(self, object, object.original.h, light),
    sheets = bake();
  if (sheets.length !== models.length) return false;
  const meshes = models.map((m) => self.kitMeshes.get(m.meshKey));
  for (const [i, { surface, positions, indices }] of sheets.entries()) {
    const mesh = meshes[i];
    // A neighbour gone since can bare an edge, which is another shape. Nor may
    // the new name be one that is about to be destroyed (retiredMeshes).
    if (!mesh || models[i].surface !== surface || self.kitMeshes.has(pieceMeshKey(key, surface))) return false;
    if (mesh.primitive[0].count !== indices.length || !alike(floats(mesh, pc.SEMANTIC_POSITION, 3), positions)) return false;
    if (!floats(mesh, pc.SEMANTIC_COLOR, 4)) return false;
  }
  const parts = (root.findComponents("render") as pc.RenderComponent[]).flatMap((render) =>
    render.meshInstances.map((mi) => ({ mi, batch: render.batchGroupId })),
  );
  sheets.forEach(({ colors }, i) => {
    const mesh = meshes[i]!,
      drawn = floats(mesh, pc.SEMANTIC_COLOR, 4)!;
    if (alike(drawn, colors)) return;
    drawn.set(colors);
    mesh.vertexBuffer.unlock(drawn.byteOffset, drawn.byteLength);
    for (const { mi, batch } of parts) if (mi.mesh === mesh && batch >= 0 && !self.keptBatches?.repaint(mi)) self.queueWorldBatch(batch);
  });
  // The same meshes, by their new light's name.
  self.architecturalModels!.delete(was!);
  self.architecturalModels!.set(
    key,
    models.map(({ surface, meshKey }, i) => {
      self.kitMeshes.delete(meshKey);
      self.kitMeshes.set(pieceMeshKey(key, surface), meshes[i]!);
      return { surface, meshKey: pieceMeshKey(key, surface) };
    }),
  );
  self.pieceModelKeys!.set(object.id, key);
  self.objectStates.set(object.id, pieceSignature(object, light));
  return true;
}

// A breach opened in a kit building: bake its rooms' light again once the
// shelling there pauses for a second, a few pieces a frame.
export function noteBreaches(self: Renderer, change: DestructionChange) {
  const objects = self.map.destruction?.objects;
  if (!objects || !self.map.buildings?.some((b) => b.kit)) return;
  for (const o of change.objects) {
    const a = objects[o.id]?.original.architecture;
    if (a && (a.part === "wall" || a.part === "roof" || a.part === "ceiling")) relightSoon(self, a.building);
  }
}

export function relightSoon(self: Renderer, building: string) {
  self.relightDue.set(building, (self.activeGame?.tick ?? 0) + relightRules.settleTicks);
}

export function relightRooms(self: Renderer, tick: number) {
  if (self.relightDue.size) {
    const due = new Set<string>();
    for (const [id, at] of self.relightDue)
      if (tick >= at) {
        due.add(id);
        self.relightDue.delete(id);
      }
    const queued = due.size ? new Set(self.relightQueue) : undefined;
    if (queued)
      for (const o of Object.values(self.map.destruction?.objects ?? {})) {
        const a = o.original.architecture;
        if (a && o.stage < 2 && due.has(a.building) && !a.roofPitch && !queued.has(o.id)) self.relightQueue.push(o.id);
      }
  }
  if (!self.relightQueue.length) return;
  const start = battlePerformance.begin(),
    began = performance.now(),
    failing = self.map.destruction?.failing;
  for (let n = 0; n < relightRules.perFrame && self.relightQueue.length; n++) {
    if (n && performance.now() - began > relightRules.budgetMs) break;
    const id = self.relightQueue.shift()!,
      object = self.map.destruction?.objects[id];
    // Pieces falling or about to fall are the collapse view's.
    if (!object || failing?.[id] !== undefined || self.kitCollapseView?.holds(id) || !self.objectVisuals.has(id)) continue;
    if (repaintPiece(self, object)) self.roomRelights++;
    else if (self.buildDestructible(object)) {
      self.roomRelights++;
      self.queueWorldBatch(self.worldBatch(self.coverBatch, object.original.x, object.original.z));
    }
  }
  battlePerformance.end("roomRelight", start);
}
