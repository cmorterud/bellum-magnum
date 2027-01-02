import { readyForReturn } from "./render/graphics-return";
import { type Lamp, nightField } from "./night";
import type { RenderScene } from "./render/scene";
import type { Afterwards } from "./render/afterwards";
import { installNearShadowFilter } from "./engine/render/shadow-filter";
import { installSkipUnseenLight } from "./engine/render/skip-unseen-light";
import { TintFolding } from "./engine/render/tint-folding";
import type { PuffSheet } from "./engine/render/puff-sheet";
import { InstancedCasters } from "./engine/render/instanced-casters";
import type { JoinedMeshes } from "./engine/render/joined-meshes";
import { skipFirstBatch } from "./engine/render/batch-ids";
import { installBufferPages } from "./engine/render/buffer-pages";
import { installCascadeMerge } from "./engine/render/cascade-merge";
import { installPlainerShapes } from "./engine/render/far-shapes";
import { installKeptBatches } from "./engine/render/kept-batches";
import { installBatchBasics } from "./render/batch-basics";
import { PieceWork } from "./render/piece-work";
import { SpareTime } from "./render/spare-time";
import { giveBackOnLeaving } from "./engine/render/leave-memory";
import type { KeptPieces } from "./engine/render/kept-pieces";
import { noteBreaches, relightRooms } from "./render/relight";
import type { GroundWorker } from "./ground-worker/client";
import type { SoldierClass } from "./soldier-classes";
import type { RememberedPose } from "./soldier-look";
import type { Emplacement, Placement } from "./emplacements";
import type { FieldGunModel } from "./field-gun-stats";
import { TankView } from "./tank-render";
import type { SidecarView } from "./sidecar-render";
import type { CarStepFrame } from "./car-boarding";
import type { CloseGesture } from "./battle-close";
import type { CoopGesture } from "./coop/salute";
import type { Snapshot } from "./coop/protocol";
import type { ArchitectureSurface } from "./architecture-geometry";
import type { ZeppelinRaidView } from "./zeppelin-raid-view";
import type { ChargeView } from "./cavalry/view";
import type { FlightView } from "./flight/view";
import type { sisterFireSites, RaidRound } from "./zeppelin-raid";
import type { FaceInsets } from "./zeppelin-light";
import type { Quality } from "./graphics-quality";
import { lookFor, type MapLook } from "./map-look";
import type { DeathView } from "./combat-feedback";
import type { ArchitecturalTexture } from "./architecture-surfaces";
import type { clothGeometry, MistBank } from "./atmosphere";

// How bright a fresh flare's light is; tuned on a real GPU.
import type { BillboardBuffer } from "./engine/render/billboards";
import type { GasView } from "./gas-view";
import type { WireBelts } from "./render/wire-belts";
import type { PropFollow } from "./prop-follow";
import type { Footing } from "./prop-settle";
import type { RevetmentStyle } from "./trench-dressing";
import type { ResolvedDepthCameraFrame } from "./camera-frame-depth";
import type { DynamicResolution } from "./engine/render/dynamic-resolution";
import { type TerrainBlocks, boxesGeometry } from "./engine/render/terrain-blocks";
import type { ModelSurface } from "./model-surfaces";
import { VisualWorkQueue } from "./engine/render/visual-work";
import { SceneryBatches } from "./engine/render/scenery-batches";
import type { DroppedKit } from "./settled-casualties";
import type { Cloak, CloakView } from "./render/cloaks";
import type { RearFigure } from "./rear-figures";
import type { DeathCause } from "./death-style";
import { fetchWantedMoves, type RecordedMoves } from "./render/recorded-motion";
import { deathSequenceEnabled, type DeathFrame } from "./death-sequence";
import type { GripShift } from "./grip-shift";
import { shownTeam, viewerOf } from "./team-colors";
import { CtfMarkers } from "./ctf-render";
import type { FactionId } from "./loadouts";
import { installToneCurve, toneCurveFor } from "./engine/render/tone-curve";
import type { ContactBlobs, BlobCaster } from "./engine/render/contact-blobs";
import type { CloudLayer } from "./cloud-layer";
import { installHeightFog, type heightFogFor, heightFogEnabled } from "./height-fog";
import { hasSwitch, onUnlessOff, visualSwitch } from "./visual-switches";
import { installEarlySubmit } from "./engine/render/early-submit";
import { finish, runSliced, type SliceOptions, type Work } from "./engine/sliced-work";
import { SurfaceBaker } from "./surface-bake";
import type { CharacterShape } from "./character-geometry";
import type { KitPiece } from "./blender-soldier";
import type { RagdollPhysics, Ragdoll } from "./ragdoll";
import type { RifleShape } from "./rifle-geometry";
import type { WeaponSurface } from "./weapon-surfaces";
import { armLengths } from "./weapons";
import type { reloadMotion } from "./soldier-presentation";
import type { SurfaceKind } from "./battlefield-look";
import { maxDebris, type DebrisKind } from "./environment-effects";
import { DebrisField } from "./debris-field";
import type { DebrisView } from "./debris-view";
// Metres from the camera within which a bullet strike puffs, and leaves chips.
// Fort Vaux lamps and daylight shafts, lifted 2026-12-06 because the fort read
// too dark; the look's ambient and exposure went up with them (map-look.ts).
import { boxMaterial, groundMaterial, impactDebris } from "./impact-surface";
import { KitCollapseView } from "./kit-collapse-view";
import { RainView } from "./rain-view";
import type { SnowView } from "./snow-view";
import type { campChimneys } from "./camp-life";
import type { FortDustView } from "./fort-dust-view";
import type { HeatSeaView } from "./heat-sea-view";
import type { TrackSegment } from "./ypres-dressing";
import { type SoldierStandIns, standInRules } from "./soldier-standins";
import type { WeaponFx } from "./weapon-fx";
import { BattleFx, earthTint, type BlastKind } from "./battle-fx";
import type { BatteryView } from "./battery-render";
import type { SetPieces } from "./render/set-pieces";
import * as pc from "playcanvas";
import { installLateUpload } from "./engine/render/late-upload";
import { glFence, QuietMoment, type PendingShader } from "./engine/render/quiet-moment";
import { timeBatchRebuilds } from "./engine/render/batch-timing";
import { installDrawRuns } from "./engine/render/draw-runs";
import { installLeanPasses } from "./render/lean-passes";
import { installShadowProxies, shadowProxyRules } from "./engine/render/shadow-proxies";
import { StillCasters, stillCasterRules } from "./engine/render/still-casters";
import { createPhysicsWorld, TerrainPhysics } from "./physics";
import { runtimeMap, type Destructible, type DestructionChange, type Crater } from "./destruction";
import { CraterMarkIndex, craterMarkRules } from "./crater-marks";
import type { TerrainGeometryCache, TerrainGeometry } from "./terrain-geometry";
import type { FoliageShape } from "./foliage";
import type { GroundScatterView } from "./scatter-render";
import type { ForestShape } from "./forest-geometry";
import { SkyLifeView } from "./sky-life-view";
import type { Aircraft } from "./sky-life";
import { flagDroop, mapWind, type SwayKind, type Wind } from "./wind";
import { testYard, groundHeight, moveOnMap, type MapDefinition, type Box, type CanalCrossing } from "./map";
import type { Mantle, Event, Soldier, Team } from "./sim-types";
import type { Vec, V3 } from "./engine/vec";
import { mapTraits } from "./map-traits";
import {
  buildMapSteps,
  buildTrenchTerrain,
  worldBatch,
  buildBackdrop,
  buildDeadZoneForest,
  drawables,
  shadowCasters,
  paintedMaterial,
  glowMaterial,
  revetmentMaterial,
  buildNoMansLand,
  buildWireBelts,
  sumpWater,
  buildTrenchDressing,
  buildBoundaryWire,
  buildCanal,
  buildCoast,
  buildLogs,
  buildGroundDressing,
  placeLandmark,
  drawStrawDummy,
  resetSteps,
  setMap,
} from "./render/battlefield";
import {
  rebuildTerrainPatch,
  flushTerrainWork,
  startGroundWorker,
  settleProps,
  uploadTerrainPatch,
  clearEnvironmentEffects,
  finishTreeFall,
  startTreeFall,
  shedCrown,
  spawnDebris,
  groundDebris,
  drawEnvironmentEffects,
  liftDestructible,
  buildDestructible,
  buildBrokenBoard,
  buildBrokenLining,
  updateWorld,
  applyWorldChange,
  markCrater,
  drawFreshCraters,
  buildDuckboardTracks,
  queueWorldBatch,
  flushWorldBatches,
} from "./render/destruction";
import { askWorkers, hangPictures } from "./render/ask-workers";
import { airshipKit, fortKit } from "./render/map-models";
import {
  lightenBasicComputer,
  buildNight,
  billboards,
  beginBillboards,
  endBillboards,
  buildAtmosphere,
  drawAtmosphere,
  drawNight,
  drawBackdrop,
  applyLook,
  applyLookSteps,
  applyMatchLight,
  rebakeSkyWork,
  buildSkySteps,
  type SkyFaces,
  applyTone,
  cloudCover,
  cloudTexture,
  clouds,
  drawClouds,
  applyFog,
  setEarthDetailRange,
  setQuality,
  resolutionFrame,
  eyeFrame,
  setPixelRatio,
  drawSkyLife,
} from "./render/sky-light";
import {
  drawCampSmoke,
  drawContactBlobs,
  drawWeaponHeat,
  drawSmoke,
  drawArtillery,
  blastEffect,
  blastMarks,
  drawProjectiles,
  effect,
  impactEffect,
  fx,
  muzzleEffect,
  heatGlow,
  showHeat,
} from "./render/effects";
import { drawGrenades } from "./render/thrown-bombs";
import {
  texture,
  prepareSurface,
  prepareBreakageSurfaces,
  collectBakedSurfaces,
  vehicleMaterial,
  surfaceMaterial,
  dustMaterial,
  faceCamera,
  material,
  wireMaterial,
  cube,
  forestPart,
  setWindUniforms,
  windMaterial,
  windPrimitive,
  swayPrimitive,
  flagMaterial,
  flagMesh,
  modelMesh,
  type MeshNumbers,
  modelMaterial,
  gripHand,
  poseGasMask,
  createGasView,
  applyModelDetail,
  organic,
  weaponMaterial,
  riflePart,
  scatterMaterial,
} from "./render/materials";
import {
  deathCamera,
  createFirstPersonRig,
  handsOnMachine,
  drawFirstPerson,
  showMud,
  poseFlagCarry,
  poseCarHands,
  carStep,
  poseCarStep,
  gripStaff,
  flagStaffFrame,
  viewStaffFrame,
  drawFlagHands,
  drawMantleHands,
  showViewClips,
} from "./render/first-person";
import { showWounds } from "./render/wound-patches";
import {
  easeLocalHandover,
  createSoldier,
  swapWeapon,
  buildWeapon,
  reuseSoldier,
  mergeRigidParts,
  boundSoldiers,
  mergeSoldierKit,
  castTorsos,
  wetKit,
} from "./render/soldier-build";
import { scheduleShadowCascades } from "./render/shadow-schedule";
import {
  poseArm,
  alignGripHand,
  poseGestureWrist,
  drawRearFigures,
  shiftGrip,
  poseGripShift,
  poseIdleLife,
  poseMantle,
  keepCarryInReach,
  attachSupportArm,
  groundShape,
  plantFeet,
  animateSoldier,
} from "./render/soldier-pose";
import {
  ragdollPose,
  settleCasualty,
  dropKit,
  drawSettled,
  releaseCasualty,
  poseDeathFall,
  poseCasualtyCare,
  drawStretchers,
  queueCasualty,
  retainCasualty,
  buildCasualty,
  bakeStandIn,
  casualtyMesh,
  blastCasualties,
  drawCasualties,
} from "./render/casualties";
import { draw, drawGroundScatter } from "./render/frame";
import { warmShadersWork } from "./render/warm-up";
import {
  buildMortar,
  buildFieldGun,
  fieldGunViewMaterial,
  setFieldGunView,
  fieldGunPaintMaterial,
  buildEmplacement,
  drawFieldGun,
  drawEmplacements,
  drawMortarBombs,
  ringMaterial,
  drawMortarRing,
  bakeWeapon,
} from "./render/emplacements";
import { drawDroppedWeapons, type DroppedWeapons, weaponTemplate, type WeaponCarried } from "./render/dropped-weapons";
import {
  color,
  actorBatchGroups,
  weaponBatchGroups,
  takenBatchGroups,
  type SoldierRig,
  type FallingTree,
  type FirstPersonRig,
  type EmplacementMesh,
  type CascadeSphere,
} from "./render/shared";

// Whether a shadow cascade is redrawn on a given frame: the first always, the
// second on odd frames, the third on every fourth, later ones every eighth.
// The engine fits each cascade to the slice of the view it covers, so a
// cascade left over from an earlier frame covers where the camera looked
// then. Once the view has turned or moved further than this since a cascade
// was drawn, the edge of the slice falls outside its map and walls and floors
// there flicker between lit and shaded as the player turns (2026-12-13): such
// a cascade is drawn again this frame, whatever its turn in the rota.
// How often a soldier's limbs are posed, in frames, and whether it is in view.
// Near soldiers are posed every frame. In view, one beyond 30 m is posed every
// other frame and one beyond 75 m every third: at those ranges a limb moves
// less than a pixel between frames. A soldier the camera cannot see is posed
// one frame in four. Through a scope everything in view is posed every frame.
// (dx, dy, dz) is the soldier relative to the eye; `look` is the view direction.
// Objective beacons outside Domination keep their bright signal colours.
// A soldier's weapon is hidden by scale, never by `enabled`: switching a
// batched part off or on takes it out of or puts it into the soldiers' batch,
// and every such change rebuilds the whole batch (100+ ms at 64 a side).
// Scratch for leg IK, reused for every soldier each frame (no garbage per leg).
// The carry's turn in the rifle's own frame: yaw, then pitch, then roll.
// Rooms baked again after a breach: wait this long after the last hit on
// the building, then rebuild this many of its pieces per frame.
// Where the free hand presses a wound, in the upper body's space (reused).
// What a soldier's built model depends on, to match warm-up soldiers to a match's.
// ANZAC soldiers differ by hat and by shorts, which follow their face.
// Where a clip reload holds the rifle in the first-person view, as offsets
// from the hip position (metres) and angles (degrees) while the hands work.
// Degrees the planted hands tip down from the line of sight.
// A clip's pieces in the first-person view, with the scales they were built at.
// A clip standing in the receiver guides: its rounds point up the barrel and
// stack downward from the bridge (local x to the rifle's down, local y forward).
// The vertex stream that carries each vertex's wind sway (src/wind.ts).
// How far rising smoke leans downwind, per metre of rise, where it rises.

export class Renderer {
  app: pc.Application;
  camera: pc.Entity;
  cameraReaction = { pitch: 0, yaw: 0, roll: 0 };
  // Muzzle blast, smoke, heat and brass (src/weapon-fx.ts), rebuilt with the map's look.
  weaponFx?: WeaponFx;
  battleFxView?: BattleFx;
  // The last draw tick whose flak bursts were drawn (src/flak.ts).
  flakSeen = -1;
  // The Zeppelin's turning propellers, the raid's sky and its tracer rounds.
  zeppelinProps: pc.Entity[] = [];
  zeppelinInsets?: Map<string, FaceInsets>;
  zeppelinExhausts: { x: number; y: number; z: number }[] = [];
  exhaustAt = 0;
  zeppelinRaid?: ZeppelinRaidView;
  // The country and the machines of a mission flown in aeroplanes (src/flight/).
  flightView?: FlightView;
  eyePlane?: import("./render/eye-plane").EyePlaneView;
  chargeView?: ChargeView;
  wingHands?: import("./render/wing-hands").WingHands; // his hands on the aeroplane's wing, on the way in to the airship
  raidRoundsBuffer: RaidRound[] = [];
  raidFlakSeen = -1;
  raidBurstShown = false;
  raidFireSites: ReturnType<typeof sisterFireSites> = [];
  battleFxKey = "";
  // Aircraft and rats (src/sky-life.ts); ?skyLife=0 turns them off.
  skyLifeView?: SkyLifeView;
  skyLifeKey = "";
  skyLifeSoldiers: { x: number; y: number; z: number }[] = [];
  skyLifeOn = true;
  battlePlanes: Aircraft[] = [];
  // Room light through breaches (polish D8): each kit piece's baked-light
  // model key, meshes of superseded bakes (freed after the next batch
  // flush), buildings waiting to be baked again and when, and the pieces
  // queued to be rebuilt a few per frame.
  pieceModelKeys?: Map<string, string>;
  retiredMeshes?: string[];
  keptBatches?: ReturnType<typeof installKeptBatches>;
  relightDue = new Map<string, number>();
  relightQueue: string[] = [];
  relightWaited = 0;
  // Kit pieces baked again for a breach, for the render review.
  roomRelights = 0;
  fireSites: { id: number; x: number; y: number; z: number; flame: number; smoke: number; embers: number }[] = [];
  // Render review: hold the sky at this many seconds of match time.
  skyLifeTime?: number;
  weaponFxKey = "";
  frameDt = 1 / 60;
  fpMuzzle?: { at: V3; dir: V3 };
  heatGlowMaterial?: pc.StandardMaterial;
  deathView: DeathView | null = null;
  // The player's own death, seen from the eye (src/death-sequence.ts): this
  // frame's screen and sound values for the page, null while alive.
  deathFrame: DeathFrame | null = null;
  // Off with `?deathcam=0` or Reduce motion and flashes (src/app/frame.ts sets it).
  deathSequenceOn = deathSequenceEnabled();
  // Strides and steps recorded from people, once fetched; off unless asked for (src/render/recorded-motion.ts).
  recordedMoves?: RecordedMoves;
  // Where the living eye last was, for the fall to start from.
  livingEye?: { x: number; y: number; z: number; yaw: number; pitch: number; roll?: number; ground: number };
  // Where the eye was when he was put down (Soldier.downed.since), as a drop from standing.
  downedEye?: { since: number; drop: number };
  deathAgeSeen = 0;
  // The player's own body, hidden while the eye is in its head.
  localCorpse?: (typeof this.casualties)[number];
  // README set pieces (tools/readme-media.mjs): a free camera, in world
  // metres, that replaces the player's view; the first-person rig is hidden.
  filmCamera: { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov: number } | null = null;
  // A living teammate the camera follows while the player waits to come back (src/spectate.ts).
  spectating: number | null = null;
  // Their look, eased: soldiers turn 30 times a second, a step at a time.
  watchedLook?: { id: number; yaw: number; pitch: number };
  boardBatch = -1;
  boardVisuals: { root: pc.Entity; x: number; z: number; broken?: pc.Entity }[] = [];
  people: pc.Entity[] = [];
  soldiers: SoldierRig[] = [];
  // The shader warm-up's deployment, hidden but kept: Begin reuses each
  // soldier whose kit matches instead of building it again.
  standIns?: { game: RenderScene; map: string; kits: string[]; hidden: pc.MeshInstance[] };
  firstPersonRig?: FirstPersonRig;
  ragdollPhysics?: RagdollPhysics;
  /** Open canopies by soldier (src/render/parachute.ts). */
  parachutes = new Map<number, pc.Entity>();
  casualtyTemplates = new Map<string, pc.Mesh>();
  pendingCasualties = new Map<
    number,
    {
      rig: SoldierRig;
      blasts: { at: pc.Vec3; radius: number; power: number }[];
    }
  >();
  get localPlayerId() {
    return this.activeGame?.localPlayerId ?? 0;
  }
  activeGame?: RenderScene;
  // Armbands and recognition bands use the player's colours: own side blue, enemy red.
  shownTeam(p: { team: Team }) {
    return shownTeam(p.team, this.activeGame ? viewerOf(this.activeGame) : "blue");
  }
  deathHits = new Map<number, pc.Vec3>();
  // The last hits on each soldier, to pick how he falls if they kill him.
  deathCauses = new Map<number, DeathCause & { ticks: number[] }>();
  rings: pc.Entity[] = [];
  // Capture the flag's stands, drop points and flags, in their own module.
  ctfMarkers = new CtfMarkers(this);
  // Built lazily: renderer tests make bare renderers without field initialisers.
  carrierIds?: Set<number>;
  get flagCarriers() {
    return (this.carrierIds ??= new Set<number>());
  }
  objectiveTerrainRevision = -1;
  effects: { e: pc.Entity; life: number }[] = [];
  fallingTrees: FallingTree[] = [];
  // Flying and fallen chips, drawn instanced (src/debris-view.ts).
  debris = new DebrisField(maxDebris);
  debrisView?: DebrisView;
  // Failing kit-building pieces leaning, falling and raising dust (src/kit-collapse-view.ts).
  kitCollapseView?: KitCollapseView;
  get kitCollapse() {
    return (this.kitCollapseView ??= new KitCollapseView({
      device: this.app.graphicsDevice,
      root: this.app.root,
      map: this.map,
      wind: this.wind,
      camera: () => this.camera.getPosition(),
      take: (id) => this.liftDestructible(id),
      debris: (at, kind, count, seed, options) => this.debris.spawn(at, kind, count, seed, options),
      debrisKind: (b) => impactDebris(boxMaterial(b, this.map)) ?? "stone",
      dustMaterial: (hex) => this.dustMaterial(hex),
      view: () => this.camera,
    }));
  }
  materials = new Map<string, pc.StandardMaterial>();
  tintFolding?: TintFolding;
  torsoShadows?: InstancedCasters;
  // The shape each far torso casts, and the one its kit's faces share.
  torsoShapes = new WeakMap<pc.Mesh, pc.Mesh>();
  farTorsos = new Map<string, pc.Mesh>();
  architecturalModels?: Map<string, { surface: ArchitectureSurface; meshKey: string }[]>;
  coastalSea?: { water: pc.StandardMaterial; foam: pc.StandardMaterial; time: number; pending: number };
  swingSpans: { crossing: CanalCrossing; pivot: pc.Entity; angle: number }[] = [];
  // Intact and cut no-man's-land wire, rebuilt when a blast cuts a segment.
  wireBelts?: WireBelts;
  // Ground mist, brazier and crater smoke, and cloth on the wire.
  atmosphere?: {
    root: pc.Entity;
    banks: MistBank[];
    sites: Vec[];
    fieldMist: { buffer: BillboardBuffer; mesh: pc.Mesh };
    trenchMist: { buffer: BillboardBuffer; mesh: pc.Mesh };
    brazierSmoke: { buffer: BillboardBuffer; mesh: pc.Mesh };
    craterSmoke: { buffer: BillboardBuffer; mesh: pc.Mesh };
    smoulders: { at: V3 | null; bornAt: number }[];
    cloth: ReturnType<typeof clothGeometry>;
    clothMesh: pc.Mesh;
  };
  // Balloons, smoke columns, distant bursts and flares beyond the terrain edge.
  backdrop?: {
    life: pc.Entity;
    balloons: pc.Entity[];
    smoke: { buffer: BillboardBuffer; mesh: pc.Mesh };
    flashes: { glow: pc.Entity; plume: pc.Entity; glowMaterial: pc.StandardMaterial; plumeMaterial: pc.StandardMaterial }[];
    flares: { glow: pc.Entity; material: pc.StandardMaterial }[];
  };
  textures = new Map<string, pc.Texture>();
  kitMeshes = new Map<string, pc.Mesh>();
  look!: MapLook;
  sun!: pc.Entity;
  frame?: ResolvedDepthCameraFrame;
  quality: Quality = "medium";
  blastSequence = 0;
  previous: RememberedPose[] = [];
  casualties: {
    entity: pc.Entity;
    mesh: pc.Mesh;
    skins: pc.SkinInstance[]; // his own first, then that of what he holds
    ragdoll: Ragdoll;
    poseVersion?: number;
    bones: pc.Entity[];
    x: number;
    z: number;
    age: number;
    // Whose body it is.
    id?: number;
    // For settling it when its time is up (src/settled-casualties.ts).
    settle?: { key: string; seed: number; helmet: string; pelvis: number; torso: number; legs: number[] };
    // His cloak, until it is laid over him for good.
    cloak?: Cloak;
  }[] = [];
  // Bodies frozen where they lay, drawn as stand-in instances, and the
  // helmets and rifles left on the ground (one merged mesh).
  settled: { key: string; torso: pc.Mat4; left: pc.Mat4; right: pc.Mat4 }[] = [];
  droppedKit: DroppedKit[] = [];
  droppedKitEntity?: pc.Entity;
  droppedKitDirty = false;
  soldierStats = {
    collapses: 0,
    remnants: 0,
    expired: 0,
    evicted: 0,
    peakRemnants: 0,
    settled: 0,
  };
  mapBatch = -1;
  // Soldiers' bodies share one dynamic batch; their carried weapons go in a
  // few small groups of their own, by soldier id. A weapon change swaps only
  // the weapon (swapWeapon) and regenerates only its weapon group: rebuilding
  // the whole 128-soldier batch cost a 100-200 ms frame each time.
  actorBatches: number[] = [];
  shadowProxies?: { groups: number; proxies: number };
  // Shadows of the ground and still scenery, drawn together
  // (src/engine/render/still-casters.ts); ?stillcasters=0 draws each alone.
  stillCasters: StillCasters;
  bufferPages?: ReturnType<typeof installBufferPages>;
  weaponBatches: number[] = [];
  // Weapons built during the battle, taken from the ground or a new kit: apart,
  // so that adding one makes only the few of its own group again.
  flagpoleBatch = -1;
  takenBatches: number[] = [];
  actorBatchFor(id: number) {
    return this.actorBatches?.length ? this.actorBatches[id % this.actorBatches.length] : -1;
  }
  weaponBatchFor(id: number) {
    return this.weaponBatches?.length ? this.weaponBatches[id % this.weaponBatches.length] : -1;
  }
  takenBatchFor(id: number) {
    return this.takenBatches?.length ? this.takenBatches[id % this.takenBatches.length] : this.weaponBatchFor(id);
  }
  isActorBatch(group: number) {
    if (!this.actorBatches?.length) return group === -1;
    return this.actorBatches.includes(group) || !!this.weaponBatches?.includes(group) || !!this.takenBatches?.includes(group);
  }
  drawCount = 0;
  // Set when the simulation changed the world since the last frame was drawn,
  // and whether the last frame rebuilt terrain (so this one owes visual work).
  worldChanged = false;
  visualTurn = false;
  coverBatch = -1;
  batchGroup = -1;
  sceneryBatches?: SceneryBatches;
  projectiles = new Map<number, pc.Entity>();
  previousProjectiles = new Map<number, V3>();
  grenades = new Map<number, pc.Entity>();
  previousGrenades = new Map<number, V3>();
  artilleryPreview: { target: Vec; valid: boolean } | null = null;
  // Field glasses at the eye, 0 lowered to 1 raised (src/field-glasses.ts).
  glasses = 0;
  // Knocked off his feet by a blast, 0..1 (src/app/shell-shock-view.ts).
  knock = 0;
  artilleryMarkers = new Map<number, pc.Entity>();
  shells = new Map<number, pc.Entity>();
  smokeVolumes = new Map<number, { sheet: PuffSheet; material: pc.StandardMaterial }>();
  previousShells = new Map<number, V3>();
  mapRoot!: pc.Entity;
  // Built the first time a gas shell cloud is drawn.
  gasView?: GasView;
  worldParent?: pc.Entity;
  terrainPhysics = new TerrainPhysics();
  terrainGeometryCache?: TerrainGeometryCache;
  // Reshapes the ground off the page's thread once it is started (main.ts).
  groundWorker?: GroundWorker;
  visualWork = new VisualWorkQueue();
  pieceWork = new PieceWork();
  // Terrain patches reshaped by explosions, rebuilt a few per frame.
  terrainWork = new Set<string>();
  /** Set behind the loading cover: what can wait for the start button goes here (src/render/afterwards.ts). */
  afterwards?: Afterwards;
  /** Behind the cover: the sky and the player's hands, and then the last textures, still on their way from the workers when the battlefield stands. */
  lit?: Promise<void>;
  pictures?: Promise<void>;
  // Each 8 m patch keeps its entity for the collider; the ground is drawn
  // in 32 m blocks (src/engine/render/terrain-blocks.ts).
  terrainPatches = new Map<string, { entity: pc.Entity; data?: TerrainGeometry }>();
  // Polish D4: spray and scorch each crater leaves (src/crater-marks.ts),
  // painted into the patches it reaches; the newest scorch fades in the shader.
  craterMarks = new CraterMarkIndex();
  freshCraters: { crater: Crater; bornAt: number }[] = [];
  freshCraterUniform = new Float32Array(craterMarkRules.freshSlots * 4);
  freshCratersShown = false;
  simSeconds = 0;
  terrainBlocks?: TerrainBlocks;
  objectVisuals = new Map<string, pc.Entity>();
  objectStates = new Map<string, string>();
  waterMeshes: pc.Mesh[] = [];
  gaitFlood?: number; // The Ypres flood level this frame when it rains, for the waders' gait.
  // Rain over the maps that have weather, when the match turns it on (src/weather.ts).
  rainView?: RainView;
  snowView?: SnowView;
  fortLamps: {
    pivot: pc.Entity;
    light: pc.LightComponent;
    glass: pc.Entity;
    glow: pc.Material;
    intensity: number;
    seed: number;
  }[] = [];
  fortDust?: FortDustView;
  heatView?: HeatSeaView;
  // Distant soldiers drawn as instanced stand-ins.
  distantSoldiers?: SoldierStandIns;
  // While the shader warm-up draws, nothing is left out for being out of view.
  warming = false;
  // Trench cloaks (src/render/cloaks.ts); ?cloaks=0 leaves them, and puts the packs they cover back.
  cloaks?: CloakView;
  hordeView?: import("./render/horde-view").HordeView;
  cloaksOn = onUnlessOff("cloaks");
  // Near-camera grass, stones, brass and litter (src/ground-scatter.ts).
  groundScatter?: GroundScatterView;
  // Milliseconds a frame may spend placing scatter; the shader warm-up fills
  // the whole ring at once.
  scatterBudget = 1.5;
  spare = new SpareTime();
  groundScatterOn = true;
  raining = false;
  dryPonds?: pc.MeshInstance;
  // Trench dressing props that settle on shelled ground (src/prop-follow.ts),
  // one mesh per chunk, and the lone pieces (lanterns, embers, signboards) that
  // move with the ground under them or go.
  propFollow?: PropFollow;
  propMeshes?: JoinedMeshes;
  propPieces: { entity: pc.Entity; footing: Footing; y: number; gone?: boolean }[] = [];
  propStrands: {
    mesh: pc.Mesh;
    primitive: number;
    positions: Float32Array;
    hideOn: "gone" | "changed";
    spans: { start: number; count: number; footing: Footing[]; gone?: boolean }[];
  }[] = [];
  groundDecor: {
    root: pc.Entity;
    x: number;
    z: number;
    radius: number;
    batched?: boolean;
  }[] = [];
  constructor(
    public canvas: HTMLCanvasElement,
    public map: MapDefinition = testYard,
    quality: Quality = "medium",
    // Leave the battlefield unbuilt; buildGradually builds it in slices.
    options: { deferBuild?: boolean } = {},
  ) {
    map = this.map = runtimeMap(map);
    fetchWantedMoves((moves) => (this.recordedMoves = moves));
    this.app = new pc.Application(canvas, {
      physicsWorld: createPhysicsWorld(),
      graphicsDeviceOptions: {
        deviceTypes: [pc.DEVICETYPE_WEBGL2],
        antialias: true,
      },
    });
    // Each cost a draw in the picture and in every shadow map: 20 a frame on Spring Offensive.
    this.flagpoleBatch = this.app.batcher!.addGroup("flagpoles", true, 1000).id;
    this.boardBatch = this.app.batcher!.addGroup("trench duckboards", false, 200).id;
    this.mapBatch = this.app.batcher!.addGroup("static map", false, 200).id;
    this.coverBatch = this.app.batcher!.addGroup("destructible cover", false, 200).id;
    this.actorBatches = Array.from(
      { length: actorBatchGroups },
      (_, i) => this.app.batcher!.addGroup(i ? `articulated soldiers ${i + 1}` : "articulated soldiers", true, 200).id,
    );
    this.weaponBatches = Array.from(
      { length: weaponBatchGroups },
      (_, i) => this.app.batcher!.addGroup(`soldier weapons ${i + 1}`, true, 200).id,
    );
    this.takenBatches = Array.from(
      { length: takenBatchGroups },
      (_, i) => this.app.batcher!.addGroup(`taken weapons ${i + 1}`, true, 200).id,
    );
    installBatchBasics(this.app, map);
    giveBackOnLeaving(this.app.graphicsDevice);
    readyForReturn(this);
    if (onUnlessOff("lateupload")) installLateUpload(this.app.graphicsDevice); // sent when first drawn
    // Static batches share large buffers, and those of one material are drawn
    // together (src/engine/render/buffer-pages.ts, draw-runs.ts); ?drawruns=0
    // for buffers and a draw each.
    if (onUnlessOff("drawruns")) {
      this.bufferPages = installBufferPages(this.app.graphicsDevice, this.app.batcher!);
      installDrawRuns(this.app);
    }
    installLeanPasses(this);
    // Soft PCF5 sun-shadow edges near the eye only, PCF3 beyond (src/engine/render/shadow-filter.ts).
    if (onUnlessOff("pcfnear")) installNearShadowFilter(this.app.graphicsDevice);
    // No shadow reads on faces turned from the sun, no sharp sky on dull ones (src/engine/render/skip-unseen-light.ts).
    if (onUnlessOff("skipunseen")) installSkipUnseenLight(this.app.graphicsDevice);
    // Static batches cast shadows through one merged depth mesh per group
    // (src/engine/render/shadow-proxies.ts); ?shadowproxies=0 for the old casters.
    this.stillCasters = new StillCasters(this.app, onUnlessOff("stillcasters") ? stillCasterRules : { vertices: 0, indices: 0 });
    if (onUnlessOff("shadowproxies"))
      this.shadowProxies = installShadowProxies(this.app, this.app.batcher!, shadowProxyRules, this.stillCasters);
    // Colours of one scenery material share a batch through vertex colours
    // (src/engine/render/tint-folding.ts); ?tintfold=0 keeps one batch per colour.
    if (onUnlessOff("tintfold")) {
      this.tintFolding = new TintFolding(this.app.graphicsDevice);
      this.tintFolding.install(this.app.batcher! as unknown as Parameters<TintFolding["install"]>[0]);
    }
    // Trees cast, and walls are drawn from afar, with fewer triangles (src/engine/render/far-shapes.ts); ?coarseshadows=0, ?farshapes=0.
    installPlainerShapes(this.app, onUnlessOff);
    // Trunks and limbs share a batch though limbs cast only near the eye
    // (src/engine/render/cascade-merge.ts); ?cascademerge=0 keeps them apart.
    if (onUnlessOff("cascademerge")) installCascadeMerge(this.app.graphicsDevice, this.app.batcher!);
    // A static batch none of whose parts changed is not made again
    // (src/engine/render/kept-batches.ts); ?keptbatches=0 makes them all.
    if (onUnlessOff("keptbatches")) this.keptBatches = installKeptBatches(this.app.batcher!);
    timeBatchRebuilds(this.app.batcher!);
    if (map.terrain || map.fort) this.sceneryBatches = new SceneryBatches(this.app.batcher!);
    this.batchGroup = this.mapBatch;
    // Until a match is deployed, a draw whose shader is still compiling is
    // skipped for that frame instead of stalling the page until the GPU
    // driver finishes it. The briefing's
    // backdrop and the shader warm-up then never freeze the menu, and in
    // battle a shader the warm-up missed costs a few blank frames for that
    // one thing instead of a frozen page (see patientInBattle).
    const device = this.app.graphicsDevice as unknown as { setShader?: (shader: unknown, asyncCompile?: boolean) => void };
    const setShader = device.setShader?.bind(device);
    this.measureCanvasOnResize();
    // Off until a Mac shows what it gains (src/engine/render/early-submit.ts).
    if (hasSwitch("earlysubmit")) installEarlySubmit(this.app.graphicsDevice);
    // Waiting programs, and canvas resizes, are finished at the start of a
    // frame that finds the browser's command queue empty, where asking the
    // driver doesn't hold up the page (src/engine/render/quiet-moment.ts);
    // ?quiet=0 finishes them wherever they come up.
    if (onUnlessOff("quiet") && this.app.graphicsDevice.isWebGL2) {
      const tells = !!(device as { extParallelShaderCompile?: unknown }).extParallelShaderCompile;
      this.quiet = new QuietMoment(this.app.graphicsDevice, () => glFence(this.app.graphicsDevice), undefined, undefined, tells);
      this.app.on("frameupdate", () => !this.driven && this.quiet!.frameStart());
    }
    if (setShader)
      device.setShader = (shader, asyncCompile = false) => {
        const patient = asyncCompile || this.patientShaders;
        if (patient) this.quiet?.watch(shader as PendingShader);
        setShader(shader, patient);
      };
    // One grade and tone curve on every level (src/engine/render/tone-curve.ts), installed
    // before anything compiles; its uniforms follow the look every frame.
    if (visualSwitch("tonechunk")) installToneCurve(this.app.graphicsDevice as pc.GraphicsDevice);
    lightenBasicComputer(this.app.graphicsDevice, quality);
    this.app.on("update", () => this.applyTone());
    // Height fog with sun glow (src/height-fog.ts): its camera uniforms are
    // set after the frame's camera has moved.
    if (heightFogEnabled()) installHeightFog(this.app.graphicsDevice as pc.GraphicsDevice);
    this.app.on("prerender", () => this.applyFog());
    // After draw() has placed the camera for this frame.
    this.app.on("prerender", () => this.distantSoldiers?.send(this.camera, this.warming));
    this.app.on("prerender", () => this.scheduleShadowCascades());
    // Torsos of one kit cast in one draw a cascade; ?torsoshadows=0 for one each.
    if (onUnlessOff("torsoshadows")) {
      this.torsoShadows = new InstancedCasters(this.app);
      this.app.on("prerender", () => castTorsos(this));
    }
    const trenches = !mapTraits(map).testRange;
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    // Each map's mood (src/map-look.ts): sun, generated sky, fog and grade.
    this.look = lookFor(map);
    this.camera = new pc.Entity("camera");
    this.camera.addComponent("camera", { fov: 70, nearClip: 0.08 });
    this.app.root.addChild(this.camera);
    const sun = (this.sun = new pc.Entity("sun"));
    sun.addComponent("light", {
      type: "directional",
      shadowType: pc.SHADOW_PCF3,
      shadowBias: 0.25,
      normalOffsetBias: 0.05,
    });
    this.app.root.addChild(sun);
    window.addEventListener("resize", () => this.app.resizeCanvas());
    // Simulation calls collision queries synchronously; no automatic physics advancement.
    this.app.systems.rigidbody!.timeScale = 0;
    // A build behind the briefing has its surface textures baked by a worker
    // meanwhile (src/surface-bake.ts); a build in one go bakes them itself.
    if (options.deferBuild) this.surfaceBaker = new SurfaceBaker();
    const build = this.setUpSteps(quality);
    if (options.deferBuild) this.pendingBuild = build;
    else finish(build);
  }
  pendingBuild?: Work;
  surfaceBaker?: SurfaceBaker;
  // See the constructor. It stays on in battle too: a shader the warm-up did
  // not cover (a first explosion, a burning wreck) then skips its draw for a
  // few frames instead of freezing the page while the driver links it
  // (up to 800 ms on an M3). The render review turns it off in battle
  // (patientInBattle), so its frames are always whole.
  patientShaders = true;
  patientInBattle = true;
  // Behind the loading cover, with nothing to see: no draw waits for its shader,
  // even where the driver can't say when one is ready (src/render/warm-up.ts).
  gathersShaders = false;
  *setUpSteps(quality: Quality): Work {
    const asked = this.surfaceBaker?.live ? askWorkers(this, this.surfaceBaker, quality) : undefined;
    if (!asked) yield* this.applyLookSteps();
    yield "sky";
    this.setQuality(quality);
    yield "quality";
    yield* this.buildMapSteps();
    yield* hangPictures(this, asked);
    // The map's batches are all made by now (src/render/battlefield.ts).
    skipFirstBatch(this.app);
    this.app.start();
  }
  // Builds a renderer made with deferBuild in short slices, so the page keeps
  // painting and answering input meanwhile. The finished scene is the same as
  // one built in the constructor. Nothing may use the renderer until this resolves.
  async buildGradually(options: SliceOptions = {}) {
    const build = this.pendingBuild;
    if (!build) return;
    await runSliced(build, options);
    this.pendingBuild = undefined;
  }
  // The whole battlefield, as a job that yields between pieces so the page
  // can build it in slices behind the briefing (see buildGradually).
  tanks() {
    return (this.tankView ??= new TankView(
      this.app,
      (...a) => this.cube(...a),
      (c) => this.material(c),
      {
        meshMaterial: () => vehicleMaterial(this),
        fx: () => this.battle().core,
        ground: (x, z) => groundHeight(x, z, this.map),
        wet: () => groundMaterial(this.map) === "mud",
        fold: (parts) => this.tintFolding?.fold(parts, true),
      },
    ));
  }
  buildMapSteps() {
    return buildMapSteps(this);
  }
  buildTrenchTerrain() {
    return buildTrenchTerrain(this);
  }

  rebuildTerrainPatch(key: string, deferVisual = false) {
    return rebuildTerrainPatch(this, key, deferVisual);
  }
  // Rebuilds queued terrain patches, nearest the camera first: always one,
  // then more while the frame's budget lasts. A patch's geometry and collider
  // change here; its mesh is uploaded as visual work on a following frame, so
  // no single frame carries both halves. Bullets and sight lines meet the old
  // ground for the frame or two before a distant patch is rebuilt.
  startGroundWorker() {
    return startGroundWorker(this);
  }
  flushTerrainWork(budgetMs = 4, now = () => performance.now()) {
    return flushTerrainWork(this, budgetMs, now);
  }
  settleProps(patches: string[]) {
    return settleProps(this, patches);
  }
  uploadTerrainPatch(key: string, data: TerrainGeometry) {
    return uploadTerrainPatch(this, key, data);
  }
  clearEnvironmentEffects() {
    return clearEnvironmentEffects(this);
  }
  finishTreeFall(fall: FallingTree) {
    return finishTreeFall(this, fall);
  }
  startTreeFall(object: Destructible) {
    return startTreeFall(this, object);
  }
  // A standing crown that thins or loses its top sheds leaves and twigs from
  // where it hung. A tree that falls whole carries its crown down instead.
  shedCrown(object: Destructible) {
    return shedCrown(this, object);
  }
  spawnDebris(at: V3, kind: DebrisKind, count: number, seed: number, smallChips = false) {
    return spawnDebris(this, at, kind, count, seed, smallChips);
  }
  // The clods a blast throws from this map's ground.
  groundDebris() {
    return groundDebris(this);
  }
  drawEnvironmentEffects(dt: number) {
    return drawEnvironmentEffects(this, dt);
  }
  // Hand a standing piece's visual to the collapse view: out of its static
  // batch (which is rebuilt without it) and out of the world's bookkeeping.
  liftDestructible(id: string) {
    return liftDestructible(this, id);
  }
  buildDestructible(object: Destructible, batch?: number) {
    return buildDestructible(this, object, batch);
  }
  // Polish D3 PR 1: a damaged trench lining splinters and leans over the
  // floor; one blown out with its backing lies wrecked at the foot
  // (src/revetment-damage.ts). Lining never collides, so neither does this.
  buildBrokenBoard(board: { x: number; z: number }) {
    return buildBrokenBoard(this, board);
  }
  buildBrokenLining(object: Destructible) {
    return buildBrokenLining(this, object);
  }
  /** The battlefield is being built afresh, for another battle on it. */
  halfBuilt = false;
  setMap(map: MapDefinition) {
    return setMap(this, map);
  }
  updateWorld(change: DestructionChange) {
    return updateWorld(this, change);
  }
  applyWorldChange(change: DestructionChange) {
    return applyWorldChange(this, change);
  }
  // Fort Vaux under siege (polish E6): lamps swing and flicker and dust falls
  // from the vaults after each thump on the roof (src/fort-siege.ts).
  drawFortSiege(tick: number, standTo = 0, out?: readonly number[]) {
    return fortKit().drawFortSiege(this, tick, standTo, out);
  }
  // A new crater's spray reaches past the ground it cut: repaint those
  // patches from their kept geometry (no collider work), and start its scorch.
  markCrater(change: DestructionChange) {
    return markCrater(this, change);
  }
  // The shader's fresh-scorch slots: the nearest craters under a minute old.
  drawFreshCraters() {
    return drawFreshCraters(this);
  }
  // Ypres duckboard tracks (polish E4) as one vertex-coloured mesh: one draw
  // for the lot, rewritten without a stretch when a shell lands on it.
  tracks?: KeptPieces<TrackSegment>;
  buildDuckboardTracks() {
    return buildDuckboardTracks(this);
  }
  worldBatch(base: number, x: number, z: number, cell?: number) {
    return worldBatch(this, base, x, z, cell);
  }
  fortStone(
    entity: pc.Entity,
    w: number,
    h: number,
    d: number,
    tint: string,
    surface: ArchitectureSurface = "fort-stone",
    inset?: FaceInsets,
  ) {
    return fortKit().fortStone(this, entity, w, h, d, tint, surface, inset);
  }
  // Zeppelin: each box keeps its collider and takes the look of what it is.
  // The hull's fill shows only from inside, as girder sides along the keel
  // and gas-cell linen above it.
  zeppelinSurface(e: pc.Entity, b: Box) {
    return airshipKit().zeppelinSurface(this, e, b);
  }
  // The airship outside its walkways: doped-linen skin over the main rings,
  // tail fins, the gondolas under bow and stern and an engine and propeller
  // behind each engine car. Presentation only; nothing here collides.
  buildZeppelin() {
    return airshipKit().buildZeppelin(this);
  }
  // Everything under the Zeppelin's skin drops out of the sun's light mask
  // (src/zeppelin-light.ts), before the static batches merge it: the hull's
  // lamps and the sky light it, with no sun leaking through in streaks the
  // shadow map redraws differently as the view turns.
  shadeUnderSkin() {
    return airshipKit().shadeUnderSkin(this);
  }
  // The raid round the Zeppelin (src/zeppelin-raid.ts): propellers turning,
  // sister ships, cloud streaming past, the French scouts' tracer, Archie
  // all match and L 44 going down in flames.
  drawZeppelinRaid(g: RenderScene, alpha: number, dt: number) {
    return airshipKit().drawZeppelinRaid(this, g, alpha, dt);
  }
  zeppelinGlow(hex: string) {
    return airshipKit().zeppelinGlow(this, hex);
  }
  zeppelinBlur() {
    return airshipKit().zeppelinBlur(this);
  }
  buildFort() {
    return fortKit().buildFort(this);
  }
  fortPortal(x: number, z: number, yaw: number, halfWidth: number) {
    return fortKit().fortPortal(this, x, z, yaw, halfWidth);
  }
  fortSign(label: string, x: number, y: number, z: number, yaw: number, subtitle?: string, arrow?: "↑" | "←" | "→", width = 1.55) {
    return fortKit().fortSign(this, label, x, y, z, yaw, subtitle, arrow, width);
  }
  // Distant land, the continuing front and its silhouettes as three static
  // meshes, plus a few animated entities that Low quality leaves out.
  buildBackdrop() {
    return buildBackdrop(this);
  }
  // Woods carried on past Verdun's boundary wire, from the field's own tree
  // models. Presentation only: no collision, no shadows, batched by 32 m cell.
  buildDeadZoneForest() {
    return buildDeadZoneForest(this);
  }
  // Mesh instances the scene would submit before culling: the total, and the
  // share under each named presentation root. Renderer-independent, so it can be
  // compared across machines where frame times cannot.
  drawables() {
    return drawables(this);
  }
  // Render review: every visible shadow caster, grouped by node name (numbers
  // stripped), with its count and largest half-size, biggest groups first.
  shadowCasters(culled = false) {
    return shadowCasters(this, culled);
  }
  // Vertex-coloured, lightly lit boxes shared by the backdrop and trench dressing.
  paintedMaterial() {
    return paintedMaterial(this);
  }
  glowMaterial(hex: string) {
    return glowMaterial(this, hex);
  }
  revetmentMaterial(style: Exclude<RevetmentStyle, "timber">) {
    return revetmentMaterial(this, style);
  }
  // Standing water in old craters and flat debris, then the wire belts.
  buildNoMansLand() {
    return buildNoMansLand(this);
  }
  // `near` is where a blast landed: segments within 10 m are resampled against
  // the cratered ground; the rest keep their cached geometry.
  buildWireBelts(near?: { x: number; z: number }) {
    return buildWireBelts(this, near);
  }
  // Crater ponds and trench sumps use the same muted water as the old puddles.
  // Running water (src/render/stream-view.ts): its ripples slide downstream in the frame loop.
  streamFlow?: { material: pc.StandardMaterial; time: number; pending: number };
  sumpWater() {
    return sumpWater(this);
  }
  // Parados sandbags, props, dugouts, signs and sump water along the lines.
  // What burns after dark: a light and its glow at every lamp (src/night.ts), one on each flagpole, and tape through the wire.
  nightVision?: pc.Entity;
  lampHaze?: ReturnType<typeof billboards> & { lamps: Lamp[] };
  flareRigs: { light: pc.Entity; core: pc.Entity; halo: pc.Entity }[] = [];
  // The flash of the last few bursts, and the embers they leave in their craters.
  burstLights: { light: pc.Entity; bornAt: number; radius: number }[] = [];
  craterGlows: pc.Entity[] = [];
  buildNight() {
    return buildNight(this);
  }
  campSmoke?: { chimneys: ReturnType<typeof campChimneys>; buffer: BillboardBuffer; mesh: pc.Mesh };
  drawCampSmoke(g: RenderScene, alpha: number) {
    return drawCampSmoke(this, g, alpha);
  }
  buildTrenchDressing() {
    return buildTrenchDressing(this);
  }
  // A dynamic mesh of camera-facing quads sharing one smoke material.
  billboards(name: string, parent: pc.Entity, capacity: number, hex: string, opacity: number, made?: pc.StandardMaterial) {
    return billboards(this, name, parent, capacity, hex, opacity, made);
  }
  beginBillboards(batch: { buffer: BillboardBuffer }) {
    return beginBillboards(this, batch);
  }
  endBillboards(batch: { buffer: BillboardBuffer; mesh: pc.Mesh }) {
    return endBillboards(this, batch);
  }
  buildAtmosphere() {
    return buildAtmosphere(this);
  }
  drawAtmosphere(g: RenderScene, alpha: number) {
    return drawAtmosphere(this, g, alpha);
  }
  // The viewer's own night sight follows the camera, and each burning flare
  // carries a light down with it (src/flares.ts gives its place and strength).
  drawNight(g: RenderScene, alpha: number) {
    return drawNight(this, g, alpha);
  }
  drawBackdrop(g: RenderScene, alpha: number) {
    return drawBackdrop(this, g, alpha);
  }
  // One mesh of pickets and one of line wires for the whole boundary belt.
  buildBoundaryWire() {
    return buildBoundaryWire(this);
  }
  // The canal's still water: the coastal water material, ripples drifting.
  buildCanal() {
    return buildCanal(this);
  }
  buildCoast() {
    return buildCoast(this);
  }
  dirtyWorldBatches?: Set<number>;
  queueWorldBatch(id: number) {
    return queueWorldBatch(this, id);
  }
  flushWorldBatches() {
    return flushWorldBatches(this);
  }
  // A breach opened in a kit building: bake its rooms' light again once the
  // shelling there pauses for a second, a few pieces a frame.
  noteBreaches(change: DestructionChange) {
    return noteBreaches(this, change);
  }
  relightRooms(tick: number) {
    return relightRooms(this, tick);
  }
  texture(name: string, width: number, height: number, pixels: () => Uint8Array | undefined, repeat = true) {
    return texture(this, name, width, height, pixels, repeat);
  }
  // A surface's textures (and, for the ground, the shared earth tile), baked
  // as a job: the ground's atlas alone is a million texels.
  prepareSurface(kind: SurfaceKind | ArchitecturalTexture) {
    return prepareSurface(this, kind);
  }
  // Textures a battle can first need when buildings break (each costs a
  // 100+ ms bake on the main thread). Only maps with kit-built architecture.
  prepareBreakageSurfaces() {
    return prepareBreakageSurfaces(this);
  }
  // Uploads the surfaces the worker baked during the terrain steps, one per
  // step. Yielding the promise makes runSliced wait for the rest without
  // holding the page; finish() runs straight on and bakes what is missing.
  collectBakedSurfaces() {
    return collectBakedSurfaces(this);
  }
  // Felled timber: not one smooth drum but a stack of real logs. Each has its
  // own girth and length, tapers from butt to top in two slightly bent
  // lengths of barked wood, and shows pale end grain with darker rings at
  // its sawn ends. A low, long box becomes a stack; a short or thin one a
  // single log (beams and posts stay single).
  buildLogs(
    b: Box,
    base: number,
    h: number,
    seed: number,
    primitive: (
      name: string,
      type: "cylinder",
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      tint: string,
    ) => pc.Entity,
  ) {
    return buildLogs(this, b, base, h, seed, primitive);
  }
  surfaceMaterial(kind: SurfaceKind | ArchitecturalTexture, tint: string) {
    return surfaceMaterial(this, kind, tint);
  }
  buildGroundDressing() {
    return buildGroundDressing(this);
  }
  landmarkAssets = new Map<string, Promise<pc.Asset>>();
  // Landmark exteriors load once per model and are instanced per placement.
  // If a model cannot be loaded, the plain collision box is shown instead.
  placeLandmark(b: Box, fallback: pc.Entity) {
    return placeLandmark(this, b, fallback);
  }
  // The visible sky and the ambient light come from one generated cubemap,
  // so shade facing the sky is bluer and surfaces facing the ground warmer.
  // The scene's light, fog and sky from this.look; again when the weather changes.
  applyLook() {
    return applyLook(this);
  }
  applyLookSteps() {
    return applyLookSteps(this);
  }
  // Light and weather over a match (src/match-light.ts): the sun's climb,
  // showers opening and closing the distance, and a morning fog that thins
  // over the opening minutes (MapLook.fogLift). The sky is baked again, a
  // slice per frame, each time the sun has moved a few degrees.
  matchLightTime?: number;
  skyBake?: Work;
  skyBakedSun?: { elevation: number; azimuth: number };
  sunColor = new pc.Color();
  // How dark a night wave has made it (src/render/sky-light.ts applyDusk).
  dusk = 0;
  duskShown = false;
  fogColor = new pc.Color();
  applyMatchLight(g: RenderScene, alpha: number) {
    return applyMatchLight(this, g, alpha);
  }
  rebakeSkyWork(sun: [number, number, number]) {
    return rebakeSkyWork(this, sun);
  }
  buildSkySteps(sunAt?: [number, number, number], rows?: number, made?: SkyFaces) {
    return buildSkySteps(this, sunAt, rows, made);
  }
  readonly toneCurve = toneCurveFor();
  // Low grades and vignettes in each material's tone map; Medium and High
  // leave that to CameraFrame. Cheap enough to run every frame, which keeps it
  // right through rain, sun climbs, canvas resizes and quality changes.
  applyTone() {
    return applyTone(this);
  }
  // Drifting cloud sheet and its shadow on the ground (src/cloud-layer.ts).
  cloudLayer?: CloudLayer;
  cloudMap?: pc.Texture;
  cloudCover() {
    return cloudCover(this);
  }
  // The cloud noise, shared by the sheet and the ground's shade.
  cloudTexture() {
    return cloudTexture(this);
  }
  clouds() {
    return clouds(this);
  }
  drawClouds() {
    return drawClouds(this);
  }
  fogLook?: MapLook;
  fogSettings?: ReturnType<typeof heightFogFor>;
  applyFog() {
    return applyFog(this);
  }
  // Where the ground's triplanar detail hands over to one cheap read (S1).
  // A uniform, so a quality change mid-match compiles nothing.
  setEarthDetailRange(m: pc.StandardMaterial) {
    return setEarthDetailRange(this, m);
  }
  // Applies a graphics quality level: shadow cascades, and on Medium and High
  // post-processing (tone mapping, grade, vignette and ambient occlusion).
  setQuality(quality: Quality) {
    this.eased = false;
    return setQuality(this, quality);
  }
  // Auto's step down in the middle of a battle: nothing the scene is drawn
  // with is compiled again (easedProfile, src/graphics-quality.ts).
  stepDown(quality: Quality) {
    this.eased = quality === "low" && !!this.frame;
    return setQuality(this, this.eased ? "medium" : quality);
  }
  eased = false;
  // Automatic resolution on High: one frame's interval, and whether the
  // battle is live (menus, pause and review frames only learn the refresh).
  dynamicResolution?: DynamicResolution;
  quiet?: QuietMoment;
  // The engine asks for its own animation frames, and drew each one before the
  // page posed it: every picture was a frame old. From here on the page's loop
  // has it draw, right after posing.
  private driven = false;
  // The engine measures the canvas on the page twice every frame, for its
  // resolution and for its place, and each makes the browser lay the page out
  // there and then (0.4 to 0.8 ms a frame on an M3, 2026-12-22). It fills the
  // window: once per resize will do.
  private measureCanvasOnResize() {
    const device = this.app.graphicsDevice as unknown as {
      canvas: HTMLCanvasElement;
      updateClientRect?(): void;
      resizeCanvas(width: number, height: number): void;
      on(event: string, f: () => void): void;
    };
    if (typeof window === "undefined" || !device.updateClientRect) return;
    let size: { width: number; height: number } | undefined;
    const forget = () => {
      size = undefined;
    };
    window.addEventListener("resize", forget);
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(forget).observe(device.canvas);
    // The engine sizes the canvas on the page in here, then measures it.
    const app = this.app as unknown as { resizeCanvas(...size: number[]): unknown; updateCanvasSize(): void };
    const resizeCanvas = app.resizeCanvas.bind(app);
    app.resizeCanvas = (...to) => {
      forget();
      return resizeCanvas(...to);
    };
    // Still asked every frame: the resolution (its pixel ratio) may have changed.
    app.updateCanvasSize = () => {
      size ??= { width: device.canvas.clientWidth, height: device.canvas.clientHeight };
      device.resizeCanvas(size.width, size.height);
    };
    const measure = device.updateClientRect.bind(device);
    let stale = true;
    const mark = () => {
      stale = true;
    };
    device.on("resizecanvas", mark);
    window.addEventListener("resize", mark);
    device.updateClientRect = () => {
      if (stale) measure();
      stale = false;
    };
  }
  drive() {
    const app = this.app as unknown as { frameRequestId: number | null; requestAnimationFrame(): void };
    if (app.frameRequestId) cancelAnimationFrame(app.frameRequestId);
    app.frameRequestId = null;
    app.requestAnimationFrame = () => {};
    this.driven = true;
  }
  // The start of a frame, before anything is queued for the graphics card.
  frameBegin() {
    this.spare.begin();
    this.quiet?.frameStart();
  }
  // Draws the frame, and ends it: everything it draws and uploads is queued.
  drawFrame(now: number) {
    (this.app as unknown as { tick(now: number): void }).tick(now);
    this.quiet?.frameEnd();
  }
  resolutionFrame(ms: number, active: boolean, pacedMs?: number, slowed = false) {
    return resolutionFrame(this, ms, active, pacedMs, slowed);
  }
  eyeFrame(ms: number, active: boolean) {
    return eyeFrame(this, ms, active);
  }
  setPixelRatio(ratio: number) {
    return setPixelRatio(this, ratio);
  }
  // The canvas's share of the screen's pixel ratio (1 = native), for profiles.
  get resolutionScale() {
    return this.dynamicResolution?.scale ?? 1;
  }
  // Smoke and dust are drawn unlit. At night that would make them glow, so
  // unless a cloud is itself a light (`glow`), it is dimmed to the dark.
  dustMaterial(hex: string, glow = false) {
    return dustMaterial(this, hex, glow);
  }
  faceCamera(entity: pc.Entity, roll = 0) {
    return faceCamera(this, entity, roll);
  }
  strawDummies = new Map<number, { root: pc.Entity; sack: pc.Entity }>();
  figureTargets = new Map<number, { root: pc.Entity; board: pc.Entity; friend: boolean }>();
  /** Makes a pop-up figure on its hinge; the camp's kit brings it (src/render/training-kit.ts). */
  practiceFigure?: (friend: boolean, root: pc.Entity, board: pc.Entity) => void;
  drawStrawDummy(p: Soldier, tick: number) {
    return drawStrawDummy(this, p, tick);
  }
  material(c: string) {
    return material(this, c);
  }
  // Line strands (wire, cable): lit like material(c), with alpha-to-coverage
  // from their apparent thickness (src/engine/render/wire-lines.ts).
  wireMaterial(c: string) {
    return wireMaterial(this, c);
  }
  cube(
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string | undefined,
    solid = false,
    parent?: pc.Entity,
    rotationZ = 0,
  ) {
    return cube(this, name, x, y, z, w, h, d, c, solid, parent, rotationZ);
  }
  // The player's own death seen from the eye: down with the body, on the
  // ground looking towards the killer, then up out of it to look down on
  // where he lies. Returns false when the old over-the-shoulder view applies
  // (a voluntary redeploy, `?deathcam=0`, or no record of the fall).
  deathCamera(g: RenderScene, p: Soldier, visual: pc.Vec3, alpha: number) {
    return deathCamera(this, g, p, visual, alpha);
  }
  ray(a: V3, b: V3) {
    const hit = this.app.systems.rigidbody!.raycastFirst(new pc.Vec3(a.x, a.y, a.z), new pc.Vec3(b.x, b.y, b.z));
    return Math.min(hit?.hitFraction ?? 1, this.terrainPhysics.ray(a, b));
  }
  move(p: Vec, d: Vec) {
    return moveOnMap(p, d, this.map);
  }
  joint(name: string, parent: pc.Entity, x = 0, y = 0, z = 0) {
    const joint = new pc.Entity(name);
    parent.addChild(joint);
    joint.setLocalPosition(x, y, z);
    return joint;
  }
  forestPart(
    name: string,
    shape: ForestShape | FoliageShape,
    variant: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: string,
    parent: pc.Entity,
  ) {
    return forestPart(this, name, shape, variant, x, y, z, w, h, d, tint, parent);
  }
  // The map's wind, for the shader's uniforms and the smoke and mist on the CPU.
  windFor?: { id: string; fort: boolean; wind: Wind };
  get wind(): Wind {
    // Partial renderers in tests may have no map: still air.
    if (!this.map) return { dir: { x: 1, z: 0 }, strength: 0, gust: 0 };
    if (this.windFor?.id !== this.map.id || this.windFor.fort !== !!this.map.fort)
      this.windFor = { id: this.map.id, fort: !!this.map.fort, wind: mapWind(this.map) };
    return this.windFor.wind;
  }
  // Once a frame: every swaying material reads these from the device scope.
  setWindUniforms(seconds: number) {
    return setWindUniforms(this, seconds);
  }
  windState = new Float32Array(4);
  wireView = new Float32Array([0, 0, 0, 1e4]);
  propEye = new Float32Array([0, -1e4, 0]);
  windGust = new Float32Array(4);
  // A copy of a material whose vertices bend with the wind. The mesh must carry
  // the sway stream (src/wind.ts); the cost is a few vertex instructions.
  windMaterial(base: pc.StandardMaterial, kind: SwayKind, key: string) {
    return windMaterial(this, base, kind, key);
  }
  // Unit sphere, cone or box like the engine's primitives, with the sway stream.
  windPrimitive(type: "sphere" | "cone" | "box", base: number, flutter: number) {
    return windPrimitive(this, type, base, flutter);
  }
  // Swap a plant primitive's mesh for its swaying twin, keeping its batch.
  swayPrimitive(e: pc.Entity, type: "sphere" | "cone" | "box", kind: SwayKind, base: number, flutter: number, tint: string) {
    return swayPrimitive(this, e, type, kind, base, flutter, tint);
  }
  // The cloth on a flag pole: swaying outdoors, still in the fort.
  flagMaterial(tint: string) {
    return flagMaterial(this, tint);
  }
  flagMesh(length: number, height: number, droop = flagDroop(this.wind)) {
    return flagMesh(this, length, height, droop);
  }
  // Yaw (degrees) that turns a cloth running out along +x to fly downwind.
  get downwindYaw() {
    const { dir } = this.wind;
    return (Math.atan2(-dir.z, dir.x) * 180) / Math.PI;
  }
  modelMesh(key: string, build: () => MeshNumbers, vehicle = false) {
    return modelMesh(this, key, build, vehicle);
  }
  modelMaterial(tint: string, merged = false, shaded = false) {
    return modelMaterial(this, tint, merged, shaded);
  }
  gripHand(name: string, parent: pc.Entity, side: "left" | "right") {
    return gripHand(this, name, parent, side);
  }
  // Up from the chest over the face as it goes on; gone while it is off.
  poseGasMask(rig: SoldierRig, on: number) {
    return poseGasMask(this, rig, on);
  }
  createGasView() {
    return createGasView(this);
  }
  applyModelDetail(p: Soldier, rig: SoldierRig) {
    return applyModelDetail(this, p, rig);
  }
  organic(
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: string,
    parent: pc.Entity,
    shape: CharacterShape | KitPiece = "soft",
    surface?: ModelSurface,
    coarse = false,
  ) {
    return organic(this, name, x, y, z, w, h, d, tint, parent, shape, surface, coarse);
  }
  // Weapon materials (src/weapon-surfaces.ts): oiled walnut, blued steel,
  // bare worn steel, and "dark" (the blued maps, blacker and duller). One
  // material per tint, shared by every weapon in the view and the world.
  weaponMaterial(tint: string, base: string) {
    return weaponMaterial(this, tint, base);
  }
  // The flat colour each weapon material stands for where a mesh is baked
  // into vertex colours (casualties, distant stand-ins).
  weaponTintMap?: Map<pc.Material, pc.Color>;
  get weaponTints() {
    return (this.weaponTintMap ??= new Map());
  }
  weaponMapCache?: Map<WeaponSurface, Record<"diffuse" | "normal", pc.Texture>>;
  /** Weapon surface sizes the worker is baking for this build's quality. */
  weaponBakeSizes?: Record<WeaponSurface, number>;
  get weaponMaps() {
    return (this.weaponMapCache ??= new Map());
  }
  riflePart(
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: string,
    parent: pc.Entity,
    shape: RifleShape,
  ) {
    return riflePart(this, name, x, y, z, w, h, d, tint, parent, shape);
  }
  // In co-op the player's own soldier is drawn ahead of the server while it
  // walks (prediction) but from the server's copy while it climbs, hops or
  // falls. Where it switches, the gap (the round trip's worth of walking) is
  // eased out over a few frames instead of snapping the eye.
  localHandover = { source: "", last: { x: 0, y: 0, z: 0 }, offset: { x: 0, y: 0, z: 0 } };
  easeLocalHandover(source: string, at: V3, reset: boolean, dt: number) {
    return easeLocalHandover(this, source, at, reset, dt);
  }
  createSoldier(p: Soldier, worn?: SoldierClass) {
    return createSoldier(this, p, worn);
  }
  // A new weapon in the same soldier's hands: the old weapon's parts go, the
  // new ones are built in place, and only that weapon group is regenerated.
  swapWeapon(p: Soldier) {
    return swapWeapon(this, p);
  }
  // The carried weapon: its parts, bolt, magazines and the support hand that
  // grips it. Nothing else of the soldier depends on which weapon he holds.
  buildWeapon(
    p: Soldier,
    upper: pc.Entity,
    arms: { shoulder: pc.Entity; elbow: pc.Entity }[],
    part: (
      name: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: string,
      parent: pc.Entity,
      shape?: CharacterShape,
      coarse?: boolean,
    ) => pc.Entity,
    refined: boolean,
    skin: string,
  ) {
    return buildWeapon(this, p, upper, arms, part, refined, skin);
  }
  // A warm-up soldier put back as it would be built: at the player's spawn,
  // unmasked, with none of the warm-up's animation state.
  reuseSoldier(p: Soldier, root: pc.Entity, rig: SoldierRig) {
    return reuseSoldier(this, p, root, rig);
  }
  // Parts that never move against their joint are drawn as one mesh per
  // material. A rifle is some 25 pieces and a soldier 59; each separate piece is
  // a bone the batch must carry, a transform to refresh every frame and a box
  // to bound. Identical sets of parts share one mesh. `keep` lists the entities
  // the animation moves on their own.
  // `view`: the first-person weapon, which is in no batch; merging its rigid
  // pieces per material keeps the detailed view weapon to a few draw calls.
  mergeRigidParts(root: pc.Entity, keep: Set<pc.GraphNode>, view = false) {
    return mergeRigidParts(this, root, keep, view);
  }
  // Each shadow cascade is a full extra pass over the scene. The nearest is
  // redrawn every frame; the second every other frame and the third one frame
  // in four, on different frames, so no frame draws all three, while the view
  // holds still. Far cascades are drawn a little wider than their slice and a
  // cascade whose sphere no longer holds the view's slice is drawn now
  // (shadowCascadeCovers): on High the second cascade starts only 17 m out,
  // where a stale map flickered on walls as the player turned.
  cascadeViews: (CascadeSphere | undefined)[] = [];
  // Seconds a frame takes, smoothed: how often the far cascades are redrawn.
  smoothFrameDt = 1 / 60;
  scheduleShadowCascades() {
    return scheduleShadowCascades(this);
  }
  // Soldiers are drawn as dynamic batches. Every frame the engine merges the
  // world bounds of each batched part into the batch's box, which means
  // transforming some 3,000 boxes to learn that soldiers are spread over the
  // field. Each soldier's parts share one box instead, moved with the soldier.
  boundSoldiers(only?: number) {
    return boundSoldiers(this, only);
  }
  mergeSoldierKit(upper: pc.Entity, p: Soldier, look?: number, worn?: SoldierClass) {
    return mergeSoldierKit(this, upper, p, look, worn);
  }
  // Soaked kit for rain (polish E4): wool a shade darker, and a sheen that
  // the vertex alpha (mergeSoldierKit) puts mostly on helmets and capes.
  wetKit(dry: pc.StandardMaterial, textured: boolean) {
    return wetKit(this, dry, textured);
  }
  poseArm(rig: Pick<SoldierRig, "arms">, index: number, target: pc.Vec3, upper: number, forearm: number, weight = 1, elbowOut = 0) {
    return poseArm(this, rig, index, target, upper, forearm, weight, elbowOut);
  }
  alignGripHand(rig: Pick<SoldierRig, "arms" | "rifle" | "bolt">, p: Soldier, tick: number) {
    return alignGripHand(this, rig, p, tick);
  }
  poseGestureWrist(rig: Pick<SoldierRig, "arms">, gesture: CoopGesture | CloseGesture) {
    return poseGestureWrist(this, rig, gesture);
  }
  // Cosmetic sentries and a ration party behind each line (src/rear-figures.ts),
  // as stand-in instances, only far from the eye and clear of any enemy.
  rearPlan?: { map: string; figures: RearFigure[] };
  drawRearFigures(g: RenderScene, eye: { x: number; z: number }) {
    return drawRearFigures(this, g, eye);
  }
  // Apply a grip shift (src/grip-shift.ts) to a rig, first person or third:
  // the weapon hefted and rolled about its bore, the support hand lifted off
  // the wood, slid along it and turned round it. The hand's rest is kept in
  // supportRest and put back at the start of the next frame.
  shiftGrip(rig: Pick<SoldierRig, "rifle" | "supportHand" | "supportRest">, grip: GripShift) {
    return shiftGrip(this, rig, grip);
  }
  // Third person: the same shifts on a soldier holding his weapon still,
  // at ease or aiming. Only standing still (the carry while moving is the
  // gait's), never during a fidget, reload, throw or other handling.
  poseGripShift(p: Soldier, rig: SoldierRig, tick: number, free: boolean, aiming: boolean) {
    return poseGripShift(this, p, rig, tick, free, aiming);
  }
  // A soldier at ease fidgets now and then, and a bot waiting beside a
  // trench wall leans on it (src/idle-life.ts). Runs before the feet are
  // planted, so the legs bend to suit the shifted body.
  poseIdleLife(p: Soldier, rig: SoldierRig, tick: number, dt: number, atEase: boolean) {
    return poseIdleLife(this, p, rig, tick, dt, atEase);
  }
  // Over a parapet, sill or wall (src/mantle-pose.ts): both hands plant on
  // the edge, the rifle laid across it under the left, and the body rolls
  // over a raised knee. The sim's mantlePosition still moves the root.
  poseMantle(rig: SoldierRig, m: Mantle, tick: number) {
    return poseMantle(this, rig, m, tick);
  }
  // A carried rifle is drawn in toward the shoulders until both hands reach
  // their grips, whatever its length and wherever its forend grip sits.
  keepCarryInReach(rig: SoldierRig, trigger?: readonly number[]) {
    return keepCarryInReach(this, rig, trigger);
  }
  attachSupportArm(rig: SoldierRig) {
    return attachSupportArm(this, rig);
  }
  createFirstPersonRig(faction?: FactionId) {
    return createFirstPersonRig(this, faction);
  }
  handsOnMachine(p: Soldier) {
    return handsOnMachine(this, p);
  }
  drawFirstPerson(p: Soldier, tick: number, dt = 1 / 60, gesture?: CoopGesture) {
    return drawFirstPerson(this, p, tick, dt, gesture);
  }
  // Mud climbs a living soldier's legs; a fresh life starts clean.
  showMud(p: Soldier, rig: SoldierRig, dt: number, wade: number) {
    return showMud(this, p, rig, dt, wade);
  }
  // Climbing out or vaulting in first person: the rifle swings down out of
  // view and both hands come up to plant on the ledge either side of the eye,
  // take the weight, and let go as the body goes over.
  // Capture the flag: both hands on the staff (src/flag-carry.ts), the
  // carrier's own weapon slung across his back. The left hand is the one
  // built on the weapon: it is borrowed for the staff and given back at the
  // next pose.
  poseFlagCarry(rig: SoldierRig, id: number) {
    return poseFlagCarry(this, rig, id);
  }
  // Driving the patrol car or working its gun (src/sidecar-render.ts
  // handHolds): the rifle slung as a flag carrier's is, both hands on the
  // wheel's rim or the gun's grips. The passenger keeps his rifle.
  poseCarHands(g: RenderScene, p: Soldier, rig: SoldierRig) {
    return poseCarHands(this, g, p, rig);
  }
  // A soldier whose place in a patrol car changed is drawn stepping from
  // where he was last drawn to the new place (src/car-boarding.ts).
  carStep(g: RenderScene, p: Soldier, rig: SoldierRig, at: { x: number; y: number; z: number; yaw: number }, tick: number) {
    return carStep(this, g, p, rig, at, tick);
  }
  // The leading leg comes up over the car's side, and the body bends a
  // little into the climb.
  poseCarStep(rig: SoldierRig, frame: CarStepFrame) {
    return poseCarStep(this, rig, frame);
  }
  gripStaff(rig: Pick<SoldierRig, "arms" | "supportHand" | "supportRest">, staff: pc.Quat) {
    return gripStaff(this, rig, staff);
  }
  flagStaffFrame(id: number) {
    return flagStaffFrame(this, id);
  }
  viewStaffFrame() {
    return viewStaffFrame(this);
  }
  drawFlagHands(rig: FirstPersonRig, p: Soldier, tick: number) {
    return drawFlagHands(this, rig, p, tick);
  }
  drawMantleHands(rig: FirstPersonRig, p: Soldier, tick: number) {
    return drawMantleHands(this, rig, p, tick);
  }
  // The first-person clips: how many rounds are on the one in the hand, and the
  // one standing in the guides as the thumb strips it and the bolt throws it out.
  showViewClips(rig: FirstPersonRig, source: SoldierRig, loading: ReturnType<typeof reloadMotion>) {
    return showViewClips(this, rig, source, loading);
  }
  // Moves the dark patches onto the soldier's wounds when they change.
  showWounds(p: Soldier, rig: SoldierRig) {
    return showWounds(this, p, rig);
  }
  // Samples the ground every few tens of centimetres of travel and eases the
  // gait toward what it asks for. Stand-ins and soldiers out of view never get
  // here, so the cost is a handful of height samples per posed soldier.
  groundShape(p: Soldier, rig: SoldierRig, x: number, z: number, dx: number, dz: number, distance: number, speed: number, dt: number) {
    return groundShape(this, p, rig, x, z, dx, dz, distance, speed, dt);
  }
  plantFeet(p: Soldier, rig: SoldierRig, dt: number, tick: number, teleported: boolean) {
    return plantFeet(this, p, rig, dt, tick, teleported);
  }
  animateSoldier(p: Soldier, x: number, z: number, dt: number, tick: number, gesture?: CoopGesture | CloseGesture) {
    return animateSoldier(this, p, x, z, dt, tick, gesture);
  }
  ragdollPose(p: Soldier) {
    return ragdollPose(this, p);
  }
  // A body whose ragdoll time is up stays where it lies as a settled body,
  // if its kit has a stand-in; otherwise it leaves a helmet or rifle there.
  settleCasualty(c: (typeof this.casualties)[number]) {
    return settleCasualty(this, c);
  }
  dropKit(kit: DroppedKit) {
    return dropKit(this, kit);
  }
  // Settled bodies join this frame's stand-in instances; dropped kit is
  // rebuilt only when it changes.
  drawSettled() {
    return drawSettled(this);
  }
  releaseCasualty(c: (typeof this.casualties)[number]) {
    return releaseCasualty(this, c);
  }
  // Knees give and the body drops and twists away from the hit. The ragdoll
  // starts from this pose once the fall has played (`fallReady`).
  poseDeathFall(p: Soldier, rig: SoldierRig, age: number, lieDown: boolean) {
    return poseDeathFall(this, p, rig, age, lieDown);
  }
  // Down and bleeding, dragging a comrade, or kneeling to bandage one
  // (src/downed-pose.ts): laid over the ordinary pose.
  // Says whether the soldier's weapon lies on the ground.
  poseCasualtyCare(g: RenderScene, p: Soldier, rig: SoldierRig, tick: number, dt: number) {
    return poseCasualtyCare(this, g, p, rig, tick, dt);
  }
  // One stretcher per party: two poles and a canvas, on the ground beside
  // the casualty while the bearers arrive, then carried between them.
  stretcherMeshes = new Map<number, pc.Entity>();
  drawStretchers(g: RenderScene) {
    return drawStretchers(this, g);
  }
  queueCasualty(p: Soldier) {
    return queueCasualty(this, p);
  }
  retainCasualty(p: Soldier, impulse = new pc.Vec3(0.5, 0, 1.5)) {
    return retainCasualty(this, p, impulse);
  }
  buildCasualty(p: Soldier, impulse: pc.Vec3) {
    return buildCasualty(this, p, impulse);
  }
  // Bake a kit's stand-in from this soldier as it is posed now: its far-detail
  // parts split into the body above the hips and each leg.
  bakeStandIn(p: Soldier, key: string) {
    return bakeStandIn(this, p, key);
  }
  casualtyMesh(p: Soldier, pose = this.ragdollPose(p)) {
    return casualtyMesh(this, p, pose);
  }
  blastCasualties(e: Extract<Event, { type: "grenadeExplosion" | "artilleryImpact" }>) {
    return blastCasualties(this, e);
  }
  drawCasualties(dt: number) {
    return drawCasualties(this, dt);
  }
  // Rain changes the light and sky, wets the ground and floods the holes.
  /** Before the battlefield is built: it will rain, so its sky and light are made for that at once. */
  expectRain(on: boolean) {
    this.raining = on;
    this.look = lookFor(this.map, on);
  }
  setRain(on: boolean) {
    if (on === this.raining && (!on || this.rainView)) return;
    if (on !== this.raining) {
      this.expectRain(on);
      this.applyLook();
      setQuality(this, this.quality);
    }
    const ground = this.materials.get("surface-mud-#ffffff");
    if (ground) {
      // Darker, and the sheen of water over the whole field.
      ground.diffuse = color(on ? "#c4b8a8" : "#ffffff");
      ground.gloss = on ? 0.52 : 0.35;
      ground.specular = color(on ? "#4a524b" : "#343b30");
      ground.update();
    }
    if (this.dryPonds) this.dryPonds.visible = !on;
    if (on && !this.rainView) this.rainView = new RainView(this.app, this.mapRoot, this.map, this.quality);
    if (this.rainView) this.rainView.root.enabled = on;
  }
  reset(g: RenderScene) {
    finish(this.resetSteps(g));
  }
  // reset as a job that yields after each soldier it builds, for the warm-up.
  resetSteps(g: RenderScene) {
    return resetSteps(this, g);
  }
  // Rebuilds a flag ring's strip mesh from its enabled "boundary" strips.
  drawRing(ring: pc.Entity) {
    const strips = ring.findByName("boundary ring") as pc.Entity | null;
    const instance = strips?.render?.meshInstances[0];
    if (!instance?.mesh) return;
    const transforms = ring.children.filter((c) => c.name === "boundary" && !c.tags.has("gap")).map((c) => c.getLocalTransform());
    const box = boxesGeometry(transforms),
      mesh = instance.mesh;
    mesh.setPositions(box.positions);
    mesh.setNormals(box.normals);
    mesh.setIndices(box.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
  }
  // Compile the match's shaders while the briefing is open. Deploy a stand-in
  // match (same map and kits), pose it once, and draw everything once from the
  // player's view into a tiny offscreen target, so soldiers, their shadows,
  // the first-person rig and the flags compile before Begin. The briefing view
  // is restored and the stand-ins hidden; reset() replaces them at Begin.
  warmShaders(g: RenderScene) {
    finish(this.warmShadersWork(g));
  }
  // warmShaders as a job: the stand-in soldiers are built a few at a time.
  // Stop it (generator return) before deploying a real match.
  warmShadersWork(g: RenderScene) {
    return warmShadersWork(this, g);
  }
  // The dye currently on each flag's cloth, for the render review.
  flagDyes() {
    return this.rings.map((ring) => {
      const cloth = (ring.findByName("flag cloth") as pc.Entity | null)?.render?.meshInstances[0]?.material;
      return [...this.materials].find(([, material]) => material === cloth)?.[0].replace(/^wind:flag:/, "") ?? null;
    });
  }
  // Render review: throw a handful of debris of each kind from a point, and
  // report how many pieces the field holds and the view last drew.
  get debrisDrawn() {
    return this.debrisView?.stats.pieces ?? 0;
  }
  get kitCollapseStats() {
    return { ...(this.kitCollapseView?.stats ?? {}), debris: this.debris.pieces.length };
  }
  reviewDebris(at: V3, kinds: DebrisKind[], count: number) {
    kinds.forEach((kind, i) => this.spawnDebris({ ...at, x: at.x + (i - (kinds.length - 1) / 2) * 0.9 }, kind, count, 11 + i));
    return { pieces: this.debris.pieces.length };
  }
  /**
   * Ticks between the remembered state and the shown one. A solo game draws
   * between consecutive ticks (1); co-op draws between snapshots, which come
   * every other tick, so positions blend over that gap and every clock that
   * animates the scene must run across it too, not at half speed with a jump
   * at each snapshot.
   */
  tickSpan = 1;
  /** The fractional tick on screen: g.tick - 1 + alpha in a solo game. */
  drawTick(g: { tick: number }, alpha: number) {
    return g.tick - this.tickSpan * (1 - alpha);
  }
  /** Co-op only: how far past the newest snapshot to carry other soldiers on (CoopClient.lead). */
  soldierLead = 0;
  /** Alpha for code that reads time as g.tick - 1 + alpha (batteries, gas, kit collapse). */
  timeAlpha(alpha: number) {
    return 1 - this.tickSpan * (1 - alpha);
  }
  remember(g: RenderScene) {
    this.previousShells = new Map(g.artillery.shells.map((s) => [s.id, { x: s.x, y: s.y, z: s.z }]));
    this.previous = g.players.map((p) => ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, hp: p.hp }));
    this.previousProjectiles = new Map(g.projectiles.map((p) => [p.id, { x: p.x, y: p.y, z: p.z }]));
    this.previousGrenades = new Map(g.grenades.map((p) => [p.id, { x: p.x, y: p.y, z: p.z }]));
  }
  machineGunPreview?: Placement;
  // Metres past which living soldiers become stand-ins; Infinity turns them off (?standIns=).
  standInDistance = standInRules.enter;
  // The stand-in being made in this battle, a step a frame (bakeStandInSoon).
  standInWork?: Work;
  emplacementMeshes = new Map<number, EmplacementMesh>();
  gunGhost?: EmplacementMesh;
  tankView?: TankView;
  sidecarView?: SidecarView;
  batteryView?: BatteryView;
  setPieces?: SetPieces;
  gunGhostValid?: boolean;
  previewMaterials = new Map<boolean, pc.StandardMaterial>();

  // Each nation's mounted gun: the Vickers with its fluted water jacket and
  // steam condenser, the MG 08 on its sled with a smooth jacket and muzzle
  // booster, and the air-cooled Hotchkiss with brass fins and a feed strip.
  // A trench mortar: baseplate, tube on its elevation joint, and a bipod.
  buildMortar(name: string) {
    return buildMortar(this, name);
  }

  // A field gun (src/field-guns.ts): carriage, wheels and shield on the
  // traverse joint, cradle and sight on the elevation joint, the barrel and
  // breech on the recoiling slide. One mesh per material on each.
  buildFieldGun(name: string, model: FieldGunModel) {
    return buildFieldGun(this, name, model);
  }
  // Seen from the layer's seat the backs of the shield and carriage face
  // away from the sun and would go black: there each material is swapped for
  // a copy carrying some of its own colour in the shade.
  fieldGunViewMaterial(material: pc.Material) {
    return fieldGunViewMaterial(this, material);
  }
  setFieldGunView(mesh: EmplacementMesh, near: boolean) {
    return setFieldGunView(this, mesh, near);
  }
  // Painted steel: flat colour and a dull sheen. No normal map: the carriage's
  // box faces have no usable tangents and would shade black.
  fieldGunPaintMaterial(tint: string) {
    return fieldGunPaintMaterial(this, tint);
  }

  buildEmplacement(name: string) {
    return buildEmplacement(this, name);
  }

  // The barrel runs back a long way on its recoil and is eased home by the
  // recuperator; the carriage jumps and settles. Knocked out, it lies over.
  drawFieldGun(gun: Emplacement, mesh: EmplacementMesh, tick: number) {
    return drawFieldGun(this, gun, mesh, tick);
  }

  drawEmplacements(g: RenderScene, alpha = 1) {
    return drawEmplacements(this, g, alpha);
  }

  // Bombs in flight, drawn from their velocity between ticks.
  mortarBombs = new Map<number, pc.Entity>();
  drawMortarBombs(g: RenderScene, alpha: number) {
    return drawMortarBombs(this, g, alpha);
  }

  // The landing ring for the player's laid tube: its size is the spread the next
  // bomb will land in, so it blooms when the tube moves and tightens as it settles.
  mortarRing?: { root: pc.Entity; marks: pc.Entity[]; cross: pc.Entity[]; refused?: boolean };
  ringMaterials = new Map<boolean, pc.StandardMaterial>();
  ringMaterial(refused: boolean) {
    return ringMaterial(this, refused);
  }
  drawMortarRing(g: RenderScene) {
    return drawMortarRing(this, g);
  }

  charred = new Set<string>();
  flamePickups = new Map<number, pc.Entity>();
  actorKits = new Map<number, string>();
  // Weapons lying on the battlefield (src/weapon-drops.ts), drawn from a
  // per-weapon template of merged parts.
  droppedWeapons?: DroppedWeapons;
  // The one-mesh shadow of each kind of dropped weapon.
  droppedShapes = new Map<string, pc.Mesh | undefined>();
  weaponTemplates = new Map<string, { mesh: pc.Mesh; material: pc.Material }[]>();
  // Merge a weapon's parts under `source` into one mesh per material, in the
  // weapon's own frame. Transforms are chained from `source` down, so a hidden
  // (zero-scaled) soldier still bakes correctly.
  bakeWeapon(source: pc.Entity, skip: Set<pc.GraphNode>) {
    return bakeWeapon(this, source, skip);
  }
  // The template for a dropped weapon: from the carrier's own model while it
  // still holds that weapon, else built from the weapon's design.
  weaponTemplate(drop: WeaponCarried) {
    return weaponTemplate(this, drop);
  }
  drawDroppedWeapons(g: RenderScene, alpha: number) {
    return drawDroppedWeapons(this, g, alpha);
  }
  reviewCamera?: { eye: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } };
  draw(
    g: RenderScene,
    alpha: number,
    dt: number,
    overview = false,
    predicted?: Soldier,
    salutes?: Snapshot["salutes"],
    rallies?: Snapshot["rallies"],
  ) {
    return draw(this, g, alpha, dt, overview, predicted, salutes, rallies);
  }
  contactBlobs?: ContactBlobs;
  readonly blobsOn = visualSwitch("blobs");
  blobCasters: BlobCaster[] = [];
  // The direction the sunlight travels, for the blobs' stretch (scratch).
  blobSun = { x: 0, y: -1, z: 0 };
  // Soft discs under soldiers and tanks past the shadow distance (src/engine/render/contact-blobs.ts).
  drawContactBlobs(g: RenderScene) {
    return drawContactBlobs(this, g);
  }
  // The overview is a flat picture for the map guide (tools/map-overheads.mjs).
  // From straight above, every water pixel's view ray tilts toward the one
  // camera point, so the sea catches a sun glint hundreds of metres wide;
  // bloom then smeared it into a white veil over the land. Matte water and no
  // bloom keep the picture clear. Mist banks seen from above only veil it too.
  overviewLook() {
    if (this.overviewSet) return;
    this.overviewSet = true;
    if (this.atmosphere) this.atmosphere.root.enabled = false;
    const water = this.coastalSea?.water;
    if (water) {
      water.specular = new pc.Color(0, 0, 0);
      water.update();
    }
    if (this.frame) {
      this.frame.bloom.intensity = 0;
      this.frame.update();
    }
  }
  overviewSet = false;
  drawGroundScatter(overview: boolean) {
    return drawGroundScatter(this, overview);
  }
  scatterMaterial() {
    return scatterMaterial(this);
  }
  // Hot light machine guns in other soldiers' hands shimmer and smoke too.
  drawWeaponHeat(g: RenderScene, dt: number) {
    return drawWeaponHeat(this, g, dt);
  }
  drawGrenades(g: RenderScene, alpha: number) {
    return drawGrenades(this, g, alpha);
  }
  drawSmoke(g: RenderScene, alpha: number) {
    return drawSmoke(this, g, alpha);
  }
  drawArtillery(g: RenderScene, alpha: number) {
    return drawArtillery(this, g, alpha);
  }
  // Every burst, from a grenade to a heavy shell, is drawn from the pooled
  // battle effects (src/battle-fx.ts): flash, fireball, earth column, ejecta,
  // ground surge, clods and hanging smoke. Nothing is created per blast.
  blastEffect(at: V3, _radius: number, kind: BlastKind, seed: number) {
    return blastEffect(this, at, _radius, kind, seed);
  }
  // Polish E1 PR 2: earth splashed up the walls a blast faces, scorch on the
  // nearest, and scorch on hard ground that takes no crater. They last the
  // match in the battle effects' mark pool (256, 64 on Low).
  blastMarks(at: V3, kind: BlastKind, seed: number) {
    return blastMarks(this, at, kind, seed);
  }
  // Rounds in flight, written as streaks into the pooled battle effects:
  // machine-gun tracers burn red-orange, every other round amber, the
  // player's own largest of all (roundRules in round-wakes.ts).
  // Nothing is created per round.
  drawProjectiles(g: RenderScene, alpha: number) {
    return drawProjectiles(this, g, alpha);
  }
  effect(e: Event) {
    return effect(this, e);
  }
  // A round striking something: dust in that surface's colour thrown back
  // toward the shooter, a spark off metal, and a chip or two that stays.
  // Pooled throughout (WeaponFx particles, the debris field); nothing is
  // created per round. Strikes too far off to see are skipped.
  impactEffect(e: Extract<Event, { type: "impact" }>) {
    return impactEffect(this, e);
  }
  fx() {
    return fx(this);
  }
  tankLag?: { id: number; x: number; y: number; z: number; time: number };
  // Where the commander's eye pivots: the hull's position, eased so the view
  // trails the tank a little, plus the hull's spring heave.
  tankFollow(
    t: { id: number; x: number; y: number; z: number; previous: { x: number; y: number; z: number } },
    alpha: number,
    heave: number,
  ) {
    const at = {
      x: t.previous.x + (t.x - t.previous.x) * alpha,
      y: t.previous.y + (t.y - t.previous.y) * alpha + heave,
      z: t.previous.z + (t.z - t.previous.z) * alpha,
    };
    const time = performance.now() / 1000;
    let lag = this.tankLag;
    if (!lag || lag.id !== t.id || Math.hypot(lag.x - at.x, lag.z - at.z) > 4) lag = this.tankLag = { id: t.id, ...at, time };
    const k = 1 - Math.exp(-Math.min(0.1, time - lag.time) * 5);
    lag.x += (at.x - lag.x) * k;
    lag.y += (at.y - lag.y) * k;
    lag.z += (at.z - lag.z) * k;
    lag.time = time;
    return { x: lag.x, y: lag.y, z: lag.z };
  }
  battle() {
    const key = `${this.map.id}|${nightField(this.map)}|${this.quality}`;
    if (!this.battleFxView || key !== this.battleFxKey) {
      this.battleFxView?.destroy();
      this.battleFxView = new BattleFx(this.app, (x, z) => groundHeight(x, z, this.map), {
        night: nightField(this.map),
        quality: this.quality,
        earth: earthTint(groundMaterial(this.map)),
      });
      this.battleFxKey = key;
    }
    return this.battleFxView;
  }
  get battleEffects() {
    return this.battleFxView?.core.stats;
  }
  // Render review: every soldier's legs muddied to `level` (0..1).
  reviewMud(level: number) {
    for (const rig of this.soldiers) {
      rig.mudLevel = level;
      rig.mudShown = undefined;
    }
  }
  reviewMatchLight(seconds: number | undefined, settle = false) {
    this.matchLightTime = seconds;
    // Finish a sky bake at once rather than over the next few seconds.
    if (settle && this.skyBake) {
      finish(this.skyBake);
      this.skyBake = undefined;
    }
    return { elevation: 90 - this.sun.getEulerAngles().x };
  }
  reviewSkyLife(seconds: number) {
    this.skyLifeTime = seconds;
    const view = this.skyLife();
    const y = (x: number, z: number) => groundHeight(x, z, this.map);
    return { rats: view.rats.rats.map((r) => ({ x: r.x, z: r.z, y: y(r.x, r.z) })) };
  }
  get skyLifeStats() {
    return this.skyLifeView ? { ...this.skyLifeView.stats } : undefined;
  }
  skyLife() {
    const key = `${this.map.id}|${this.quality}`;
    if (!this.skyLifeView || key !== this.skyLifeKey) {
      this.skyLifeView?.destroy();
      this.skyLifeView = new SkyLifeView(this.app, this.app.root, this.map, this.quality, (x, z) => groundHeight(x, z, this.map));
      this.skyLifeKey = key;
    }
    return this.skyLifeView;
  }
  drawSkyLife(g: RenderScene, alpha: number, dt: number, overview: boolean) {
    return drawSkyLife(this, g, alpha, dt, overview);
  }
  get weaponEffects() {
    return this.weaponFx?.stats;
  }
  get batteries() {
    return this.batteryView?.stats;
  }
  // Water-jacketed guns steam; the Hotchkiss, Chauchat and rifles are air-cooled.
  waterCooled(weaponId: string | undefined, mounted: boolean) {
    return mounted ? weaponId !== "Hotchkiss M1914" : weaponId === "MG 08/15";
  }
  muzzleEffect(e: Extract<Event, { type: "fire" }>, outside = false) {
    return muzzleEffect(this, e, outside);
  }
  heatGlow(parent: pc.Entity, z: number, diameter: number, length: number) {
    return heatGlow(this, parent, z, diameter, length);
  }
  showHeat(glow: pc.Entity | undefined, heat: number, tick: number) {
    return showHeat(this, glow, heat, tick);
  }
  project(p: V3) {
    return this.camera.camera!.worldToScreen(new pc.Vec3(p.x, p.y, p.z));
  }
  projectSoldier(p: Soldier) {
    const center = this.soldiers[p.id]?.bounds?.center;
    return this.project(
      center ? { x: center.x, y: center.y + (p.crouched ? 0.5 : 0.9), z: center.z } : { x: p.x, y: p.y + (p.crouched ? 1.5 : 1.9), z: p.z },
    );
  }
  reviewGestureHands() {
    // The host watches seat 1; every other seat watches the host.
    const world = this.soldiers[this.localPlayerId === 0 ? 1 : 0],
      view = this.firstPersonRig;
    const height = (rig: Pick<SoldierRig, "arms">, root: pc.Entity) => {
      const hand = rig.arms[1].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
      return root.getWorldTransform().clone().invert().transformPoint(hand).y;
    };
    return {
      teammate: height(world, world.upper),
      firstPerson: view?.root.enabled ? height(view, view.root) : undefined,
    };
  }
}

export {
  fortLightLift,
  impactRules,
  shadowCascadeDue,
  shadowCascadeEvery,
  shadowCascadeReuse,
  shadowCascadeCovers,
  cornerSphere,
  soldierCadence,
  relightRules,
  standInKit,
} from "./render/shared";
