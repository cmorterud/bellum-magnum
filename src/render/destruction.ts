// The changing ground: terrain patches rebuilt after shelling, destructible
// buildings and their broken boards, falling trees and debris, craters,
// duckboards, props settling on shelled ground, and rooms relit after breaches.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { rideKit } from "./map-models";
import { shipsOwn } from "../airship-wreck";
import { giveBack } from "../engine/render/give-back";
import { followFlood } from "../flood-render";
import { isAidPost } from "../hold-works";
import { isPlate } from "../loophole-plate";
import { swingRules } from "../swing-bridge";
import { fieldGunFor } from "../field-gun-stats";
import { architectureGeometry, architectureKey, type ArchitectureMesh, type ArchitectureSurface } from "../architecture-geometry";
import { openEdges } from "../broken-boards";
import { wallEnds } from "../broken-masonry";
import { rockMesh, sandbagMesh, wallMeshes } from "../masonry-geometry";
import { dropMomentFall, landPieces } from "./moment-fall";
import { landmarkMeshes } from "../landmark-shapes";
import { wallLook } from "../wall-look";
import { breaches, breachKey, shadeArchitecture } from "../room-light";
import { germanConcrete } from "../german-line";
import { footingPatches, settleProp } from "../prop-settle";
import { revetmentStyle } from "../trench-dressing";
import { brokenDuckboard, damagedRevetment, panelSeed, wreckedRevetment } from "../revetment-damage";
import { backdropBoxMesh } from "../backdrop";
import { TerrainBlocks } from "../engine/render/terrain-blocks";
import { farmPropParts } from "../farm-props";
import { battlePerformance } from "../engine/battle-performance";
import { factionFor } from "../loadouts";
import { forgetTerrainNormals, invalidateTerrainNormals } from "../terrain-shading";
import { lightGround } from "../ground-work";
import { GroundWorker } from "../ground-worker/client";
import { treeFallPose, maxFallingTrees, maxDebris, type DebrisKind } from "../environment-effects";
import { debrisRules } from "../debris-field";
import { DebrisView } from "../debris-view";
import { groundMaterial, impactDebris } from "../impact-surface";
import { gallipoliDressed, hollyOakTints } from "../gallipoli-dressing";
import { duckboardTracks, pillboxScars, worldTrackBoxes, ypresDressed } from "../ypres-dressing";
import { boardOffsets, intactBoard } from "../duckboards";
import * as pc from "playcanvas";
import type { Destructible, DestructionChange } from "../destruction";
import { CraterMarkIndex, craterMarkRules, craterSoil, freshScorch } from "../crater-marks";
import { TerrainGeometryCache, type TerrainGeometry } from "../terrain-geometry";
import { crownLevel, treeHasCrown } from "../vegetation";
import { forestVariant } from "../forest-geometry";
import type { FoliageShape } from "../foliage";
import { dressed } from "../map-traits";
import type { SwayKind } from "../wind";
import { baseGroundHeight, invalidateCoverLookup, groundHeight, supportOver, terrainPatchSize, swingClosed } from "../map";
import type { V3 } from "../engine/vec";
import type { Box, MapDefinition } from "../map";
import type { Renderer } from "../rendering";
import { swingOpenAngle, relightRules, type FallingTree } from "./shared";

export function rebuildTerrainPatch(self: Renderer, key: string, deferVisual = false) {
  const geometryStart = battlePerformance.begin();
  self.terrainGeometryCache ??= new TerrainGeometryCache(self.map);
  const data = self.terrainGeometryCache.build(key);
  battlePerformance.end("terrainGeometry", geometryStart);
  if (!data.indices.length) return;
  collideTerrainPatch(self, key, data);
  if (deferVisual) {
    self.visualWork.set(`terrain:${key}`, { kind: "terrain", run: () => self.uploadTerrainPatch(key, data) });
  } else self.uploadTerrainPatch(key, data);
}

function collideTerrainPatch(self: Renderer, key: string, data: { positions: ArrayLike<number>; indices: ArrayLike<number> }) {
  // Reuse the entity and mesh. Native collision still changes synchronously.
  let patch = self.terrainPatches.get(key);
  if (!patch) {
    patch = { entity: self.joint(`terrain ${key}`, self.mapRoot) };
    self.terrainPatches.set(key, patch);
  }
  const physicsStart = battlePerformance.begin();
  if (!self.terrainPhysics.setPatch(key, data, patch.entity)) battlePerformance.count("terrainCollisionFull");
  battlePerformance.end("terrainCollision", physicsStart);
  battlePerformance.count("terrainPatches");
}

// Rebuilds queued terrain patches, nearest the camera first, while the frame's
// budget lasts. A patch takes as many frames as it needs: its cells are shaped
// a few at a time, its collider follows (on the next frame when the shaping
// used up most of this one), and its mesh is uploaded as visual work after
// that. Whole patches took 6 ms a frame on an M3, and up to 13 (2026-12-22).
// Debris and bodies meet the old ground until then. Returns the patches worked
// on, finished or not.
// With a ground worker live, it does all of that but the collider.
export function flushTerrainWork(self: Renderer, budgetMs = 4, now = () => performance.now()) {
  const worker = self.groundWorker;
  worker?.check();
  if (worker?.live) return takeWorkedGround(self, worker, budgetMs, now);
  if (worker?.repaint.size) {
    // The worker is gone, and with it the shapes it was to repaint.
    for (const key of worker.repaint) self.terrainWork.add(key);
    worker.repaint.clear();
  }
  if (!self.terrainWork.size) return 0;
  const start = now();
  const keys = nearestFirst(self, [...self.terrainWork]);
  let done = 0;
  const rebuilt: string[] = [];
  for (const key of keys) {
    if (done && now() - start >= budgetMs) break;
    let shaped = false;
    const stop = () => {
      shaped = true;
      return now() - start >= budgetMs;
    };
    const ready = self.terrainGeometryCache?.prepare(key, stop) ?? true;
    if (!ready || (shaped && now() - start >= budgetMs / 2)) {
      done++;
      break;
    }
    self.terrainWork.delete(key);
    self.rebuildTerrainPatch(key, true);
    rebuilt.push(key);
    done++;
  }
  // Props on the rebuilt ground settle with it, in the same frame.
  self.settleProps(rebuilt);
  return done;
}

function nearestFirst(self: Renderer, keys: string[]) {
  const eye = self.camera?.getPosition();
  if (!eye || keys.length < 2) return keys;
  const away = (key: string) => {
    const [x, z] = key.split(",").map(Number);
    return Math.hypot((x + 0.5) * terrainPatchSize - eye.x, (z + 0.5) * terrainPatchSize - eye.z);
  };
  const distance = new Map(keys.map((k) => [k, away(k)]));
  return keys.sort((a, b) => distance.get(a)! - distance.get(b)!);
}

// Puts the ground worker's finished patches in place, at least one a frame,
// and asks for the next: reshaped ground first, then patches that only have a
// crater's thrown earth to show. Returns the patches put in place.
function takeWorkedGround(self: Renderer, worker: GroundWorker, budgetMs: number, now: () => number) {
  // What the page kept to reshape the ground itself, a cache per ground point.
  if (self.terrainGeometryCache) {
    self.terrainGeometryCache = undefined;
    forgetTerrainNormals(self.map);
  }
  const start = now(),
    reshaped: string[] = [];
  let done = 0;
  while (!done || now() - start < budgetMs) {
    const patch = worker.take();
    if (!patch) break;
    done++;
    const { key } = patch;
    worker.repaint.delete(key);
    if (self.terrainWork.delete(key) && patch.indices.length) {
      collideTerrainPatch(self, key, patch);
      reshaped.push(key);
    }
    if (!patch.indices.length) continue;
    // A mesh the page still had waiting shows older ground.
    self.visualWork.delete(`terrain:${key}`);
    self.terrainPatches.get(key)!.data = undefined;
    groundBlocks(self).set(key, { ...patch, positions: patch.drawn }, true);
    // The collider took copies.
    giveBack(patch.positions);
    giveBack(patch.indices);
  }
  for (const queue of [self.terrainWork, worker.repaint]) {
    if (worker.free <= 0) break;
    for (const key of nearestFirst(
      self,
      [...queue].filter((k) => !worker.asking(k)),
    )) {
      if (worker.free <= 0) break;
      worker.ask(key, self.map, self.craterMarks?.near(key));
    }
  }
  self.settleProps(reshaped);
  return done;
}

/** From here on a worker reshapes the ground after a shell (src/ground-worker), once it is ready. */
export function startGroundWorker(self: Renderer) {
  if (self.map.sky) return;
  self.groundWorker ??= new GroundWorker();
  self.groundWorker.begin(self.map, craterSoil(groundMaterial(self.map)));
}

export function settleProps(self: Renderer, patches: string[]) {
  const follow = self.propFollow;
  if (!follow || !patches.length) return;
  follow.invalidate(patches);
  if (!follow.pending) return;
  const ground = (x: number, z: number) => groundHeight(x, z, self.map);
  for (const i of follow.settle(ground)) {
    const chunk = follow.chunks[i],
      mesh = self.propMeshes[i]?.mesh;
    if (!mesh) continue;
    mesh.setPositions(chunk.positions);
    mesh.setNormals(chunk.normals);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
  }
  const near = new Set(patches);
  for (const piece of self.propPieces) {
    if (piece.gone || !footingPatches(piece.footing, terrainPatchSize).some((k) => near.has(k))) continue;
    const settled = settleProp(piece.footing, ground);
    if (settled.kind === "gone") {
      piece.gone = true;
      piece.entity.enabled = false;
    } else {
      const p = piece.entity.getLocalPosition();
      piece.entity.setLocalPosition(p.x, piece.y + (settled.kind === "moved" ? settled.dy : 0), p.z);
    }
    const render = piece.entity.render;
    if (render && render.batchGroupId >= 0) self.queueWorldBatch(render.batchGroupId);
  }
  for (const strand of self.propStrands) {
    let changed = false;
    for (const span of strand.spans) {
      if (span.gone || !span.footing.some((f) => footingPatches(f, terrainPatchSize).some((k) => near.has(k)))) continue;
      if (
        !span.footing.some((f) => {
          const k = settleProp(f, ground).kind;
          return strand.hideOn === "gone" ? k === "gone" : k !== "still";
        })
      )
        continue;
      span.gone = changed = true;
      // Collapsed to one point: nothing left to draw.
      const p = strand.positions,
        at = span.start * 3,
        x = p[at],
        y = p[at + 1],
        z = p[at + 2];
      for (let v = 0; v < span.count; v++) {
        p[at + v * 3] = x;
        p[at + v * 3 + 1] = y;
        p[at + v * 3 + 2] = z;
      }
    }
    if (!changed) continue;
    strand.mesh.setPositions(strand.positions);
    strand.mesh.update(strand.primitive);
  }
}

export function uploadTerrainPatch(self: Renderer, key: string, data: TerrainGeometry) {
  const start = battlePerformance.begin();
  const { normals, tangents, colors } = lightGround(self.map, data, self.craterMarks?.near(key), craterSoil(groundMaterial(self.map)));
  const patch = self.terrainPatches.get(key);
  if (patch) patch.data = data;
  groundBlocks(self).set(key, { positions: data.positions, normals, uvs: data.uvs, tangents, colors, indices: data.indices });
  battlePerformance.end("terrainMesh", start);
}

function groundBlocks(self: Renderer) {
  return (self.terrainBlocks ??= new TerrainBlocks(
    self.app.graphicsDevice,
    (name) => self.joint(name, self.mapRoot),
    () => {
      const material = self.map.terrain ? self.surfaceMaterial("mud", "#ffffff") : self.material("#ffffff");
      material.diffuseVertexColor = true;
      material.update();
      return material;
    },
    self.stillCasters,
  ));
}

export function clearEnvironmentEffects(self: Renderer) {
  dropMomentFall(self);
  self.kitCollapseView?.clear();
  self.kitCollapseView = undefined;
  for (const fall of self.fallingTrees) fall.pivot.destroy();
  self.fallingTrees = [];
  self.debris.clear();
}

export function finishTreeFall(self: Renderer, fall: FallingTree) {
  // Back into the static batch too: a log is some ten small meshes, and left
  // apart, a shelled wood's logs came to 140 to 730 draws a frame on Verdun.
  for (const { render, batch } of [...(fall.hidden?.log ?? []), ...(fall.hidden?.stump ?? [])]) {
    render.enabled = true;
    render.batchGroupId = batch;
  }
  fall.pivot.destroy();
  self.fallingTrees = self.fallingTrees.filter((f) => f !== fall);
}

export function startTreeFall(self: Renderer, object: Destructible) {
  const root = self.objectVisuals.get(object.id);
  if (!root) return;
  if (self.fallingTrees.length >= maxFallingTrees) self.finishTreeFall(self.fallingTrees[0]);
  // The standing tree's last drawn state: [stage, crown level, ...].
  const [stage, standingCrown] = JSON.parse(self.objectStates.get(object.id) ?? "[0,0]") as number[];
  const b = object.original,
    base = b.baseY ?? 0;
  // The falling tree is presentation only. Its old standing collider must
  // disappear immediately; the simulation already installed the final pieces.
  for (const body of root.findComponents("rigidbody")) body.entity.destroy();
  for (const render of root.findComponents("render") as pc.RenderComponent[]) render.batchGroupId = -1;
  for (const child of root.children) {
    const p = child.getLocalPosition();
    child.setLocalPosition(p.x - b.x, p.y - base, p.z - b.z);
  }
  const pivot = self.joint("falling tree", self.app.root);
  pivot.setPosition(b.x, base, b.z);
  root.reparent(pivot);
  root.setLocalPosition(0, 0, 0);
  self.objectVisuals.delete(object.id);
  const log = self.map.destruction!.objects[`log-${b.id}`]?.original;
  const dx = log ? log.x - b.x : 0,
    dz = log ? log.z - b.z : 0;
  self.fallingTrees.push({
    pivot,
    root,
    source: { ...b },
    height: b.h * (stage === 1 ? 0.6 : 1),
    crown: standingCrown > 0,
    log,
    pieces: [`log-${b.id}`, `stump-${b.id}`],
    axis: log ? new pc.Vec3(dz, 0, -dx).normalize() : new pc.Vec3(0, 0, 1),
    age: 0,
    landed: false,
  });
}

// A tree or a wall on its way down is drawn apart from its batch, and a felled
// tree's log and stump are in no intact wood: put one of each of the map's tree
// styles and building parts down for the shader warm-up (frame.ts), at `at`
// where they cast shadows into the near cascades. Returns what takes them away
// again.
export function warmBreakage(self: Renderer, at: pc.Vec3) {
  const samples = new Map<string, Destructible>();
  for (const object of Object.values(self.map.destruction?.objects ?? {})) {
    const b = object.original;
    if (object.stage || object.lining || (b.kind !== "tree" && !b.architecture)) continue;
    const sample = b.architecture ? `part ${b.architecture.part}` : `tree ${b.treeStyle}`;
    if (!samples.has(sample)) samples.set(sample, object);
  }
  const ids: string[] = [];
  const put = (id: string, object: Destructible) => {
    buildDestructible(self, { ...object, id }, -1);
    ids.push(id);
    const root = self.objectVisuals.get(id),
      { x, z, baseY } = object.original;
    for (const body of root?.findComponents("rigidbody") ?? []) body.entity.destroy();
    root?.translate(at.x - x, at.y - (baseY ?? 0), at.z - z);
    return ((root?.findComponents("render") ?? []) as pc.RenderComponent[]).flatMap((r) => r.meshInstances);
  };
  for (const object of samples.values()) {
    const { kind, x, z, w, h, d, baseY } = object.original;
    const pieces: Box[] = [object.original];
    // The shape does not matter here, so these need no clear ground.
    if (kind === "tree") pieces.push({ kind: "log", x, z, w: h / 2, h: w, d, baseY }, { kind: "stump", x, z, w, h: 1.15, d, baseY });
    for (const original of pieces) put(`warm-up-${original.kind}-${object.id}`, { ...object, original });
    // What stood in a batch with other tints keeps its folded material when it
    // leaves (tint-folding.ts): another shader than the piece built alone.
    self.tintFolding?.fold(put(`warm-up-folded-${object.id}`, object), true);
  }
  return () => {
    for (const id of ids) {
      self.objectVisuals.get(id)?.destroy();
      self.objectVisuals.delete(id);
      self.objectStates.delete(id);
      self.pieceModelKeys?.delete(id);
    }
  };
}

// A standing crown that thins or loses its top sheds leaves and twigs from
// where it hung. A tree that falls whole carries its crown down instead.
export function shedCrown(self: Renderer, object: Destructible) {
  const b = object.original;
  if (b.kind !== "tree" || object.stage === 2) return;
  const drawn = self.objectStates.get(object.id);
  const was = drawn ? ((JSON.parse(drawn) as number[])[1] ?? 0) : 0;
  const now = crownLevel(b, object);
  if (now >= was) return;
  const lost = was - now,
    seed = (forestVariant(object.id) * 97 + (object.hp | 0)) >>> 0;
  const at = { x: b.x, y: (b.baseY ?? 0) + b.h * 0.72, z: b.z };
  self.spawnDebris(at, "leaf", 7 * lost + 4, seed);
  self.spawnDebris(at, "wood", 2 * lost + 1, seed + 13);
}

export function spawnDebris(self: Renderer, at: V3, kind: DebrisKind, count: number, seed: number, smallChips = false) {
  self.debris.spawn(
    at,
    kind,
    count,
    seed,
    smallChips
      ? { scale: 0.3, speed: 0.6, litter: debrisRules.chipLitter }
      : // A crater's spray goes higher than a wall's crumbs.
        kind === "earth" || kind === "chalk" || kind === "sand"
        ? { lift: count >= 12 ? 2.2 : 0 }
        : {},
  );
}

// The clods a blast throws from this map's ground.
export function groundDebris(self: Renderer): DebrisKind {
  return impactDebris(groundMaterial(self.map)) ?? "earth";
}

export function drawEnvironmentEffects(self: Renderer, dt: number) {
  // Swing spans turn shut over swingRules.turnSeconds, eased at both ends.
  for (const s of self.swingSpans ?? []) {
    if (!s.angle || !swingClosed(s.crossing, self.map)) continue;
    s.angle = Math.max(0, s.angle - (swingOpenAngle * Math.min(dt, 0.1)) / swingRules.turnSeconds);
    const t = s.angle / swingOpenAngle;
    s.pivot.setLocalEulerAngles(0, swingOpenAngle * t * t * (3 - 2 * t), 0);
  }
  followFlood(self);
  const flow = self.streamFlow;
  if (flow && self.map.streams) {
    flow.time += Math.min(dt, 0.1);
    flow.pending += dt;
    if (flow.pending >= 1 / 30) {
      flow.material.normalMapOffset.set(Math.sin(flow.time * 0.7) * 0.02, (-flow.time * 0.32) % 1);
      flow.material.diffuseMapOffset.set(0, (-flow.time * 0.2) % 1);
      flow.material.update();
      flow.pending = 0;
    }
  }
  const sea = self.coastalSea;
  if (sea && (self.map.coast || self.map.canal)) {
    sea.time += Math.min(dt, 0.1);
    sea.pending += dt;
    if (sea.pending >= 0.1) {
      sea.water.normalMapOffset.set((sea.time * 0.006) % 1, (sea.time * 0.002) % 1);
      sea.water.update();
      sea.foam.opacity = 0.25 + Math.sin(sea.time * 0.8) * 0.05;
      sea.foam.update();
      sea.pending = 0;
    }
  }
  for (const fall of [...self.fallingTrees]) {
    fall.age += dt;
    const pose = treeFallPose(fall.age),
      b = fall.source,
      log = fall.log;
    const length = log ? Math.max(log.w, log.d) : 1.15;
    fall.root.setLocalScale(1, 1 + (length / fall.height - 1) * pose.blend, 1);
    fall.pivot.setRotation(new pc.Quat().setFromAxisAngle(fall.axis, log ? pose.angle : 0));
    const base = b.baseY ?? 0;
    fall.pivot.setPosition(b.x, base + (log ? (log.baseY ?? 0) + log.h / 2 - base : 0) * pose.blend, b.z);
    if (pose.angle > 20 || !log) for (const { render } of fall.hidden?.stump ?? []) render.enabled = true;
    if (pose.landed && !fall.landed) {
      fall.landed = true;
      const at = {
        x: log?.x ?? b.x,
        z: log?.z ?? b.z,
        y: groundHeight(log?.x ?? b.x, log?.z ?? b.z, self.map) + 0.15,
      };
      self.spawnDebris(at, self.groundDebris(), 8, b.x * 7 + b.z);
      self.spawnDebris(at, "wood", 10, b.z * 9);
      // The crown bursts as it hits: a spray of leaves and splinters where it lands.
      if (fall.crown && log) {
        const top = { x: b.x + (log.x - b.x) * 2, z: b.z + (log.z - b.z) * 2 };
        const crown = { ...top, y: groundHeight(top.x, top.z, self.map) + 1 };
        self.spawnDebris(crown, "leaf", 24, b.x + 3);
        self.spawnDebris(crown, "wood", 8, b.z + 5);
      } else if (fall.crown) self.spawnDebris({ ...at, y: at.y + 0.8 }, "leaf", 10, b.x);
    }
    if (pose.finished) self.finishTreeFall(fall);
  }
  const destruction = self.map.destruction,
    debrisStart = battlePerformance.begin();
  // A piece's steps ask for the ground at the point it just moved to more
  // than once (the move test, then the landing test): keep the last answer.
  let lastX = NaN,
    lastZ = NaN,
    lastGround = 0;
  const ground = (x: number, z: number) => {
    if (x !== lastX || z !== lastZ) {
      lastX = x;
      lastZ = z;
      lastGround = groundHeight(x, z, self.map);
    }
    return lastGround;
  };
  self.debris.advance(
    dt,
    (x, z, y) => (y === undefined ? ground(x, z) : supportOver(ground(x, z), x, z, self.map, y + 0.3)),
    destruction?.revision ?? 0,
  );
  debrisView(self)?.draw(self.debris);
  battlePerformance.end("debris", debrisStart);
}

// Hand a standing piece's visual to the collapse view: out of its static
// batch (which is rebuilt without it) and out of the world's bookkeeping.
export function liftDestructible(self: Renderer, id: string) {
  const root = self.objectVisuals.get(id),
    b = self.map.destruction?.objects[id]?.original;
  if (!root || !b) return null;
  for (const render of root.findComponents("render") as pc.RenderComponent[]) render.batchGroupId = -1;
  self.queueWorldBatch(self.worldBatch(self.coverBatch, b.x, b.z));
  self.objectVisuals.delete(id);
  return root;
}

export function architectureMaterial(self: Renderer, surface: ArchitectureSurface) {
  const key = "architecture-" + surface;
  if (!self.materials.has(key)) {
    const material = self.surfaceMaterial(surface, "#ffffff").clone();
    material.diffuseVertexColor = true;
    material.update();
    self.materials.set(key, material);
  }
  return self.materials.get(key)!;
}
function sandbagMaterial(self: Renderer) {
  if (!self.materials.has("sandbags")) {
    const material = (self.revetmentMaterial("sandbag") as pc.StandardMaterial).clone();
    material.diffuseVertexColor = true;
    // Sun-bleached hessian: the revetment's bags are dark with trench damp.
    material.diffuse = new pc.Color(1.75, 1.75, 1.75);
    material.update();
    self.materials.set("sandbags", material);
  }
  return self.materials.get("sandbags")!;
}
// One merged mesh standing on a box's foot.
function solidMesh(
  self: Renderer,
  key: string,
  data: Omit<ArchitectureMesh, "surface">,
  material: pc.Material,
  b: Box,
  base: number,
  root: pc.Entity,
) {
  const e = self.cube("solid " + b.kind, b.x, base, b.z, 1, 1, 1, "#ffffff", false, root);
  e.render!.meshInstances = [
    new pc.MeshInstance(
      self.modelMesh(key, () => data),
      material,
      e,
    ),
  ];
}

// What a standing tree's crown is made of. Whole trees differ a little in
// green; the towpath trees of a dressed village are poplars.
function crownLook(map: MapDefinition, b: Box, torn: boolean): [FoliageShape, string] {
  if (torn) return ["tornCrown", b.treeStyle === "pine" ? "#5d5f43" : "#777047"];
  const green = forestVariant("green" + b.id) % 3;
  if (b.treeStyle === "pine") return ["pine", ["#45573f", "#4d5f42", "#3f5240"][green]];
  if (b.treeStyle === "sparse") {
    if (dressed(map, "village-outdoors") && b.h > 6) return ["poplar", ["#647c3c", "#6b8240", "#5c7439"][green]];
    return ["sparseCrown", ["#6b7146", "#5f6b41", "#747749"][green]];
  }
  // A lone tree left on a shelled field keeps only thin, dusty leaf.
  if (map.noMansLand && !map.woodland) return ["sparseCrown", ["#5b5c3e", "#53583a", "#636043"][green]];
  // Woods under the guns: leaves dulled by smoke and dust.
  if (map.woodland && map.noMansLand) return ["crown", ["#4f5f38", "#586540", "#4a5735"][green]];
  return ["crown", ["#5f7a3a", "#6a8040", "#557038"][green]];
}

// Kit pieces bake the room light, which their building's breaches change.
function litBuilding(self: Renderer, object: Destructible) {
  const a = object.original.architecture;
  return a && !a.roofPitch && object.stage < 2 ? self.map.buildings?.find((x) => x.kit && x.id === a.building) : undefined;
}

// What a piece is drawn from: drawn again when any of it changes.
function pieceSignature(object: Destructible, light: number) {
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
  ]);
}
const lightSlot = 7;

// The piece stands as it is drawn, only its room's light has changed.
function onlyLightChanged(self: Renderer, object: Destructible) {
  const building = litBuilding(self, object),
    drawn = building && self.objectStates.get(object.id);
  if (!building || !drawn) return false;
  const light = (JSON.parse(drawn) as number[])[lightSlot];
  return light !== breachKey(self.map.destruction, building) && drawn === pieceSignature(object, light);
}

export function buildDestructible(self: Renderer, object: Destructible, batch?: number) {
  const b = object.original;
  const building = litBuilding(self, object),
    light = building ? breachKey(self.map.destruction, building) : 0,
    crown = crownLevel(b, object),
    signature = pieceSignature(object, light);
  if (self.objectStates.get(object.id) === signature) return false;
  self.objectStates.set(object.id, signature);
  self.objectVisuals.get(object.id)?.destroy();
  self.objectVisuals.delete(object.id);
  if (object.stage === 2 && !object.lining) return true;
  if (object.lining && object.stage > 0) return self.buildBrokenLining(object);
  const previousBatch = self.batchGroup;
  self.batchGroup = batch ?? self.worldBatch(self.coverBatch, b.x, b.z);
  const root = self.joint(object.id, self.mapRoot);
  const h = b.h * (object.stage === 1 && !b.architecture ? 0.6 : 1),
    base = b.baseY ?? 0;
  // A piece of the airship that the mission can let fall looks like the rest of her.
  if (self.map.zeppelin && object.maxHp >= shipsOwn) {
    self.zeppelinSurface(self.cube(b.kind, b.x, base + b.h / 2, b.z, b.w, b.h, b.d, "#aaa58d", true, root), b);
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  const landmark = landmarkMeshes(b, h, object.stage);
  if (landmark) {
    const solid = self.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, "#8b8c80", true, root);
    solid.render!.enabled = false;
    for (const sheet of landmark)
      solidMesh(
        self,
        `landmark-${b.id}-${object.stage}-${h}-${sheet.surface}`,
        sheet,
        architectureMaterial(self, sheet.surface),
        b,
        base,
        root,
      );
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  if (b.architecture || (b.kind === "rubble" && (b.id?.startsWith("village-rubble-") || b.rubbleStyle))) {
    const pitch = ((b.architecture?.roofPitch ?? 0) * 180) / Math.PI;
    const solid = self.cube("architectural collision", b.x, base + h / 2, b.z, b.w, h, b.d, "#aa9680", true, root, pitch);
    solid.render!.enabled = false;
    // Kit-building pieces carry their own baked room light, so they don't share meshes.
    // The room light includes the building's breaches (src/room-light.ts):
    // its key changes as they open, and the piece is baked again.
    const shape = { ...b, h },
      key = architectureKey(shape, object.stage) + (building ? "@" + b.id + (light ? "#" + light : "") : "");
    const part = b.architecture?.ruin ? b.architecture.part : undefined,
      ends =
        part === "wall"
          ? wallEnds(self.map, b)
          : b.kind === "wood" && (part === "floor" || part === "ceiling")
            ? { open: openEdges(self.map, b) }
            : undefined;
    const models = (self.architecturalModels ??= new Map());
    // A piece baked again drops its previous light's meshes.
    const pieceKeys = (self.pieceModelKeys ??= new Map()),
      previousKey = building ? pieceKeys.get(object.id) : undefined;
    if (previousKey !== undefined && previousKey !== key) {
      for (const m of models.get(previousKey) ?? []) (self.retiredMeshes ??= []).push(m.meshKey);
      models.delete(previousKey);
    }
    if (building) pieceKeys.set(object.id, key);
    if (!models.has(key))
      models.set(
        key,
        (building
          ? shadeArchitecture(
              architectureGeometry(shape, object.stage, ends),
              b,
              h,
              building,
              light ? breaches(self.map.destruction, building) : [],
            )
          : architectureGeometry(shape, object.stage, ends)
        ).map((data) => {
          const meshKey = "architecture-" + key + "-" + data.surface;
          // A light that is back before its mesh was destroyed: keep it, or drawing fails for good.
          self.retiredMeshes = self.retiredMeshes?.filter((k) => k !== meshKey);
          self.modelMesh(meshKey, () => data);
          return { surface: data.surface, meshKey };
        }),
      );
    for (const model of models.get(key)!) {
      const e = self.cube("architectural " + model.surface, b.x, base + h / 2, b.z, 1, 1, 1, "#ffffff", false, root, pitch);
      e.render!.meshInstances = [new pc.MeshInstance(self.kitMeshes.get(model.meshKey)!, architectureMaterial(self, model.surface), e)];
    }
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  if (["tree", "brush", "log", "stump"].includes(b.kind)) {
    const primitive = (
      name: string,
      type: "sphere" | "cylinder" | "plane" | "cone",
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      tint: string,
      sway?: [SwayKind, number],
    ) => {
      const e = new pc.Entity(name);
      e.addComponent("render", {
        type,
        material: self.map.woodland && type === "cylinder" ? self.surfaceMaterial("wood", tint) : self.material(tint),
        castShadows: true,
        receiveShadows: true,
        batchGroupId: self.batchGroup,
      });
      e.setLocalPosition(x, y, z);
      e.setLocalScale(w, h, d);
      root.addChild(e);
      if (sway && (type === "sphere" || type === "cone")) self.swayPrimitive(e, type, sway[0], sway[1], 1, tint);
      return e;
    };
    const seed = [...object.id].reduce((n, c) => n + c.charCodeAt(0), 0);
    if (b.kind !== "brush") {
      const solid = self.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, "#5e4934", true, root);
      solid.render!.enabled = false;
      // Tapered, splintered bark with forked limbs, and a crown of leaf
      // sprays (src/foliage.ts) on whatever still lives.
      if (b.kind === "tree") {
        const variant = forestVariant(object.id);
        // Off the woodland maps a snapped tree is a stump-high snag with a torn top.
        const snag = !self.map.woodland && b.treeStyle === "snapped";
        self.forestPart(
          snag ? "snapped bark snag" : "tapered bark trunk",
          // Bare or broken, it ends in splinters; under a crown it tapers away.
          snag ? "snag" : object.stage || !treeHasCrown(b) ? "spar" : "trunk",
          variant,
          b.x,
          base,
          b.z,
          b.w,
          h,
          b.d,
          object.stage ? "#494136" : "#665746",
          root,
        );
        if (!snag || h > 2.4)
          self.forestPart(
            "fine branching limbs",
            treeHasCrown(b) ? "limbs" : "deadLimbs",
            variant,
            b.x,
            base,
            b.z,
            h,
            h * (snag ? 0.8 : 1),
            h,
            "#62513f",
            root,
          );
        // A torn crown keeps its height but loses most of its spread and greens.
        if (crown > 0) {
          const [shape, tint] = crownLook(self.map, b, crown === 1);
          self.forestPart("leafy crown", shape, variant, b.x, base, b.z, h, h, h, tint, root);
        }
        self.objectVisuals.set(object.id, root);
        self.batchGroup = previousBatch;
        return true;
      }
      // A log taller than it is long is a post, standing.
      if (b.kind === "log" && h > 1.5 * Math.max(b.w, b.d))
        primitive("log post", "cylinder", b.x, base + h / 2, b.z, b.w, h, b.d, object.stage ? "#4c3c2c" : "#66503a");
      else if (b.kind === "log") self.buildLogs(b, base, h, seed, primitive);
      else primitive(b.kind, "cylinder", b.x, base + h / 2, b.z, b.w, h, b.d, object.stage ? "#4c3c2c" : "#66503a");
    }
    if (b.kind === "brush" && gallipoliDressed(self.map)) {
      const look = forestVariant(object.id);
      self.forestPart(
        "holly oak scrub",
        "scrub",
        look,
        b.x,
        base,
        b.z,
        b.w * 1.2,
        h * 1.25,
        b.d * 1.2,
        object.stage || look % 4 === 3 ? hollyOakTints.dry : look % 8 < 4 ? hollyOakTints.dark : hollyOakTints.mid,
        root,
      );
    } else if (b.kind === "brush") {
      if (b.h < 0.6) {
        // Bracken under the trees, rough grass in the open.
        const fern = !!self.map.woodland,
          green = forestVariant(object.id) % 3,
          low = self.forestPart(
            fern ? "low bracken" : "low grass",
            fern ? "fern" : "grass",
            forestVariant(object.id),
            b.x,
            base,
            b.z,
            b.w * (fern ? 1.2 : 1),
            h * (fern ? 1.7 : 1.1),
            b.d * (fern ? 1.2 : 1),
            fern ? ["#5d7038", "#66763d", "#7b7843"][green] : ["#727448", "#5d683e", "#7a7549"][green],
            root,
          );
        // Leaves this thin cast nothing a shadow map can show (visual plan S3).
        if (low.render) low.render.castShadows = false;
      } else
        self.forestPart(
          "low foliage",
          "bush",
          forestVariant(object.id),
          b.x,
          base,
          b.z,
          b.w * 1.15,
          h * 1.1,
          b.d * 1.15,
          object.stage ? "#777046" : forestVariant(object.id) % 2 ? "#66703f" : "#55653a",
          root,
        );
    } else if (b.kind === "stump")
      primitive("splintered stump cap", "cylinder", b.x, base + h + 0.015, b.z, b.w * 0.94, 0.04, b.d * 0.94, "#b59d6b");
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  const detail = b.farmProp ? farmPropParts(b, h) : [];
  if (detail.length) {
    const solid = self.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, "#756044", !object.lining, root);
    solid.render!.enabled = false;
    for (const part of detail) {
      const piece = self.cube(part.name, b.x + part.at[0], base + part.at[1], b.z + part.at[2], ...part.size, part.tint, false, root);
      piece.render!.type = part.shape;
      if (part.rotation) piece.setLocalEulerAngles(...part.rotation);
      if (part.wood) piece.render!.material = self.surfaceMaterial("wood", part.tint);
      if (part.stone) piece.render!.material = self.surfaceMaterial("stone", part.tint);
    }
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  if (["masonry", "concrete", "rubble", "gun"].includes(b.kind)) {
    const solid = self.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, "#8b8c80", true, root);
    solid.render!.enabled = false;
    if (b.kind === "gun") {
      // A gun knocked out in an earlier fight: the same field gun the
      // crews man (src/field-guns.ts), lying over in its pit, laid on the
      // far side's line and left there.
      const side = b.x > 0 ? "red" : "blue";
      const wreck = self.buildFieldGun("abandoned field gun", fieldGunFor(factionFor(self.map, side)));
      root.addChild(wreck.root);
      wreck.root.setPosition(b.x + 0.4, base - 0.12, b.z);
      wreck.root.setEulerAngles(-6, side === "red" ? 90 : -90, 14);
      wreck.barrel.setLocalEulerAngles(-5, 0, 0);
      wreck.yaw.setLocalEulerAngles(0, -11, 0);
    } else {
      const outcrop = !self.map.noMansLand,
        key = `${b.kind}-${object.id}-${object.stage}-${b.w}-${h}-${b.d}`;
      const sheets =
        b.kind === "rubble"
          ? [
              self.map.slides
                ? rideKit().outcropMesh(b.w, h, b.d, b.id ?? "")
                : // What a cliff leaves is the cliff's own sandstone, with no mason's joints in it.
                  self.map.moment?.fall.kind === "slide"
                  ? rockMesh(b, h, "#b39c76", false, "plaster")
                  : rockMesh(b, h, outcrop ? "#a9a597" : "#a2967f", !outcrop),
            ]
          : wallMeshes(b, h, wallLook(self.map, b, object.stage));
      for (const sheet of sheets)
        solidMesh(self, key + "-" + sheet.surface, sheet, architectureMaterial(self, sheet.surface), b, base, root);
    }
    // Pillbox scars (polish E4) as one vertex-coloured mesh per piece.
    const marks = b.kind === "concrete" && b.landmark && ypresDressed(self.map) ? pillboxScars(b, h, object.stage) : [];
    if (marks.length) {
      const scars = backdropBoxMesh(
        marks.map((part) => ({
          x: b.x + part.at[0],
          y: base + part.at[1] - part.size[1] / 2,
          z: b.z + part.at[2],
          w: part.size[0],
          h: part.size[1],
          d: part.size[2],
          yaw: ((part.rotation?.[1] ?? 0) * Math.PI) / 180,
          lean: ((part.rotation?.[2] ?? 0) * Math.PI) / 180,
          color: part.tint,
        })),
      );
      const mesh = new pc.Mesh(self.app.graphicsDevice);
      mesh.setPositions(scars.positions);
      mesh.setNormals(scars.normals);
      mesh.setColors(scars.colors);
      mesh.setIndices(scars.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const entity = self.joint("pillbox scars", root);
      entity.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mesh, self.paintedMaterial(), entity)],
        castShadows: false,
        batchGroupId: self.batchGroup,
      });
    }
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  if (isAidPost(b)) {
    // An aid post (src/hold-works.ts): dressing crates under a white sheet with
    // a red cross on every side, and its flag up where the wounded can see it.
    const top = base + h;
    self.cube("aid crates", b.x, base + h / 2, b.z, b.w, h, b.d, object.stage === 1 ? "#5b4a34" : "#7d6a4a", true, root);
    self.cube("aid sheet", b.x, top + 0.01, b.z, b.w + 0.04, 0.03, b.d + 0.04, "#e6e0d0", false, root);
    self.cube("aid cross", b.x, top + 0.03, b.z, 0.62, 0.02, 0.2, "#b3261e", false, root);
    self.cube("aid cross", b.x, top + 0.031, b.z, 0.2, 0.02, 0.62, "#b3261e", false, root);
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const face = (out: number, along: number, up: number, tint: string) =>
        self.cube(
          tint === "#b3261e" ? "aid cross" : "aid sheet",
          b.x + dx * (b.w / 2 + out),
          base + h * 0.55,
          b.z + dz * (b.d / 2 + out),
          dx ? 0.02 : along,
          up,
          dz ? 0.02 : along,
          tint,
          false,
          root,
        );
      face(0.01, 0.6, 0.6, "#e6e0d0");
      face(0.02, 0.44, 0.14, "#b3261e");
      face(0.021, 0.14, 0.44, "#b3261e");
    }
    const px = b.x + b.w / 2 - 0.08,
      pz = b.z + b.d / 2 - 0.08;
    self.cube("aid flag pole", px, top + 0.85, pz, 0.05, 1.7, 0.05, "#5d4a33", false, root);
    self.cube("aid flag", px - 0.38, top + 1.42, pz, 0.72, 0.5, 0.02, "#e6e0d0", false, root);
    self.cube("aid cross", px - 0.38, top + 1.42, pz, 0.36, 0.11, 0.03, "#b3261e", false, root);
    self.cube("aid cross", px - 0.38, top + 1.42, pz, 0.11, 0.36, 0.031, "#b3261e", false, root);
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  if (isPlate(b)) {
    // A sniper's loophole plate (src/loophole-plate.ts): blackened steel,
    // rust-scarred once knocked about.
    self.cube("loophole plate", b.x, base + h / 2, b.z, b.w, h, b.d, object.stage === 1 ? "#5a4c3f" : "#4f5550", true, root);
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  if (b.kind === "sandbag" && !object.lining) {
    const solid = self.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, "#9a8c6a", true, root);
    solid.render!.enabled = false;
    const bags = sandbagMesh(b, h, object.stage === 1);
    solidMesh(self, `sandbag-${object.id}-${object.stage}-${b.w}-${h}-${b.d}`, bags, sandbagMaterial(self), b, base, root);
    self.objectVisuals.set(object.id, root);
    self.batchGroup = previousBatch;
    return true;
  }
  const tint = b.kind === "wood" ? (object.stage === 1 ? "#493624" : "#756044") : object.stage === 1 ? "#756951" : "#9a8c6a";
  const panel = self.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, tint, !object.lining, root);
  // Intact trench revetments on refreshed maps show their faction finish.
  const style =
    object.lining && self.map.backdrop && object.stage === 0
      ? revetmentStyle(Number(object.id.split("-")[1]), b.x, factionFor(self.map, "blue"), germanConcrete(self.map))
      : "timber";
  if (style !== "timber") panel.render!.material = self.revetmentMaterial(style);
  if (style === "concrete") {
    // A poured slab needs no posts; a thin coping cap marks its top.
    self.cube("concrete coping", b.x, base + h - 0.03, b.z, b.w + 0.08, 0.08, b.d, "#7f7c74", false, root);
  } else if (b.kind === "wood" && style !== "sandbag") {
    const wear = [...object.id].reduce((n, c) => n + c.charCodeAt(0), 0);
    for (const dz of [-b.d / 2 + 0.08, b.d / 2 - 0.08]) {
      const postHeight = object.lining ? h * (0.9 + (wear % 7) * 0.01) : h + 0.06;
      self.cube("wood post", b.x, base + postHeight / 2, b.z + dz, b.w + 0.05, postHeight, 0.12, "#493d2f", false, root);
      if (object.lining)
        self.cube(
          "split post tip",
          b.x,
          base + postHeight - 0.025,
          b.z + dz,
          b.w * 0.4,
          0.12,
          0.06,
          "#8a7553",
          false,
          root,
          wear % 2 ? 12 : -12,
        );
    }
  } else {
    for (let x = b.x - b.w / 2 + 0.4; x < b.x + b.w / 2; x += 0.8)
      self.cube("sandbag seam", x, base + h * 0.55, b.z, 0.025, 0.025, b.d + 0.01, "#655c46", false, root);
  }
  self.objectVisuals.set(object.id, root);
  self.batchGroup = previousBatch;
  return true;
}

// Polish D3 PR 1: a damaged trench lining splinters and leans over the
// floor; one blown out with its backing lies wrecked at the foot
// (src/revetment-damage.ts). Lining never collides, so neither does this.
export function buildBrokenBoard(self: Renderer, board: { x: number; z: number }) {
  const previousBatch = self.batchGroup;
  self.batchGroup = self.worldBatch(self.boardBatch, board.x, board.z);
  const root = self.joint("broken duckboard", self.mapRoot);
  for (const piece of brokenDuckboard(board, (x, z) => groundHeight(x, z, self.map))) {
    const e = self.cube(piece.name, piece.x, piece.y, piece.z, piece.w, piece.h, piece.d, piece.tint, false, root);
    e.setLocalEulerAngles(piece.rx, piece.ry, piece.rz);
    e.render!.castShadows = false;
  }
  self.batchGroup = previousBatch;
  return root;
}

export function buildBrokenLining(self: Renderer, object: Destructible) {
  const b = object.original,
    previousBatch = self.batchGroup;
  self.batchGroup = self.worldBatch(self.coverBatch, b.x, b.z);
  const root = self.joint(object.id, self.mapRoot);
  const floorSide = baseGroundHeight(b.x - 0.3, b.z, self.map) < baseGroundHeight(b.x + 0.3, b.z, self.map) ? -1 : 1;
  const style = self.map.backdrop
    ? revetmentStyle(Number(object.id.split("-")[1]), b.x, factionFor(self.map, "blue"), germanConcrete(self.map))
    : "timber";
  const footX = b.x + floorSide * (b.w / 2 + 0.3);
  const panel = {
    x: b.x,
    z: b.z,
    w: b.w,
    d: b.d,
    h: b.h,
    base: b.baseY ?? 0,
    floorSide,
    style,
    seed: panelSeed(object.id),
    floor: groundHeight(footX, b.z, self.map),
  } as const;
  for (const piece of object.stage === 1 ? damagedRevetment(panel) : wreckedRevetment(panel)) {
    const e = self.cube(piece.name, piece.x, piece.y, piece.z, piece.w, piece.h, piece.d, piece.tint, false, root);
    e.setLocalEulerAngles(piece.rx, piece.ry, piece.rz);
    if (piece.name.endsWith("revetment") && style !== "timber") e.render!.material = self.revetmentMaterial(style);
    // Floor litter is too thin to cast a shadow worth its draw.
    if (piece.h < 0.13 || (piece.w < 0.13 && piece.h < 0.2)) e.render!.castShadows = false;
  }
  self.objectVisuals.set(object.id, root);
  self.batchGroup = previousBatch;
  return true;
}

export function updateWorld(self: Renderer, change: DestructionChange) {
  self.worldChanged = true;
  if (change.geometry !== false) invalidateCoverLookup(self.map);
  const start = battlePerformance.begin();
  try {
    self.applyWorldChange(change);
  } finally {
    battlePerformance.end("worldRebuild", start);
  }
}

export function applyWorldChange(self: Renderer, change: DestructionChange) {
  for (const fall of [...self.fallingTrees]) if (change.objects.some((o) => fall.pieces.includes(o.id))) self.finishTreeFall(fall);
  for (const changed of change.objects) {
    const object = self.map.destruction!.objects[changed.id];
    if (object.original.kind === "tree" && changed.stage === 2) self.startTreeFall(object);
  }
  invalidateTerrainNormals(self.map, change);
  self.terrainGeometryCache?.invalidate(change);
  self.groundWorker?.change(change);
  // Wire that was not cut still follows the ground a crater moved under it.
  if (change.wire?.length || change.laid?.length || change.patches.length) self.buildWireBelts(change.at);
  // Overlapping blasts share one rebuild per patch; see flushTerrainWork.
  for (const key of change.patches) {
    self.terrainWork.add(key);
    self.groundWorker?.forget(key);
  }
  self.groundScatter?.invalidate(change.patches);
  // Pieces a structural collapse let go fall in view; anything else that
  // changes a moving piece (a shell, more damage) stops it moving.
  const view = self.kitCollapseView;
  if (change.kind === "collapse" && self.map.buildings?.some((b) => b.kit))
    self.kitCollapse.letGo(
      change.objects.filter((o) => o.stage === 2).map((o) => o.id),
      self.map.destruction!.tick ?? 0,
    );
  else if (view)
    for (const o of change.objects)
      if (view.holds(o.id)) {
        // Rebuilt in place below; still failing, it is lifted again next frame.
        view.release(o.id);
        self.objectStates.delete(o.id);
      }
  if (change.kind === "landmark") landPieces(self, change);
  for (const changed of change.objects) {
    const object = self.map.destruction!.objects[changed.id];
    self.shedCrown(object);
    // The whole building is lit again once the shelling pauses. Doing these
    // pieces now as well made one shell bake twenty or thirty in its own frame.
    if (onlyLightChanged(self, object)) relightSoon(self, object.original.architecture!.building);
    else if (self.buildDestructible(object)) self.queueWorldBatch(self.worldBatch(self.coverBatch, object.original.x, object.original.z));
  }
  self.noteBreaches(change);
  for (const fall of self.fallingTrees) {
    if (fall.hidden) continue;
    const hide = (id: string) => {
      const renders = (self.objectVisuals.get(id)?.findComponents("render") ?? []) as pc.RenderComponent[];
      return renders
        .filter((r) => r.enabled)
        .map((render) => {
          const batch = render.batchGroupId;
          render.batchGroupId = -1;
          render.enabled = false;
          return { render, batch };
        });
    };
    fall.hidden = {
      log: hide(`log-${fall.source.id}`),
      stump: hide(`stump-${fall.source.id}`),
    };
  }
  if (change.crater) self.markCrater(change);
  if (change.patches.length) {
    // Only boards on ground that changed: asking after every board on the map
    // took 6 ms a crater.
    const patches = new Set(change.patches),
      moved = (x: number, z: number) => patches.has(`${Math.floor(x / terrainPatchSize)},${Math.floor(z / terrainPatchSize)}`);
    for (const board of self.boardVisuals) {
      if (!boardOffsets.some(([dx, dz]) => moved(board.x + dx, board.z + dz))) continue;
      const enabled = intactBoard(board, self.map);
      if (
        board.root.enabled !== enabled ||
        (!enabled && change.crater && Math.hypot(board.x - change.at.x, board.z - change.at.z) < change.crater.radius + 1.5)
      ) {
        board.root.enabled = enabled;
        // A blown board lies broken on the ground that's left (D3 PR 1).
        board.broken?.destroy();
        board.broken = enabled ? undefined : self.buildBrokenBoard(board);
        self.queueWorldBatch(self.worldBatch(self.boardBatch, board.x, board.z));
      }
    }
  }
  if (change.crater && self.tracks) {
    const before = self.tracks.segments.length;
    self.tracks.segments = self.tracks.segments.filter(
      (t) => Math.hypot(t.x - change.at.x, t.z - change.at.z) >= 1.3 + change.crater!.radius,
    );
    if (self.tracks.segments.length !== before) self.drawDuckboardTracks();
  }
  if (change.crater)
    for (const decor of self.groundDecor)
      if (decor.root.enabled && Math.hypot(decor.x - change.at.x, decor.z - change.at.z) < decor.radius + change.crater.radius) {
        decor.root.enabled = false;
        if (decor.batched) self.queueWorldBatch(self.worldBatch(self.boardBatch, decor.x, decor.z));
      }
}

// A new crater's spray reaches past the ground it cut: repaint those
// patches from their kept geometry (no collider work), and start its scorch.
export function markCrater(self: Renderer, change: DestructionChange) {
  const crater = change.crater!;
  const cut = new Set(change.patches);
  // (Tests build a bare renderer without field initialisers.)
  self.craterMarks ??= new CraterMarkIndex();
  self.freshCraters ??= [];
  const worker = self.groundWorker;
  for (const key of self.craterMarks.add(crater)) {
    // Asked for before this crater, it would come back without its marks.
    worker?.forget(key);
    const patch = self.terrainPatches.get(key);
    if (cut.has(key) || self.terrainWork.has(key) || !patch) continue;
    if (worker?.live) {
      worker.repaint.add(key);
      continue;
    }
    if (!patch.data) {
      // Its mesh is still to come, or a worker since lost made it.
      if (worker && !self.visualWork.has(`terrain:${key}`)) self.terrainWork.add(key);
      continue;
    }
    self.visualWork.set(`terrain:${key}`, {
      kind: "terrain",
      run: () => {
        const data = self.terrainPatches.get(key)?.data;
        if (data) self.uploadTerrainPatch(key, data);
      },
    });
  }
  self.freshCraters.push({ crater, bornAt: self.simSeconds });
  if (self.raining) self.rainView?.addCrater(crater, self.simSeconds);
}

// The shader's fresh-scorch slots: the nearest craters under a minute old.
export function drawFreshCraters(self: Renderer) {
  const now = self.simSeconds;
  self.freshCraters = self.freshCraters.filter((f) => now - f.bornAt < craterMarkRules.freshSeconds && now >= f.bornAt);
  if (!self.map.terrain || (!self.freshCraters.length && !self.freshCratersShown)) return;
  const eye = self.camera.getPosition();
  freshScorch(self.freshCraters, now, eye, self.freshCraterUniform);
  self.surfaceMaterial("mud", "#ffffff").setParameter("freshCraters[0]", self.freshCraterUniform);
  self.freshCratersShown = self.freshCraters.length > 0;
}

export function buildDuckboardTracks(self: Renderer) {
  self.tracks?.mesh.destroy();
  self.tracks = undefined;
  const segments = duckboardTracks(self.map);
  if (!segments.length) return;
  const entity = self.joint("duckboard tracks", self.mapRoot),
    mesh = new pc.Mesh(self.app.graphicsDevice);
  self.tracks = { entity, mesh, segments };
  self.drawDuckboardTracks();
  const instance = new pc.MeshInstance(mesh, self.paintedMaterial(), entity);
  instance.castShadow = false;
  entity.addComponent("render", { meshInstances: [instance], castShadows: false });
}

export function drawDuckboardTracks(self: Renderer) {
  const t = self.tracks!,
    m = backdropBoxMesh(t.segments.flatMap(worldTrackBoxes));
  t.mesh.setPositions(m.positions);
  t.mesh.setNormals(m.normals);
  t.mesh.setColors(m.colors);
  t.mesh.setIndices(m.indices);
  t.mesh.update(pc.PRIMITIVE_TRIANGLES);
}

export function queueWorldBatch(self: Renderer, id: number) {
  (self.dirtyWorldBatches ??= new Set()).add(id);
}

export function flushWorldBatches(self: Renderer) {
  if (!self.dirtyWorldBatches?.size) return;
  const start = battlePerformance.begin();
  self.app.batcher!.generate([...self.dirtyWorldBatches]);
  battlePerformance.count("sceneryBatches", self.dirtyWorldBatches.size);
  battlePerformance.end("sceneryBatch", start);
  self.dirtyWorldBatches.clear();
  // Meshes of a room light baked again: nothing draws them any more.
  for (const key of self.retiredMeshes?.splice(0) ?? []) {
    self.kitMeshes?.get(key)?.destroy();
    self.kitMeshes?.delete(key);
  }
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

function relightSoon(self: Renderer, building: string) {
  self.relightDue.set(building, (self.activeGame?.tick ?? 0) + relightRules.settleTicks);
}

export function relightRooms(self: Renderer, tick: number) {
  if (self.relightDue.size)
    for (const [id, due] of self.relightDue) {
      if (tick < due) continue;
      self.relightDue.delete(id);
      for (const o of Object.values(self.map.destruction?.objects ?? {}))
        if (
          o.stage < 2 &&
          o.original.architecture?.building === id &&
          !o.original.architecture.roofPitch &&
          !self.relightQueue.includes(o.id)
        )
          self.relightQueue.push(o.id);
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
    if (self.buildDestructible(object)) {
      self.roomRelights++;
      self.queueWorldBatch(self.worldBatch(self.coverBatch, object.original.x, object.original.z));
    }
  }
  battlePerformance.end("roomRelight", start);
}

export function debrisView(self: Renderer) {
  if (!self.debrisView && self.app.graphicsDevice) self.debrisView = new DebrisView(self.app, self.app.root, maxDebris);
  return self.debrisView;
}
