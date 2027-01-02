// Building a battlefield's world: terrain, trenches, backdrop, forests, wire,
// streams, coast, canal, laid-out yards (yard-kits.ts), and the
// staged build and reset the Renderer runs over several frames.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { buildFlood } from "../flood-render";
import { nightField } from "../night";
import { moonlitWater } from "./night-look";
import { trenchClub } from "../close-quarters";
import type { RenderScene } from "./scene";
import { factionGrenade } from "../grenade-look";
import { closeHands, handIsLate, viewHandMesh, viewHandMeshes } from "./view-arms";
import { publicAsset } from "../public-assets";
import { coastalFoam, coastalWaterNormals, coastalRules } from "../coastal-scenery";
import { boundaryWireGeometry } from "../boundary-wire";
import { brazierSites } from "../atmosphere";
import { dressingShare, fieldDressing, kits } from "../field-dressing";
import { farWoods } from "./far-woods";
import { bakedTextures, foliageMaterial, modelAtlas } from "./materials";
import { nearCascades } from "../detail-budget";
import { craterPonds, isGroundWire, noMansLandDebris } from "../no-mans-land";
import { prepareClouds } from "./sky-light";
import { emptyWardrobe } from "./change-clothes";
import { soldierWork } from "./soldier-build";
import { hasWire, layWire, WireBelts, type LaidSegment } from "./wire-belts";
import { clearOfMebus, germanLineParts } from "../german-line";
import { PropFollow } from "../prop-follow";
import { asOneProp, groupProps, propFooting } from "../prop-settle";
import { dugoutBoxes, dugouts, paradosBags, scalingLadders, signboards, trenchProps, type RevetmentStyle } from "../trench-dressing";
import { packMesh } from "../engine/render/packed-corners";
import { backdropBoxMesh, backdropGround, backdropLife } from "../backdrop";
import { verdunDeadZoneTrees } from "../verdun-backdrop";
import { villageGardenProps } from "../village-outdoors";
import { canalWaterGeometry } from "../canal-geometry";
import { JoinedMeshes } from "../engine/render/joined-meshes";
import { meshCellRules, meshCells } from "../engine/render/mesh-cells";
import { SceneryBatches } from "../engine/render/scenery-batches";
import { settledRules } from "../settled-casualties";
import { CloakView } from "./cloaks";
import { rearRules } from "../rear-figures";
import { flagColor } from "../flag";
import { viewerOf } from "../team-colors";
import { finish, type Work } from "../engine/sliced-work";
import type { SurfaceBaker } from "../surface-bake";
import { placeShapedGround } from "./shaped-ground";
import { groundPuddles, groundRubble } from "../ground-surface";
import { gallipoliDressingParts } from "../gallipoli-dressing";
import { buildRollingStock } from "./rolling-stock";
import { cavalryKit, fleetKit, flightKit, gunshipKit, fortKit, hordeKit, rideKit, raidKit } from "./map-models";
import { dropGunnerPlane, paintOf } from "./gunner-plane";
import { yardKit } from "./yard-kits";
import { architectureMaterial } from "./destruction";
import { buildSetPieces } from "./set-pieces";
import { strawDummyParts, strawDummyRules, strawDummySwing } from "../straw-dummy";
import { SoldierStandIns } from "../soldier-standins";
import { duckboards, intactBoard } from "../duckboards";
import { dominationRules } from "../domination";
import * as pc from "playcanvas";
import { layPropDetail } from "./materials";
import { revetmentSize } from "../revetment-surfaces";
import { sandbagSize } from "../sandbag-cloth";
import { TerrainPhysics } from "../physics";
import { terrainPatchKeys } from "../terrain-geometry";
import { scarRubble } from "../terrain-relief";
import { battlefieldProps, trenchRoots } from "../battlefield-dressing";
import { forestFloorProps } from "../forest-floor";
import { forestVariant } from "../forest-geometry";
import { flagDroop } from "../wind";
import { onUnlessOff } from "../visual-switches";
import { hillHeight, playArea, trenchGround, groundHeight, terrainPatchSize, type MapDefinition, type Box, swingClosed } from "../map";
import type { Soldier } from "../sim-types";
import { mapTraits } from "../map-traits";
import type { Renderer } from "../rendering";
import { prepareFall } from "./casualties";
import { awaitPiece } from "./relight";
import { awaitPropModels } from "./blender-props";
import { askForBeyond, awaitBeyond, beyondModel, farModel, kiteBalloon, solidScenery } from "./beyond-models";
import { awaitHeldModels } from "./held-models";
import { askForVehicles, fetchAeroplanes, fetchVehicle } from "./vehicle-models";
import { logsIn } from "../log-pile";
import { drawDuckboard } from "./trench-panels";
import { SnowView } from "../snow-view";
import { snowOn, snowOnBoughs, snowTint, snowy } from "../snow";
import { dress } from "../personal-kit";
import { swingOpenAngle, color, actorKit, standInKit, type SoldierRig } from "./shared";
import { vertexTangents } from "../engine/render/mesh-math";
import { signFace } from "./signboard-face";
import { leaveOutUnder } from "../engine/render/too-small";

export function* buildMapSteps(self: Renderer): Work {
  const map = self.map,
    yard = yardKit(map);
  const trenches = !mapTraits(map).testRange;
  self.mapRoot = self.joint("battlefield", self.app.root);
  self.worldParent = self.mapRoot;
  self.batchGroup = self.mapBatch;
  self.craterMarks.clear();
  self.freshCraters = [];
  askForVehicles(map);
  askForBeyond(map);
  for (const crater of map.destruction?.craters ?? []) self.craterMarks.add(crater);
  // Workers shape the ground meanwhile, when there are any; it is put in place below.
  const baker = self.surfaceBaker?.live ? self.surfaceBaker : undefined;
  baker?.shape(terrainPatchKeys(map), (key) => self.craterMarks.near(key));
  if (map.terrain) yield* self.prepareSurface("mud");
  if (!baker) yield* layGround(self);
  if (map.terrain) yield* self.buildTrenchTerrain();
  // Buildings, cover and trees follow: take in the surfaces the worker baked
  // meanwhile (the build waits here, page idle, for any still baking).
  yield* self.collectBakedSurfaces();
  yield* awaitPropModels(map);
  yield* awaitBeyond(map);
  if (map.fort) {
    self.buildFort();
    yield "fort";
    yield* fortKit().buildFortTop(self);
    fortKit().buildFortBreach(self);
    yield "fort turret";
  }
  if (map.zeppelin) {
    if (map.mission) yield fetchAeroplanes(map);
    yield* self.buildZeppelin();
    yield "zeppelin";
  }
  for (const b of map.boxes) {
    // Wagons that move are drawn, with their colliders, by src/render/rolling-stock.ts.
    if (map.destruction?.objects[b.id!] || ((yard?.rolls || map.zeppelin) && map.rollingStock?.some((t) => t.boxes.includes(b.id!))))
      continue;
    yield "boxes";
    const c =
      b.kind === "building"
        ? "#707a79"
        : b.kind === "container"
          ? "#657b7b"
          : b.kind === "bunker"
            ? "#5c5040"
            : trenches
              ? "#9a8c6a"
              : "#aaa58d";
    const base = b.baseY ?? 0;
    const obstacle = self.cube(b.kind, b.x, base + b.h / 2, b.z, b.w, b.h, b.d, c, true);
    if (map.fort) {
      if (/^fort-(roof|vault|top|dome|block)-?/.test(b.id ?? "") || /^fort-stair-\w+-stores-/.test(b.id ?? ""))
        obstacle.render!.enabled = false;
      else self.fortStone(obstacle, b.w, b.h, b.d, b.walkable ? "#939081" : "#858073");
    } else if (map.zeppelin) self.zeppelinSurface(obstacle, b);
    // The colliders of a derelict tank, a siege gun, a fort's gate and a timber slide: each is drawn in its place.
    if (/^(derelict|siege-gun|souville-gate|sawmill-slide|raid-(bunk|table|generator))-?/.test(b.id ?? ""))
      obstacle.render!.enabled = false;
    // A laid-out yard's mesh draws its own wagons, stores and walls (src/render/yard-kits.ts).
    const yardDrawn = !!yard?.drawsBox?.(b);
    if (yardDrawn) obstacle.render!.enabled = false;
    const modelled = self.map.boxes.some((q) => q.model) && b.kind === "building";
    if (modelled) {
      // The box stays as the collider; the loaded model replaces its look.
      obstacle.render!.enabled = false;
      if (b.model) self.placeLandmark(b, obstacle);
    }
    if (b.kind === "wire" && isGroundWire(b, map))
      // Drawn with the wire belts, on the ground as it is after a shelling.
      obstacle.render!.enabled = false;
    else if (b.kind === "wire" && base > 0.5) {
      // A crawl canopy: stakes from the ground on both sides, strands
      // criss-crossing overhead at the collider's height.
      obstacle.render!.enabled = false;
      const ground = groundHeight(b.x, b.z, map);
      for (let z = -b.d / 2; z <= b.d / 2 + 0.01; z += 2)
        for (const side of [-1, 1])
          self.cube("wire stake", b.x + (side * b.w) / 2, (ground + base + b.h) / 2, b.z + z, 0.1, base + b.h - ground, 0.1, "#3e3930");
      for (let x = -b.w / 2; x <= b.w / 2 + 0.01; x += b.w / 6)
        self.cube("wire strand", b.x + x, base + 0.06, b.z, 0.05, 0.05, b.d, "#6a5a45");
      for (let z = -b.d / 2; z <= b.d / 2 + 0.01; z += 0.5) self.cube("wire strand", b.x, base + 0.12, b.z + z, b.w, 0.05, 0.05, "#6a5a45");
      // Loose coils sag between the stakes, so the wire reads from a distance.
      for (let z = -b.d / 2 + 0.25; z < b.d / 2; z += 0.5)
        self
          .cube("barbed wire", b.x, base - 0.02, b.z + z, b.w * 1.05, 0.05, 0.05, "#5b4d3b")
          .setEulerAngles(0, (z * 70) % 2 > 1 ? 32 : -32, 0);
    } else if (b.kind === "wire") {
      obstacle.render!.enabled = false;
      for (let x = -b.w / 2; x <= b.w / 2; x += 2) self.cube("wire stake", b.x + x, base + 0.45, b.z, 0.12, 0.9, 0.12, "#3e3930");
      for (const y of [0.3, 0.65]) self.cube("wire strand", b.x, base + y, b.z, b.w, 0.04, 0.04, "#474138");
      for (let x = -b.w / 2 + 1; x < b.w / 2; x += 2) {
        const barb = self.cube("barbed wire", b.x + x, base + 0.45, b.z, 1.6, 0.04, 0.04, "#474138");
        barb.setEulerAngles(0, 0, x % 4 ? 24 : -24);
      }
    }
    if (b.kind === "sandbag")
      for (let x = -b.w / 2 + 1; x < b.w / 2; x += 1.2)
        self.cube("bag seam", b.x + x, base + b.h / 2, b.z - 0.01, 0.05, b.h + 0.02, b.d + 0.03, "#807252");
    if (b.kind === "building" && !modelled && !yardDrawn) {
      self.cube("roof", b.x, base + b.h + 0.15, b.z, b.w + 0.3, 0.3, b.d + 0.3, "#454f50");
      for (let y = 2; y < b.h; y += 3) self.cube("band", b.x, base + y, b.z, b.w + 0.05, 0.12, b.d + 0.05, "#b4b2a0");
    }
    if (b.kind === "container" && !yardDrawn && obstacle.render!.enabled)
      for (let i = -b.d / 2 + 0.4; i < b.d / 2; i += 0.7) self.cube("rib", b.x, base + b.h / 2, b.z + i, b.w + 0.08, b.h, 0.07, "#465f61");
  }
  for (const object of Object.values(map.destruction!.objects)) {
    if (yard?.drawsBox?.(object.original)) continue;
    if (baker) yield* awaitPiece(self, baker, object);
    self.buildDestructible(object);
    yield "destructibles";
  }
  if (map.coast) {
    self.buildCoast();
    yield "coast";
  }
  if (map.canal) {
    self.buildCanal();
    yield "canal";
  }
  if (map.streams) {
    if (map.streams) rideKit().buildStreams(self);
    yield "streams";
  }
  if (map.flood) {
    buildFlood(self);
    yield "flood";
  }
  if (map.boundary) {
    yield "boundary";
    yield* self.buildBoundaryWire();
    yield "boundary";
  }
  if (snowy(map)) {
    self.snowView = new SnowView(self.app, self.mapRoot, map, self.quality, self.wind, {
      painted: self.paintedMaterial(),
      leaves: foliageMaterial(self),
      glow: (hex) => self.glowMaterial(hex),
    });
    yield "snow";
  }
  if (map.backdrop) {
    yield* self.buildBackdrop();
    yield "backdrop";
    if (map.woodland) {
      self.buildDeadZoneForest();
      yield "forest";
    }
    if (map.terrain?.trenchLines?.length) {
      yield* self.buildTrenchDressing();
      yield "trench dressing";
    }
    if (trenchGround(map) || map.noMansLand) {
      yield* self.buildNoMansLand();
      yield "no man's land";
    }
    buildSetPieces(self);
    yield "set pieces";
    for (const d of map.derelicts ?? []) {
      // A wreck never moves: its hundred-odd parts join the static map batch.
      const wreck = self.tanks().placeDerelict(d, self.mapRoot);
      for (const render of wreck.findComponents("render") as pc.RenderComponent[]) render.batchGroupId = self.mapBatch;
      yield "no man's land";
    }
  }
  self.campSmoke = undefined;
  if (yard) {
    const work = yard.build(self, (surface) => architectureMaterial(self, surface));
    if (work) yield* work;
    yield "yard";
  }
  buildRollingStock(self, yard?.rolls?.());
  if (self.map.slides) yield* rideKit().buildTimberSlides(self);
  if (map.power) {
    raidKit().buildRaid(self);
    yield "raid";
  }
  if (mapTraits(map).country) {
    buildFieldDressing(self);
    yield "field dressing";
  }
  if (mapTraits(map).flight && self.app.graphicsDevice) {
    self.flightView = new (flightKit().FlightView)(self.app, self.mapRoot, self.quality, {
      top: color(self.look.sky.cloud),
      shade: color(self.look.sky.zenith).lerp(color(self.look.sky.zenith), color(self.look.sky.horizon), 0.55),
    });
    yield fetchAeroplanes(map);
    yield* self.flightView.build();
  }
  if (map.mission?.gunship && self.app.graphicsDevice) {
    self.eyePlane = new (gunshipKit().EyePlaneView)(self.app, self.mapRoot, paintOf(self));
    yield fetchVehicle("bristol");
    yield* self.eyePlane.build();
  }
  if (mapTraits(map).cavalry && self.app.graphicsDevice) {
    self.chargeView = new (cavalryKit().ChargeView)(
      self.app,
      self.mapRoot,
      map,
      self.paintedMaterial(),
      // The armbands of src/render/soldier-build.ts.
      { blue: "#428fae", red: "#b45e4c", dust: "#c2a271" },
      modelAtlas(self),
      self.quality,
    );
    yield* self.chargeView.build();
  }
  if (self.look.atmosphere) {
    self.buildAtmosphere();
    yield "atmosphere";
  }
  if (map.night || map.hold) {
    self.buildNight();
    yield "night";
  }
  for (const [x, z, w, d] of map.coast || map.backdrop || map.sky || map.fort || yard
    ? []
    : [
        [0, -map.depth / 2, map.width + 1, 1],
        [0, map.depth / 2, map.width + 1, 1],
        [-map.width / 2, 0, 1, map.depth],
        [map.width / 2, 0, 1, map.depth],
      ])
    self.cube("perimeter", x, 2, z, w, 4, d, trenches ? "#716650" : "#666e69", true);
  if (!trenches)
    for (let i = -45; i < 50; i += 10) {
      self.cube("road marking", i, 0.015, -1, 3, 0.02, 0.12, "#b8b29b");
      self.cube("road marking", 1, 0.015, i, 0.12, 0.02, 3, "#b8b29b");
    }
  self.batchGroup = -1;
  if (map.zeppelin) self.shadeUnderSkin();
  yield "map pieces";
  if (baker) yield* layGround(self, baker);
  // One batch group at a time, so no slice merges them all.
  // Ascending, the order a single generate() call would build them in.
  const groups = [self.mapBatch, self.coverBatch, self.boardBatch, ...(self.sceneryBatches?.ids() ?? [])].sort((x, y) => x - y);
  self.bufferPages?.wait();
  for (const group of groups) {
    self.app.batcher!.generate([group]);
    yield "batches";
  }
  for (const _ of self.bufferPages?.gather() ?? []) yield "batches";
  self.worldParent = undefined;
}

// The whole ground, to stand on and to see: shaped here, or by the workers.
function* layGround(self: Renderer, baker?: SurfaceBaker): Work {
  if (baker) yield* baker.shaped((patch) => (typeof patch === "string" ? self.rebuildTerrainPatch(patch) : placeShapedGround(self, patch)));
  else
    for (const key of terrainPatchKeys(self.map)) {
      self.rebuildTerrainPatch(key);
      yield "terrain";
    }
  while (self.terrainBlocks?.flush(1)) yield "terrain";
}

export function* buildTrenchTerrain(self: Renderer): Work {
  const terrain = self.map.terrain!;
  const previousBatch = self.batchGroup;
  self.batchGroup = -1;
  for (const [index, crater] of terrain.craters.entries()) {
    const root = self.joint("old shell scar", self.mapRoot);
    // Its rubble joins the 32 m scenery batch it lies in (below), rather
    // than drawing each clod on its own.
    self.groundDecor.push({ root, ...crater, batched: true });
    self.worldParent = root;
    if (!terrain.relief) {
      const disk = new pc.Entity("shell scar");
      disk.addComponent("render", {
        type: "cylinder",
        material: self.material("#44392b"),
        castShadows: false,
        batchGroupId: -1,
      });
      disk.setLocalScale(crater.radius * 2, 0.025, crater.radius * 2);
      disk.setLocalPosition(crater.x, terrain.bankHeight + hillHeight(crater.x, crater.z, self.map) + 0.015, crater.z);
      root.addChild(disk);
    }
    const scar = terrain.shellScars?.[index] ?? {
      ...crater,
      radiusX: crater.radius,
      radiusZ: crater.radius,
      depth: crater.depth ?? 0.6,
    };
    self.batchGroup = self.boardBatch;
    for (const clod of crater.bare ? [] : scarRubble(scar)) {
      const part = self.cube(
        "crater rubble",
        clod.x,
        groundHeight(clod.x, clod.z, self.map) + clod.h / 2 - 0.025,
        clod.z,
        clod.w,
        clod.h,
        clod.d,
        "#70624c",
      );
      part.render!.type = "sphere";
      part.setLocalEulerAngles(0, clod.yaw, 0);
    }
    self.batchGroup = -1;
    yield "craters";
  }
  self.worldParent = self.mapRoot;
  yield* self.buildGroundDressing();
  yield "ground dressing";
  self.batchGroup = self.boardBatch;
  for (const prop of battlefieldProps(self.map)) {
    yield "trench equipment";
    const root = self.joint("abandoned trench equipment", self.mapRoot, prop.x, prop.y, prop.z);
    root.setLocalEulerAngles(0, prop.yaw, 0);
    self.groundDecor.push({
      root,
      x: prop.x,
      z: prop.z,
      radius: 0.7,
      batched: true,
    });
    if (prop.kind === "helmet") {
      const dome = self.cube("discarded helmet", 0, 0.09, 0, 0.32, 0.16, 0.34, "#555844", false, root);
      dome.render!.type = "sphere";
      self.cube("helmet brim", 0, 0.025, 0, 0.4, 0.025, 0.42, "#484c3e", false, root);
    } else if (prop.kind === "pack") {
      self.cube("discarded pack", 0, 0.09, 0, 0.34, 0.16, 0.4, "#625b46", false, root);
      self.cube("pack strap", 0.07, 0.174, 0, 0.045, 0.012, 0.42, "#433e30", false, root);
    } else {
      for (let i = 0; i < 3; i++) {
        const plank = self.cube("wood", (i - 1) * 0.12, 0.025 + i * 0.018, 0, 0.13, 0.04, 0.7 + i * 0.12, "#665943", false, root);
        plank.setLocalEulerAngles(0, i * 31 - 20, 0);
      }
    }
  }
  yield "trench equipment";
  for (const root of trenchRoots(self.map)) {
    const group = self.joint("exposed bank roots", self.mapRoot);
    self.groundDecor.push({ root: group, x: root.x, z: root.z, radius: 0.6, batched: true });
    for (let i = 1; i < root.points.length; i++) {
      const a = root.points[i - 1],
        b = root.points[i];
      const direction = new pc.Vec3(b.x - a.x, b.y - a.y, b.z - a.z);
      const part = self.cube(
        "exposed root",
        (a.x + b.x) / 2,
        (a.y + b.y) / 2,
        (a.z + b.z) / 2,
        0.018 - i * 0.002,
        direction.length(),
        0.018 - i * 0.002,
        "#4b4031",
        false,
        group,
      );
      part.setLocalRotation(new pc.Quat().setFromDirections(pc.Vec3.UP, direction));
      part.render!.castShadows = false;
    }
  }
  yield "bank roots";
  for (const prop of [...forestFloorProps(self.map), ...villageGardenProps(self.map)]) {
    yield "ground detail";
    const root = self.joint("forest floor detail", self.mapRoot, prop.x, prop.y, prop.z);
    root.setLocalEulerAngles(0, prop.yaw, 0);
    const piece = self.forestPart(prop.shape, prop.shape, forestVariant(`${prop.x}:${prop.z}`), 0, 0, 0, ...prop.scale, prop.tint, root);
    piece.render!.castShadows = false;
    self.groundDecor.push({ root, x: prop.x, z: prop.z, radius: prop.radius, batched: true });
  }
  yield "ground detail";
  for (const b of duckboards(self.map)) {
    // Laid on the trench floor, which on a hillside climbs and falls.
    const floor = (z: number) => hillHeight(b.x, z, self.map),
      root = self.joint("duckboard walkway", self.mapRoot, b.x, floor(b.z), b.z);
    root.setLocalEulerAngles((-Math.atan2(floor(b.z + 0.85) - floor(b.z - 0.85), 1.7) * 180) / Math.PI, 0, 0);
    for (let i = 0; i < 9 && !drawDuckboard(self, root, b); i++) {
      const wear = Math.sin(b.x * 19 + b.z * 31 + i * 13);
      const plank = self.cube(
        "duckboard",
        wear * 0.025,
        0.025,
        (i - 4) * 0.2,
        1.22 + wear * 0.06,
        0.045,
        0.17,
        i % 3 ? "#74644e" : "#625542",
        false,
        root,
      );
      plank.setLocalEulerAngles(0, wear * 1.5, 0);
      // Planks 4.5 cm thick on the trench floor: no shadow worth a draw.
      plank.render!.castShadows = false;
    }
    root.enabled = intactBoard(b, self.map);
    self.boardVisuals.push({ root, ...b });
  }
  // Ypres (polish E4): duckboard tracks over the open mud; a crater
  // landing on a stretch takes it away like other ground decor.
  self.buildDuckboardTracks();
  for (const prop of [...self.boardVisuals, ...self.groundDecor.filter((p) => p.batched)]) {
    const group = self.worldBatch(self.boardBatch, prop.x, prop.z);
    for (const render of prop.root.findComponents("render") as pc.RenderComponent[])
      if (render.batchGroupId === self.boardBatch) render.batchGroupId = group;
  }
  self.batchGroup = previousBatch;
}

export function setMap(self: Renderer, map: MapDefinition) {
  if (self.halfBuilt || self.map.destruction?.revision || self.map.id !== map.id) return finish(rebuildMapSteps(self, map));
  if (map !== self.map) self.terrainGeometryCache = undefined;
  self.map = map;
  // The scenery stands as built; the rain's water has this match's ground to follow.
  self.snowView?.follow(map);
  self.rainView?.follow(map);
}

/** Takes the whole battlefield away, as the last battle left it, and builds it afresh. Nothing may be drawn until it is done. */
export function* rebuildMapSteps(self: Renderer, map: MapDefinition): Work {
  // Given up half way, the next setMap builds it all again.
  self.halfBuilt = true;
  self.map = map;
  self.clearEnvironmentEffects();
  self.visualWork.clear();
  // Every patch is rebuilt below.
  self.terrainWork.clear();
  self.afterwards?.clear();
  self.pieceWork.waiting.clear();
  self.pendingCasualties.clear();
  // Dynamic bodies belong to this terrain world; release them before it.
  for (const c of self.casualties) self.releaseCasualty(c);
  self.casualties = [];
  self.ragdollPhysics?.destroy();
  self.ragdollPhysics = undefined;
  for (const mesh of self.casualtyTemplates.values()) {
    mesh.decRefCount();
    mesh.destroy();
  }
  self.casualtyTemplates.clear();
  self.terrainGeometryCache = undefined;
  self.terrainPhysics.destroy();
  for (const patch of self.terrainPatches.values()) patch.entity.destroy();
  self.terrainPatches.clear();
  self.terrainBlocks?.destroy();
  self.terrainBlocks = undefined;
  self.objectVisuals.clear();
  self.objectStates.clear();
  self.relightDue.clear();
  self.relightQueue = [];
  self.groundDecor = [];
  self.propFollow = undefined;
  self.propMeshes = undefined;
  self.propPieces = [];
  self.propStrands = [];
  for (const mesh of self.waterMeshes) mesh.destroy();
  self.waterMeshes = [];
  self.boardVisuals = [];
  self.rainView?.destroy();
  self.rainView = undefined;
  self.snowView?.destroy();
  self.snowView = undefined;
  self.fortDust?.destroy();
  self.fortDust = undefined;
  self.fortLamps = [];
  self.heatView?.destroy();
  self.heatView = undefined;
  self.zeppelinRaid?.destroy();
  self.zeppelinRaid = undefined;
  self.chargeView?.destroy();
  self.chargeView = undefined;
  dropGunnerPlane(self);
  self.flightView?.destroy();
  self.flightView = undefined;
  self.zeppelinProps = [];
  self.zeppelinInsets = undefined;
  self.groundScatter?.destroy();
  self.groundScatter = undefined;
  self.mapRoot.destroy();
  // It went with the root. Where the map has no wire of its own none is made until an engineer
  // lays some, and his first length was written to the last battle's.
  self.wireBelts = undefined;
  self.dirtyWorldBatches?.clear();
  self.sceneryBatches?.clear();
  self.sceneryBatches = map.terrain || map.fort ? new SceneryBatches(self.app.batcher!) : undefined;
  self.terrainPhysics = new TerrainPhysics();
  yield* self.buildMapSteps();
  if (self.groundWorker) self.startGroundWorker();
  self.halfBuilt = false;
}

export function worldBatch(self: Renderer, base: number, x: number, z: number, cell?: number) {
  return self.sceneryBatches?.group(base, x, z, cell) ?? base;
}

// What goes all round the map is drawn a square at a time, only those in view
// (src/engine/render/mesh-cells.ts); ?meshcells=0 draws it whole.
const cellSize = () => (onUnlessOff("meshcells") ? meshCellRules.size : Infinity);

// Distant land, the continuing front and its silhouettes as static
// meshes, plus a few animated entities that Low quality leaves out.
export function* buildBackdrop(self: Renderer): Work {
  const device = self.app.graphicsDevice,
    root = self.joint("backdrop", self.mapRoot);
  const ground = backdropGround(self.map),
    land = new pc.Mesh(device);
  yield "backdrop";
  land.setPositions(ground.positions);
  land.setNormals(ground.normals);
  land.setUvs(0, ground.uvs!);
  yield "backdrop";
  land.setVertexStream(pc.SEMANTIC_TANGENT, vertexTangents(ground.positions, ground.normals, ground.tangentUvs!, ground.indices), 4);
  if (snowy(self.map)) snowOn(ground.colors, ground.normals);
  land.setColors(ground.colors);
  land.setIndices(ground.indices);
  yield "backdrop";
  land.update(pc.PRIMITIVE_TRIANGLES);
  packMesh(land);
  yield "backdrop";
  yield* prepareClouds(self);
  const soil = self.surfaceMaterial("mud", "#ffffff");
  soil.diffuseVertexColor = true;
  soil.update();
  yield "backdrop";
  const { scenery, leafy, crowns } = yield* farWoods(self);
  const solids = yield* solidScenery(scenery, leafy.length > 0),
    shapes = new pc.Mesh(device);
  yield "backdrop";
  if (solids.indices.length) {
    shapes.setPositions(solids.positions);
    shapes.setNormals(solids.normals);
    shapes.setColors(solids.colors);
    shapes.update(pc.PRIMITIVE_TRIANGLES);
    packMesh(shapes);
  }
  yield "backdrop";
  const painted = self.paintedMaterial();
  const wires = new pc.Mesh(device),
    wireLines = new Float32Array(scenery.lines);
  if (wireLines.length) {
    wires.setPositions(wireLines);
    wires.setNormals(new Float32Array(wireLines.length).map((_, i) => (i % 3 === 1 ? 1 : 0)));
    wires.update(pc.PRIMITIVE_LINES);
  }
  // The land goes all round the map, so what stands on it is cut into squares: those behind the camera are not drawn.
  const cells = (mesh: pc.Mesh, data: { positions: ArrayLike<number>; indices: ArrayLike<number> }, material: pc.Material) =>
    meshCells(mesh, data.positions, data.indices, 3, cellSize()).map((cell) => new pc.MeshInstance(cell, material, root));
  // A backdrop may have no silhouettes or wires (Gallipoli): an empty mesh cannot be drawn.
  const instances = [
    new pc.MeshInstance(land, soil, root),
    ...(solids.indices.length ? cells(shapes, solids, painted) : []),
    ...(wireLines.length ? [new pc.MeshInstance(wires, self.wireMaterial("#2b2824"), root)] : []),
  ];
  if (self.map.navalGunfire) instances.push(...(yield* fleetKit().fleetInstances(self, root)));
  // castShadows: false on the component: its default (on) would overwrite each instance's own flag.
  if (crowns) {
    yield "backdrop";
    const leaves = new pc.Mesh(device);
    leaves.setPositions(crowns.positions);
    leaves.setNormals(crowns.normals);
    leaves.setUvs(0, crowns.uvs);
    if (snowy(self.map)) snowOnBoughs(crowns.colors);
    leaves.setColors(crowns.colors);
    leaves.update(pc.PRIMITIVE_TRIANGLES);
    packMesh(leaves);
    yield "backdrop";
    instances.push(...cells(leaves, crowns, foliageMaterial(self)));
    yield "backdrop";
  }
  yield "backdrop";
  root.addComponent("render", { meshInstances: instances, castShadows: false });
  const life = self.joint("backdrop life", root);
  const shape = (
    name: string,
    parent: pc.Entity,
    type: "box" | "sphere" | "plane",
    material: pc.Material,
    scale: [number, number, number],
    at: [number, number, number] = [0, 0, 0],
  ) => {
    const e = self.joint(name, parent, ...at);
    e.addComponent("render", { type, material, castShadows: false, receiveShadows: false });
    e.setLocalScale(...scale);
    return e;
  };
  const { balloons: balloonSpecs, smoke: smokeColumns } = backdropLife(self.map);
  const balloons = balloonSpecs.map((b) => {
    const balloon = self.joint("observation balloon", life, b.x, b.y, b.z);
    if (kiteBalloon(self, balloon, b)) return balloon;
    const canvas = self.material("#9d9784");
    shape("balloon envelope", balloon, "sphere", canvas, [6.5, 6.5, 17]);
    for (const [x, y, w, h] of [
      [0, 3.6, 0.3, 4.5],
      [3.4, -1.2, 4.2, 0.3],
      [-3.4, -1.2, 4.2, 0.3],
    ])
      shape("balloon fin", balloon, "box", canvas, [w, h, 3.8], [x, y, -8.4]);
    shape("balloon basket", balloon, "box", self.material("#4a3f31"), [1.2, 1, 1.2], [0, -5.5, 1]);
    shape("balloon tether", balloon, "box", self.material("#2b2824"), [0.05, b.y, 0.05], [0, -b.y / 2 - 5, 1]);
    return balloon;
  });
  const smoke = self.billboards("distant smoke", life, smokeColumns.length * 12, "#86888a", 0.42);
  const flashes = Array.from({ length: 3 }, () => {
    const glowMaterial = self.dustMaterial("#ffd08a", true),
      plumeMaterial = self.dustMaterial("#4d4740");
    return {
      glow: shape("distant burst", life, "plane", glowMaterial, [1, 1, 1]),
      plume: shape("distant burst plume", life, "plane", plumeMaterial, [1, 1, 1]),
      glowMaterial,
      plumeMaterial,
    };
  });
  const flares = Array.from({ length: 2 }, () => {
    const material = self.dustMaterial("#f2ffe6", true);
    return { glow: shape("distant flare", life, "plane", material, [1, 1, 1]), material };
  });
  self.backdrop = { life, balloons, smoke, flashes, flares };
  life.enabled = self.quality !== "low";
}

// Woods carried on past Verdun's boundary wire, from the field's own tree
// models. Presentation only: no collision, no shadows, batched by 32 m cell.
export function buildDeadZoneForest(self: Renderer) {
  const root = self.joint("dead zone forest", self.mapRoot),
    previous = self.batchGroup;
  for (const tree of verdunDeadZoneTrees(self.map)) {
    self.batchGroup = self.worldBatch(self.mapBatch, tree.x, tree.z);
    const holder = self.joint(tree.id, root, tree.x, groundHeight(tree.x, tree.z, self.map) - 0.05, tree.z);
    holder.setLocalEulerAngles(0, tree.yaw, 0);
    const crowned = tree.treeStyle !== "bare" && tree.treeStyle !== "snapped",
      variant = forestVariant(tree.id);
    const parts = [
      self.forestPart(
        "tapered bark trunk",
        crowned ? "trunk" : "spar",
        variant,
        0,
        0,
        0,
        tree.w,
        tree.h,
        tree.w,
        tree.treeStyle === "snapped" ? "#4f463a" : "#665746",
        holder,
      ),
      self.forestPart("fine branching limbs", crowned ? "limbs" : "deadLimbs", variant, 0, 0, 0, tree.h, tree.h, tree.h, "#62513f", holder),
    ];
    if (crowned)
      parts.push(
        self.forestPart(
          "ragged woodland crown",
          tree.treeStyle === "pine" ? "pine" : tree.treeStyle === "sparse" ? "sparseCrown" : "crown",
          variant,
          0,
          0,
          0,
          tree.h,
          tree.h,
          tree.h,
          tree.treeStyle === "pine" ? "#536047" : "#626d4f",
          holder,
        ),
      );
    for (const part of parts) part.render!.castShadows = false;
  }
  self.batchGroup = previous;
}

// Mesh instances the scene would submit before culling: the total, and the
// share under each named presentation root. Renderer-independent, so it can be
// compared across machines where frame times cannot.
export function drawables(self: Renderer) {
  const all = new Set<pc.MeshInstance>();
  for (const layer of self.app.scene.layers.layerList) for (const instance of layer.meshInstances) all.add(instance);
  const roots: Record<string, number> = {};
  for (const child of self.mapRoot?.children ?? []) {
    let n = 0;
    for (const render of (child as pc.Entity).findComponents("render") as pc.RenderComponent[])
      if (render.enabled && render.entity.enabled) n += render.meshInstances.filter((m) => all.has(m)).length;
    if (n > 8) roots[child.name] = (roots[child.name] ?? 0) + n;
  }
  return { total: all.size, roots };
}

// Render review: every visible shadow caster, grouped by node name (numbers
// stripped), with its count and largest half-size, biggest groups first.
export function shadowCasters(self: Renderer, culled = false) {
  const all = new Set<pc.MeshInstance>();
  const cam = self.camera.camera!.camera;
  for (const layer of self.app.scene.layers.layerList) {
    if (!culled) {
      for (const instance of layer.meshInstances) all.add(instance);
      continue;
    }
    const c = layer.getCulledInstances(cam);
    for (const instance of [...c.opaque, ...c.transparent]) all.add(instance);
  }
  const groups = new Map<string, { n: number; size: number; batched: number }>();
  let total = 0;
  type BatchEntry = { batchGroupId: number; meshInstance: pc.MeshInstance | null; origMeshInstances: pc.MeshInstance[] };
  const batcher = self.app.batcher as unknown as { _batchList: BatchEntry[]; _batchGroups: Record<number, { name: string }> };
  const batchOf = new Map<pc.MeshInstance, BatchEntry>();
  for (const b of batcher._batchList) if (b.meshInstance) batchOf.set(b.meshInstance, b);
  const groupName = (id: number) => (batcher._batchGroups[id]?.name ?? String(id)).replace(/:.*/, "");
  for (const m of all) {
    if ((!culled && !m.castShadow) || !m.visible || !(m.node as pc.Entity | null)?.enabled) continue;
    total++;
    let name = m.node?.name ?? "?";
    const batch = batchOf.get(m);
    if (batch) {
      const parts = new Map<string, number>();
      for (const o of batch.origMeshInstances) {
        const k = o.node.name.replace(/[0-9]+/g, "#");
        parts.set(k, (parts.get(k) ?? 0) + 1);
      }
      const top = [...parts].sort((x, y) => y[1] - x[1])[0]?.[0] ?? "";
      name = `[${groupName(batch.batchGroupId)}] ${top}`;
    }
    name = name.replace(/[0-9]+/g, "#").slice(0, 60);
    const g = groups.get(name) ?? { n: 0, size: 0, batched: 0 };
    const e = m.aabb.halfExtents;
    g.n++;
    g.size = Math.max(g.size, Math.round(Math.max(e.x, e.y, e.z) * 10) / 10);
    groups.set(name, g);
  }
  return { total, groups: [...groups].sort((a, b) => b[1].n - a[1].n).slice(0, 40) };
}

// Vertex-coloured, lightly lit boxes shared by the backdrop and trench dressing.
export function paintedMaterial(self: Renderer) {
  let painted = self.materials.get("backdrop scenery");
  if (!painted) {
    painted = new pc.StandardMaterial();
    painted.diffuseVertexColor = true;
    painted.gloss = 0.08;
    layPropDetail(self, painted);
    painted.update();
    self.materials.set("backdrop scenery", painted);
  }
  return painted;
}

export function glowMaterial(self: Renderer, hex: string) {
  const key = `glow ${hex}`;
  let m = self.materials.get(key);
  if (!m) {
    m = new pc.StandardMaterial();
    m.diffuse = color("#000000");
    m.emissive = color(hex);
    m.useLighting = false;
    m.update();
    self.materials.set(key, m);
  }
  return m;
}

export function revetmentMaterial(self: Renderer, style: Exclude<RevetmentStyle, "timber">) {
  const key = `revetment ${style}`;
  let m = self.materials.get(key);
  if (!m) {
    m = new pc.StandardMaterial();
    // Colour, relief and shine (src/revetment-surfaces.ts), baked together once.
    const [diffuse, normal, gloss] = ["diffuse", "normal", "gloss"].map((channel) => `${key} ${channel}`);
    const sacking = sandbagSize(self.weaponBakeSizes?.walnut !== 512);
    if (style === "sandbag") finish(bakedTextures(self, `sandbag-${sacking.width}`, sacking, { diffuse, normal, gloss }));
    else finish(bakedTextures(self, `revetment-${style}`, revetmentSize, { diffuse, normal, gloss }));
    m.diffuseMap = self.textures.get(diffuse)!;
    m.diffuseMap.srgb = true;
    m.normalMap = self.textures.get(normal)!;
    m.bumpiness = 0.8;
    m.glossMap = self.textures.get(gloss)!;
    m.glossMapChannel = "r";
    m.gloss = style === "corrugated" ? 0.55 : 0.35;
    m.update();
    self.materials.set(key, m);
  }
  return m;
}

// Standing water in old craters, then the wire belts.
export function* buildNoMansLand(self: Renderer): Work {
  self.dryPonds = undefined;
  const device = self.app.graphicsDevice,
    root = self.joint("no-man's land", self.mapRoot);
  const pond = new pc.Mesh(device),
    positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  for (const p of craterPonds(self.map)) {
    const centre = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    normals.push(0, 1, 0);
    // The outline runs just under the bank all round, so the ground clips it.
    const n = p.edge.length;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      positions.push(p.x + Math.cos(a) * p.edge[i], p.y, p.z + Math.sin(a) * p.edge[i]);
      normals.push(0, 1, 0);
      indices.push(centre, centre + 1 + ((i + 1) % n), centre + 1 + i);
    }
  }
  const instances: pc.MeshInstance[] = [];
  if (indices.length) {
    pond.setPositions(positions);
    pond.setNormals(normals);
    pond.setUvs(0, flatUvs(positions));
    pond.setIndices(indices);
    pond.update(pc.PRIMITIVE_TRIANGLES);
    instances.push((self.dryPonds = new pc.MeshInstance(pond, self.sumpWater(), root)));
    // Under rain the flooded shell holes take their place.
    self.dryPonds.visible = !self.raining;
  }
  if (instances.length) root.addComponent("render", { meshInstances: instances, castShadows: false });
  yield "no man's land";
  buildWireBelts(self, undefined, yield* layWire(self.map));
}

// `near` is where a blast landed: only the segments it cut, and those within
// 10 m, are laid again on the cratered ground.
export function buildWireBelts(self: Renderer, near?: { x: number; z: number }, laid?: LaidSegment[]) {
  if (near ? !self.map.wireBelts?.length : !hasWire(self.map)) return;
  if (near && self.wireBelts?.relay(self.map, near)) return;
  self.wireBelts?.root.destroy();
  self.wireBelts = new WireBelts(
    self.map,
    self.app.graphicsDevice,
    self.joint("wire belts", self.mapRoot),
    { posts: self.paintedMaterial(), strands: self.wireMaterial("#2b2824") },
    laid,
  );
}

// Crater ponds and trench sumps use the same muted water as the old puddles.
/** Texture coordinates in metres, for flat water. */
const flatUvs = (positions: number[]) => positions.filter((_, i) => i % 3 !== 1).map((v) => v / 2);
export function sumpWater(self: Renderer) {
  let material = self.materials.get(nightField(self.map) ? "black water" : "shallow muddy water");
  if (!material) {
    material = new pc.StandardMaterial();
    material.diffuse = color("#41483c");
    // Sky reflections stay muted so shallow water doesn't read as ice.
    material.specular = color("#5f6c6f");
    material.gloss = 0.92;
    material.emissive = color("#121a1c");
    // Wind and rain keep it moving a little; the ripples lie in the world, every puddle's alike.
    material.normalMap = self.texture("coastal ripples", 256, 256, () => coastalWaterNormals());
    material.normalMapTiling.set(0.45, 0.45);
    material.bumpiness = 0.16;
    if (nightField(self.map)) moonlitWater(material);
    material.update();
    self.materials.set(nightField(self.map) ? "black water" : "shallow muddy water", material);
  }
  return material;
}

// Poles, lamps, sheaves, broken kit and undergrowth (src/field-dressing.ts).
// Each kit is one shared mesh; its copies join 64 m scenery batches, and
// a shell that lands on one clears it like any other ground dressing.
export function buildFieldDressing(self: Renderer) {
  const plan = fieldDressing(self.map, dressingShare[self.quality]),
    previous = self.batchGroup,
    area = playArea(self.map);
  for (const p of plan.pieces) {
    self.batchGroup = self.worldBatch(self.boardBatch, p.x, p.z, 64);
    const key = "field-" + p.kit;
    if (!self.kitMeshes.has(key)) {
      const data =
          (p.kit === "haystack" && farModel("far_country", "haystack", { cloth: "#c3a75f", wood: "#4a3b2a" })) ||
          backdropBoxMesh(kits[p.kit].map((part) => ({ x: 0, y: 0, z: 0, ...part }))),
        mesh = new pc.Mesh(self.app.graphicsDevice);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setColors(data.colors);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      mesh.incRefCount();
      self.kitMeshes.set(key, mesh);
    }
    const root = self.joint("field " + p.kit, self.mapRoot, p.x, p.y, p.z);
    root.setLocalEulerAngles(0, (p.yaw * 180) / Math.PI, 0);
    root.setLocalScale(p.scale, p.scale, p.scale);
    const inside = Math.abs(p.x) < area.width / 2 && Math.abs(p.z) < area.depth / 2;
    root.addComponent("render", {
      meshInstances: [new pc.MeshInstance(self.kitMeshes.get(key)!, self.paintedMaterial(), root)],
      castShadows: inside,
      batchGroupId: self.batchGroup,
    });
    root.render!.shadowCascadeMask = nearCascades;
    if (inside) self.groundDecor.push({ root, x: p.x, z: p.z, radius: p.radius, batched: true });
  }
  for (const [i, p] of plan.plants.entries()) {
    self.batchGroup = self.worldBatch(self.boardBatch, p.x, p.z, 64);
    const root = self.joint("undergrowth", self.mapRoot, p.x, p.y, p.z);
    root.setLocalEulerAngles(0, p.yaw, 0);
    self.forestPart("undergrowth", p.shape, i % 4, 0, 0, 0, ...p.size, snowy(self.map) ? snowTint(p.tint) : p.tint, root)
      .render!.castShadows = false;
    self.groundDecor.push({ root, x: p.x, z: p.z, radius: 0.5, batched: true });
  }
  self.batchGroup = previous;
  if (plan.wires.length) {
    const wires = new pc.Mesh(self.app.graphicsDevice),
      lines = new Float32Array(plan.wires);
    wires.setPositions(lines);
    wires.setNormals(lines.map((_, i) => (i % 3 === 1 ? 1 : 0)));
    wires.update(pc.PRIMITIVE_LINES);
    const root = self.joint("telegraph wires", self.mapRoot);
    root.addComponent("render", { meshInstances: [new pc.MeshInstance(wires, self.wireMaterial("#2b2824"), root)], castShadows: false });
  }
}

export function* buildTrenchDressing(self: Renderer): Work {
  const device = self.app.graphicsDevice,
    root = self.joint("trench dressing", self.mapRoot);
  const props = trenchProps(self.map, brazierSites(self.map));
  // Loose props settle, tilt or go when a crater changes the ground under
  // them (src/prop-settle.ts); pieces built into the banks only go.
  const ground = (x: number, z: number) => groundHeight(x, z, self.map);
  const german = germanLineParts(self.map),
    gallipoli = gallipoliDressingParts(self.map, !beyondModel("far_sea"));
  yield "trench dressing";
  const bags = groupProps(paradosBags(self.map).filter(clearOfMebus(self.map)));
  yield "trench dressing";
  // The litter between the lines goes with the ground it lies on, too.
  const litter = groupProps(trenchGround(self.map) || self.map.noMansLand ? noMansLandDebris(self.map) : []);
  yield "trench dressing";
  const pieces = [
    ...bags,
    ...groupProps(props.boxes),
    ...groupProps(scalingLadders(self.map)),
    ...groupProps(german.loose),
    ...groupProps(gallipoli.loose),
    ...litter,
    ...groupProps([...dugouts(self.map).flatMap((d, i) => asOneProp(dugoutBoxes(d), i)), ...german.fixed, ...gallipoli.fixed], true),
  ];
  yield "trench dressing";
  self.propFollow = yield* PropFollow.laid(pieces, ground, terrainPatchSize);
  yield "trench dressing";
  self.propMeshes = new JoinedMeshes(device, self.propFollow.chunks);
  const dressing = self.propMeshes.meshes.map((mesh) => {
    const instance = new pc.MeshInstance(mesh, self.paintedMaterial(), root);
    instance.castShadow = true;
    return instance;
  });
  yield "trench dressing";
  const cable = new pc.Mesh(device),
    cableLines = new Float32Array(props.cable);
  if (cableLines.length) {
    cable.setPositions(cableLines);
    cable.setNormals(new Float32Array(cableLines.length).map((_, i) => (i % 3 === 1 ? 1 : 0)));
    cable.update(pc.PRIMITIVE_LINES);
  }
  const water = new pc.Mesh(device),
    wp: number[] = [],
    wn: number[] = [],
    wi: number[] = [];
  for (const p of props.water) {
    const y = groundHeight(p.x, p.z, self.map) + 0.012,
      first = wp.length / 3;
    for (const [dx, dz] of [
      [-0.62, -0.42],
      [-0.62, 0.42],
      [0.62, 0.42],
      [0.62, -0.42],
    ]) {
      wp.push(p.x + dx, y, p.z + dz);
      wn.push(0, 1, 0);
    }
    wi.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  if (wi.length) {
    water.setPositions(wp);
    water.setNormals(wn);
    water.setUvs(0, flatUvs(wp));
    water.setIndices(wi);
    water.update(pc.PRIMITIVE_TRIANGLES);
  }
  // Sump water goes from a sump the ground changed under; a stretch of
  // telephone cable goes with the wall it is pegged to.
  const spot = (x: number, z: number, fixed: boolean) =>
    propFooting({ boxes: [{ x, y: 0, z, w: 0.3, h: 0.1, d: 0.3, color: "#000000" }], fixed }, ground);
  self.propStrands = [
    {
      mesh: cable,
      primitive: pc.PRIMITIVE_LINES,
      positions: cableLines,
      hideOn: "gone" as const,
      // Sampled 0.45 m into the wall behind each peg: that earth goes when the wall is blown in.
      spans: Array.from({ length: cableLines.length / 12 }, (_, i) => {
        const back = (props.cableRear[i] ?? 1) * 0.45;
        return {
          start: i * 4,
          count: 4,
          footing: [
            spot(cableLines[i * 12] + back, cableLines[i * 12 + 2], true),
            spot(cableLines[i * 12 + 9] + back, cableLines[i * 12 + 11], true),
          ],
        };
      }),
    },
    {
      mesh: water,
      primitive: pc.PRIMITIVE_TRIANGLES,
      positions: new Float32Array(wp),
      hideOn: "changed" as const,
      spans: props.water.map((p, i) => ({ start: i * 4, count: 4, footing: [spot(p.x, p.z, false)] })),
    },
  ].filter((strand) => strand.spans.length);
  const cableInstance = new pc.MeshInstance(cable, self.wireMaterial("#1f1c18"), root),
    waterInstance = new pc.MeshInstance(water, self.sumpWater(), root);
  cableInstance.castShadow = waterInstance.castShadow = false;
  // Short lines (Gallipoli's) may have no cable or sump water: leave empty meshes out.
  const instances = [
    ...dressing,
    ...[
      [cableInstance, cableLines.length],
      [waterInstance, wi.length],
    ]
      .filter(([, n]) => n)
      .map(([m]) => m as pc.MeshInstance),
  ];
  root.addComponent("render", { meshInstances: instances });
  yield "trench dressing";
  // A lone piece follows the ground under `foot` (or the wall it hangs on) and goes with it.
  const piece = (entity: pc.Entity, foot: { x: number; z: number }, fixed = false) => {
    const footing = propFooting({ boxes: [{ x: foot.x, y: 0, z: foot.z, w: 0.3, h: 0.1, d: 0.3, color: "#000000" }], fixed }, ground);
    self.propPieces.push({ entity, footing, y: entity.getLocalPosition().y });
    return entity;
  };
  for (const e of props.embers) {
    const glow = piece(self.cube("brazier embers", e.x, (e.y ?? 0) + 0.02, e.z, 0.36, 0.04, 0.36, "#000000", false, root), e);
    glow.render!.material = self.glowMaterial("#ff7a2a");
  }
  for (const l of props.lanterns) {
    // Hung on the rear wall: it goes when the wall does.
    const wall = { x: l.x + (l.rear ?? Math.sign(l.x)) * 0.5, z: l.z };
    piece(self.cube("lantern", l.x, l.y, l.z, 0.12, 0.18, 0.12, "#000000", false, root), wall, true).render!.material =
      self.glowMaterial("#ffcf7a");
    piece(self.cube("lantern cap", l.x, l.y + 0.12, l.z, 0.14, 0.05, 0.14, "#2a2621", false, root), wall, true);
    // The iron arm it hangs from, driven into the wall.
    const rear = l.rear ?? Math.sign(l.x);
    piece(self.cube("lantern bracket", l.x + rear * 0.22, l.y + 0.16, l.z, 0.5, 0.03, 0.03, "#2a2621", false, root), wall, true);
  }
  for (const d of dugouts(self.map))
    piece(self.cube("dugout lantern", d.x - d.rear * 0.16, d.floor + 1.55, d.z + 0.8, 0.11, 0.16, 0.11, "#000000", false, root), d, true)
      .render!.material = self.glowMaterial("#ffcf7a");
  if (typeof document === "undefined") return;
  for (const sign of signboards(self.map)) {
    yield "trench dressing";
    const post = { x: sign.x, z: sign.z - 0.55 };
    piece(
      self.cube("signboard post", sign.x + sign.facing * 0.02, sign.y - 0.9, sign.z - 0.55, 0.08, 1.9, 0.08, "#4a3c2b", false, root),
      post,
    );
    const lettered = signFace(device, sign);
    if (!lettered) continue;
    const board = piece(self.joint("signboard", root), post);
    // The backing behind it casts the same shadow.
    // Read from near by; past a hundred metres it is the bare board behind it.
    board.addComponent("render", {
      meshInstances: [leaveOutUnder(new pc.MeshInstance(lettered.quad, lettered.material, board), 4)],
      castShadows: false,
    });
    piece(self.cube("signboard backing", sign.x - sign.facing * 0.02, sign.y, sign.z, 0.04, 0.42, 1.06, "#4a3c2b", false, root), post);
  }
}

// One mesh of pickets and one of line wires for the whole boundary belt.
export function* buildBoundaryWire(self: Renderer): Work {
  const wire = boundaryWireGeometry(self.map);
  if (!wire.lines.length) return;
  yield "boundary";
  const device = self.app.graphicsDevice,
    root = self.joint("boundary wire", self.mapRoot);
  const pickets = new pc.Mesh(device);
  pickets.setPositions(wire.pickets.positions);
  pickets.setNormals(wire.pickets.normals);
  pickets.setIndices(wire.pickets.indices);
  pickets.update(pc.PRIMITIVE_TRIANGLES);
  const strands = new pc.Mesh(device);
  strands.setPositions(wire.lines);
  strands.setNormals(new Float32Array(wire.lines.length).map((_, i) => (i % 3 === 1 ? 1 : 0)));
  strands.update(pc.PRIMITIVE_LINES);
  yield "boundary";
  const posts = new pc.MeshInstance(pickets, self.material("#3a332a"), root);
  const strand = self.wireMaterial("#2b2824"),
    // Every two corners a strand, in order.
    corners = Uint32Array.from({ length: wire.lines.length / 3 }, (_, i) => i),
    wires = meshCells(strands, wire.lines, corners, 2, cellSize()).map((cell) => new pc.MeshInstance(cell, strand, root));
  root.addComponent("render", { meshInstances: [posts, ...wires] });
  // After the component, whose castShadows (on) is copied onto every instance it is given.
  for (const cell of wires) cell.castShadow = false;
}

// The canal's still water: the coastal water material, ripples drifting.
export function buildCanal(self: Renderer) {
  if (!self.materials.has("canal water")) {
    const water = new pc.StandardMaterial();
    water.diffuse = color("#1f2c26");
    water.specular = color("#8f9a98");
    water.gloss = 0.86;
    water.normalMap = self.texture("coastal ripples", 256, 256, () => coastalWaterNormals());
    water.normalMapTiling.set(1, 1);
    // Already moved: at rest these ripples compile another shader than when they drift.
    water.normalMapOffset.set(0.001, 0);
    water.bumpiness = 0.32;
    water.update();
    self.materials.set("canal water", water);
  }
  const water = self.materials.get("canal water")!;
  self.coastalSea ??= { water, foam: new pc.StandardMaterial(), time: 0, pending: 0 };
  const e = self.cube("canal water", 0, 0, 0, 1, 1, 1, "#ffffff", false, self.mapRoot);
  e.render!.meshInstances = [
    new pc.MeshInstance(
      self.modelMesh("canal-" + self.map.id, () => canalWaterGeometry(self.map)),
      water,
      e,
    ),
  ];
  e.render!.castShadows = false;
  // Swing spans (src/swing-bridge.ts): an iron deck and its two side
  // girders on a pivot at the Nimy quay, turned along the bank while open
  // and swung across once the gear closes it. Not batched: it moves.
  const previous = self.batchGroup;
  self.batchGroup = -1;
  const bank = self.map.terrain?.bankHeight ?? 0,
    span = self.map.canal!.width + 4;
  for (const c of self.map.canal!.crossings) {
    if (!c.swing) continue;
    const pivot = new pc.Entity("swing span " + c.id);
    pivot.setLocalPosition(c.swing.pivot.x, bank, c.swing.pivot.z);
    self.mapRoot.addChild(pivot);
    const across = c.z - c.swing.pivot.z;
    self.cube("swing deck", span / 2, -0.08, across, span, 0.16, c.d - 0.4, "#4c4740", false, pivot);
    self.cube("swing deck boards", span / 2, 0.005, across, span - 0.4, 0.02, c.d - 1.6, "#5d5245", false, pivot);
    for (const side of [-1, 1]) {
      const z = across + side * (c.d / 2 - 0.35);
      self.cube("swing girder", span / 2, 0.45, z, span, 0.9, 0.22, "#3b3d3c", false, pivot);
      self.cube("swing girder flange", span / 2, 0.93, z, span, 0.08, 0.42, "#333534", false, pivot);
      for (let x = 1; x < span; x += 2) self.cube("swing girder rib", x, 0.45, z, 0.12, 0.86, 0.3, "#2f3130", false, pivot);
    }
    self.cube("swing under girder", span / 2, -0.5, across, span, 0.7, c.d - 2.4, "#2f312f", false, pivot);
    const closed = swingClosed(c, self.map);
    pivot.setLocalEulerAngles(0, closed ? 0 : swingOpenAngle, 0);
    self.swingSpans.push({ crossing: c, pivot, angle: closed ? 0 : swingOpenAngle });
  }
  self.batchGroup = previous;
}

export function buildCoast(self: Renderer) {
  const map = self.map,
    wash = coastalFoam(map);
  if (!self.materials.has("coastal water")) {
    const water = new pc.StandardMaterial();
    water.diffuse = color("#3d626c");
    water.specular = color("#bbc9c4");
    water.gloss = 0.58;
    water.normalMap = self.texture("coastal ripples", 256, 256, () => coastalWaterNormals());
    water.normalMapTiling.set(38, 32);
    water.bumpiness = 0.3;
    water.update();
    self.materials.set("coastal water", water);
    const foam = new pc.StandardMaterial();
    foam.useLighting = false;
    foam.emissive = color("#ffffff");
    foam.emissiveVertexColor = true;
    foam.opacity = 0.25;
    foam.opacityVertexColor = true;
    foam.opacityVertexColorChannel = "a";
    foam.blendType = pc.BLEND_NORMAL;
    foam.depthWrite = false;
    foam.cull = pc.CULLFACE_NONE;
    foam.update();
    self.materials.set("coastal foam", foam);
  }
  const water = self.materials.get("coastal water")!,
    foam = self.materials.get("coastal foam")!;
  self.coastalSea = { water, foam, time: 0, pending: 0 };
  const ocean = self.cube("sea", 0, coastalRules.seaLevel - 0.05, 0, map.width + 600, 0.1, map.depth + 600, "#33586a");
  ocean.render!.material = water;
  ocean.render!.castShadows = false;
  if (!wash.indices.length) return;
  const e = self.cube("coastal foam", 0, 0, 0, 1, 1, 1, "#ffffff", false, self.mapRoot);
  e.render!.meshInstances = [
    new pc.MeshInstance(
      self.modelMesh("coast-" + map.id + "-foam", () => wash),
      foam,
      e,
    ),
  ];
  e.render!.castShadows = false;
}

// Felled timber: not one smooth drum but a stack of real logs. Each has its
// own girth and length, tapers from butt to top in two slightly bent
// lengths of barked wood, and shows pale end grain with darker rings at
// its sawn ends. A low, long box becomes a stack; a short or thin one a
// single log (beams and posts stay single).
export function buildLogs(
  self: Renderer,
  b: Box,
  base: number,
  h: number,
  seed: number,
  primitive: (name: string, type: "cylinder", x: number, y: number, z: number, w: number, h: number, d: number, tint: string) => pc.Entity,
) {
  const alongX = b.w > b.d,
    length = Math.max(b.w, b.d);
  const rand = (i: number) => {
    const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  const bark = ["#6e5a44", "#5f4e3c", "#76624a", "#665846", "#58493a"];
  const { logs, lying } = logsIn(b, h);
  const place = (a: number, c: number) => (alongX ? { x: b.x + a, z: b.z + c } : { x: b.x + c, z: b.z + a });
  // Lay a cylinder's axis along the log: x-ward or z-ward, with a small tilt.
  const lay = (e: pc.Entity, tilt: number, turn: number) =>
    alongX ? e.setLocalEulerAngles(turn, 0, 90 + tilt) : e.setLocalEulerAngles(90 + tilt, turn, 0);
  logs.forEach((log, i) => {
    const r = (k: number) => rand(i * 7 + k);
    const dia = log.dia * (0.86 + r(1) * 0.22),
      len = length * (0.84 + r(2) * 0.16),
      shift = (r(3) - 0.5) * (length - len);
    const tint = bark[Math.floor(r(4) * bark.length)],
      butt = r(5) < 0.5 ? 1 : -1;
    const y = base + log.y - (log.dia - dia) / 2;
    // Many together are plain lengths, each with a pale end: a roof seen whole.
    if (logs.length > 4) {
      const at = place(shift, log.c);
      lay(primitive("log bark", "cylinder", at.x, y, at.z, dia, len, dia, tint), 0, (r(9) - 0.5) * 2);
      for (const half of [-1, 1]) {
        const end = place(shift + half * (len / 2 + 0.012), log.c),
          disc = primitive("log end grain", "cylinder", end.x, y, end.z, dia * 0.94, 0.02, dia * 0.94, "#b39469");
        lay(disc, 0, 0);
        disc.render!.castShadows = false;
      }
      return;
    }
    // Two lengths: the butt half fatter, the top half thinner and bent a little.
    for (const half of [-1, 1]) {
      const fat = half === butt ? 1.05 : 0.9,
        bend = (r(6) - 0.5) * 4 * (half === butt ? 0 : 1);
      const at = place(shift + (half * len) / 4, log.c + (half === butt ? 0 : (r(8) - 0.5) * dia * 0.12));
      const seg = primitive(
        "log bark",
        "cylinder",
        at.x,
        y - (half === butt ? 0 : ((1 - fat) * dia) / 2),
        at.z,
        dia * fat,
        len / 2 + 0.02,
        dia * fat,
        tint,
      );
      lay(seg, bend, (r(9) - 0.5) * 3);
      // Sawn end: pale wood, a darker ring, the heart.
      const fat2 = fat * 0.94;
      [
        [0.96, "#b39469", 0.012],
        [0.62, "#94744e", 0.02],
        [0.22, "#7a5c3c", 0.028],
      ].forEach(([scale, grain, out]) => {
        const end = place(shift + half * (len / 2 + (out as number)), log.c + (half === butt ? 0 : (r(8) - 0.5) * dia * 0.12));
        const disc = primitive(
          "log end grain",
          "cylinder",
          end.x,
          y - (half === butt ? 0 : ((1 - fat) * dia) / 2),
          end.z,
          dia * fat2 * (scale as number),
          0.02,
          dia * fat2 * (scale as number),
          grain as string,
        );
        lay(disc, 0, 0);
        disc.render!.castShadows = false;
      });
    }
  });
}

export function* buildGroundDressing(self: Renderer): Work {
  self.batchGroup = self.boardBatch;
  for (const [i, b] of groundRubble(self.map).entries()) {
    if (i % 24 === 0) yield "ground dressing";
    const root = self.joint("worn-route rubble", self.mapRoot);
    self.worldParent = root;
    const part = self.cube("earth and stone", b.x, b.y + b.h / 2, b.z, b.w, b.h, b.d, i % 3 ? "#6f6551" : "#8a7b61");
    part.render!.type = "sphere";
    part.setLocalEulerAngles(0, b.yaw, 0);
    part.render!.castShadows = false;
    self.groundDecor.push({
      root,
      x: b.x,
      z: b.z,
      radius: 0.35,
      batched: true,
    });
  }
  self.worldParent = self.mapRoot;
  self.batchGroup = -1;
  const material = self.sumpWater();
  for (const p of groundPuddles(self.map)) {
    const root = self.joint("shallow puddle", self.mapRoot);
    const mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(p.positions);
    mesh.setNormals(p.positions.map((_, i) => (i % 3 === 1 ? 1 : 0)));
    mesh.setUvs(0, flatUvs(p.positions));
    mesh.setIndices(p.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const instance = leaveOutUnder(new pc.MeshInstance(mesh, material, root), 6);
    root.addComponent("render", { meshInstances: [instance], castShadows: false });
    self.waterMeshes.push(mesh);
    self.groundDecor.push({ root, x: p.x, z: p.z, radius: p.radius });
  }
}

// Landmark exteriors load once per model and are instanced per placement.
// If a model cannot be loaded, the plain collision box is shown instead.
export function placeLandmark(self: Renderer, b: Box, fallback: pc.Entity) {
  const model = b.model!,
    parent = self.mapRoot,
    group = fallback.parent as pc.Entity | null;
  let asset = self.landmarkAssets.get(model.name);
  if (!asset) {
    asset = new Promise<pc.Asset>((resolve, reject) =>
      self.app.assets.loadFromUrl(publicAsset(`models/${model.name}.glb`), "container", (error, loaded) =>
        error || !loaded ? reject(error) : resolve(loaded),
      ),
    );
    self.landmarkAssets.set(model.name, asset);
  }
  asset.then(
    (loaded) => {
      if (self.mapRoot !== parent) return;
      const entity = (loaded.resource as pc.ContainerResource).instantiateRenderEntity({ castShadows: true, receiveShadows: true });
      entity.setLocalPosition(model.x ?? b.x, b.baseY ?? 0, model.z ?? b.z);
      entity.setLocalEulerAngles(0, model.yaw ?? 0, 0);
      parent.addChild(entity);
    },
    () => {
      if (self.mapRoot !== parent) return;
      for (const child of group?.children ?? [])
        if (child instanceof pc.Entity && child.name === "building" && child.render) child.render.enabled = true;
    },
  );
}

export function drawStrawDummy(self: Renderer, p: Soldier, tick: number) {
  let dummy = self.strawDummies.get(p.id);
  if (!dummy) {
    const root = new pc.Entity("straw dummy"),
      sack = new pc.Entity("straw sack pivot");
    sack.setLocalPosition(0, strawDummyRules.bar, 0);
    root.addChild(sack);
    for (const part of strawDummyParts()) {
      const e = new pc.Entity(part.name);
      e.addComponent("render", { type: part.shape, material: self.material(part.tint), castShadows: true, receiveShadows: true });
      e.setLocalScale(...part.size);
      if (part.hangs) {
        e.setLocalPosition(part.at[0], part.at[1] - strawDummyRules.bar, part.at[2]);
        sack.addChild(e);
      } else {
        e.setLocalPosition(...part.at);
        root.addChild(e);
      }
    }
    self.app.root.addChild(root);
    dummy = { root, sack };
    self.strawDummies.set(p.id, dummy);
  }
  dummy.root.setLocalScale(pc.Vec3.ONE);
  dummy.root.setPosition(p.x, groundHeight(p.x, p.z, self.map), p.z);
  // -z faces the lane, the way the stand-in looks.
  dummy.root.setEulerAngles(0, -p.yaw * pc.math.RAD_TO_DEG, 0);
  const blow = p.recentDamage?.at(-1);
  const kind = !blow
    ? undefined
    : blow.weapon === "Bayonet charge"
      ? "charge"
      : blow.weapon === "Rifle butt" || blow.weapon === trenchClub
        ? "butt"
        : "bayonet";
  const { swing, twist } = strawDummySwing(blow ? tick - blow.tick : -1, kind);
  // Positive swing carries the sack's foot toward the frame's back (+z).
  dummy.sack.setLocalEulerAngles(-swing * pc.math.RAD_TO_DEG, twist * pc.math.RAD_TO_DEG, 0);
}

// reset as a job that yields after each soldier it builds, for the warm-up.
function* prepareFalls(self: Renderer, g: RenderScene): Work {
  for (const p of g.players) {
    // A man already down was made as he fell.
    if (p.hp > 0) yield* prepareFall(self, p);
    yield "soldiers";
  }
}

export function* resetSteps(self: Renderer, g: RenderScene): Work {
  self.patientShaders = self.patientInBattle;
  self.setRain(g.rain);
  self.visualWork.clear();
  self.machineGunPreview = undefined;
  self.tankView?.reset();
  self.sidecarView?.reset();
  self.batteryView?.reset();
  self.gunGhost?.root.destroy();
  self.gunGhost = undefined;
  for (const bomb of self.mortarBombs.values()) bomb.destroy();
  self.mortarBombs.clear();
  if (self.mortarRing) self.mortarRing.root.enabled = false;
  self.pendingCasualties.clear();
  self.dirtyWorldBatches?.clear();
  self.clearEnvironmentEffects();
  for (const c of self.casualties) {
    self.releaseCasualty(c);
  }
  self.casualties = [];
  self.settled = [];
  self.droppedKit = [];
  self.droppedKitDirty = true;
  self.ragdollPhysics?.destroy();
  self.ragdollPhysics = undefined;
  // Soldiers from the shader warm-up whose kit this match deploys again.
  // Their armbands are coloured from the stand-in's side, so a match seen from
  // the other side builds its own.
  const standIns =
    self.standIns?.game !== g && self.standIns?.map === self.map.id && viewerOf(self.standIns.game) === viewerOf(g)
      ? self.standIns
      : undefined;
  self.standIns = undefined;
  for (const p of g.players) dress(p.id);
  const kept = new Map<number, { root: pc.Entity; rig: SoldierRig }>();
  if (standIns) {
    for (const p of g.players)
      if (
        (p.id === standIns.game.localPlayerId) === (p.id === g.localPlayerId) &&
        standIns.kits[p.id] === standInKit(p) &&
        self.people[p.id] &&
        self.soldiers[p.id]
      )
        kept.set(p.id, { root: self.people[p.id], rig: self.soldiers[p.id] });
    for (const instance of standIns.hidden) instance.visible = true;
  } else {
    for (const mesh of self.casualtyTemplates.values()) {
      mesh.decRefCount();
      mesh.destroy();
    }
    self.casualtyTemplates.clear();
    // After the warm-up the field guns stay: they stand where this battle has them (drawEmplacements).
    for (const mesh of self.emplacementMeshes.values()) mesh.root.destroy();
    self.emplacementMeshes.clear();
  }
  emptyWardrobe(self);
  const keptRoots = new Set([...kept.values()].map((v) => v.root));
  self.activeGame = g;
  self.deathHits.clear();
  self.deathCauses?.clear();
  for (const key of Object.keys(self.soldierStats) as (keyof typeof self.soldierStats)[]) self.soldierStats[key] = 0;
  for (const e of [
    ...self.people.filter((root) => !keptRoots.has(root)),
    ...self.rings,
    ...self.projectiles.values(),
    ...self.grenades.values(),
    ...self.shells.values(),
    ...self.artilleryMarkers.values(),
    ...self.effects.map((v) => v.e),
  ])
    e.destroy();
  self.projectiles.clear();
  self.previousProjectiles.clear();
  self.grenades.clear();
  self.shells.clear();
  self.previousShells.clear();
  self.artilleryMarkers.clear();
  self.artilleryPreview = null;
  self.blastSequence = 0;
  self.cameraReaction = { pitch: 0, yaw: 0, roll: 0 };
  self.weaponFx?.clear();
  self.battleFxView?.core.clear();
  self.deathView = null;
  self.previousGrenades.clear();
  for (const smoke of self.smokeVolumes.values()) {
    smoke.sheet.destroy();
    smoke.material.destroy();
  }
  self.smokeVolumes.clear();
  self.charred.clear();
  for (const marker of self.flamePickups.values()) marker.destroy();
  self.flamePickups.clear();
  self.droppedWeapons?.destroy();
  self.droppedWeapons = undefined;
  self.people = [];
  self.actorKits.clear();
  self.rings = [];
  self.objectiveTerrainRevision = -1;
  self.effects = [];
  self.remember(g);
  self.soldiers = [];
  let built = 0;
  const standInCount = standIns ? standIns.kits.length : 0;
  for (const p of g.players) {
    const reuse = kept.get(p.id);
    if (reuse) {
      self.reuseSoldier(p, reuse.root, reuse.rig);
      if (p.id % 8 === 7) yield "soldiers";
    } else {
      self.batchGroup = self.actorBatchFor(p.id);
      yield* soldierWork(self, p);
      built++;
      yield "soldiers";
    }
    self.actorKits.set(p.id, actorKit(p));
  }
  // Merge each distinct rendered kit once during deployment, not mid-blast.
  const falls = prepareFalls(self, g);
  if (self.afterwards) self.afterwards.set("falls", falls);
  else yield* falls;
  self.batchGroup = -1;
  // Stand-ins left over or rebuilt change the batch; otherwise it is current.
  if (built || kept.size < standInCount || !standIns)
    for (const group of [...self.actorBatches, ...self.weaponBatches].sort((a, b) => a - b)) {
      self.app.batcher!.generate([group]);
      yield "soldiers";
    }
  self.boundSoldiers();
  yield "soldiers";
  // The sky, and his own hands. The textures may come later: only the cover waits for them (src/main.ts).
  if (self.lit) yield self.lit;
  yield* awaitHeldModels(g.localPlayer);
  // The player's own hands, a pose at a time so the page stays live.
  for (const [side, pose] of viewHandMeshes) {
    if (handIsLate(side, pose)) continue;
    const key = self.kitMeshes?.size;
    viewHandMesh(self, side, pose);
    if (self.kitMeshes?.size !== key) yield "soldiers";
  }
  const { primary, sidearm } = g.localPlayer?.inventory ?? {};
  yield* closeHands(self, [g.localPlayer?.weaponId, primary?.id, sidearm?.id], factionGrenade(g.localPlayer?.faction).shape);
  self.createFirstPersonRig(g.localPlayer?.faction);
  // The first step sorts every piece of ground and cover in the world, 15 to
  // 28 ms: taken here, not in the frame of the battle's first fall.
  self.terrainPhysics?.world?.step(1 / 60, 1, 1 / 60);
  for (const rig of self.soldiers) rig.reloadMagazine.setLocalScale(0, 0, 0);
  self.soldiers.forEach((rig, i) => {
    if (!rig.standIn) return;
    rig.standIn = false;
    rig.gait = undefined;
    rig.placed = undefined;
    self.people[i].setLocalScale(1, 1, 1);
  });
  self.standInWork = undefined;
  if (!standIns) self.distantSoldiers?.destroy();
  if (!standIns || !self.distantSoldiers)
    self.distantSoldiers = self.app.graphicsDevice ? new SoldierStandIns(self.app, self.modelMaterial("#ffffff", true)) : undefined;
  self.hordeView?.destroy();
  self.hordeView = self.map.horde && self.app.graphicsDevice ? new (hordeKit().HordeView)(self) : undefined;
  self.cloaks?.destroy();
  self.cloaks = undefined;
  if (self.cloaksOn && self.app.graphicsDevice) {
    self.cloaks = new CloakView(self, g.players.length + settledRules.max + rearRules.sentries * 2 + rearRules.party * 2);
    for (const p of g.players) {
      self.cloaks.prepare(p.faction);
      yield "soldiers";
    }
  }
  self.ctfMarkers.reset(g);
  for (const s of g.scoring !== "eliminations" && g.scoring !== "ctf" ? g.sectors : []) {
    const ring = new pc.Entity(s.id);
    self.app.root.addChild(ring);
    ring.setPosition(s.x, (s.y ?? groundHeight(s.x, s.z, self.map)) + (self.map.fort?.waterHeight ?? 0) + 0.04, s.z);
    // The painted ring is one mesh of 40 or 64 short strips. Each strip is
    // an entity without a render, kept for its place on the ground; the
    // mesh is rebuilt from them when they move (see drawRing). Strips 5 cm
    // high cast no shadow worth a draw.
    const segments = self.map.fort ? 40 : 64,
      radius = g.scoring === "domination" ? dominationRules.radius : 8;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const e = new pc.Entity("boundary");
      ring.addChild(e);
      e.setLocalPosition(Math.sin(a) * radius, 0, Math.cos(a) * radius);
      e.setLocalScale(self.map.fort ? 0.1 : 0.16, self.map.fort ? 0.028 : 0.05, self.map.fort ? 0.46 : 0.65);
      e.setLocalEulerAngles(0, (a * 180) / Math.PI, 0);
    }
    const strips = new pc.Entity("boundary ring");
    ring.addChild(strips);
    strips.addComponent("render", {
      meshInstances: [new pc.MeshInstance(new pc.Mesh(self.app.graphicsDevice), self.material("#d4c699"), strips)],
      castShadows: false,
      receiveShadows: true,
    });
    self.drawRing(ring);
    if (g.scoring === "domination") {
      // Short under a vault or a slung car's roof, and on a trolley that rolls under a bridge.
      const flagScale = self.map.fort || s.draw ? 0.6 : self.map.rollingStock?.some((t) => t.flag === s.id) ? 0.82 : 1;
      const pole = self.cube("flagpole", 0, 1.9 * flagScale, 0, 0.07, 3.8 * flagScale, 0.07, "#a5a697", false, ring);
      if (pole.render) pole.render.batchGroupId = self.flagpoleBatch;
      // A hanging cloth instead of a board: limp under the fort's vaults,
      // lifted a little by the wind outdoors.
      // Outdoors it flies downwind and ripples in the map's wind (src/wind.ts).
      const clothMesh = self.flagMesh(1.3, 0.75 * flagScale, self.map.fort ? 56 : flagDroop(self.wind));
      const flag = new pc.Entity("flag cloth");
      flag.addComponent("render", {
        meshInstances: [new pc.MeshInstance(clothMesh, self.flagMaterial(flagColor("neutral", self.map)), flag)],
        castShadows: false,
      });
      ring.addChild(flag);
      flag.setLocalPosition(0.035, 3.475 * flagScale, 0);
      if (!self.map.fort) flag.setLocalEulerAngles(0, self.downwindYaw, 0);
    } else self.cube("beacon", 0, 1, 0, 0.25, 2, 0.25, "#d4c699", false, ring);
    self.rings.push(ring);
    yield "soldiers";
  }
}
