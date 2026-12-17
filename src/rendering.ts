import { swingRules } from "./swing-bridge";
import { insigniaParts, viewInsignia } from "./career-insignia";
import { blendLook, type RememberedPose } from "./soldier-look";
import { emplacementRules, emplacementView, mountedGun, type Emplacement, type Placement } from "./emplacements";
import { mortarAim, mortarSpread, mortarTargetBlocked, tubeElevation } from "./mortar";
import { isMortarWeapon } from "./mortar-stats";
import { fieldGunMeshes, fieldGunPaint, gunShapes } from "./field-gun-geometry";
import { fieldGunFor, fieldGunModelOf, fieldGunRules, type FieldGunModel } from "./field-gun-stats";
import { TankView } from "./tank-render";
import { SidecarView } from "./sidecar-render";
import { rideOf } from "./sidecar";
import { carStepFrame, startCarStep, type CarStep, type CarStepFrame } from "./car-boarding";
import { crewTank, tankCamera } from "./tanks";
import { handlingPath, handlingWrist } from "./handling-pose";
import { clipBolt } from "./rifle-reload";
import { mantleGlance, stepViewWeight, viewWeight, type ViewWeight } from "./view-weight";
import { coopGesture, type CoopGesture } from "./coop/salute";
import type { Snapshot } from "./coop/protocol";
import { publicAsset } from "./public-assets";
import { architectureGeometry, architectureKey, type ArchitectureSurface } from "./architecture-geometry";
import { longitudinals, lowerSkin, ringBands, tailSurfaces, upperSkin, type MeshData as ZeppelinMesh } from "./zeppelin-geometry";
import { ZeppelinRaidView } from "./zeppelin-raid-view";
import { zeppelinInterior } from "./zeppelin-interior";
import { fallRules, raidFlak, raidRounds, sisterFireSites, type RaidRound } from "./zeppelin-raid";
import { hullRadius } from "./zeppelin-map";
import {
  coplanarInsets,
  everywhereMask,
  hullFills,
  hullLampLight,
  underSkinMask,
  underZeppelinSkin,
  type FaceInsets,
} from "./zeppelin-light";
import { qualityProfiles, type Quality } from "./graphics-quality";
import { lookFor, hexColor, type MapLook } from "./map-look";
import { fogLiftProgress, matchLight, skyRebakeDegrees } from "./match-light";
import { gatherMud, mudCover, mudLook } from "./uniform-mud";
import { fireLook } from "./timber-fire";
import { fortVault, fortVaultHeight, inFortRect, type FortRect } from "./fort-vaux-map";
import { skyCubemapFacesWork } from "./sky";
import { breaches, breachKey, shadeArchitecture } from "./room-light";
import type { DeathView } from "./combat-feedback";
import { architecturePixels, architecturalTextures, cisternWaterNormals, type ArchitecturalTexture } from "./architecture-surfaces";
import { coastalGeometry, coastalGrass, coastalWaterNormals, coastalRules } from "./coastal-scenery";
import { boundaryWireGeometry } from "./boundary-wire";
import { brazierSites, clothGeometry, clothScraps, mistBanks, type MistBank } from "./atmosphere";
import { burstRadius, nightLamps, nightRules, tapeBoxes } from "./night";
import { flareBrightness, flarePosition as starShellPosition, flareRules } from "./flares";

// How bright a fresh flare's light is; tuned on a real GPU.
const flareLightIntensity = 9;
const burstLightIntensity = 16;
import { BillboardBuffer } from "./billboards";
import { GasView } from "./gas-view";
import { maskProgress } from "./gas";
import { maskKindFor } from "./gas-mask-look";
import { streamRibbons } from "./streams";
import { craterPonds, noMansLandDebris, wireBeltGeometry, type WireCache } from "./no-mans-land";
import { clearOfMebus, germanConcrete, germanLineParts } from "./german-line";
import { PropFollow } from "./prop-follow";
import { footingPatches, groupProps, propFooting, settleProp, type Footing } from "./prop-settle";
import {
  dugoutBoxes,
  dugouts,
  paradosBags,
  revetmentPixels,
  scalingLadders,
  revetmentStyle,
  signboards,
  trenchProps,
  type RevetmentStyle,
} from "./trench-dressing";
import { brokenDuckboard, damagedRevetment, panelSeed, wreckedRevetment } from "./revetment-damage";
import {
  backdropBoxMesh,
  backdropGround,
  backdropHeight,
  backdropLife,
  backdropScenery,
  distantFlares,
  distantFlashes,
  flarePosition,
  flareTicks,
} from "./backdrop";
import { verdunBackdropScenery, verdunDeadZoneTrees } from "./verdun-backdrop";
import { villageGardenProps } from "./village-outdoors";
import { canalWaterGeometry } from "./canal-geometry";
// Turned along the Nimy quay, its far end swung downstream (south).
const swingOpenAngle = 90;
import { movementWeight, advanceMovementWeight, type MovementWeight } from "./movement-weight";
import {
  footRules,
  footCycle,
  gaitFrequency,
  updateFootContact,
  strideDip,
  advanceStandTurn,
  type FootContact,
  type StandTurn,
} from "./foot-placement";
import { gaitBody, gaitLean, footRoll, advanceCarry, carryOffset, type Carry } from "./locomotion-pose";
import { gripHandGeometry, type HandPose } from "./hand-geometry";
import {
  viewCuffParts,
  anzacDress,
  backKit,
  bodyFit,
  collarTint,
  factionKit,
  shadeHex,
  uniformParts,
  faceParts,
  headPivot,
  headScale,
  putteeTint,
  isKitFaction,
  looksFor,
  soldierLookFor,
  wearsHat,
  type KitFaction,
} from "./soldier-kit";
import { ResolvedDepthCameraFrame } from "./camera-frame-depth";
import { applyPostFinish, postFinishEnabled, postFinishFor } from "./post-finish";
import { DynamicResolution, dynamicResolutionEnabled, pixelRatioFor } from "./dynamic-resolution";
import { lightShaftsEnabled, lightShaftsFor, shaftAir } from "./light-shafts";
import { TerrainBlocks, boxesGeometry } from "./terrain-blocks";
import { modelSurfaceAtlas, modelAtlasSize, modelUV, modelSurfaceFor, type ModelSurface } from "./model-surfaces";
import { farmPropParts } from "./farm-props";
import { battlePerformance } from "./battle-performance";
import { VisualWorkQueue } from "./visual-work";
import { SceneryBatches } from "./scenery-batches";
import { combatReactionPose } from "./combat-reaction";
import { droppedKitBoxes, droppedKitFor, settledPieces, settledRules, type DroppedKit } from "./settled-casualties";
import { rearFigures, rearPose, rearRules, rearVisible, type RearFigure } from "./rear-figures";
import { deathImpulse, deathStyle, deathStyleRules, deathStyleTicks, type DeathCause, type DeathStyle } from "./death-style";
import { angleDelta } from "./awareness";
import { deathFrame, deathLandings, deathSequenceEnabled, deathSide, type DeathFrame } from "./death-sequence";
import { idleFidget, idleRules, wallBeside } from "./idle-life";
import { gripShift, type GripShift } from "./grip-shift";
import { mantleKind, mantlePose } from "./mantle-pose";
import { hitFlinch, markPlacement, woundedPosture, type WoundMark } from "./hit-reaction";
import { bearerPose, downedPose, rescuerPose, stretcherHeight } from "./downed-pose";
import { partyOf, stretcherPlacement, stretcherRules } from "./stretcher";
import { easeShape, flatShape, gaitShape, groundGait, groundGaitRules, type GaitShape, type GroundGait } from "./ground-gait";
import { switchPose, visualWeapon, aimBlend } from "./weapon-handling";
import { bayonetMount, weaponDesign } from "./weapon-design";
import { flagCloth, flagColor, flagRingColor, lockedRingColor, type FlagState } from "./flag";
import { hue, shownTeam, viewerOf } from "./team-colors";
import { CtfMarkers } from "./ctf-render";
import { bodyGrip, gripPoint, staffRotation, viewGrip } from "./flag-carry";
import { factionFor, factions, scoped, type FactionId } from "./loadouts";
import { factionGrenade, grenadeLook } from "./grenade-look";
import { periscopeLift, periscopeRaised, periscopeRules } from "./periscope";
import { terrainNormals, invalidateTerrainNormals } from "./terrain-shading";
import { installToneCurve, applyToneState, toneCurveFor } from "./tone-curve";
import { ContactBlobs, contactBlobRules, type BlobCaster } from "./contact-blobs";
import { CloudLayer, cloudCoverFor, cloudsEnabled, cloudTexture } from "./cloud-layer";
import { installHeightFog, applyHeightFog, heightFogFor, heightFogEnabled } from "./height-fog";
import { visualSwitch, ssaoScaleFor } from "./visual-switches";
import { earthPixelsWork, earthDiffusePS, earthGlossPS, earthNormalPS, earthDetailRange } from "./environment-surface";
import { finish, runSliced, type SliceOptions, type Work } from "./sliced-work";
import { SurfaceBaker, battlefieldSurfaces, surfaceSize, type BakedSurface } from "./surface-bake";
import { lungeTarget, meleePose } from "./melee";
import { bladeView, heldTick, presentToward } from "./blade-view";
import { meleeBody, parryFlinch } from "./melee-pose";
import { characterGeometry, type CharacterShape } from "./character-geometry";
import { kitOccluders, kitShade, shadedFigureShapes } from "./figure-geometry";
import { RagdollPhysics, type Ragdoll, type RagdollPart } from "./ragdoll";
import { detailedRifleParts, detailedBoltParts, boltGrip, rifleGeometry, type RifleShape } from "./rifle-geometry";
import { weaponSurfaceMaps, weaponSurfaceSize, weaponLooks, type WeaponSurface } from "./weapon-surfaces";
import { armLengths, weaponMount, boltMotion } from "./weapons";
import { groundSurfacePixelsWork, chalkCountry, groundPuddles, groundRubble } from "./ground-surface";
import {
  soldierStyle,
  reloadMotion,
  chargePresentation,
  throwBody,
  deathFall,
  throwPresentation,
  casualtyRules,
} from "./soldier-presentation";
import { lookNoise, surfacePixels, dustPixels, type SurfaceKind } from "./battlefield-look";
import { treeFallPose, maxFallingTrees, maxDebris, type DebrisKind } from "./environment-effects";
import { DebrisField, debrisRules } from "./debris-field";
import { DebrisView } from "./debris-view";
// Metres from the camera within which a bullet strike puffs, and leaves chips.
// Fort Vaux lamps and daylight shafts, lifted 2026-12-06 because the fort read
// too dark; the look's ambient and exposure went up with them (map-look.ts).
export const fortLightLift = { intensity: 1.3, range: 1.2 };
export const impactRules = { puffs: 90, chips: 45 };
import {
  blastFaces,
  boxMaterial,
  groundMaterial,
  impactDebris,
  impactStyles,
  impactSurface,
  nearestFace,
  struckBox,
} from "./impact-surface";
import { KitCollapseView } from "./kit-collapse-view";
import { RainView } from "./rain-view";
import { gallipoliCutTint, gallipoliDressed, gallipoliDressingParts, hollyOakMesh, hollyOakParts } from "./gallipoli-dressing";
import { railheadDrawsBox, railheadDressed, railheadYard } from "./railhead-yard";
import { railheadBackdrop, railheadSmokeColumns } from "./railhead-backdrop";
import {
  campChimneys,
  campFlagPixels,
  campSmokePuff,
  campSmokeRules,
  trainingCamp,
  trainingCampDressed,
  type CampMesh,
} from "./training-camp";
import { strawDummyParts, strawDummyRules, strawDummySwing } from "./straw-dummy";
import { FortDustView } from "./fort-dust-view";
import { flakBursts } from "./flak";
import { fortSiegeOn, siegeMarks, thumpShake } from "./fort-siege";
import { HeatSeaView } from "./heat-sea-view";
import { heatAndSeaOn } from "./heat-and-sea";
import { duckboardTracks, pillboxConcrete, pillboxScars, worldTrackBoxes, ypresDressed, type TrackSegment } from "./ypres-dressing";
import { SoldierStandIns, standInDue, standInRules, advanceGait, type StandInGait, type BakePart } from "./soldier-standins";
import { floodAt, rainIntensity } from "./weather";
import { duckboards, intactBoard } from "./battlefield";
import { downedDrop, crouchRules, proneAmount, proneRules } from "./crouch";
import { pronePose } from "./prone-pose";
import { weaponAim, recoilPulse, recoilFeel, feelFor, recoilBuzz } from "./recoil";
import { WeaponFx } from "./weapon-fx";
import { BattleFx, battleFxSettings, blastKind, blastMarkRules, earthTint, type BlastKind } from "./battle-fx";
import { BatteryView } from "./battery-render";
import { shellStreak } from "./shell-streak";
import { fieldGunMuzzle, tankGunMuzzle, tracerEvery, tracerRound } from "./muzzle-blast";
import { heatRules } from "./weapon-heat";
import {
  firstPersonView,
  sighted,
  sightHeight,
  scopeFov,
  viewWeaponPosition,
  weaponPullback,
  barrelEnd,
  viewDirection,
} from "./player-view";
import { smokeRules, smokeDensity } from "./smoke";
import { artilleryRules } from "./artillery";
import { flagStatus } from "./offensive";
import { dominationRules, flagContains } from "./domination";
import * as pc from "playcanvas";
import { createPhysicsWorld, TerrainPhysics } from "./physics";
import { runtimeMap, type Destructible, type DestructionChange, type Crater, grenadeExplosionProfile } from "./destruction";
import { CraterMarkIndex, craterMarkRules, craterSoil, freshScorch, paintCraterMarks } from "./crater-marks";
import { TerrainGeometryCache, terrainPatchKeys, type TerrainGeometry } from "./terrain-geometry";
import { scarRubble } from "./terrain-relief";
import { crownLevel, treeHasCrown } from "./vegetation";
import { battlefieldProps, trenchRoots } from "./battlefield-dressing";
import { forestFloorProps } from "./forest-floor";
import { GroundScatterView } from "./scatter-render";
import { dropFrame, type DroppedWeapon, type DropPoints } from "./weapon-drops";
import { forestGeometry, forestVariant, type ForestShape } from "./forest-geometry";
import { SkyLifeView } from "./sky-life-view";
import { pixelsPerMetre, wireOpacityPS, wireRules } from "./wire-lines";
import {
  phaseOf,
  centredSway,
  clothSway,
  flagDroop,
  mapWind,
  rootedSway,
  swayKinds,
  windStrength,
  windTransformVS,
  driftSpeed,
  type SwayKind,
  type Wind,
} from "./wind";
import {
  hillHeight,
  baseGroundHeight,
  playArea,
  trenchGround,
  industrialMap,
  invalidateCoverLookup,
  groundHeight,
  supportHeight,
  moveOnMap,
  terrainPatchSize,
  type MapDefinition,
  type Box,
  swingClosed,
  type CanalCrossing,
} from "./map";
import type { Game } from "./simulation";
import { rifleHeight, projectileRange } from "./combat-rules";
import { mantleBodyYaw, mantleProgress, hopSpeed, hopGravity } from "./movement";
import type { CollisionWorld, Mantle, Event, Soldier, Team } from "./sim-types";
import { smooth, type Vec, type V3 } from "./engine/vec";
import { dressed, mapTraits } from "./map-traits";
const color = (hex: string) => new pc.Color().fromString(hex);
// Whether a shadow cascade is redrawn on a given frame: the first always, the
// second on odd frames, the third on every fourth, later ones every eighth.
export const shadowCascadeDue = (cascade: number, frame: number) =>
  cascade === 0 || (cascade === 1 ? frame % 2 === 1 : cascade === 2 ? frame % 4 === 0 : frame % 8 === 2);
// The engine fits each cascade to the slice of the view it covers, so a
// cascade left over from an earlier frame covers where the camera looked
// then. Once the view has turned or moved further than this since a cascade
// was drawn, the edge of the slice falls outside its map and walls and floors
// there flicker between lit and shaded as the player turns (2026-12-13): such
// a cascade is drawn again this frame, whatever its turn in the rota.
export const shadowCascadeDrift = { degrees: 0.75, metres: 0.35 };
export function shadowCascadeStale(
  drawn: { x: number; y: number; z: number; fx: number; fy: number; fz: number } | undefined,
  at: { x: number; y: number; z: number },
  forward: { x: number; y: number; z: number },
) {
  if (!drawn) return true;
  const cos = drawn.fx * forward.x + drawn.fy * forward.y + drawn.fz * forward.z;
  return (
    cos < Math.cos((shadowCascadeDrift.degrees * Math.PI) / 180) ||
    Math.hypot(at.x - drawn.x, at.y - drawn.y, at.z - drawn.z) > shadowCascadeDrift.metres
  );
}
// How often a soldier's limbs are posed, in frames, and whether it is in view.
// Near soldiers are posed every frame. In view, one beyond 30 m is posed every
// other frame and one beyond 75 m every third: at those ranges a limb moves
// less than a pixel between frames. A soldier the camera cannot see is posed
// one frame in four. Through a scope everything in view is posed every frame.
// (dx, dy, dz) is the soldier relative to the eye; `look` is the view direction.
export function soldierCadence(
  always: boolean,
  dx: number,
  dy: number,
  dz: number,
  look: { x: number; y: number; z: number },
  zoomed = false,
) {
  if (always) return { every: 1, inView: true };
  const distance = Math.hypot(dx, dy, dz);
  if (distance < 12) return { every: 1, inView: true };
  // Within about 72 degrees of the view direction: wider than the screen, so
  // nothing at its edge is ever caught mid-skip.
  if (dx * look.x + dy * look.y + dz * look.z < distance * 0.3) return { every: 4, inView: false };
  return { every: zoomed ? 1 : distance > 75 ? 3 : distance > 30 ? 2 : 1, inView: true };
}
// Objective beacons outside Domination keep their bright signal colours.
const beaconColors: Record<FlagState, string> = { neutral: "#d4c699", blue: "#46a9d8", red: "#de6e5f", contested: "#edc76d" };
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
// A soldier's weapon is hidden by scale, never by `enabled`: switching a
// batched part off or on takes it out of or puts it into the soldiers' batch,
// and every such change rebuilds the whole batch (100+ ms at 64 a side).
const rifleShown = (rig: { rifle: pc.Entity }) => rig.rifle.getLocalScale().x !== 0;
function showRifle(rig: { rifle: pc.Entity }, shown: boolean) {
  if (rifleShown(rig) !== shown) rig.rifle.setLocalScale(shown ? pc.Vec3.ONE : pc.Vec3.ZERO);
}
// Scratch for leg IK, reused for every soldier each frame (no garbage per leg).
const footResults: ReturnType<typeof updateFootContact>[] = [null, null];
const carHandFrame = new pc.Mat4(),
  carHandLeft = new pc.Vec3(),
  carHandRight = new pc.Vec3(),
  carHandAcross = new pc.Vec3(),
  carHandGrip = new pc.Quat();
const noRoll = { pitch: 0, raise: 0, back: 0 };
const carryGrip = new pc.Vec3(),
  carryTrigger = new pc.Vec3(),
  carryPull = new pc.Vec3();
const carryTurn = new pc.Quat(),
  carryStep = new pc.Quat(),
  carryAxis = new pc.Quat();
// The carry's turn in the rifle's own frame: yaw, then pitch, then roll.
function carryRotation(held: { pitch: number; yaw: number; roll: number }, out: pc.Quat) {
  out.setFromAxisAngle(pc.Vec3.UP, held.yaw);
  out.mul(carryAxis.setFromAxisAngle(pc.Vec3.RIGHT, held.pitch));
  return out.mul(carryAxis.setFromAxisAngle(pc.Vec3.BACK, held.roll));
}
const legInverse = new pc.Mat4(),
  legTarget = new pc.Vec3(),
  legDirection = new pc.Vec3(),
  legBend = new pc.Vec3(),
  legScratch = new pc.Vec3(),
  legKnee = new pc.Vec3();
const legUpper = new pc.Quat(),
  legLower = new pc.Quat(),
  legInvert = new pc.Quat(),
  legFoot = new pc.Quat();
const supportUpperLength = armLengths.upper;
// Rooms baked again after a breach: wait this long after the last hit on
// the building, then rebuild this many of its pieces per frame.
export const relightRules = { settleTicks: 30, perFrame: 12 };
// Where the free hand presses a wound, in the upper body's space (reused).
const woundPress = new pc.Vec3();
const supportForearmLength = armLengths.forearm;
// What a soldier's built model depends on, to match warm-up soldiers to a match's.
// ANZAC soldiers differ by hat and by shorts, which follow their face.
const actorBatchGroups = 1,
  weaponBatchGroups = 4;
const actorKit = (p: Soldier) => `${p.faction}-${p.weapon}-${p.weaponId}${p.unarmed ? "-unarmed" : ""}`;
export const standInKit = (p: Soldier) =>
  `${p.team}|${p.faction}|${p.weapon}|${p.weaponId}${p.faction === "anzac" ? `|${soldierLookFor(p.id)}` : ""}${p.unarmed ? "|unarmed" : ""}`;
type SoldierRig = {
  // One world-space box for all of this soldier's batched parts (boundSoldiers).
  bounds?: pc.BoundingBox;
  // Where the model was last placed, and animation time owed from skipped frames.
  placed?: { x: number; y: number; z: number; yaw: number };
  owedSeconds?: number;
  // Place in a patrol car last drawn ("bike:seat", "" on foot), and the step
  // into or out of it being drawn (src/car-boarding.ts).
  carPlace?: string;
  carStep?: CarStep;
  carFrame?: CarStepFrame;
  farDetail?: boolean;
  // Drawn as a distant stand-in (src/soldier-standins.ts) with its own gait.
  standIn?: boolean;
  gait?: StandInGait;
  shoulderReady?: number;
  feetActive?: boolean;
  weight?: MovementWeight;
  feet?: (FootContact | undefined)[];
  // Game yaw the lower body and boots face, standing-turn state, hip sink for
  // the stride, and the eased lean into a sprinting turn (src/foot-placement.ts).
  facing?: number;
  standTurn?: StandTurn;
  strideDip?: number;
  heading?: number;
  turnLean?: number;
  still?: boolean;
  // Rifle carried at the low ready or the port while moving (src/locomotion-pose.ts).
  carry?: Carry;
  // The ground under the boots (src/ground-gait.ts): last sample and where it
  // was taken, and the eased wade/mud/slope shape the gait is using.
  ground?: GroundGait & { x: number; z: number };
  groundShape?: GaitShape;
  // Dark patches for wounds (src/hit-reaction.ts), hidden until used; which
  // marks they show, and the eased weight of the hand pressed to a wound.
  woundPatches?: { part: pc.Entity; scale: pc.Vec3 }[];
  // Mud climbing each leg (src/uniform-mud.ts): shin and thigh patches per
  // leg, the level reached and the level last drawn.
  mudPatches?: { part: pc.Entity; scale: pc.Vec3; bottom: number; height: number; thigh: boolean }[];
  mudLevel?: number;
  mudShown?: number;
  woundsShown?: number;
  woundHand?: number;
  design?: ReturnType<typeof weaponDesign>;
  // Shown, and pulled up over the face, while a gas mask goes on (src/gas.ts).
  gasMask?: pc.Entity;
  maskShown?: number;
  body: pc.Entity;
  hips: pc.Entity;
  upper: pc.Entity;
  legs: { hip: pc.Entity; knee: pc.Entity; ankle: pc.Entity }[];
  arms: { shoulder: pc.Entity; elbow: pc.Entity }[];
  rifle: pc.Entity;
  supportHand: pc.Entity;
  // Where the left hand sits on the weapon while it is borrowed (a flag staff).
  supportRest?: { at: pc.Vec3; rotation: pc.Quat };
  // Tick the weapon has been held still since (src/grip-shift.ts).
  gripSince?: number;
  bolt: pc.Entity;
  magazine: pc.Entity;
  reloadMagazine: pc.Entity;
  magazineScale: pc.Vec3;
  reloadMagazineScale: pc.Vec3;
  style: ReturnType<typeof soldierStyle>;
  // A grenade in the right hand while winding up a throw; scaled away otherwise.
  heldGrenade?: pc.Entity;
  // Degrees the torso leans with the aim, eased (the rifle takes the rest).
  aimLean?: number;
  // Phase of a downed soldier's crawl (src/downed-pose.ts).
  crawl?: number;
  // Death: false while the fall plays, true once the ragdoll may take over.
  fallReady?: boolean;
  // Died beyond ragdoll range: the rig itself falls and lies there.
  downAtRange?: boolean;
  settled?: boolean;
  // How this soldier goes down (src/death-style.ts), picked at death.
  deathStyle?: DeathStyle;
  // Idle life (src/idle-life.ts): when the soldier last stopped being at ease,
  // the trench wall beside him (rechecked now and then) and the eased lean on it.
  idleSince?: number;
  wall?: { right: number; forward: number } | null;
  wallCheckedAt?: number;
  wallLean?: number;
  // Which of the army's faces (soldier-kit.ts) is merged into this rig's torso.
  look?: number;
  forward: number;
  sideways: number;
  deathAt: number | null;
  remnantCreated: boolean;
  x: number;
  z: number;
  phase: number;
  motion: number;
  sprint: number;
  crouch: number;
  alive: boolean;
};
type FallingTree = {
  pivot: pc.Entity;
  root: pc.Entity;
  source: Box;
  height: number;
  crown: boolean;
  log?: Box;
  pieces: string[];
  hidden?: { log: pc.RenderComponent[]; stump: pc.RenderComponent[] };
  axis: pc.Vec3;
  age: number;
  landed: boolean;
};
type FirstPersonRig = Pick<SoldierRig, "arms" | "rifle" | "supportHand" | "bolt" | "magazine" | "reloadMagazine"> & {
  root: pc.Entity;
  grenade: pc.Entity;
  explosive: pc.Entity;
  smoke: pc.Entity;
  pullback: number;
  ads?: number;
  heatGlow: pc.Entity;
  rightHand?: pc.Entity;
  handPose?: HandPose;
  carriedClip?: ClipParts;
  seatedClip?: ClipParts & { root: pc.Entity; at: pc.Vec3 };
  weight?: ViewWeight;
  supportRest?: { at: pc.Vec3; rotation: pc.Quat };
  // Holding a flag staff this frame, and its sway (src/flag-carry.ts).
  flagStaff?: boolean;
  flagBob?: [number, number];
  // Tick the weapon has been held still since (src/grip-shift.ts).
  gripSince?: number;
  // 0..1 toward the presented bayonet (src/blade-view.ts).
  blade?: number;
};
// Where a clip reload holds the rifle in the first-person view, as offsets
// from the hip position (metres) and angles (degrees) while the hands work.
// Degrees the planted hands tip down from the line of sight.
const mantleHandTilt = 30;
const viewClipPose = { x: -0.01, y: 0.03, z: 0, pitch: 6, yaw: -3, roll: 10 };
// A clip's pieces in the first-person view, with the scales they were built at.
type ClipParts = { bridge: pc.Entity; brass: pc.Entity[]; bridgeScale: pc.Vec3; brassScale: pc.Vec3[]; brassAt: pc.Vec3[] };
const clipParts = (root: pc.Entity): ClipParts | undefined => {
  const bridge = root.findByName("clip bridge") as pc.Entity | null;
  const brass = root.children.filter((c) => c.name === "brass cartridge") as pc.Entity[];
  return bridge
    ? {
        bridge,
        brass,
        bridgeScale: bridge.getLocalScale().clone(),
        brassScale: brass.map((b) => b.getLocalScale().clone()),
        brassAt: brass.map((b) => b.getLocalPosition().clone()),
      }
    : undefined;
};
// A clip standing in the receiver guides: its rounds point up the barrel and
// stack downward from the bridge (local x to the rifle's down, local y forward).
const seatedClipRotation = new pc.Quat().setFromMat4(new pc.Mat4().set([0, -1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 0, 0, 0, 0, 1]));

type EmplacementMesh = {
  root: pc.Entity;
  yaw: pc.Entity;
  barrel: pc.Entity;
  slide: pc.Entity;
  glow?: pc.Entity;
  name: string;
  tilt?: pc.Entity;
  trail?: number;
  track?: number;
  near?: boolean;
};
// The vertex stream that carries each vertex's wind sway (src/wind.ts).
const windSemantic = pc.SEMANTIC_ATTR12;
// How far rising smoke leans downwind, per metre of rise, where it rises.
const smokeLean = (wind: Wind, seconds: number, x: number, z: number) => 0.35 + 1.3 * windStrength(wind, seconds, x, z);
const forestSway: Partial<Record<ForestShape, SwayKind>> = {
  trunk: "tree",
  snag: "tree",
  limbs: "tree",
  deadLimbs: "tree",
  crown: "crown",
  pine: "crown",
  fern: "scrub",
  grass: "grass",
};

export class Renderer implements CollisionWorld {
  app: pc.Application;
  camera: pc.Entity;
  cameraReaction = { pitch: 0, yaw: 0, roll: 0 };
  // Muzzle blast, smoke, heat and brass (src/weapon-fx.ts), rebuilt with the map's look.
  private weaponFx?: WeaponFx;
  private battleFxView?: BattleFx;
  // The last draw tick whose flak bursts were drawn (src/flak.ts).
  private flakSeen = -1;
  // The Zeppelin's turning propellers, the raid's sky and its tracer rounds.
  private zeppelinProps: pc.Entity[] = [];
  private zeppelinInsets?: Map<string, FaceInsets>;
  private zeppelinExhausts: { x: number; y: number; z: number }[] = [];
  private exhaustAt = 0;
  private zeppelinRaid?: ZeppelinRaidView;
  private raidRoundsBuffer: RaidRound[] = [];
  private raidFlakSeen = -1;
  private raidBurstShown = false;
  private raidFireSites: ReturnType<typeof sisterFireSites> = [];
  private battleFxKey = "";
  // Aircraft and rats (src/sky-life.ts); ?skyLife=0 turns them off.
  private skyLifeView?: SkyLifeView;
  private skyLifeKey = "";
  private skyLifeSoldiers: { x: number; y: number; z: number }[] = [];
  skyLifeOn = true;
  // Room light through breaches (polish D8): each kit piece's baked-light
  // model key, meshes of superseded bakes (freed after the next batch
  // flush), buildings waiting to be baked again and when, and the pieces
  // queued to be rebuilt a few per frame.
  private pieceModelKeys?: Map<string, string>;
  private retiredMeshes?: string[];
  private relightDue = new Map<string, number>();
  private relightQueue: string[] = [];
  // Kit pieces baked again for a breach, for the render review.
  roomRelights = 0;
  private fireSites: { id: number; x: number; y: number; z: number; flame: number; smoke: number; embers: number }[] = [];
  // Render review: hold the sky at this many seconds of match time.
  skyLifeTime?: number;
  private weaponFxKey = "";
  private frameDt = 1 / 60;
  private fpMuzzle?: { at: V3; dir: V3 };
  private heatGlowMaterial?: pc.StandardMaterial;
  deathView: DeathView | null = null;
  // The player's own death, seen from the eye (src/death-sequence.ts): this
  // frame's screen and sound values for the page, null while alive.
  deathFrame: DeathFrame | null = null;
  private readonly deathSequenceOn = deathSequenceEnabled();
  // Where the living eye last was, for the fall to start from.
  private livingEye?: { x: number; y: number; z: number; yaw: number; pitch: number; ground: number };
  private deathAgeSeen = 0;
  // The player's own body, hidden while the eye is in its head.
  private localCorpse?: (typeof this.casualties)[number];
  // README set pieces (tools/readme-media.mjs): a free camera, in world
  // metres, that replaces the player's view; the first-person rig is hidden.
  filmCamera: { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov: number } | null = null;
  // A living teammate the camera follows once the player is out of reinforcements.
  spectating: number | null = null;
  private boardBatch = -1;
  private boardVisuals: { root: pc.Entity; x: number; z: number; broken?: pc.Entity }[] = [];
  people: pc.Entity[] = [];
  private soldiers: SoldierRig[] = [];
  // The shader warm-up's deployment, hidden but kept: Begin reuses each
  // soldier whose kit matches instead of building it again.
  private standIns?: { game: Game; map: string; kits: string[]; hidden: pc.MeshInstance[] };
  private firstPersonRig?: FirstPersonRig;
  private ragdollPhysics?: RagdollPhysics;
  private casualtyTemplates = new Map<string, pc.Mesh>();
  private pendingCasualties = new Map<
    number,
    {
      rig: SoldierRig;
      blasts: { at: pc.Vec3; radius: number; power: number }[];
    }
  >();
  private get localPlayerId() {
    return this.activeGame?.localPlayerId ?? 0;
  }
  private activeGame?: Game;
  // Armbands and recognition bands use the player's colours: own side blue, enemy red.
  private shownTeam(p: { team: Team }) {
    return shownTeam(p.team, this.activeGame ? viewerOf(this.activeGame) : "blue");
  }
  private deathHits = new Map<number, pc.Vec3>();
  // The last hits on each soldier, to pick how he falls if they kill him.
  private deathCauses = new Map<number, DeathCause & { ticks: number[] }>();
  rings: pc.Entity[] = [];
  // Capture the flag's stands, drop points and flags, in their own module.
  private ctfMarkers = new CtfMarkers(this);
  // Built lazily: renderer tests make bare renderers without field initialisers.
  private carrierIds?: Set<number>;
  private get flagCarriers() {
    return (this.carrierIds ??= new Set<number>());
  }
  private objectiveTerrainRevision = -1;
  effects: { e: pc.Entity; life: number }[] = [];
  private fallingTrees: FallingTree[] = [];
  // Flying and fallen chips, drawn instanced (src/debris-view.ts).
  private debris = new DebrisField(maxDebris);
  private debrisView?: DebrisView;
  // Failing kit-building pieces leaning, falling and raising dust (src/kit-collapse-view.ts).
  private kitCollapseView?: KitCollapseView;
  private get kitCollapse() {
    return (this.kitCollapseView ??= new KitCollapseView({
      root: this.app.root,
      map: this.map,
      wind: this.wind,
      camera: () => this.camera.getPosition(),
      take: (id) => this.liftDestructible(id),
      debris: (at, kind, count, seed, options) => this.debris.spawn(at, kind, count, seed, options),
      debrisKind: (b) => impactDebris(boxMaterial(b, this.map)) ?? "stone",
      dustMaterial: (hex) => this.dustMaterial(hex),
      faceCamera: (e, roll) => this.faceCamera(e, roll),
    }));
  }
  materials = new Map<string, pc.StandardMaterial>();
  private architecturalModels?: Map<string, { surface: ArchitectureSurface; meshKey: string }[]>;
  private coastalSea?: { water: pc.StandardMaterial; foam: pc.StandardMaterial; time: number; pending: number };
  private swingSpans: { crossing: CanalCrossing; pivot: pc.Entity; angle: number }[] = [];
  // Intact and cut no-man's-land wire, rebuilt when a blast cuts a segment.
  private wireBelts?: pc.Entity;
  private wireCache: WireCache = new Map();
  // Ground mist, brazier and crater smoke, and cloth on the wire.
  private atmosphere?: {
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
  private backdrop?: {
    life: pc.Entity;
    balloons: pc.Entity[];
    smoke: { buffer: BillboardBuffer; mesh: pc.Mesh };
    flashes: { glow: pc.Entity; plume: pc.Entity; glowMaterial: pc.StandardMaterial; plumeMaterial: pc.StandardMaterial }[];
    flares: { glow: pc.Entity; material: pc.StandardMaterial }[];
  };
  private textures = new Map<string, pc.Texture>();
  private kitMeshes = new Map<string, pc.Mesh>();
  private look!: MapLook;
  private sun!: pc.Entity;
  private frame?: ResolvedDepthCameraFrame;
  quality: Quality = "medium";
  private blastSequence = 0;
  previous: RememberedPose[] = [];
  private casualties: {
    entity: pc.Entity;
    mesh: pc.Mesh;
    skin: pc.SkinInstance;
    ragdoll: Ragdoll;
    poseVersion?: number;
    bones: pc.Entity[];
    x: number;
    z: number;
    age: number;
    // For settling it when its time is up (src/settled-casualties.ts).
    settle?: { key: string; seed: number; helmet: string; pelvis: number; torso: number };
  }[] = [];
  // Bodies frozen where they lay, drawn as stand-in instances, and the
  // helmets and rifles left on the ground (one merged mesh).
  private settled: { key: string; torso: pc.Mat4; left: pc.Mat4; right: pc.Mat4 }[] = [];
  private droppedKit: DroppedKit[] = [];
  private droppedKitEntity?: pc.Entity;
  private droppedKitDirty = false;
  soldierStats = {
    collapses: 0,
    remnants: 0,
    expired: 0,
    evicted: 0,
    peakRemnants: 0,
    settled: 0,
  };
  private mapBatch = -1;
  // Soldiers' bodies share one dynamic batch; their carried weapons go in a
  // few small groups of their own, by soldier id. A weapon change swaps only
  // the weapon (swapWeapon) and regenerates only its weapon group: rebuilding
  // the whole 128-soldier batch cost a 100-200 ms frame each time.
  private actorBatches: number[] = [];
  private weaponBatches: number[] = [];
  private actorBatchFor(id: number) {
    return this.actorBatches?.length ? this.actorBatches[id % this.actorBatches.length] : -1;
  }
  private weaponBatchFor(id: number) {
    return this.weaponBatches?.length ? this.weaponBatches[id % this.weaponBatches.length] : -1;
  }
  private isActorBatch(group: number) {
    return this.actorBatches?.length ? this.actorBatches.includes(group) || !!this.weaponBatches?.includes(group) : group === -1;
  }
  private drawCount = 0;
  // Set when the simulation changed the world since the last frame was drawn,
  // and whether the last frame rebuilt terrain (so this one owes visual work).
  private worldChanged = false;
  private visualTurn = false;
  private coverBatch = -1;
  private batchGroup = -1;
  private sceneryBatches?: SceneryBatches;
  private projectiles = new Map<number, pc.Entity>();
  private previousProjectiles = new Map<number, V3>();
  private grenades = new Map<number, pc.Entity>();
  private previousGrenades = new Map<number, V3>();
  artilleryPreview: { target: Vec; valid: boolean } | null = null;
  private artilleryMarkers = new Map<number, pc.Entity>();
  private shells = new Map<number, pc.Entity>();
  private smokeVolumes = new Map<number, { root: pc.Entity; material: pc.StandardMaterial }>();
  private previousShells = new Map<number, V3>();
  private mapRoot!: pc.Entity;
  // Built the first time a gas shell cloud is drawn.
  private gasView?: GasView;
  private fortRoof?: pc.Entity;
  private worldParent?: pc.Entity;
  private terrainPhysics = new TerrainPhysics();
  private terrainGeometryCache?: TerrainGeometryCache;
  private visualWork = new VisualWorkQueue();
  // Terrain patches reshaped by explosions, rebuilt a few per frame.
  private terrainWork = new Set<string>();
  // Each 8 m patch keeps its entity for the collider; the ground is drawn
  // in 32 m blocks (src/terrain-blocks.ts).
  private terrainPatches = new Map<string, { entity: pc.Entity; data?: TerrainGeometry }>();
  // Polish D4: spray and scorch each crater leaves (src/crater-marks.ts),
  // painted into the patches it reaches; the newest scorch fades in the shader.
  private craterMarks = new CraterMarkIndex();
  private freshCraters: { crater: Crater; bornAt: number }[] = [];
  private freshCraterUniform = new Float32Array(craterMarkRules.freshSlots * 4);
  private freshCratersShown = false;
  private simSeconds = 0;
  private terrainBlocks?: TerrainBlocks;
  private objectVisuals = new Map<string, pc.Entity>();
  private objectStates = new Map<string, string>();
  private waterMeshes: pc.Mesh[] = [];
  // The Ypres flood level this frame when it rains, for the waders' gait.
  gaitFlood?: number;
  // Rain over the maps that have weather, when the match turns it on (src/weather.ts).
  private rainView?: RainView;
  private fortLamps: { pivot: pc.Entity; light: pc.LightComponent; intensity: number; seed: number }[] = [];
  private fortDust?: FortDustView;
  private heatView?: HeatSeaView;
  // Distant soldiers drawn as instanced stand-ins.
  private distantSoldiers?: SoldierStandIns;
  // Near-camera grass, stones, brass and litter (src/ground-scatter.ts).
  private groundScatter?: GroundScatterView;
  // Milliseconds a frame may spend placing scatter; the shader warm-up fills
  // the whole ring at once.
  private scatterBudget = 1.5;
  groundScatterOn = true;
  private raining = false;
  private dryPonds?: pc.MeshInstance;
  // Trench dressing props that settle on shelled ground (src/prop-follow.ts),
  // one mesh per chunk, and the lone pieces (lanterns, embers, signboards) that
  // move with the ground under them or go.
  private propFollow?: PropFollow;
  private propMeshes: { mesh: pc.Mesh; instance: pc.MeshInstance }[] = [];
  private propPieces: { entity: pc.Entity; footing: Footing; y: number; gone?: boolean }[] = [];
  private propStrands: {
    mesh: pc.Mesh;
    primitive: number;
    positions: Float32Array;
    hideOn: "gone" | "changed";
    spans: { start: number; count: number; footing: Footing[]; gone?: boolean }[];
  }[] = [];
  private groundDecor: {
    root: pc.Entity;
    x: number;
    z: number;
    radius: number;
    batched?: boolean;
  }[] = [];
  constructor(
    public canvas: HTMLCanvasElement,
    public map: MapDefinition = industrialMap,
    quality: Quality = "medium",
    // Leave the battlefield unbuilt; buildGradually builds it in slices.
    options: { deferBuild?: boolean } = {},
  ) {
    map = this.map = runtimeMap(map);
    this.app = new pc.Application(canvas, {
      physicsWorld: createPhysicsWorld(),
      graphicsDeviceOptions: {
        deviceTypes: [pc.DEVICETYPE_WEBGL2],
        antialias: true,
      },
    });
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
    if (map.terrain) this.sceneryBatches = new SceneryBatches(this.app.batcher!);
    this.batchGroup = this.mapBatch;
    // Until a match is deployed, a draw whose shader is still compiling is
    // skipped for that frame instead of stalling the page until the GPU
    // driver finishes it (KHR_parallel_shader_compile). The briefing's
    // backdrop and the shader warm-up then never freeze the menu, and in
    // battle a shader the warm-up missed costs a few blank frames for that
    // one thing instead of a frozen page (see patientInBattle).
    const device = this.app.graphicsDevice as unknown as { setShader?: (shader: unknown, asyncCompile?: boolean) => void };
    const setShader = device.setShader?.bind(device);
    if (setShader) device.setShader = (shader, asyncCompile = false) => setShader(shader, asyncCompile || this.patientShaders);
    // One grade and tone curve on every level (src/tone-curve.ts), installed
    // before anything compiles; its uniforms follow the look every frame.
    if (visualSwitch("tonechunk")) installToneCurve(this.app.graphicsDevice as pc.GraphicsDevice);
    this.app.on("update", () => this.applyTone());
    // Height fog with sun glow (src/height-fog.ts): its camera uniforms are
    // set after the frame's camera has moved.
    if (heightFogEnabled()) installHeightFog(this.app.graphicsDevice as pc.GraphicsDevice);
    this.app.on("prerender", () => this.applyFog());
    // After draw() has placed the camera for this frame.
    this.app.on("prerender", () => this.scheduleShadowCascades());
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
  private pendingBuild?: Work;
  private surfaceBaker?: SurfaceBaker;
  // See the constructor. It stays on in battle too: a shader the warm-up did
  // not cover (a first explosion, a burning wreck) then skips its draw for a
  // few frames instead of freezing the page while the driver links it
  // (up to 800 ms on an M3). The render review turns it off in battle
  // (patientInBattle), so its frames are always whole; without
  // KHR_parallel_shader_compile it makes no difference.
  patientShaders = true;
  patientInBattle = true;
  private *setUpSteps(quality: Quality): Work {
    this.surfaceBaker?.want(battlefieldSurfaces(!!this.map.fort));
    yield* this.applyLookSteps();
    yield "sky";
    this.setQuality(quality);
    yield "quality";
    yield* this.buildMapSteps();
    this.surfaceBaker?.dispose();
    this.surfaceBaker = undefined;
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
  private buildMap() {
    finish(this.buildMapSteps());
  }
  // The whole battlefield, as a job that yields between pieces so the page
  // can build it in slices behind the briefing (see buildGradually).
  private tanks() {
    return (this.tankView ??= new TankView(
      this.app,
      (...a) => this.cube(...a),
      (c) => this.material(c),
      {
        meshMaterial: () => this.modelMaterial("#ffffff", true),
        fx: () => this.battle().core,
        ground: (x, z) => groundHeight(x, z, this.map),
        wet: () => groundMaterial(this.map) === "mud",
      },
    ));
  }
  private *buildMapSteps(): Work {
    const map = this.map;
    const trenches = !mapTraits(map).testRange;
    this.mapRoot = this.joint("battlefield", this.app.root);
    this.worldParent = this.mapRoot;
    this.batchGroup = this.mapBatch;
    if (map.terrain) yield* this.prepareSurface("mud");
    this.craterMarks.clear();
    this.freshCraters = [];
    for (const crater of map.destruction?.craters ?? []) this.craterMarks.add(crater);
    for (const key of terrainPatchKeys(map)) {
      this.rebuildTerrainPatch(key);
      yield "terrain";
    }
    while (this.terrainBlocks?.flush(4)) yield "terrain";
    if (map.terrain) yield* this.buildTrenchTerrain();
    this.fortRoof = undefined;
    // Buildings, cover and trees follow: take in the surfaces the worker baked
    // meanwhile (the build waits here, page idle, for any still baking).
    yield* this.collectBakedSurfaces();
    if (map.fort) {
      this.buildFort();
      yield "fort";
    }
    if (map.zeppelin) {
      this.buildZeppelin();
      yield "zeppelin";
    }
    for (const b of map.boxes) {
      if (map.destruction?.objects[b.id!]) continue;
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
      const obstacle = this.cube(b.kind, b.x, base + b.h / 2, b.z, b.w, b.h, b.d, c, true);
      if (map.fort) {
        if (b.id?.startsWith("fort-roof-") || b.id?.startsWith("fort-vault-")) obstacle.render!.enabled = false;
        else this.fortStone(obstacle, b.w, b.h, b.d, b.walkable ? "#939081" : "#858073");
      } else if (map.zeppelin) this.zeppelinSurface(obstacle, b);
      // A derelict tank's collider: the charred hull is drawn in its place.
      if (b.id?.startsWith("derelict-")) obstacle.render!.enabled = false;
      // Railhead's wagons, stores and walls: the yard mesh draws them.
      const yardDrawn = railheadDrawsBox(map, b);
      if (yardDrawn) obstacle.render!.enabled = false;
      const modelled = this.map.boxes.some((q) => q.model) && b.kind === "building";
      if (modelled) {
        // The box stays as the collider; the loaded model replaces its look.
        obstacle.render!.enabled = false;
        if (b.model) this.placeLandmark(b, obstacle);
      }
      if (b.kind === "wire" && base > 0.5) {
        // A crawl canopy: stakes from the ground on both sides, strands
        // criss-crossing overhead at the collider's height.
        obstacle.render!.enabled = false;
        const ground = groundHeight(b.x, b.z, map);
        for (let z = -b.d / 2; z <= b.d / 2 + 0.01; z += 2)
          for (const side of [-1, 1])
            this.cube("wire stake", b.x + (side * b.w) / 2, (ground + base + b.h) / 2, b.z + z, 0.1, base + b.h - ground, 0.1, "#3e3930");
        for (let x = -b.w / 2; x <= b.w / 2 + 0.01; x += b.w / 6)
          this.cube("wire strand", b.x + x, base + 0.06, b.z, 0.05, 0.05, b.d, "#6a5a45");
        for (let z = -b.d / 2; z <= b.d / 2 + 0.01; z += 0.5)
          this.cube("wire strand", b.x, base + 0.12, b.z + z, b.w, 0.05, 0.05, "#6a5a45");
        // Loose coils sag between the stakes, so the wire reads from a distance.
        for (let z = -b.d / 2 + 0.25; z < b.d / 2; z += 0.5)
          this.cube("barbed wire", b.x, base - 0.02, b.z + z, b.w * 1.05, 0.05, 0.05, "#5b4d3b").setEulerAngles(
            0,
            (z * 70) % 2 > 1 ? 32 : -32,
            0,
          );
      } else if (b.kind === "wire") {
        obstacle.render!.enabled = false;
        for (let x = -b.w / 2; x <= b.w / 2; x += 2) this.cube("wire stake", b.x + x, base + 0.45, b.z, 0.12, 0.9, 0.12, "#3e3930");
        for (const y of [0.3, 0.65]) this.cube("wire strand", b.x, base + y, b.z, b.w, 0.04, 0.04, "#474138");
        for (let x = -b.w / 2 + 1; x < b.w / 2; x += 2) {
          const barb = this.cube("barbed wire", b.x + x, base + 0.45, b.z, 1.6, 0.04, 0.04, "#474138");
          barb.setEulerAngles(0, 0, x % 4 ? 24 : -24);
        }
      }
      if (b.kind === "sandbag")
        for (let x = -b.w / 2 + 1; x < b.w / 2; x += 1.2)
          this.cube("bag seam", b.x + x, base + b.h / 2, b.z - 0.01, 0.05, b.h + 0.02, b.d + 0.03, "#807252");
      if (b.kind === "building" && !modelled && !yardDrawn) {
        this.cube("roof", b.x, base + b.h + 0.15, b.z, b.w + 0.3, 0.3, b.d + 0.3, "#454f50");
        for (let y = 2; y < b.h; y += 3) this.cube("band", b.x, base + y, b.z, b.w + 0.05, 0.12, b.d + 0.05, "#b4b2a0");
      }
      if (b.kind === "container" && !yardDrawn)
        for (let i = -b.d / 2 + 0.4; i < b.d / 2; i += 0.7) this.cube("rib", b.x, b.h / 2, b.z + i, b.w + 0.08, b.h, 0.07, "#465f61");
    }
    for (const object of Object.values(map.destruction!.objects)) {
      this.buildDestructible(object);
      yield "destructibles";
    }
    if (map.coast) {
      this.buildCoast();
      yield "coast";
    }
    if (map.canal) {
      this.buildCanal();
      yield "canal";
    }
    if (map.streams) {
      this.buildStreams();
      yield "streams";
    }
    if (map.boundary) {
      this.buildBoundaryWire();
      yield "boundary";
    }
    if (map.backdrop) {
      this.buildBackdrop();
      yield "backdrop";
      if (map.woodland) {
        this.buildDeadZoneForest();
        yield "forest";
      }
      if (map.terrain?.trenchLines?.length) {
        this.buildTrenchDressing();
        yield "trench dressing";
      }
      if (trenchGround(map) || map.noMansLand) {
        this.buildNoMansLand();
        yield "no man's land";
      }
      for (const d of map.derelicts ?? []) {
        // A wreck never moves: its hundred-odd parts join the static map batch.
        const wreck = this.tanks().placeDerelict(d, this.mapRoot);
        for (const render of wreck.findComponents("render") as pc.RenderComponent[]) render.batchGroupId = this.mapBatch;
        yield "no man's land";
      }
    }
    this.campSmoke = undefined;
    if (trainingCampDressed(map)) {
      this.buildTrainingCamp();
      yield "camp";
    }
    if (railheadDressed(map)) {
      this.buildRailheadYard();
      yield "yard";
    }
    if (this.look.atmosphere) {
      this.buildAtmosphere();
      yield "atmosphere";
    }
    if (map.night) {
      this.buildNight();
      yield "night";
    }
    for (const [x, z, w, d] of map.coast || map.backdrop || map.sky || trainingCampDressed(map) || railheadDressed(map)
      ? []
      : [
          [0, -map.depth / 2, map.width + 1, 1],
          [0, map.depth / 2, map.width + 1, 1],
          [-map.width / 2, 0, 1, map.depth],
          [map.width / 2, 0, 1, map.depth],
        ])
      this.cube("perimeter", x, 2, z, w, 4, d, trenches ? "#716650" : "#666e69", true);
    if (!trenches)
      for (let i = -45; i < 50; i += 10) {
        this.cube("road marking", i, 0.015, -1, 3, 0.02, 0.12, "#b8b29b");
        this.cube("road marking", 1, 0.015, i, 0.12, 0.02, 3, "#b8b29b");
      }
    this.batchGroup = -1;
    if (map.zeppelin) this.shadeUnderSkin();
    yield "map pieces";
    // One batch group at a time, so no slice merges them all.
    // Ascending, the order a single generate() call would build them in.
    const groups = [this.mapBatch, this.coverBatch, this.boardBatch, ...(this.sceneryBatches?.ids() ?? [])].sort((x, y) => x - y);
    for (const group of groups) {
      this.app.batcher!.generate([group]);
      yield "batches";
    }
    this.worldParent = undefined;
  }
  private *buildTrenchTerrain(): Work {
    const terrain = this.map.terrain!;
    const previousBatch = this.batchGroup;
    this.batchGroup = -1;
    for (const [index, crater] of terrain.craters.entries()) {
      const root = this.joint("old shell scar", this.mapRoot);
      // Its rubble joins the 32 m scenery batch it lies in (below), rather
      // than drawing each clod on its own.
      this.groundDecor.push({ root, ...crater, batched: true });
      this.worldParent = root;
      if (!terrain.relief) {
        const disk = new pc.Entity("shell scar");
        disk.addComponent("render", {
          type: "cylinder",
          material: this.material("#44392b"),
          castShadows: false,
          batchGroupId: -1,
        });
        disk.setLocalScale(crater.radius * 2, 0.025, crater.radius * 2);
        disk.setLocalPosition(crater.x, terrain.bankHeight + hillHeight(crater.x, crater.z, this.map) + 0.015, crater.z);
        root.addChild(disk);
      }
      const scar = terrain.shellScars?.[index] ?? {
        ...crater,
        radiusX: crater.radius,
        radiusZ: crater.radius,
        depth: crater.depth ?? 0.6,
      };
      this.batchGroup = this.boardBatch;
      for (const clod of scarRubble(scar)) {
        const part = this.cube(
          "crater rubble",
          clod.x,
          groundHeight(clod.x, clod.z, this.map) + clod.h / 2 - 0.025,
          clod.z,
          clod.w,
          clod.h,
          clod.d,
          "#70624c",
        );
        part.render!.type = "sphere";
        part.setLocalEulerAngles(0, clod.yaw, 0);
      }
      this.batchGroup = -1;
      yield "craters";
    }
    this.worldParent = this.mapRoot;
    this.buildGroundDressing();
    yield "ground dressing";
    this.batchGroup = this.boardBatch;
    for (const prop of battlefieldProps(this.map)) {
      yield "trench equipment";
      const root = this.joint("abandoned trench equipment", this.mapRoot, prop.x, prop.y, prop.z);
      root.setLocalEulerAngles(0, prop.yaw, 0);
      this.groundDecor.push({
        root,
        x: prop.x,
        z: prop.z,
        radius: 0.7,
        batched: true,
      });
      if (prop.kind === "helmet") {
        const dome = this.cube("discarded helmet", 0, 0.09, 0, 0.32, 0.16, 0.34, "#555844", false, root);
        dome.render!.type = "sphere";
        this.cube("helmet brim", 0, 0.025, 0, 0.4, 0.025, 0.42, "#484c3e", false, root);
      } else if (prop.kind === "pack") {
        this.cube("discarded pack", 0, 0.09, 0, 0.34, 0.16, 0.4, "#625b46", false, root);
        this.cube("pack strap", 0.07, 0.174, 0, 0.045, 0.012, 0.42, "#433e30", false, root);
      } else {
        for (let i = 0; i < 3; i++) {
          const plank = this.cube("wood", (i - 1) * 0.12, 0.025 + i * 0.018, 0, 0.13, 0.04, 0.7 + i * 0.12, "#665943", false, root);
          plank.setLocalEulerAngles(0, i * 31 - 20, 0);
        }
      }
    }
    yield "trench equipment";
    for (const root of trenchRoots(this.map)) {
      const group = this.joint("exposed bank roots", this.mapRoot);
      this.groundDecor.push({ root: group, x: root.x, z: root.z, radius: 0.6, batched: true });
      for (let i = 1; i < root.points.length; i++) {
        const a = root.points[i - 1],
          b = root.points[i];
        const direction = new pc.Vec3(b.x - a.x, b.y - a.y, b.z - a.z);
        const part = this.cube(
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
    for (const prop of [...forestFloorProps(this.map), ...villageGardenProps(this.map)]) {
      yield "ground detail";
      const root = this.joint("forest floor detail", this.mapRoot, prop.x, prop.y, prop.z);
      root.setLocalEulerAngles(0, prop.yaw, 0);
      const piece = this.forestPart(prop.shape, prop.shape, forestVariant(`${prop.x}:${prop.z}`), 0, 0, 0, ...prop.scale, prop.tint, root);
      piece.render!.castShadows = false;
      this.groundDecor.push({ root, x: prop.x, z: prop.z, radius: prop.radius, batched: true });
    }
    yield "ground detail";
    for (const b of duckboards(this.map)) {
      const root = this.joint("duckboard walkway", this.mapRoot, b.x, 0, b.z);
      for (let i = 0; i < 9; i++) {
        const wear = Math.sin(b.x * 19 + b.z * 31 + i * 13);
        const plank = this.cube(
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
      root.enabled = intactBoard(b, this.map);
      this.boardVisuals.push({ root, ...b });
    }
    // Ypres (polish E4): duckboard tracks over the open mud; a crater
    // landing on a stretch takes it away like other ground decor.
    this.buildDuckboardTracks();
    for (const prop of [...this.boardVisuals, ...this.groundDecor.filter((p) => p.batched)]) {
      const group = this.worldBatch(this.boardBatch, prop.x, prop.z);
      for (const render of prop.root.findComponents("render") as pc.RenderComponent[])
        if (render.batchGroupId === this.boardBatch) render.batchGroupId = group;
    }
    this.batchGroup = previousBatch;
  }
  setMap(map: MapDefinition) {
    const restore = !!this.map.destruction?.revision || this.map.id !== map.id;
    if (map !== this.map) this.terrainGeometryCache = undefined;
    this.map = map;
    if (!restore) return;
    this.clearEnvironmentEffects();
    this.visualWork.clear();
    // buildMap below rebuilds every patch.
    this.terrainWork.clear();
    this.pendingCasualties.clear();
    // Dynamic bodies belong to this terrain world; release them before it.
    for (const c of this.casualties) this.releaseCasualty(c);
    this.casualties = [];
    this.ragdollPhysics?.destroy();
    this.ragdollPhysics = undefined;
    for (const mesh of this.casualtyTemplates.values()) {
      mesh.decRefCount();
      mesh.destroy();
    }
    this.casualtyTemplates.clear();
    this.terrainGeometryCache = undefined;
    this.terrainPhysics.destroy();
    for (const patch of this.terrainPatches.values()) patch.entity.destroy();
    this.terrainPatches.clear();
    this.terrainBlocks?.destroy();
    this.terrainBlocks = undefined;
    this.objectVisuals.clear();
    this.objectStates.clear();
    this.relightDue.clear();
    this.relightQueue = [];
    this.groundDecor = [];
    this.propFollow = undefined;
    this.propMeshes = [];
    this.propPieces = [];
    this.propStrands = [];
    for (const mesh of this.waterMeshes) mesh.destroy();
    this.waterMeshes = [];
    this.boardVisuals = [];
    this.rainView?.destroy();
    this.rainView = undefined;
    this.fortDust?.destroy();
    this.fortDust = undefined;
    this.fortLamps = [];
    this.heatView?.destroy();
    this.heatView = undefined;
    this.zeppelinRaid?.destroy();
    this.zeppelinRaid = undefined;
    this.zeppelinProps = [];
    this.zeppelinInsets = undefined;
    this.groundScatter?.destroy();
    this.groundScatter = undefined;
    this.mapRoot.destroy();
    this.dirtyWorldBatches?.clear();
    this.sceneryBatches?.clear();
    this.sceneryBatches = map.terrain ? new SceneryBatches(this.app.batcher!) : undefined;
    this.terrainPhysics = new TerrainPhysics();
    this.buildMap();
  }
  private rebuildTerrainPatch(key: string, deferVisual = false) {
    const geometryStart = battlePerformance.begin();
    this.terrainGeometryCache ??= new TerrainGeometryCache(this.map);
    const data = this.terrainGeometryCache.build(key);
    battlePerformance.end("terrainGeometry", geometryStart);
    if (!data.indices.length) return;
    // Reuse the entity and mesh. Native collision still changes synchronously.
    let patch = this.terrainPatches.get(key);
    if (!patch) {
      patch = { entity: this.joint(`terrain ${key}`, this.mapRoot) };
      this.terrainPatches.set(key, patch);
    }
    const physicsStart = battlePerformance.begin();
    if (!this.terrainPhysics.setPatch(key, data, patch.entity)) battlePerformance.count("terrainCollisionFull");
    battlePerformance.end("terrainCollision", physicsStart);
    battlePerformance.count("terrainPatches");
    if (deferVisual) {
      this.visualWork.set(`terrain:${key}`, { kind: "terrain", run: () => this.uploadTerrainPatch(key, data) });
    } else this.uploadTerrainPatch(key, data);
  }
  // Rebuilds queued terrain patches, nearest the camera first: always one,
  // then more while the frame's budget lasts. A patch's geometry and collider
  // change here; its mesh is uploaded as visual work on a following frame, so
  // no single frame carries both halves. Bullets and sight lines meet the old
  // ground for the frame or two before a distant patch is rebuilt.
  private flushTerrainWork(budgetMs = 4, now = () => performance.now()) {
    if (!this.terrainWork.size) return 0;
    const start = now(),
      eye = this.camera?.getPosition();
    const keys = [...this.terrainWork];
    if (eye) {
      const away = (key: string) => {
        const [x, z] = key.split(",").map(Number);
        return Math.hypot((x + 0.5) * terrainPatchSize - eye.x, (z + 0.5) * terrainPatchSize - eye.z);
      };
      const distance = new Map(keys.map((k) => [k, away(k)]));
      keys.sort((a, b) => distance.get(a)! - distance.get(b)!);
    }
    let done = 0;
    const rebuilt: string[] = [];
    for (const key of keys) {
      if (done && now() - start >= budgetMs) break;
      this.terrainWork.delete(key);
      this.rebuildTerrainPatch(key, true);
      rebuilt.push(key);
      done++;
    }
    // Props on the rebuilt ground settle with it, in the same frame.
    this.settleProps(rebuilt);
    return done;
  }
  private settleProps(patches: string[]) {
    const follow = this.propFollow;
    if (!follow || !patches.length) return;
    follow.invalidate(patches);
    if (!follow.pending) return;
    const ground = (x: number, z: number) => groundHeight(x, z, this.map);
    for (const i of follow.settle(ground)) {
      const chunk = follow.chunks[i],
        mesh = this.propMeshes[i]?.mesh;
      if (!mesh) continue;
      mesh.setPositions(chunk.positions);
      mesh.setNormals(chunk.normals);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
    }
    const near = new Set(patches);
    for (const piece of this.propPieces) {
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
      if (render && render.batchGroupId >= 0) this.queueWorldBatch(render.batchGroupId);
    }
    for (const strand of this.propStrands) {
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
  private uploadTerrainPatch(key: string, data: TerrainGeometry) {
    const start = battlePerformance.begin();
    const normals = terrainNormals(this.map, data, pc.calculateNormals(data.positions, data.indices));
    const tangents = this.map.terrain ? pc.calculateTangents(data.positions, normals, data.uvs, data.indices) : undefined;
    this.terrainBlocks ??= new TerrainBlocks(
      this.app.graphicsDevice,
      (name) => this.joint(name, this.mapRoot),
      () => {
        const material = this.map.terrain ? this.surfaceMaterial("mud", "#ffffff") : this.material("#ffffff");
        material.diffuseVertexColor = true;
        material.update();
        return material;
      },
    );
    const patch = this.terrainPatches.get(key);
    if (patch) patch.data = data;
    const colors = paintCraterMarks(
      data.positions,
      data.colors,
      this.craterMarks?.near(key),
      craterSoil(groundMaterial(this.map)),
      !!this.map.terrain,
    );
    this.terrainBlocks.set(key, { positions: data.positions, normals, uvs: data.uvs, tangents, colors, indices: data.indices });
    battlePerformance.end("terrainMesh", start);
  }
  private clearEnvironmentEffects() {
    this.kitCollapseView?.clear();
    this.kitCollapseView = undefined;
    for (const fall of this.fallingTrees) fall.pivot.destroy();
    this.fallingTrees = [];
    this.debris.clear();
  }
  private finishTreeFall(fall: FallingTree) {
    for (const render of [...(fall.hidden?.log ?? []), ...(fall.hidden?.stump ?? [])]) render.enabled = true;
    fall.pivot.destroy();
    this.fallingTrees = this.fallingTrees.filter((f) => f !== fall);
  }
  private startTreeFall(object: Destructible) {
    const root = this.objectVisuals.get(object.id);
    if (!root) return;
    if (this.fallingTrees.length >= maxFallingTrees) this.finishTreeFall(this.fallingTrees[0]);
    // The standing tree's last drawn state: [stage, crown level, ...].
    const [stage, standingCrown] = JSON.parse(this.objectStates.get(object.id) ?? "[0,0]") as number[];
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
    const pivot = this.joint("falling tree", this.app.root);
    pivot.setPosition(b.x, base, b.z);
    root.reparent(pivot);
    root.setLocalPosition(0, 0, 0);
    this.objectVisuals.delete(object.id);
    const log = this.map.destruction!.objects[`log-${b.id}`]?.original;
    const dx = log ? log.x - b.x : 0,
      dz = log ? log.z - b.z : 0;
    this.fallingTrees.push({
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
  // A standing crown that thins or loses its top sheds leaves and twigs from
  // where it hung. A tree that falls whole carries its crown down instead.
  private shedCrown(object: Destructible) {
    const b = object.original;
    if (b.kind !== "tree" || object.stage === 2) return;
    const drawn = this.objectStates.get(object.id);
    const was = drawn ? ((JSON.parse(drawn) as number[])[1] ?? 0) : 0;
    const now = crownLevel(b, object);
    if (now >= was) return;
    const lost = was - now,
      seed = (forestVariant(object.id) * 97 + (object.hp | 0)) >>> 0;
    const at = { x: b.x, y: (b.baseY ?? 0) + b.h * 0.72, z: b.z };
    this.spawnDebris(at, "leaf", 7 * lost + 4, seed);
    this.spawnDebris(at, "wood", 2 * lost + 1, seed + 13);
  }
  private spawnDebris(at: V3, kind: DebrisKind, count: number, seed: number, smallChips = false) {
    this.debris.spawn(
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
  private groundDebris(): DebrisKind {
    return impactDebris(groundMaterial(this.map)) ?? "earth";
  }
  private drawEnvironmentEffects(dt: number) {
    // Swing spans turn shut over swingRules.turnSeconds, eased at both ends.
    for (const s of this.swingSpans ?? []) {
      if (!s.angle || !swingClosed(s.crossing, this.map)) continue;
      s.angle = Math.max(0, s.angle - (swingOpenAngle * Math.min(dt, 0.1)) / swingRules.turnSeconds);
      const t = s.angle / swingOpenAngle;
      s.pivot.setLocalEulerAngles(0, swingOpenAngle * t * t * (3 - 2 * t), 0);
    }
    const flow = this.streamFlow;
    if (flow && this.map.streams) {
      flow.time += Math.min(dt, 0.1);
      flow.pending += dt;
      if (flow.pending >= 1 / 30) {
        flow.material.normalMapOffset.set(Math.sin(flow.time * 0.7) * 0.02, (-flow.time * 0.32) % 1);
        flow.material.update();
        flow.pending = 0;
      }
    }
    const sea = this.coastalSea;
    if (sea && (this.map.coast || this.map.canal)) {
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
    for (const fall of [...this.fallingTrees]) {
      fall.age += dt;
      const pose = treeFallPose(fall.age),
        b = fall.source,
        log = fall.log;
      const length = log ? Math.max(log.w, log.d) : 1.15;
      fall.root.setLocalScale(1, 1 + (length / fall.height - 1) * pose.blend, 1);
      fall.pivot.setRotation(new pc.Quat().setFromAxisAngle(fall.axis, log ? pose.angle : 0));
      const base = b.baseY ?? 0;
      fall.pivot.setPosition(b.x, base + (log ? (log.baseY ?? 0) + log.h / 2 - base : 0) * pose.blend, b.z);
      if (pose.angle > 20 || !log) for (const render of fall.hidden?.stump ?? []) render.enabled = true;
      if (pose.landed && !fall.landed) {
        fall.landed = true;
        const at = {
          x: log?.x ?? b.x,
          z: log?.z ?? b.z,
          y: groundHeight(log?.x ?? b.x, log?.z ?? b.z, this.map) + 0.15,
        };
        this.spawnDebris(at, this.groundDebris(), 8, b.x * 7 + b.z);
        this.spawnDebris(at, "wood", 10, b.z * 9);
        // The crown bursts as it hits: a spray of leaves and splinters where it lands.
        if (fall.crown && log) {
          const top = { x: b.x + (log.x - b.x) * 2, z: b.z + (log.z - b.z) * 2 };
          const crown = { ...top, y: groundHeight(top.x, top.z, this.map) + 1 };
          this.spawnDebris(crown, "leaf", 24, b.x + 3);
          this.spawnDebris(crown, "wood", 8, b.z + 5);
        } else if (fall.crown) this.spawnDebris({ ...at, y: at.y + 0.8 }, "leaf", 10, b.x);
      }
      if (pose.finished) this.finishTreeFall(fall);
    }
    const destruction = this.map.destruction,
      debrisStart = battlePerformance.begin();
    this.debris.advance(
      dt,
      (x, z, y) => (y === undefined ? groundHeight(x, z, this.map) : supportHeight(x, z, this.map, y + 0.3)),
      destruction?.revision ?? 0,
    );
    if (!this.debrisView && this.app.graphicsDevice) this.debrisView = new DebrisView(this.app, this.app.root, maxDebris);
    this.debrisView?.draw(this.debris);
    battlePerformance.end("debris", debrisStart);
  }
  // Hand a standing piece's visual to the collapse view: out of its static
  // batch (which is rebuilt without it) and out of the world's bookkeeping.
  private liftDestructible(id: string) {
    const root = this.objectVisuals.get(id),
      b = this.map.destruction?.objects[id]?.original;
    if (!root || !b) return null;
    for (const render of root.findComponents("render") as pc.RenderComponent[]) render.batchGroupId = -1;
    this.queueWorldBatch(this.worldBatch(this.coverBatch, b.x, b.z));
    this.objectVisuals.delete(id);
    return root;
  }
  private buildDestructible(object: Destructible) {
    const b = object.original;
    // Kit pieces bake the room light, which their building's breaches change.
    const building =
      b.architecture && !b.architecture.roofPitch && object.stage < 2
        ? this.map.buildings?.find((x) => x.kit && x.id === b.architecture!.building)
        : undefined;
    const light = building ? breachKey(this.map.destruction, building) : 0;
    // Crowns thin before trunks break (crownLevel), so a torn crown rebuilds too.
    const crown = crownLevel(b, object);
    const signature = JSON.stringify([
      object.stage,
      crown,
      b.baseY,
      b.w,
      b.h,
      b.d,
      b.treeStyle,
      light,
      // A wall bitten by a blast's hole (src/wall-holes.ts) is drawn again.
      b.architecture?.holes?.length ?? 0,
    ]);
    if (this.objectStates.get(object.id) === signature) return false;
    this.objectStates.set(object.id, signature);
    this.objectVisuals.get(object.id)?.destroy();
    this.objectVisuals.delete(object.id);
    if (object.stage === 2 && !object.lining) return true;
    if (object.lining && object.stage > 0) return this.buildBrokenLining(object);
    const previousBatch = this.batchGroup;
    this.batchGroup = this.worldBatch(this.coverBatch, b.x, b.z);
    const root = this.joint(object.id, this.mapRoot);
    const h = b.h * (object.stage === 1 && !b.architecture ? 0.6 : 1),
      base = b.baseY ?? 0;
    if (b.architecture || (b.kind === "rubble" && (b.id?.startsWith("village-rubble-") || b.rubbleStyle))) {
      const pitch = ((b.architecture?.roofPitch ?? 0) * 180) / Math.PI;
      const solid = this.cube("architectural collision", b.x, base + h / 2, b.z, b.w, h, b.d, "#aa9680", true, root, pitch);
      solid.render!.enabled = false;
      // Kit-building pieces carry their own baked room light, so they don't share meshes.
      // The room light includes the building's breaches (src/room-light.ts):
      // its key changes as they open, and the piece is baked again.
      const shape = { ...b, h },
        key = architectureKey(shape, object.stage) + (building ? "@" + b.id + (light ? "#" + light : "") : "");
      const models = (this.architecturalModels ??= new Map());
      // A piece baked again drops its previous light's meshes.
      const pieceKeys = (this.pieceModelKeys ??= new Map()),
        previousKey = building ? pieceKeys.get(object.id) : undefined;
      if (previousKey !== undefined && previousKey !== key) {
        for (const m of models.get(previousKey) ?? []) (this.retiredMeshes ??= []).push(m.meshKey);
        models.delete(previousKey);
      }
      if (building) pieceKeys.set(object.id, key);
      if (!models.has(key))
        models.set(
          key,
          (building
            ? shadeArchitecture(
                architectureGeometry(shape, object.stage),
                b,
                h,
                building,
                light ? breaches(this.map.destruction, building) : [],
              )
            : architectureGeometry(shape, object.stage)
          ).map((data) => {
            const meshKey = "architecture-" + key + "-" + data.surface;
            this.modelMesh(meshKey, () => data);
            return { surface: data.surface, meshKey };
          }),
        );
      for (const model of models.get(key)!) {
        const e = this.cube("architectural " + model.surface, b.x, base + h / 2, b.z, 1, 1, 1, "#ffffff", false, root, pitch);
        const materialKey = "architecture-" + model.surface;
        if (!this.materials.has(materialKey)) {
          const material = this.surfaceMaterial(model.surface, "#ffffff").clone();
          material.diffuseVertexColor = true;
          material.update();
          this.materials.set(materialKey, material);
        }
        e.render!.meshInstances = [new pc.MeshInstance(this.kitMeshes.get(model.meshKey)!, this.materials.get(materialKey)!, e)];
      }
      this.objectVisuals.set(object.id, root);
      this.batchGroup = previousBatch;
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
          material: this.map.woodland && type === "cylinder" ? this.surfaceMaterial("wood", tint) : this.material(tint),
          castShadows: true,
          receiveShadows: true,
          batchGroupId: this.batchGroup,
        });
        e.setLocalPosition(x, y, z);
        e.setLocalScale(w, h, d);
        root.addChild(e);
        if (sway && (type === "sphere" || type === "cone")) this.swayPrimitive(e, type, sway[0], sway[1], 1, tint);
        return e;
      };
      const seed = [...object.id].reduce((n, c) => n + c.charCodeAt(0), 0);
      if (b.kind !== "brush") {
        const solid = this.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, "#5e4934", true, root);
        solid.render!.enabled = false;
        // Woodland trees, and every map's shattered and bare trunks (visual
        // upgrades idea 5): tapered, splintered bark with forked dead limbs
        // instead of a cylinder with box branches.
        if (b.kind === "tree" && (this.map.woodland || (!!b.treeStyle && !treeHasCrown(b)))) {
          const variant = forestVariant(object.id);
          // Off the woodland maps a snapped tree is a stump-high snag with a torn top.
          const snag = !this.map.woodland && b.treeStyle === "snapped";
          this.forestPart(
            snag ? "snapped bark snag" : "tapered bark trunk",
            snag ? "snag" : "trunk",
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
            this.forestPart(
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
            const spread = crown === 1 ? h * 0.55 : h;
            this.forestPart(
              "ragged woodland crown",
              b.treeStyle === "pine" ? "pine" : "crown",
              variant,
              b.x,
              base,
              b.z,
              spread,
              h,
              spread,
              crown === 1 ? "#6a6449" : b.treeStyle === "pine" ? "#536047" : "#626d4f",
              root,
            );
          }
          this.objectVisuals.set(object.id, root);
          this.batchGroup = previousBatch;
          return true;
        }
        if (b.kind === "log") this.buildLogs(b, base, h, seed, primitive);
        else
          primitive(
            b.kind,
            "cylinder",
            b.x,
            base + h / 2,
            b.z,
            b.w,
            h,
            b.d,
            object.stage ? "#4c3c2c" : b.treeStyle ? "#4f473d" : "#66503a",
          );
      }
      if (b.kind === "tree") {
        const bare = !treeHasCrown(b);
        const woodland = !!this.map.woodland;
        for (let i = 0; i < (b.treeStyle === "bare" ? 5 : woodland ? 4 : 2); i++) {
          const side = i % 2 ? 1 : -1;
          const angle = ((seed + i * 137) * Math.PI) / 180;
          const branch = primitive(
            "tree branch",
            "cylinder",
            b.x + (woodland ? Math.sin(angle) : side) * h * (woodland ? 0.07 : 0.09),
            base + h * (0.43 + (i % 3) * 0.14),
            b.z + (woodland ? Math.cos(angle) * h * 0.07 : 0),
            b.w * (woodland ? 0.22 : 0.35),
            h * (woodland ? (bare ? 0.24 : 0.2) : bare ? 0.26 : 0.42),
            b.w * (woodland ? 0.22 : 0.35),
            bare ? "#51473a" : "#5a4833",
          );
          branch.setLocalEulerAngles(0, (seed + i * 73) % 180, side * (38 + (i % 3) * 11));
        }
        if (b.treeStyle) {
          for (let i = 0; i < 4; i++) {
            const angle = ((seed + i * 90) * Math.PI) / 180;
            const rootPart = primitive(
              "exposed root",
              "cylinder",
              b.x + Math.sin(angle) * b.w * 0.6,
              base + 0.07,
              b.z + Math.cos(angle) * b.w * 0.6,
              0.14,
              0.65 + (i % 2) * 0.25,
              0.12,
              "#51483b",
            );
            rootPart.setLocalEulerAngles(83, seed + i * 90, 0);
          }
          for (let i = 0; i < 3; i++) {
            const tip = this.cube(
              "splintered tree tip",
              b.x + (i - 1) * b.w * 0.2,
              base + h - 0.1,
              b.z,
              b.w * 0.16,
              0.25 + (i % 2) * 0.16,
              b.d * 0.32,
              i % 2 ? "#76644a" : "#504334",
              false,
              root,
            );
            tip.setLocalEulerAngles((seed + i * 11) % 20, seed % 180, i * 9 - 8);
          }
        }
        const style = crown === 1 ? "sparse" : b.treeStyle;
        if (crown === 2 && b.treeStyle === "pine") {
          for (let i = 0; i < 4; i++) {
            const crown = primitive(
              "broken pine crown",
              "cone",
              b.x + Math.sin(seed + i * 2.4) * b.h * 0.025,
              base + b.h * (i === 3 ? 0.94 : 0.58 + i * 0.105),
              b.z + Math.cos(seed + i * 2.4) * b.h * 0.025,
              b.h * (0.43 - i * 0.078),
              b.h * (i === 3 ? 0.24 : 0.3 - i * 0.045),
              b.h * (0.38 - i * 0.065),
              i % 2 ? "#49523e" : "#555d45",
              ["crown", 0.6],
            );
            crown.setLocalEulerAngles(0, seed + i * 53, i % 2 ? 4 : -3);
          }
        } else if (crown > 0 && this.map.woodland && style === "sparse") {
          for (let i = 0; i < 5; i++)
            primitive(
              "torn woodland crown",
              "sphere",
              b.x + Math.sin(seed + i * 2.4) * b.h * 0.1,
              base + b.h * [0.63, 0.73, 0.84, 0.69, 0.92][i],
              b.z + Math.cos(seed + i * 2.4) * b.h * 0.1,
              b.h * 0.22,
              b.h * (0.21 + (i % 2) * 0.05),
              b.h * 0.22,
              i % 2 ? "#62674b" : "#4f5b42",
              ["crown", 0.7],
            );
        } else if (crown > 0)
          for (let i = 0; i < (style === "sparse" ? 2 : 3); i++) {
            const sparse = style === "sparse";
            primitive(
              "tree crown",
              "sphere",
              b.x + Math.sin(seed + i * 2.4) * b.h * (sparse ? 0.06 : 0.1),
              base + b.h * (sparse ? 0.66 + i * 0.09 : 0.62 + (i % 2) * 0.12),
              b.z + Math.cos(seed + i * 2.4) * b.h * (sparse ? 0.06 : 0.1),
              b.h * (sparse ? 0.3 : 0.5),
              b.h * (sparse ? 0.38 : 0.7),
              b.h * (sparse ? 0.3 : 0.5),
              sparse ? (i % 2 ? "#68674c" : "#555b43") : i % 2 ? "#666b42" : "#56613d",
              ["crown", 0.7],
            );
          }
      } else if (b.kind === "brush" && gallipoliDressed(this.map)) {
        // Holly-oak scrub (polish E5): a few shapes, lobes swaying.
        // One mesh per bush, so it costs one draw before batching.
        const bush = hollyOakMesh(hollyOakParts(b, base, h, seed, object.stage), { x: b.x, y: base, z: b.z }, h * 1.1, phaseOf);
        const mesh = new pc.Mesh(this.app.graphicsDevice);
        mesh.setPositions(bush.positions);
        mesh.setNormals(bush.normals);
        mesh.setColors(bush.colors);
        mesh.setIndices(bush.indices);
        mesh.setVertexStream(windSemantic, bush.sway, 4);
        mesh.update(pc.PRIMITIVE_TRIANGLES);
        const scrub = this.joint("holly oak scrub", root, b.x, base, b.z);
        scrub.addComponent("render", {
          meshInstances: [new pc.MeshInstance(mesh, this.windMaterial(this.paintedMaterial(), "scrub", "holly oak"), scrub)],
          castShadows: true,
          receiveShadows: true,
          batchGroupId: this.batchGroup,
        });
      } else if (b.kind === "brush") {
        if (b.h < 0.6)
          for (let i = 0; i < 4; i++) {
            const blade = this.cube(
              "grass",
              b.x + (i - 1.5) * 0.2,
              base + h * 0.5,
              b.z + Math.sin(seed + i) * 0.3,
              0.06,
              h,
              0.12,
              i % 2 ? "#727448" : "#5d683e",
              false,
              root,
            );
            blade.setLocalEulerAngles(i * 9, seed % 180, (i - 1.5) * 12);
            this.swayPrimitive(blade, "box", "grass", 0, 0.6, i % 2 ? "#727448" : "#5d683e");
            // Blades 6 cm wide cast nothing a shadow map can show, yet filled
            // about 100 shadow draws per cascade on Verdun (visual plan S3).
            if (blade.render) blade.render.castShadows = false;
          }
        else
          for (let i = 0; i < 3; i++)
            primitive(
              "low foliage",
              "sphere",
              b.x + Math.sin(seed + i * 2.4) * b.w * 0.15,
              base + h * 0.52,
              b.z + Math.cos(seed + i * 2.4) * b.d * 0.15,
              b.w * 0.8,
              h,
              b.d * 0.8,
              object.stage ? "#777046" : i % 2 ? "#707446" : "#58633c",
              ["scrub", 0.1],
            );
      } else if (b.kind === "stump")
        primitive("splintered stump cap", "cylinder", b.x, base + h + 0.015, b.z, b.w * 0.94, 0.04, b.d * 0.94, "#b59d6b");
      this.objectVisuals.set(object.id, root);
      this.batchGroup = previousBatch;
      return true;
    }
    const detail = b.farmProp ? farmPropParts(b, h) : [];
    if (detail.length) {
      const solid = this.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, "#756044", !object.lining, root);
      solid.render!.enabled = false;
      for (const part of detail) {
        const piece = this.cube(part.name, b.x + part.at[0], base + part.at[1], b.z + part.at[2], ...part.size, part.tint, false, root);
        piece.render!.type = part.shape;
        if (part.rotation) piece.setLocalEulerAngles(...part.rotation);
        if (part.wood) piece.render!.material = this.surfaceMaterial("wood", part.tint);
        if (part.stone) piece.render!.material = this.surfaceMaterial("stone", part.tint);
      }
      this.objectVisuals.set(object.id, root);
      this.batchGroup = previousBatch;
      return true;
    }
    if (["masonry", "concrete", "rubble", "gun"].includes(b.kind)) {
      const tint =
        b.kind === "masonry"
          ? // Gallipoli's walls and cairn are dry limestone, not brick.
            gallipoliDressed(this.map)
            ? object.stage
              ? "#7d7566"
              : "#a39a86"
            : object.stage
              ? "#75584a"
              : "#94705a"
          : b.kind === "rubble"
            ? "#82766a"
            : b.kind === "gun"
              ? "#424b43"
              : ypresDressed(this.map) && b.landmark
                ? pillboxConcrete(object.stage)
                : "#8b8c80";
      const solid = this.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, tint, true, root);
      if (b.kind === "gun") {
        solid.render!.enabled = false;
        // A gun knocked out in an earlier fight: the same field gun the
        // crews man (src/field-guns.ts), lying over in its pit, laid on the
        // far side's line and left there.
        const side = b.x > 0 ? "red" : "blue";
        const wreck = this.buildFieldGun("abandoned field gun", fieldGunFor(factionFor(this.map, side)));
        root.addChild(wreck.root);
        wreck.root.setPosition(b.x + 0.4, base - 0.12, b.z);
        wreck.root.setEulerAngles(-6, side === "red" ? 90 : -90, 14);
        wreck.barrel.setLocalEulerAngles(-5, 0, 0);
        wreck.yaw.setLocalEulerAngles(0, -11, 0);
      } else if (b.kind !== "rubble") {
        const alongX = b.w > b.d;
        const rows = Math.min(9, Math.floor(h / (b.kind === "masonry" ? 0.4 : 0.65)));
        for (let row = 1; row <= rows; row++) {
          const y = base + (row * h) / (rows + 1);
          this.cube(
            "weathered mortar",
            b.x,
            y,
            b.z,
            b.w + 0.012,
            0.018,
            b.d + 0.012,
            b.kind === "masonry" ? "#5c5145" : "#60665e",
            false,
            root,
          );
          if (b.kind === "masonry") {
            const offset = (row % 2 ? 0.22 : -0.22) * Math.max(b.w, b.d);
            this.cube(
              "broken brick joint",
              b.x + (alongX ? offset : 0),
              y - (h / (rows + 1)) * 0.45,
              b.z + (!alongX ? offset : 0),
              alongX ? 0.018 : b.w + 0.015,
              (h / (rows + 1)) * 0.8,
              alongX ? b.d + 0.015 : 0.018,
              "#64584a",
              false,
              root,
            );
          }
        }
      } else {
        this.cube(
          "broken rubble cap",
          b.x - b.w * 0.12,
          base + h + 0.035,
          b.z + b.d * 0.1,
          b.w * 0.48,
          0.07,
          b.d * 0.55,
          "#a09380",
          false,
          root,
        );
      }
      // Pillbox scars (polish E4) as one vertex-coloured mesh per piece.
      if (b.kind === "concrete" && b.landmark && ypresDressed(this.map)) {
        const scars = backdropBoxMesh(
          pillboxScars(b, h, object.stage).map((part) => ({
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
        const mesh = new pc.Mesh(this.app.graphicsDevice);
        mesh.setPositions(scars.positions);
        mesh.setNormals(scars.normals);
        mesh.setColors(scars.colors);
        mesh.setIndices(scars.indices);
        mesh.update(pc.PRIMITIVE_TRIANGLES);
        const entity = this.joint("pillbox scars", root);
        entity.addComponent("render", {
          meshInstances: [new pc.MeshInstance(mesh, this.paintedMaterial(), entity)],
          castShadows: false,
          batchGroupId: this.batchGroup,
        });
      }
      this.objectVisuals.set(object.id, root);
      this.batchGroup = previousBatch;
      return true;
    }
    const tint = b.kind === "wood" ? (object.stage === 1 ? "#493624" : "#756044") : object.stage === 1 ? "#756951" : "#9a8c6a";
    const panel = this.cube(b.kind, b.x, base + h / 2, b.z, b.w, h, b.d, tint, !object.lining, root);
    // Intact trench revetments on refreshed maps show their faction finish.
    const style =
      object.lining && this.map.backdrop && object.stage === 0
        ? revetmentStyle(Number(object.id.split("-")[1]), b.x, factionFor(this.map, "blue"), germanConcrete(this.map))
        : "timber";
    if (style !== "timber") panel.render!.material = this.revetmentMaterial(style);
    if (style === "concrete") {
      // A poured slab needs no posts; a thin coping cap marks its top.
      this.cube("concrete coping", b.x, base + h - 0.03, b.z, b.w + 0.08, 0.08, b.d, "#7f7c74", false, root);
    } else if (b.kind === "wood" && style !== "sandbag") {
      const wear = [...object.id].reduce((n, c) => n + c.charCodeAt(0), 0);
      for (const dz of [-b.d / 2 + 0.08, b.d / 2 - 0.08]) {
        const postHeight = object.lining ? h * (0.9 + (wear % 7) * 0.01) : h + 0.06;
        this.cube("wood post", b.x, base + postHeight / 2, b.z + dz, b.w + 0.05, postHeight, 0.12, "#493d2f", false, root);
        if (object.lining)
          this.cube(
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
        this.cube("sandbag seam", x, base + h * 0.55, b.z, 0.025, 0.025, b.d + 0.01, "#655c46", false, root);
    }
    this.objectVisuals.set(object.id, root);
    this.batchGroup = previousBatch;
    return true;
  }
  // Polish D3 PR 1: a damaged trench lining splinters and leans over the
  // floor; one blown out with its backing lies wrecked at the foot
  // (src/revetment-damage.ts). Lining never collides, so neither does this.
  private buildBrokenBoard(board: { x: number; z: number }) {
    const previousBatch = this.batchGroup;
    this.batchGroup = this.worldBatch(this.boardBatch, board.x, board.z);
    const root = this.joint("broken duckboard", this.mapRoot);
    for (const piece of brokenDuckboard(board, (x, z) => groundHeight(x, z, this.map))) {
      const e = this.cube(piece.name, piece.x, piece.y, piece.z, piece.w, piece.h, piece.d, piece.tint, false, root);
      e.setLocalEulerAngles(piece.rx, piece.ry, piece.rz);
      e.render!.castShadows = false;
    }
    this.batchGroup = previousBatch;
    return root;
  }
  private buildBrokenLining(object: Destructible) {
    const b = object.original,
      previousBatch = this.batchGroup;
    this.batchGroup = this.worldBatch(this.coverBatch, b.x, b.z);
    const root = this.joint(object.id, this.mapRoot);
    const floorSide = baseGroundHeight(b.x - 0.3, b.z, this.map) < baseGroundHeight(b.x + 0.3, b.z, this.map) ? -1 : 1;
    const style = this.map.backdrop
      ? revetmentStyle(Number(object.id.split("-")[1]), b.x, factionFor(this.map, "blue"), germanConcrete(this.map))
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
      floor: groundHeight(footX, b.z, this.map),
    } as const;
    for (const piece of object.stage === 1 ? damagedRevetment(panel) : wreckedRevetment(panel)) {
      const e = this.cube(piece.name, piece.x, piece.y, piece.z, piece.w, piece.h, piece.d, piece.tint, false, root);
      e.setLocalEulerAngles(piece.rx, piece.ry, piece.rz);
      if (piece.name.endsWith("revetment") && style !== "timber") e.render!.material = this.revetmentMaterial(style);
      // Floor litter is too thin to cast a shadow worth its draw.
      if (piece.h < 0.13 || (piece.w < 0.13 && piece.h < 0.2)) e.render!.castShadows = false;
    }
    this.objectVisuals.set(object.id, root);
    this.batchGroup = previousBatch;
    return true;
  }
  updateWorld(change: DestructionChange) {
    this.worldChanged = true;
    if (change.geometry !== false) invalidateCoverLookup(this.map);
    const start = battlePerformance.begin();
    try {
      this.applyWorldChange(change);
    } finally {
      battlePerformance.end("worldRebuild", start);
    }
  }
  private applyWorldChange(change: DestructionChange) {
    for (const fall of [...this.fallingTrees]) if (change.objects.some((o) => fall.pieces.includes(o.id))) this.finishTreeFall(fall);
    for (const changed of change.objects) {
      const object = this.map.destruction!.objects[changed.id];
      if (object.original.kind === "tree" && changed.stage === 2) this.startTreeFall(object);
    }
    invalidateTerrainNormals(this.map, change);
    this.terrainGeometryCache?.invalidate(change);
    if (change.wire?.length) this.buildWireBelts(change.at);
    // Overlapping blasts share one rebuild per patch; see flushTerrainWork.
    for (const key of change.patches) this.terrainWork.add(key);
    this.groundScatter?.invalidate(change.patches);
    // Pieces a structural collapse let go fall in view; anything else that
    // changes a moving piece (a shell, more damage) stops it moving.
    const view = this.kitCollapseView;
    if (change.kind === "collapse" && this.map.buildings?.some((b) => b.kit))
      this.kitCollapse.letGo(
        change.objects.filter((o) => o.stage === 2).map((o) => o.id),
        this.map.destruction!.tick ?? 0,
      );
    else if (view)
      for (const o of change.objects)
        if (view.holds(o.id)) {
          // Rebuilt in place below; still failing, it is lifted again next frame.
          view.release(o.id);
          this.objectStates.delete(o.id);
        }
    for (const changed of change.objects) {
      const object = this.map.destruction!.objects[changed.id];
      this.shedCrown(object);
      if (this.buildDestructible(object)) this.queueWorldBatch(this.worldBatch(this.coverBatch, object.original.x, object.original.z));
    }
    this.noteBreaches(change);
    for (const fall of this.fallingTrees) {
      if (fall.hidden) continue;
      const hide = (id: string) => {
        const renders = (this.objectVisuals.get(id)?.findComponents("render") ?? []) as pc.RenderComponent[];
        return renders.filter((r) => {
          if (!r.enabled) return false;
          r.batchGroupId = -1;
          r.enabled = false;
          return true;
        });
      };
      fall.hidden = {
        log: hide(`log-${fall.source.id}`),
        stump: hide(`stump-${fall.source.id}`),
      };
    }
    if (change.crater) this.markCrater(change);
    if (change.crater) {
      for (const board of this.boardVisuals) {
        const enabled = intactBoard(board, this.map);
        if (
          board.root.enabled !== enabled ||
          (!enabled && Math.hypot(board.x - change.at.x, board.z - change.at.z) < change.crater.radius + 1.5)
        ) {
          board.root.enabled = enabled;
          // A blown board lies broken on the ground that's left (D3 PR 1).
          board.broken?.destroy();
          board.broken = enabled ? undefined : this.buildBrokenBoard(board);
          this.queueWorldBatch(this.worldBatch(this.boardBatch, board.x, board.z));
        }
      }
    }
    if (change.crater && this.tracks) {
      const before = this.tracks.segments.length;
      this.tracks.segments = this.tracks.segments.filter(
        (t) => Math.hypot(t.x - change.at.x, t.z - change.at.z) >= 1.3 + change.crater!.radius,
      );
      if (this.tracks.segments.length !== before) this.drawDuckboardTracks();
    }
    if (change.crater)
      for (const decor of this.groundDecor)
        if (decor.root.enabled && Math.hypot(decor.x - change.at.x, decor.z - change.at.z) < decor.radius + change.crater.radius) {
          decor.root.enabled = false;
          if (decor.batched) this.queueWorldBatch(this.worldBatch(this.boardBatch, decor.x, decor.z));
        }
  }
  // Fort Vaux under siege (polish E6): lamps swing and flicker and dust falls
  // from the vaults after each thump on the roof (src/fort-siege.ts).
  private drawFortSiege(tick: number, standTo = 0) {
    const eye = this.camera.getPosition(),
      seconds = tick / 30;
    for (const lamp of this.fortLamps) {
      const at = lamp.pivot.getPosition(),
        shake = thumpShake(tick, { x: at.x, z: at.z }, standTo);
      // A pendulum kicked by the shake, with a slow idle drift.
      const swing = shake * 14 + 0.6,
        phase = seconds * 2.6 + lamp.seed * 1.7;
      lamp.pivot.setLocalEulerAngles(Math.sin(phase) * swing, 0, Math.cos(phase * 0.83) * swing * 0.7);
      lamp.light.intensity = lamp.intensity * (1 - Math.min(0.6, shake * 0.9 * (0.5 + 0.5 * Math.sin(seconds * 41 + lamp.seed))));
    }
    (this.fortDust ??= new FortDustView(this.app, this.mapRoot, this.map)).draw(tick, eye, this.camera.right, this.camera.up, standTo);
  }
  // A new crater's spray reaches past the ground it cut: repaint those
  // patches from their kept geometry (no collider work), and start its scorch.
  private markCrater(change: DestructionChange) {
    const crater = change.crater!;
    const cut = new Set(change.patches);
    // (Tests build a bare renderer without field initialisers.)
    this.craterMarks ??= new CraterMarkIndex();
    this.freshCraters ??= [];
    for (const key of this.craterMarks.add(crater)) {
      if (cut.has(key) || this.terrainWork.has(key) || !this.terrainPatches.get(key)?.data) continue;
      this.visualWork.set(`terrain:${key}`, {
        kind: "terrain",
        run: () => {
          const data = this.terrainPatches.get(key)?.data;
          if (data) this.uploadTerrainPatch(key, data);
        },
      });
    }
    this.freshCraters.push({ crater, bornAt: this.simSeconds });
    if (this.raining) this.rainView?.addCrater(crater, this.simSeconds);
  }
  // The shader's fresh-scorch slots: the nearest craters under a minute old.
  private drawFreshCraters() {
    const now = this.simSeconds;
    this.freshCraters = this.freshCraters.filter((f) => now - f.bornAt < craterMarkRules.freshSeconds && now >= f.bornAt);
    if (!this.map.terrain || (!this.freshCraters.length && !this.freshCratersShown)) return;
    const eye = this.camera.getPosition();
    freshScorch(this.freshCraters, now, eye, this.freshCraterUniform);
    this.surfaceMaterial("mud", "#ffffff").setParameter("freshCraters[0]", this.freshCraterUniform);
    this.freshCratersShown = this.freshCraters.length > 0;
  }
  // Ypres duckboard tracks (polish E4) as one vertex-coloured mesh: one draw
  // for the lot, rewritten without a stretch when a shell lands on it.
  private tracks?: { entity: pc.Entity; mesh: pc.Mesh; segments: TrackSegment[] };
  private buildDuckboardTracks() {
    this.tracks?.mesh.destroy();
    this.tracks = undefined;
    const segments = duckboardTracks(this.map);
    if (!segments.length) return;
    const entity = this.joint("duckboard tracks", this.mapRoot),
      mesh = new pc.Mesh(this.app.graphicsDevice);
    this.tracks = { entity, mesh, segments };
    this.drawDuckboardTracks();
    const instance = new pc.MeshInstance(mesh, this.paintedMaterial(), entity);
    instance.castShadow = false;
    entity.addComponent("render", { meshInstances: [instance], castShadows: false });
  }
  private drawDuckboardTracks() {
    const t = this.tracks!,
      m = backdropBoxMesh(t.segments.flatMap(worldTrackBoxes));
    t.mesh.setPositions(m.positions);
    t.mesh.setNormals(m.normals);
    t.mesh.setColors(m.colors);
    t.mesh.setIndices(m.indices);
    t.mesh.update(pc.PRIMITIVE_TRIANGLES);
  }
  private worldBatch(base: number, x: number, z: number) {
    return this.sceneryBatches?.group(base, x, z) ?? base;
  }
  private fortStone(
    entity: pc.Entity,
    w: number,
    h: number,
    d: number,
    tint: string,
    surface: ArchitectureSurface = "fort-stone",
    inset?: FaceInsets,
  ) {
    const mesh = this.modelMesh(`fort-block:${w}:${h}:${d}${inset ? `:${inset.join(",")}` : ""}`, () => {
      const box = new pc.BoxGeometry();
      // Faces drawn back inside the collider (coplanarInsets), in metres.
      if (inset) {
        const size = [w, h, d],
          positions = box.positions!;
        for (let i = 0; i < positions.length; i++) {
          const axis = i % 3,
            face = axis * 2 + (positions[i] > 0 ? 0 : 1);
          positions[i] -= (Math.sign(positions[i]) * inset[face]) / size[axis];
        }
      }
      const uvs = box.uvs!.map((uv, i) => {
        const normal = Math.floor(i / 2) * 3;
        const x = Math.abs(box.normals![normal]) > 0.5;
        const y = Math.abs(box.normals![normal + 1]) > 0.5;
        return (uv * (i % 2 ? (y ? d : h) : x ? d : w)) / 2.6;
      });
      return { positions: box.positions!, indices: box.indices!, normals: box.normals!, uvs };
    });
    entity.render!.meshInstances = [new pc.MeshInstance(mesh, this.surfaceMaterial(surface, tint), entity)];
  }
  // Zeppelin: each box keeps its collider and takes the look of what it is.
  // The hull's fill shows only from inside, as girder sides along the keel
  // and gas-cell linen above it.
  private zeppelinSurface(e: pc.Entity, b: Box) {
    const id = b.id!.replace(/^zep-(bow-)?/, "");
    const [surface, tint]: [ArchitectureSurface, string] = id.startsWith("hull-")
      ? (b.baseY ?? 0) >= 2.7
        ? ["fabric", "#cdb88f"]
        : (b.baseY ?? 0) >= -0.5
          ? ["fabric", "#9d8f72"]
          : ["iron", "#6f746d"]
      : b.walkable
        ? ["floorboards", "#a58d6c"]
        : id.startsWith("rail-") || id.startsWith("car-")
          ? ["iron", "#454a47"]
          : /tank|valve|vent/.test(id)
            ? ["iron", "#b4b9b1"]
            : id.includes("-wall-") || id.includes("divider") || id.includes("roof")
              ? ["iron", "#8f948c"]
              : ["plaster", "#aaa595"];
    const insets = (this.zeppelinInsets ??= coplanarInsets(this.map.boxes));
    this.fortStone(e, b.w, b.h, b.d, tint, surface, insets.get(b.id!));
    // Fuel tanks are aluminium drums standing in the keel.
    if (id.startsWith("tank-")) {
      const drum = this.modelMesh("zeppelin:tank", () => {
        const g = new pc.CylinderGeometry({ radius: 0.5, height: 1, heightSegments: 1, capSegments: 20 });
        return { positions: g.positions!, normals: g.normals!, uvs: g.uvs!, indices: g.indices! };
      });
      e.render!.meshInstances = [new pc.MeshInstance(drum, this.surfaceMaterial(surface, tint), e)];
    }
  }
  // The airship outside its walkways: doped-linen skin over the main rings,
  // tail fins, the gondolas under bow and stern and an engine and propeller
  // behind each engine car. Presentation only; nothing here collides.
  private buildZeppelin() {
    const layout = this.map.zeppelin!,
      { axis } = layout.hull,
      previous = this.batchGroup,
      parent = this.mapRoot;
    this.batchGroup = this.mapBatch;
    const shell = (name: string, key: string, build: () => ZeppelinMesh, surface: ArchitectureSurface, tint: string) => {
      const e = this.cube(name, 0, 0, 0, 1, 1, 1, tint, false, parent);
      e.render!.meshInstances = [new pc.MeshInstance(this.modelMesh(key, build), this.surfaceMaterial(surface, tint), e)];
    };
    // The 1917 height climbers' paint: clear-doped linen along the top,
    // black dope over the sides and underside against the searchlights.
    shell("airship skin, clear doped", "zeppelin:skin-top", () => upperSkin(layout), "fabric", "#c3c2b8");
    shell("airship skin, black doped", "zeppelin:skin-under", () => lowerSkin(layout), "fabric", "#232425");
    shell("airship ring bands", "zeppelin:rings", () => ringBands(layout), "iron", "#7d7f78");
    shell("airship longitudinals", "zeppelin:longitudinals", () => longitudinals(layout), "fabric", "#8e8d85");
    // Cruciform tail: fixed fins, with the rudders and elevators behind
    // them doped dark.
    shell("tail fins", "zeppelin:fins", () => tailSurfaces(layout).fins, "fabric", "#b4b2a8");
    shell("rudders and elevators", "zeppelin:controls", () => tailSurfaces(layout).controls, "fabric", "#2c2e30");
    const part = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, tint: string) =>
      this.cube(name, x, y, z, w, h, d, tint, false, parent);
    // Propellers turn (drawZeppelinRaid), so they stay out of the batch:
    // a hub with four blades on a pivot about the thrust line (x).
    this.zeppelinProps = [];
    const propeller = (x: number, y: number, z: number) => {
      const batched = this.batchGroup;
      this.batchGroup = previous;
      const pivot = new pc.Entity("propeller");
      pivot.setLocalPosition(x, y, z);
      parent.addChild(pivot);
      this.cube("propeller hub", 0, 0, 0, 0.35, 0.35, 0.35, "#2f3230", false, pivot);
      for (const a of [0, 90]) {
        const blade = this.cube("propeller blade", -0.05, 0, 0, 0.08, 3.6, 0.26, "#5a4632", false, pivot);
        blade.setLocalEulerAngles(a, 0, 0);
      }
      // A faint disc where the blades blur.
      const disc = this.cube("propeller blur", -0.06, 0, 0, 0.01, 3.6, 3.6, "#3a3028", false, pivot);
      disc.render!.material = this.zeppelinBlur();
      disc.render!.castShadows = false;
      this.zeppelinProps.push(pivot);
      this.batchGroup = batched;
    };
    // Gondolas on struts under the hull: the control car forward, an engine car aft.
    const bottom = (x: number) => axis - hullRadius(x);
    const gondola = (x: number, length: number, name: string) => {
      const top = bottom(x) - 0.75;
      part(name, x, top - 1.1, 0, length, 2.2, 2.8, "#4f524d");
      part(`${name} keel`, x, top - 2.3, 0, length - 1.2, 0.3, 1.6, "#3b3e3a");
      part(`${name} roof`, x, top + 0.05, 0, length - 0.4, 0.15, 2.4, "#3b3e3a");
      for (const dx of [-length / 2 + 0.8, length / 2 - 0.8])
        for (const z of [-1, 1])
          part(`${name} strut`, x + dx, (top + bottom(x + dx)) / 2, z, 0.12, bottom(x + dx) - top + 0.1, 0.12, "#3d413e");
      return top - 1.1;
    };
    // The control car: a long glazed cabin, lit warm inside, with the
    // window frames picked out and a rounded glazed nose.
    gondola(51, 9, "control car");
    const carTop = bottom(51) - 0.75;
    for (const z of [-1.43, 1.43]) {
      const glass = part("control car windows", 51.4, carTop - 0.85, z, 8.0, 0.75, 0.04, "#ffd59a");
      glass.render!.material = this.zeppelinGlow("#e8b678");
      for (let dx = -3.6; dx <= 4.4; dx += 0.8) part("window frame", 51.4 + dx, carTop - 0.85, z * 1.005, 0.06, 0.8, 0.05, "#2d302d");
    }
    part("control car nose", 56.1, bottom(51) - 1.85, 0, 1.2, 2.0, 2.4, "#4f524d");
    const nose = part("control car nose glazing", 56.75, bottom(51) - 1.6, 0, 0.06, 0.75, 2.0, "#ffd59a");
    nose.render!.material = this.zeppelinGlow("#e8b678");
    part("control car gun", 47, bottom(51) - 1.2, 1.7, 1.3, 0.1, 0.1, "#1f2120");
    part("trail rope", 45, bottom(51) - 6, 0, 0.05, 9, 0.05, "#4a3f30");
    const aft = gondola(-51, 7, "aft engine car");
    // Radiators either side of each engine car.
    for (const z of [-1.5, 1.5]) part("radiator", -49, aft + 0.2, z, 1.2, 0.9, 0.12, "#2a2c2a");
    propeller(-55, aft, 0);
    // Rails are bars on posts.
    for (const b of this.map.boxes) {
      if (!/^zep-(bow-)?rail-/.test(b.id ?? "")) continue;
      const long = b.w >= b.d,
        length = long ? b.w : b.d,
        floor = (b.baseY ?? 0) - 0.95;
      for (let s = -length / 2; s <= length / 2 + 1e-6; s += Math.max(0.6, length / Math.ceil(length / 1.6)))
        part("rail post", long ? b.x + s : b.x, floor + 0.5, long ? b.z : b.z + s, 0.06, 1.0, 0.06, "#454a47");
    }
    // Duralumin frames: a post up each keel wall and a beam across every 2.5 m;
    // in the gallery, a post up each gas-cell wall every 5 m, with stringers
    // along them. Warm lamps hang between.
    const duralumin = "#9aa098",
      { gallery, keel } = layout.levels;
    const open = (x: number) => Math.abs(x) < 10.5 || Math.abs(Math.abs(x) - 30) < 6.5 || Math.abs(x) > 48.8;
    for (let x = -48.75; x <= 48.75; x += 2.5) {
      if (open(x)) continue;
      for (const z of [-1.95, 1.95]) part("keel post", x, keel + 1.4, z, 0.1, 2.8, 0.1, duralumin);
      part("keel beam", x, keel + 2.74, 0, 0.1, 0.1, 4, duralumin);
    }
    for (let x = -50; x <= 50; x += 5) {
      if (open(x) && Math.abs(x) <= 48.8) continue;
      for (const z of [-1.45, 1.45]) part("gallery post", x, (gallery + 12.5) / 2, z, 0.1, 12.5 - gallery, 0.1, duralumin);
      part("gallery beam", x, 9.3, 0, 0.1, 0.1, 3, duralumin);
    }
    for (const [x0, x1] of [
      [-51, -36],
      [-24, -10],
      [10, 24],
      [36, 51],
    ])
      for (const y of [7.2, 9.6, 11.6])
        for (const z of [-1.47, 1.47]) part("gallery stringer", (x0 + x1) / 2, y, z, x1 - x0, 0.08, 0.06, duralumin);
    const lamp = (x: number, y: number, z: number) => {
      const glass = part("airship lamp", x, y, z, 0.2, 0.14, 0.2, "#ffd9a0");
      let glow = this.materials.get("zeppelin lamp");
      if (!glow) {
        glow = new pc.StandardMaterial();
        glow.useLighting = false;
        glow.emissive = color("#ffd9a0");
        glow.update();
        this.materials.set("zeppelin lamp", glow);
      }
      glass.render!.material = glow;
      glass.render!.castShadows = false;
      hullLight(x, y - 0.12, z, hullLampLight.intensity, hullLampLight.range);
    };
    // Under the skin the sun is left out (src/zeppelin-light.ts): each lamp
    // throws a warm pool, and unseen fills light the spaces between them.
    const hullLight = (x: number, y: number, z: number, intensity: number, range: number) =>
      this.joint("airship lamp light", parent, x, y, z).addComponent("light", {
        type: "omni",
        color: color(hullLampLight.color),
        intensity,
        range,
        castShadows: false,
        mask: everywhereMask,
      });
    for (const f of hullFills()) hullLight(f.x, f.y, f.z, f.intensity, f.range);
    for (const x of [-46.25, -38.75, -21.25, -13.75, 13.75, 21.25, 38.75, 46.25]) {
      lamp(x, keel + 2.6, 0);
      lamp(x + 1.25, gallery + 2.4, x > 0 ? -1.4 : 1.4);
    }
    for (const x of [-30, 0, 30]) for (const z of [-3.5, 3.5]) lamp(x + z, 9.4, z);
    // Inside the hull (src/zeppelin-interior.ts): gas cells bulging between
    // the frames, the keel's girders, pipes, netting, bombs and bomb doors.
    const inside = zeppelinInterior(),
      struts = backdropBoxMesh(inside.boxes),
      device = this.app.graphicsDevice;
    for (const [name, m] of [
      [
        "airship girders and fittings",
        { positions: struts.positions, normals: struts.normals, colors: struts.colors, indices: struts.indices },
      ],
      [
        "airship gas cells and bombs",
        {
          positions: new Float32Array(inside.curved.positions),
          normals: new Float32Array(inside.curved.normals),
          colors: new Float32Array(inside.curved.colors),
          indices: new Uint32Array(inside.curved.indices),
        },
      ],
    ] as const) {
      const mesh = new pc.Mesh(device);
      mesh.setPositions(m.positions);
      mesh.setNormals(m.normals);
      mesh.setColors(m.colors);
      mesh.setIndices(m.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const e = this.joint(name, parent),
        instance = new pc.MeshInstance(mesh, this.paintedMaterial(), e);
      e.addComponent("render", { meshInstances: [instance], castShadows: true, receiveShadows: true });
    }
    this.zeppelinExhausts = [];
    // Each walkable engine car carries its engine and propeller at its after end.
    for (const c of layout.engineCars) {
      const z = (c.z0 + c.z1) / 2,
        side = Math.sign(z),
        inner = side > 0 ? c.z0 : c.z1;
      // A six-cylinder Maybach: crankcase, a row of cylinders with their
      // exhaust manifold and stack, and the radiator ahead of it.
      part("engine", c.x0 - 0.75, 0.75, z, 1.5, 0.9, 1.5, "#4c504b");
      for (let k = 0; k < 6; k++) part("engine cylinder", c.x0 - 1.35 + k * 0.24, 1.45, z, 0.18, 0.55, 0.42, "#5d625c");
      part("exhaust manifold", c.x0 - 0.75, 1.55, z + side * 0.32, 1.5, 0.1, 0.1, "#3a2a20");
      part("exhaust stack", c.x0 - 0.05, 2.0, z + side * 0.32, 0.12, 0.9, 0.12, "#3a2a20");
      part("engine radiator", c.x1 + 0.1, 1.3, z, 0.15, 1.1, 1.6, "#2b2d2b");
      this.zeppelinExhausts.push({ x: c.x0 - 0.05, y: 2.5, z: z + side * 0.32 });
      propeller(c.x0 - 1.65, 1.1, z);
      for (const x of [c.x0 + 0.5, c.x1 - 0.5]) part("engine car strut", x, 3.6, inner + side * 0.15, 0.12, 2.1, 0.12, "#3d413e");
    }
    this.batchGroup = previous;
  }
  // Everything under the Zeppelin's skin drops out of the sun's light mask
  // (src/zeppelin-light.ts), before the static batches merge it: the hull's
  // lamps and the sky light it, with no sun leaking through in streaks the
  // shadow map redraws differently as the view turns.
  private shadeUnderSkin() {
    // The whole-ship meshes: the frame and cells inside, the skin outside.
    const under = new Set(["airship girders and fittings", "airship gas cells and bombs"]);
    const skin = new Set(["airship skin, clear doped", "airship skin, black doped", "airship ring bands", "airship longitudinals"]);
    for (const render of this.mapRoot.findComponents("render") as pc.RenderComponent[]) {
      if (skin.has(render.entity.name)) continue;
      for (const instance of render.meshInstances) {
        const box = instance.aabb;
        if (under.has(render.entity.name) || underZeppelinSkin(box.getMin(), box.getMax())) instance.mask = underSkinMask;
      }
    }
  }
  // The raid round the Zeppelin (src/zeppelin-raid.ts): propellers turning,
  // sister ships, cloud streaming past, the French scouts' tracer, Archie
  // all match and L 44 going down in flames.
  private drawZeppelinRaid(g: Game, alpha: number, dt: number) {
    if (!this.app.graphicsDevice) return;
    const start = battlePerformance.begin(),
      tick = this.drawTick(g, alpha) + 1,
      seconds = tick / 30;
    for (const [i, prop] of this.zeppelinProps.entries()) prop.setLocalEulerAngles((seconds * 1400 + i * 37) % 360, 0, 0);
    const view = (this.zeppelinRaid ??= new ZeppelinRaidView(this.app, this.mapRoot, this.map.zeppelin!, this.look));
    const eye = this.camera.getPosition();
    view.draw(seconds, eye, this.camera.right, this.camera.up);
    const core = this.battle().core;
    // Engine exhaust streams aft on the ship's way, a puff every 0.15 s.
    this.exhaustAt += dt;
    if (this.exhaustAt > 0.15) {
      this.exhaustAt = 0;
      for (const [i, at] of this.zeppelinExhausts.entries()) core.exhaust(at, { x: -14, y: 0, z: 0 }, 0.45, tick * 13 + i);
    }
    for (const r of raidRounds(seconds, this.raidRoundsBuffer))
      core.streaks.push({ x: r.x, y: r.y, z: r.z, dx: r.dx, dy: r.dy, dz: r.dz, length: 14, kind: "tracer", width: 0.08 });
    if (tick < this.raidFlakSeen) this.raidFlakSeen = -1;
    if (g.standTo > 0) for (const b of raidFlak(this.raidFlakSeen + 1e-6, tick, g.standTo)) core.flak(b, b.seed);
    this.raidFlakSeen = tick;
    const l44 = view.sisterPoses.find((p) => p.name === "L 44");
    if (l44) {
      const burning = seconds >= fallRules.hit;
      if (burning && !this.raidBurstShown && seconds < fallRules.hit + 2) {
        const stern = sisterFireSites({ ...l44, fire: 0.05 })[0];
        if (stern) core.skyBurst(stern, 4417);
      }
      this.raidBurstShown = burning;
      for (const f of sisterFireSites(l44, this.raidFireSites)) core.skyFire(4400 + f.id, f, f.heat, dt);
    }
    battlePerformance.end("zeppelinRaid", start);
  }
  private zeppelinGlow(hex: string) {
    const key = `zeppelin glow ${hex}`;
    let glow = this.materials.get(key);
    if (!glow) {
      glow = new pc.StandardMaterial();
      glow.useLighting = false;
      glow.emissive = color(hex);
      glow.update();
      this.materials.set(key, glow);
    }
    return glow;
  }
  private zeppelinBlur() {
    let blur = this.materials.get("zeppelin propeller blur");
    if (!blur) {
      blur = new pc.StandardMaterial();
      blur.diffuse = color("#3a3028");
      blur.opacity = 0.18;
      blur.blendType = pc.BLEND_NORMAL;
      blur.depthWrite = false;
      blur.cull = pc.CULLFACE_NONE;
      blur.update();
      this.materials.set("zeppelin propeller blur", blur);
    }
    return blur;
  }
  private buildFort() {
    const fort = this.map.fort!;
    this.fortLamps = [];
    // Marks of the siege (polish E6): one vertex-coloured mesh.
    const marks = backdropBoxMesh(siegeMarks(this.map));
    if (marks.indices.length) {
      const mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(marks.positions);
      mesh.setNormals(marks.normals);
      mesh.setColors(marks.colors);
      mesh.setIndices(marks.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const siege = this.joint("marks of the siege", this.mapRoot),
        instance = new pc.MeshInstance(mesh, this.paintedMaterial(), siege);
      instance.castShadow = false;
      siege.addComponent("render", { meshInstances: [instance], castShadows: false });
    }
    const previous = this.batchGroup;
    this.fortRoof = this.joint("fort roof", this.mapRoot);
    const roof = this.fortRoof;
    const slab = (
      name: string,
      r: FortRect,
      top: number,
      h: number,
      tint: string,
      parent: pc.Entity,
      surface: ArchitectureSurface = "fort-stone",
    ) => {
      const w = r.x1 - r.x0,
        d = r.z1 - r.z0;
      const e = this.cube(name, (r.x0 + r.x1) / 2, top - h / 2, (r.z0 + r.z1) / 2, w, h, d, tint, false, parent);
      this.fortStone(e, w, h, d, tint, surface);
      return e;
    };
    for (const b of fort.ceilings) {
      const rect = { x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 };
      this.batchGroup = this.mapBatch;
      slab("passage floor", rect, 0.022, 0.035, "#736d60", this.mapRoot, "slate");
      this.batchGroup = -1;
      slab("concrete overhead", rect, b.baseY! + b.h, b.h, "#777a71", roof, "fort-concrete");
    }
    this.batchGroup = this.mapBatch;
    const { yard, yardPassage } = fort;
    const mouthStart = yardPassage.z - yardPassage.width / 2;
    const mouthEnd = yardPassage.z + yardPassage.width / 2;
    const drainX = (yard.x0 + yard.x1) / 2;
    const drainWidth = 0.44;
    slab("west yard paving", { ...yard, x1: drainX - drainWidth / 2 }, 0.045, 0.06, "#a29988", this.mapRoot);
    slab("east yard paving", { ...yard, x0: drainX + drainWidth / 2 }, 0.045, 0.06, "#a29988", this.mapRoot);
    slab(
      "yard drainage channel",
      { ...yard, x0: drainX - drainWidth / 2, x1: drainX + drainWidth / 2 },
      0.01,
      0.025,
      "#42483e",
      this.mapRoot,
      "slate",
    );
    for (const side of [-1, 1]) {
      const edge = drainX + (side * drainWidth) / 2;
      slab("stone drain edging", { ...yard, x0: edge - 0.055, x1: edge + 0.055 }, 0.05, 0.046, "#a6a399", this.mapRoot);
    }
    for (const end of [yard.z0 + 0.45, yard.z1 - 0.45]) {
      for (let bar = -3; bar <= 3; bar++) {
        this.cube("iron drain grate", drainX, 0.026, end + bar * 0.09, drainWidth, 0.032, 0.043, "#434640", false, this.mapRoot);
      }
    }
    const overhang = 0.28;
    const coping = (rect: FortRect) => slab("yard wall coping", rect, 4.46, 0.21, "#a8a699", this.mapRoot);
    for (const z of [yard.z0, yard.z1]) {
      coping({ x0: yard.x0 - overhang, x1: yard.x1 + overhang, z0: z - overhang, z1: z + overhang });
    }
    for (const x of [yard.x0, yard.x1]) {
      coping({ x0: x - overhang, x1: x + overhang, z0: yard.z0 + overhang, z1: mouthStart });
      coping({ x0: x - overhang, x1: x + overhang, z0: mouthEnd, z1: yard.z1 - overhang });
      // The stone frame sits outside the clear passage and carries the visible end of its roof.
      const portal = { x0: x - 0.45, x1: x + 0.45, z0: mouthStart - 0.37, z1: mouthEnd + 0.37 };
      slab("yard portal lintel", portal, 3.42, 0.585, "#b0a18c", this.mapRoot);
      slab("yard portal cornice", { ...portal, x0: x - 0.52, x1: x + 0.52 }, 4.5, 0.27, "#a8a699", this.mapRoot);
      for (const jamb of [
        { ...portal, z1: mouthStart + 0.22 },
        { ...portal, z0: mouthEnd - 0.22 },
      ]) {
        slab("yard portal jamb", jamb, 2.85, 2.85, "#b0a18c", this.mapRoot);
      }
      slab("yard threshold", { x0: x - 0.46, x1: x + 0.46, z0: mouthStart, z1: mouthEnd }, 0.054, 0.065, "#a9a79a", this.mapRoot);
    }
    this.fortYardBanks(yard, mouthStart, mouthEnd);
    for (const room of fort.rooms.filter((r) => r.vault)) {
      this.batchGroup = this.mapBatch;
      slab(
        `${room.name} floor`,
        room,
        0.023,
        0.035,
        room.id === "barracks" ? "#9a8061" : "#78827b",
        this.mapRoot,
        room.id === "barracks" ? "floorboards" : "slate",
      );
      this.batchGroup = -1;
      const ceiling = this.joint(`${room.name} barrel vault`, roof);
      const mesh = this.modelMesh(`vault:${room.id}`, () => {
        const positions: number[] = [],
          uvs: number[] = [],
          indices: number[] = [];
        for (let i = 0; i <= fortVault.segments; i++) {
          const f = i / fortVault.segments,
            z = room.z0 + (room.z1 - room.z0) * f;
          positions.push(room.x0, fortVaultHeight(f), z, room.x1, fortVaultHeight(f), z);
          uvs.push(room.x0 / 3.8, z / 3.8, room.x1 / 3.8, z / 3.8);
          if (i < fortVault.segments) indices.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
        }
        return { positions, uvs, indices, normals: pc.calculateNormals(positions, indices) };
      });
      const material = this.surfaceMaterial("fort-concrete", "#8d918a");
      ceiling.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mesh, material, ceiling)],
        castShadows: true,
        receiveShadows: true,
      });
    }
    this.batchGroup = -1;
    const { water } = fort;
    const surface = this.cube(
      "cistern water",
      (water.x0 + water.x1) / 2,
      fort.waterHeight - 0.015,
      (water.z0 + water.z1) / 2,
      water.x1 - water.x0,
      0.03,
      water.z1 - water.z0,
      "#485954",
      false,
      this.mapRoot,
    );
    let waterMaterial = this.materials.get("cistern water");
    if (!waterMaterial) {
      waterMaterial = new pc.StandardMaterial();
      waterMaterial.diffuse = color("#292d25");
      waterMaterial.emissive = color("#0a1210");
      waterMaterial.specular = color("#929b8e");
      waterMaterial.gloss = 0.79;
      waterMaterial.opacity = 0.87;
      waterMaterial.blendType = pc.BLEND_NORMAL;
      waterMaterial.depthWrite = false;
      waterMaterial.normalMap = this.texture("cistern ripples", 128, 128, () => cisternWaterNormals());
      waterMaterial.normalMapTiling.set(2, 2);
      waterMaterial.bumpiness = 0.8;
      waterMaterial.update();
      this.materials.set("cistern water", waterMaterial);
    }
    surface.render!.material = waterMaterial;
    surface.render!.castShadows = false;

    const fortLight = (name: string, x: number, y: number, z: number, tint: string, intensity: number, range: number) => {
      const light = this.joint(name, this.mapRoot, x, y, z);
      // Every fort light a little stronger and wider (fortLightLift).
      light.addComponent("light", {
        type: "omni",
        color: color(tint),
        intensity: intensity * fortLightLift.intensity,
        range: range * fortLightLift.range,
        castShadows: false,
      });
      return light;
    };
    const lamp = (x: number, z: number, tint: string, intensity: number, range: number, fixture = true) => {
      const light = fortLight("fort light", x, 2.47, z, tint, intensity, range);
      if (!fixture) return;
      const metal = "#3c3530";
      // The fixture hangs from its hook, so a thump overhead can swing it (polish E6).
      const hang = this.joint("lantern pivot", light, 0, 0.38, 0);
      this.fortLamps.push({
        pivot: hang,
        light: light.light!,
        intensity: intensity * fortLightLift.intensity,
        seed: this.fortLamps.length,
      });
      this.cube("lantern base", 0, -0.6, 0, 0.2, 0.075, 0.2, metal, false, hang);
      this.cube("lantern roof", 0, -0.24, 0, 0.22, 0.1, 0.22, metal, false, hang);
      this.cube("lantern hook", 0, -0.1, 0, 0.046, 0.22, 0.05, metal, false, hang);
      const glass = this.cube("lantern glass", 0, -0.42, 0, 0.14, 0.31, 0.14, tint, false, hang);
      let glow = this.materials.get(`fort lantern ${tint}`);
      if (!glow) {
        glow = new pc.StandardMaterial();
        glow.useLighting = false;
        glow.emissive = color(tint);
        glow.update();
        this.materials.set(`fort lantern ${tint}`, glow);
      }
      glass.render!.material = glow;
      glass.render!.castShadows = false;
      for (const dx of [-0.08, 0.08])
        for (const dz of [-0.08, 0.08]) this.cube("lantern frame", dx, -0.42, dz, 0.018, 0.36, 0.018, metal, false, hang);
    };
    for (const [x, z] of [
      [-49, -0.9],
      [-32, -3.7],
      [-25, 4.2],
      [-17, 1.3],
      [-5.7, 4.8],
      [-2.8, -5.7],
      [4.3, 5.6],
      [-30, -18],
      [-12, -16],
      [2.6, -14.5],
      [14, -16],
      [30, -19],
      [-29, 16.5],
      [29, 15],
      [46, 0],
    ])
      lamp(x, z, "#ffbd77", 1.6, 7.2);
    lamp(6.4, -3.9, "#a6c5d6", 1.4, 9, false);
    lamp(16, -3, "#a2bdcc", 1.15, 8, false);
    lamp(30, -2.3, "#c4d7df", 1.8, 10, false);
    lamp(53, -2, "#b4ccda", 1.5, 8, false);

    fortLight("sunken yard daylight", (yard.x0 + yard.x1) / 2, 4.6, yardPassage.z, "#cee0ed", 2.35, 13);
    for (const [facing, edge] of [
      [-1, yard.x0],
      [1, yard.x1],
    ]) {
      fortLight("yard doorway daylight", edge - facing * 0.85, 2.5, yardPassage.z, "#d8e7ef", 1.35, 5.4);
      const x = edge + facing * 0.72,
        y = 2.53,
        z = yardPassage.z;
      this.cube("yard sign backing", x, y, z, 0.075, 0.39, 1.55, "#393228", false, this.mapRoot);
      for (const offset of [-0.59, 0.59]) {
        this.cube("yard sign bracket", x, 2.79, z + offset, 0.037, 0.15, 0.037, "#64594a", false, this.mapRoot);
      }
      this.fortSign("COUR", x + facing * 0.041, y, z, facing * 90, "SUNKEN YARD");
      this.fortSign(
        facing === -1 ? "CASERNE" : "CASEMATE",
        x - facing * 0.041,
        y,
        z,
        -facing * 90,
        facing === -1 ? "BARRACKS" : "EAST CASEMATE",
      );
    }

    this.fortPortal(-7.86, 3, 90, 1.86);
    this.fortPortal(7.86, -3, -90, 1.86);
    this.fortPortal(0, -6.88, 0, 1.65);
    this.fortSign("CASEMATE", 7.85, 3.22, -3, -90);
    this.fortSign("STORES", 0, 2.98, -6.25, 0);
    this.fortSign("BARRACKS", -7.85, 3.25, 3, 90);
    this.fortSign("CITERNE", -22.05, 2.55, 0, -90, "CISTERN");
    this.fortSign("CITERNE", 22.05, 2.55, 0, 90, "CISTERN");
    this.fortSign("GALERIE", -36.88, 2.55, 0, 90, "SERVICE PASSAGE", "↑");
    this.fortSign("MAGASINS", -52, 2.54, -6.84, 0, "VIA WEST STORES", "↑");
    this.fortSign("GALERIE", -24.06, 2.55, -19, -90, "SERVICE PASSAGE", "↑");
    this.fortSign("GALERIE", 24.06, 2.55, -19, 90, "SERVICE PASSAGE", "↑");
    this.fortSign("CITERNE", -2.05, 2.55, -16, -90, "CISTERN", "→");
    this.fortSign("CITERNE", 2.05, 2.55, -16, 90, "CISTERN", "←");
    this.fortSign("CITERNE", 0, 2.54, -7.18, 180, "CISTERN");
    this.fortSign("COUR", -29, 2.55, 6.92, 180, "SUNKEN YARD", "↑");
    this.fortSign("COUR", 29, 2.55, 6.92, 180, "SUNKEN YARD", "↑");

    // Repeat a large painted reservoir mark on the columns facing the two
    // galleries. The existing masonry and collisions stay in place.
    for (const [side, z] of [
      [-1, 2.2],
      [1, -2.2],
    ]) {
      this.fortSign("B", side * 6.105, 1.95, z, side * 90, "CITERNE", undefined, 0.92);
    }
    this.batchGroup = previous;
  }
  private fortYardBanks(yard: FortRect, mouthStart: number, mouthEnd: number) {
    const sides = [
      { x: yard.x0, z: yard.z0, dx: yard.x1 - yard.x0, dz: 0, nx: 0, nz: -1 },
      { x: yard.x1, z: yard.z1, dx: yard.x0 - yard.x1, dz: 0, nx: 0, nz: 1 },
      { x: yard.x0, z: mouthStart, dx: 0, dz: yard.z0 - mouthStart, nx: -1, nz: 0 },
      { x: yard.x0, z: yard.z1, dx: 0, dz: mouthEnd - yard.z1, nx: -1, nz: 0 },
      { x: yard.x1, z: yard.z0, dx: 0, dz: mouthStart - yard.z0, nx: 1, nz: 0 },
      { x: yard.x1, z: mouthEnd, dx: 0, dz: yard.z1 - mouthEnd, nx: 1, nz: 0 },
    ];
    const profile = [
      { inset: 0.23, y: 4.29, turf: 0 },
      { inset: 0.62, y: 4.86, turf: 0.15 },
      { inset: 1.23, y: 5.36, turf: 1 },
      { inset: 2.14, y: 5.27, turf: 1 },
      { inset: 3, y: 4.24, turf: 0.55 },
    ];
    const crest = (x: number, z: number) => (lookNoise(x * 0.6, z * 0.6, 29) - 0.5) * 0.42;
    const bankHeight = (y: number, turf: number, x: number, z: number, along: number, length: number) => {
      const taper = Math.min(1, 0.2 + Math.min(along, length - along) / 1.3);
      return 4.29 + (y - 4.29 + crest(x, z) * (0.35 + 0.65 * turf)) * taper;
    };
    const bank = this.modelMesh("fort sunken yard earth", () => {
      const positions: number[] = [],
        uvs: number[] = [],
        indices: number[] = [],
        colors: number[] = [];
      for (const { x, z, dx, dz, nx, nz } of sides) {
        const length = Math.hypot(dx, dz);
        const steps = Math.ceil(length * 1.35);
        const start = positions.length / 3,
          rows = profile.length;
        for (let i = 0; i <= steps; i++) {
          for (const { inset, y, turf } of profile) {
            const px = x + (dx * i) / steps + nx * inset,
              pz = z + (dz * i) / steps + nz * inset;
            positions.push(px, bankHeight(y, turf, px, pz, (length * i) / steps, length), pz);
            uvs.push(px * 0.4, pz * 0.4);
            const tone = lookNoise(px * 1.8, pz * 1.8, 19) * 0.15;
            colors.push(0.44 - 0.04 * turf + tone, 0.31 + 0.16 * turf + tone, 0.22 + 0.025 * turf + tone, 1);
          }
          if (i === steps) continue;
          for (let j = 0; j < rows - 1; j++) {
            const a = start + i * rows + j,
              b = a + rows;
            indices.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
      }
      return { positions, uvs, indices, colors, normals: pc.calculateNormals(positions, indices) };
    });
    const materialKey = "fort yard earth";
    let material = this.materials.get(materialKey);
    if (!material) {
      material = this.surfaceMaterial("fort-concrete", "#ffffff").clone();
      material.diffuseVertexColor = true;
      material.gloss = 0.24;
      material.update();
      this.materials.set(materialKey, material);
    }
    const root = this.joint("earth banks beyond the yard walls", this.mapRoot);
    root.addComponent("render", {
      meshInstances: [new pc.MeshInstance(bank, material, root)],
      batchGroupId: this.mapBatch,
    });
    const { inset, y } = profile[2];
    for (const { x, z, dx, dz, nx, nz } of sides) {
      const length = Math.hypot(dx, dz);
      const tufts = Math.ceil(length * 0.92);
      for (let i = 0; i < tufts; i++) {
        const offset = (i + 0.5) / tufts;
        const px = x + dx * offset + nx * inset,
          pz = z + dz * offset + nz * inset;
        const height = bankHeight(y, 1, px, pz, length * offset, length) - 0.055;
        const patch = this.forestPart(
          "yard crest grass",
          "grass",
          i % 4,
          px,
          height,
          pz,
          0.8,
          0.31 + lookNoise(px, pz, 31) * 0.33,
          0.82,
          i % 3 === 0 ? "#797a4d" : "#667347",
          root,
        );
        patch.render!.castShadows = false;
      }
    }
  }
  private fortPortal(x: number, z: number, yaw: number, halfWidth: number) {
    const portal = this.joint("stone portal", this.mapRoot, x, 0, z);
    portal.setEulerAngles(0, yaw, 0);
    const tint = "#a19885";
    for (const side of [-1, 1]) {
      const jamb = this.cube("portal jamb", side * (halfWidth + 0.09), 1.025, 0, 0.18, 2.05, 0.23, tint, false, portal);
      this.fortStone(jamb, 0.18, 2.05, 0.23, tint);
    }
    const mesh = this.modelMesh(`fort-arch:${halfWidth}`, () => {
      const positions: number[] = [],
        uvs: number[] = [],
        indices: number[] = [];
      for (let i = 0; i <= 12; i++) {
        const angle = (Math.PI * i) / 12,
          c = Math.cos(angle),
          s = Math.sin(angle);
        for (const trim of [0, 0.2]) {
          const px = (halfWidth + trim) * c,
            py = 2.05 + (0.72 + trim) * s;
          positions.push(px, py, 0.115);
          uvs.push(px * 0.8, py * 0.8);
        }
        if (i < 12) indices.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
      }
      return { positions, uvs, indices, normals: pc.calculateNormals(positions, indices) };
    });
    portal.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, this.surfaceMaterial("fort-stone", tint), portal)] });
  }
  private fortSign(label: string, x: number, y: number, z: number, yaw: number, subtitle?: string, arrow?: "↑" | "←" | "→", width = 1.55) {
    const key = `fort sign:${label}/${subtitle ?? ""}/${arrow ?? ""}`;
    let material = this.materials.get(key);
    if (!material) {
      const texture = this.texture(
        key,
        256,
        64,
        () => {
          const canvas = document.createElement("canvas");
          canvas.width = 256;
          canvas.height = 64;
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = "#30291f";
          ctx.fillRect(0, 0, 256, 64);
          ctx.strokeStyle = "#746347";
          ctx.strokeRect(3, 3, 250, 58);
          ctx.font = subtitle ? "bold 25px serif" : "bold 34px sans-serif";
          ctx.fillStyle = "#e0cba1";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const inset = arrow === "←" ? 24 : arrow ? -24 : 0;
          ctx.fillText(label, 128 + inset, subtitle ? 23 : 33);
          if (subtitle) {
            ctx.font = "bold 17px sans-serif";
            ctx.fillText(subtitle, 128 + inset, 45, arrow ? 192 : 232);
          }
          if (arrow) {
            ctx.font = "bold 32px sans-serif";
            ctx.fillText(arrow, arrow === "←" ? 25 : 231, 31);
          }
          return new Uint8Array(ctx.getImageData(0, 0, 256, 64).data);
        },
        false,
      );
      material = new pc.StandardMaterial();
      material.useLighting = false;
      material.emissive = color("#ffffff");
      material.emissiveMap = texture;
      material.update();
      this.materials.set(key, material);
    }
    const sign = this.joint(label, this.mapRoot, x, y, z);
    sign.addComponent("render", { type: "plane", material, castShadows: false });
    sign.setEulerAngles(90, yaw, 0);
    sign.setLocalScale(width, 1, 0.39);
  }
  // Distant land, the continuing front and its silhouettes as three static
  // meshes, plus a few animated entities that Low quality leaves out.
  private buildBackdrop() {
    const device = this.app.graphicsDevice,
      root = this.joint("backdrop", this.mapRoot);
    const ground = backdropGround(this.map),
      land = new pc.Mesh(device);
    land.setPositions(ground.positions);
    land.setNormals(ground.normals);
    land.setUvs(0, ground.uvs!);
    land.setVertexStream(
      pc.SEMANTIC_TANGENT,
      pc.calculateTangents(ground.positions, ground.normals, ground.tangentUvs!, ground.indices),
      4,
    );
    land.setColors(ground.colors);
    land.setIndices(ground.indices);
    land.update(pc.PRIMITIVE_TRIANGLES);
    const soil = this.surfaceMaterial("mud", "#ffffff");
    soil.diffuseVertexColor = true;
    soil.update();
    const scenery = dressed(this.map, "verdun-backdrop") ? verdunBackdropScenery(this.map) : backdropScenery(this.map);
    const solids = backdropBoxMesh(scenery.boxes),
      shapes = new pc.Mesh(device);
    if (solids.indices.length) {
      shapes.setPositions(solids.positions);
      shapes.setNormals(solids.normals);
      shapes.setColors(solids.colors);
      shapes.setIndices(solids.indices);
      shapes.update(pc.PRIMITIVE_TRIANGLES);
    }
    const painted = this.paintedMaterial();
    const wires = new pc.Mesh(device),
      wireLines = new Float32Array(scenery.lines);
    if (wireLines.length) {
      wires.setPositions(wireLines);
      wires.setNormals(new Float32Array(wireLines.length).map((_, i) => (i % 3 === 1 ? 1 : 0)));
      wires.update(pc.PRIMITIVE_LINES);
    }
    // A backdrop may have no silhouettes or wires (Gallipoli): an empty mesh cannot be drawn.
    const instances = [
      new pc.MeshInstance(land, soil, root),
      ...(solids.indices.length ? [new pc.MeshInstance(shapes, painted, root)] : []),
      ...(wireLines.length ? [new pc.MeshInstance(wires, this.wireMaterial("#2b2824"), root)] : []),
    ];
    for (const instance of instances) instance.castShadow = false;
    root.addComponent("render", { meshInstances: instances });
    const life = this.joint("backdrop life", root);
    const shape = (
      name: string,
      parent: pc.Entity,
      type: "box" | "sphere" | "plane",
      material: pc.Material,
      scale: [number, number, number],
      at: [number, number, number] = [0, 0, 0],
    ) => {
      const e = this.joint(name, parent, ...at);
      e.addComponent("render", { type, material, castShadows: false, receiveShadows: false });
      e.setLocalScale(...scale);
      return e;
    };
    const { balloons: balloonSpecs, smoke: smokeColumns } = backdropLife(this.map);
    const balloons = balloonSpecs.map((b) => {
      const balloon = this.joint("observation balloon", life, b.x, b.y, b.z);
      const canvas = this.material("#9d9784");
      shape("balloon envelope", balloon, "sphere", canvas, [6.5, 6.5, 17]);
      for (const [x, y, w, h] of [
        [0, 3.6, 0.3, 4.5],
        [3.4, -1.2, 4.2, 0.3],
        [-3.4, -1.2, 4.2, 0.3],
      ])
        shape("balloon fin", balloon, "box", canvas, [w, h, 3.8], [x, y, -8.4]);
      shape("balloon basket", balloon, "box", this.material("#4a3f31"), [1.2, 1, 1.2], [0, -5.5, 1]);
      shape("balloon tether", balloon, "box", this.material("#2b2824"), [0.05, b.y, 0.05], [0, -b.y / 2 - 5, 1]);
      return balloon;
    });
    const smoke = this.billboards("distant smoke", life, smokeColumns.length * 12, "#86888a", 0.42);
    const flashes = Array.from({ length: 3 }, () => {
      const glowMaterial = this.dustMaterial("#ffd08a", true),
        plumeMaterial = this.dustMaterial("#4d4740");
      return {
        glow: shape("distant burst", life, "plane", glowMaterial, [1, 1, 1]),
        plume: shape("distant burst plume", life, "plane", plumeMaterial, [1, 1, 1]),
        glowMaterial,
        plumeMaterial,
      };
    });
    const flares = Array.from({ length: 2 }, () => {
      const material = this.dustMaterial("#f2ffe6", true);
      return { glow: shape("distant flare", life, "plane", material, [1, 1, 1]), material };
    });
    this.backdrop = { life, balloons, smoke, flashes, flares };
    life.enabled = this.quality !== "low";
  }
  // Woods carried on past Verdun's boundary wire, from the field's own tree
  // models. Presentation only: no collision, no shadows, batched by 32 m cell.
  private buildDeadZoneForest() {
    const root = this.joint("dead zone forest", this.mapRoot),
      previous = this.batchGroup;
    for (const tree of verdunDeadZoneTrees(this.map)) {
      this.batchGroup = this.worldBatch(this.mapBatch, tree.x, tree.z);
      const holder = this.joint(tree.id, root, tree.x, groundHeight(tree.x, tree.z, this.map) - 0.05, tree.z);
      holder.setLocalEulerAngles(0, tree.yaw, 0);
      const crowned = tree.treeStyle !== "bare" && tree.treeStyle !== "snapped",
        variant = forestVariant(tree.id);
      const parts = [
        this.forestPart(
          "tapered bark trunk",
          "trunk",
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
        this.forestPart(
          "fine branching limbs",
          crowned ? "limbs" : "deadLimbs",
          variant,
          0,
          0,
          0,
          tree.h,
          tree.h,
          tree.h,
          "#62513f",
          holder,
        ),
      ];
      if (crowned)
        parts.push(
          this.forestPart(
            "ragged woodland crown",
            tree.treeStyle === "pine" ? "pine" : "crown",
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
    this.batchGroup = previous;
  }
  // Mesh instances the scene would submit before culling: the total, and the
  // share under each named presentation root. Renderer-independent, so it can be
  // compared across machines where frame times cannot.
  drawables() {
    const all = new Set<pc.MeshInstance>();
    for (const layer of this.app.scene.layers.layerList) for (const instance of layer.meshInstances) all.add(instance);
    const roots: Record<string, number> = {};
    for (const child of this.mapRoot?.children ?? []) {
      let n = 0;
      for (const render of (child as pc.Entity).findComponents("render") as pc.RenderComponent[])
        if (render.enabled && render.entity.enabled) n += render.meshInstances.filter((m) => all.has(m)).length;
      if (n > 8) roots[child.name] = (roots[child.name] ?? 0) + n;
    }
    return { total: all.size, roots };
  }
  // Render review: every visible shadow caster, grouped by node name (numbers
  // stripped), with its count and largest half-size, biggest groups first.
  shadowCasters(culled = false) {
    const all = new Set<pc.MeshInstance>();
    const cam = this.camera.camera!.camera;
    for (const layer of this.app.scene.layers.layerList) {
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
    const batcher = this.app.batcher as unknown as { _batchList: BatchEntry[]; _batchGroups: Record<number, { name: string }> };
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
  private paintedMaterial() {
    let painted = this.materials.get("backdrop scenery");
    if (!painted) {
      painted = new pc.StandardMaterial();
      painted.diffuseVertexColor = true;
      painted.gloss = 0.08;
      painted.update();
      this.materials.set("backdrop scenery", painted);
    }
    return painted;
  }
  private glowMaterial(hex: string) {
    const key = `glow ${hex}`;
    let m = this.materials.get(key);
    if (!m) {
      m = new pc.StandardMaterial();
      m.diffuse = color("#000000");
      m.emissive = color(hex);
      m.useLighting = false;
      m.update();
      this.materials.set(key, m);
    }
    return m;
  }
  private revetmentMaterial(style: Exclude<RevetmentStyle, "timber">) {
    const key = `revetment ${style}`;
    let m = this.materials.get(key);
    if (!m) {
      m = new pc.StandardMaterial();
      m.diffuseMap = this.texture(key, 128, 64, () => revetmentPixels(style));
      m.diffuseMap.srgb = true;
      m.gloss = style === "corrugated" ? 0.32 : 0.1;
      m.update();
      this.materials.set(key, m);
    }
    return m;
  }
  // Standing water in old craters and flat debris, then the wire belts.
  private buildNoMansLand() {
    this.dryPonds = undefined;
    const device = this.app.graphicsDevice,
      root = this.joint("no-man's land", this.mapRoot);
    const pond = new pc.Mesh(device),
      positions: number[] = [],
      normals: number[] = [],
      indices: number[] = [];
    for (const p of craterPonds(this.map)) {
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
    const debris = backdropBoxMesh(noMansLandDebris(this.map)),
      litter = new pc.Mesh(device);
    litter.setPositions(debris.positions);
    litter.setNormals(debris.normals);
    litter.setColors(debris.colors);
    litter.setIndices(debris.indices);
    litter.update(pc.PRIMITIVE_TRIANGLES);
    const instances: pc.MeshInstance[] = [new pc.MeshInstance(litter, this.paintedMaterial(), root)];
    if (indices.length) {
      pond.setPositions(positions);
      pond.setNormals(normals);
      pond.setIndices(indices);
      pond.update(pc.PRIMITIVE_TRIANGLES);
      instances.push((this.dryPonds = new pc.MeshInstance(pond, this.sumpWater(), root)));
      // Under rain the flooded shell holes take their place.
      this.dryPonds.visible = !this.raining;
    }
    root.addComponent("render", { meshInstances: instances, castShadows: false });
    this.buildWireBelts();
  }
  // `near` is where a blast landed: segments within 10 m are resampled against
  // the cratered ground; the rest keep their cached geometry.
  private buildWireBelts(near?: { x: number; z: number }) {
    if (!this.map.wireBelts?.length) return;
    this.wireBelts?.destroy();
    const device = this.app.graphicsDevice,
      root = (this.wireBelts = this.joint("wire belts", this.mapRoot));
    const wire = wireBeltGeometry(this.map, this.wireCache, near && ((s) => Math.hypot(s.x - near.x, s.z - near.z) < 10));
    const solids = backdropBoxMesh(wire.boxes),
      posts = new pc.Mesh(device);
    posts.setPositions(solids.positions);
    posts.setNormals(solids.normals);
    posts.setColors(solids.colors);
    posts.setIndices(solids.indices);
    posts.update(pc.PRIMITIVE_TRIANGLES);
    const strands = new pc.Mesh(device),
      lines = new Float32Array(wire.lines);
    strands.setPositions(lines);
    strands.setNormals(new Float32Array(lines.length).map((_, i) => (i % 3 === 1 ? 1 : 0)));
    strands.update(pc.PRIMITIVE_LINES);
    const instances = [
      new pc.MeshInstance(posts, this.paintedMaterial(), root),
      new pc.MeshInstance(strands, this.wireMaterial("#2b2824"), root),
    ];
    instances[0].castShadow = true;
    instances[1].castShadow = false;
    root.addComponent("render", { meshInstances: instances });
  }
  // Crater ponds and trench sumps use the same muted water as the old puddles.
  // Shallow streams (src/streams.ts): the water surface as a ribbon in each channel.
  private buildStreams() {
    const { positions, indices, uvs } = streamRibbons(this.map);
    if (!indices.length) return;
    const root = this.joint("streams", this.mapRoot),
      mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setNormals(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)));
    mesh.setUvs(0, uvs);
    mesh.setIndices(indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    root.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, this.streamMaterial(), root)], castShadows: false });
  }
  // Running water: clear enough to see the stones on the bed, a broken
  // surface of ripples that slide downstream (advanced in the frame loop) and
  // a bright, glinting sky reflection.
  private streamFlow?: { material: pc.StandardMaterial; time: number; pending: number };
  private streamMaterial() {
    if (this.streamFlow) return this.streamFlow.material;
    const m = new pc.StandardMaterial();
    // Peaty Vosges water over a stony bed: dark olive, a dull sky sheen, and
    // ripples strong enough that the surface never reads as one flat sheet.
    m.diffuse = color("#2e3b2f");
    m.specular = color("#56625f");
    m.gloss = 0.72;
    m.emissive = color("#0a100d");
    m.normalMap = this.texture("coastal ripples", 256, 256, () => coastalWaterNormals());
    m.normalMapTiling.set(2.3, 1.6);
    m.bumpiness = 1.1;
    m.opacity = 0.86;
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.update();
    this.streamFlow = { material: m, time: 0, pending: 0 };
    return m;
  }
  private sumpWater() {
    let material = this.materials.get("shallow muddy water");
    if (!material) {
      material = new pc.StandardMaterial();
      material.diffuse = color("#41483c");
      // Sky reflections stay muted so shallow water doesn't read as ice.
      material.specular = color("#5f6c6f");
      material.gloss = 0.92;
      material.emissive = color("#121a1c");
      material.update();
      this.materials.set("shallow muddy water", material);
    }
    return material;
  }
  // Parados sandbags, props, dugouts, signs and sump water along the lines.
  // What burns after dark: a light at every lamp the darkness rule knows about
  // (src/night.ts), a shaded lamp on each flagpole, and tape through the wire lanes.
  private nightVision?: pc.Entity;
  private flareRigs: { light: pc.Entity; core: pc.Entity; halo: pc.Entity }[] = [];
  // The flash of the last few bursts, and the embers they leave in their craters.
  private burstLights: { light: pc.Entity; bornAt: number; radius: number }[] = [];
  private craterGlows: pc.Entity[] = [];
  private buildNight() {
    const root = this.joint("night lamps", this.mapRoot);
    const vision = this.look.nightVision;
    if (vision) {
      this.nightVision = this.joint("night vision", this.app.root);
      this.nightVision.addComponent("light", {
        type: "omni",
        color: color(vision.color),
        intensity: vision.intensity,
        range: vision.range,
        castShadows: false,
      });
    }
    // Up to three flares burn as lights at once; any more are left dark.
    this.flareRigs = Array.from({ length: 3 }, () => {
      const light = this.joint("flare light", root);
      light.addComponent("light", { type: "omni", color: color("#eaf4d6"), intensity: 0, range: 70, castShadows: false });
      const quad = (name: string, hex: string) => {
        const e = this.joint(name, root);
        e.addComponent("render", { type: "plane", material: this.dustMaterial(hex, true), castShadows: false, receiveShadows: false });
        return e;
      };
      const rig = { light, core: quad("flare", "#ffffff"), halo: quad("flare halo", "#dcefc6") };
      rig.light.enabled = rig.core.enabled = rig.halo.enabled = false;
      return rig;
    });
    this.burstLights = Array.from({ length: 3 }, () => {
      const light = this.joint("burst light", root);
      light.addComponent("light", {
        type: "omni",
        color: color("#ffd9a0"),
        intensity: 0,
        range: 40,
        castShadows: false,
        mask: everywhereMask,
      });
      light.enabled = false;
      return { light, bornAt: -1e9, radius: 0 };
    });
    this.craterGlows = Array.from({ length: 6 }, () => {
      const glow = this.joint("crater embers", root);
      glow.addComponent("render", {
        type: "plane",
        material: this.dustMaterial("#ff6a20", true),
        castShadows: false,
        receiveShadows: false,
      });
      glow.enabled = false;
      return glow;
    });
    const glow = { brazier: ["#ff8a3a", 2.0], lantern: ["#ffc878", 0.9], flag: ["#ffdca8", 0.8] } as const;
    for (const lamp of nightLamps(this.map)) {
      const [tint, intensity] = glow[lamp.kind];
      // Useful light reaches the lamp's radius; the falloff runs on a little past it.
      this.joint(`${lamp.kind} light`, root, lamp.x, lamp.y + 0.25, lamp.z).addComponent("light", {
        type: "omni",
        color: color(tint),
        intensity,
        range: lamp.radius * 1.35,
        castShadows: false,
      });
      if (lamp.kind === "flag") {
        this.cube("flag lamp", lamp.x + 0.09, lamp.y, lamp.z, 0.1, 0.15, 0.1, "#000000", false, root).render!.material =
          this.glowMaterial("#ffd9a0");
        this.cube("flag lamp cap", lamp.x + 0.09, lamp.y + 0.1, lamp.z, 0.13, 0.04, 0.13, "#2a2621", false, root);
      }
    }
    const tape = backdropBoxMesh(tapeBoxes(this.map)),
      mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(tape.positions);
    mesh.setNormals(tape.normals);
    mesh.setColors(tape.colors);
    mesh.setIndices(tape.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const lanes = this.joint("lane tape", root),
      instance = new pc.MeshInstance(mesh, this.paintedMaterial(), lanes);
    instance.castShadow = false;
    lanes.addComponent("render", { meshInstances: [instance], castShadows: false });
  }
  // The Training Grounds' depot (src/training-camp.ts): one painted mesh for
  // everything solid, one swaying mesh for hedges and trees, and the flags.
  private buildTrainingCamp() {
    const device = this.app.graphicsDevice,
      root = this.joint("training camp", this.mapRoot);
    const camp = trainingCamp(this.map);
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
    const instances = [new pc.MeshInstance(upload(camp.solid), this.paintedMaterial(), root)];
    if (camp.foliage.indices.length)
      instances.push(new pc.MeshInstance(upload(camp.foliage), this.windMaterial(this.paintedMaterial(), "crown", "camp foliage"), root));
    root.addComponent("render", { meshInstances: instances, castShadows: true, receiveShadows: true });
    const chimneys = campChimneys(this.map);
    this.campSmoke = { chimneys, ...this.billboards("camp chimney smoke", root, chimneys.length * campSmokeRules.puffs, "#77756f", 0.5) };
    for (const f of camp.flags) {
      const key = `camp flag ${f.kind}`;
      let cloth = this.materials.get(key) as pc.StandardMaterial | undefined;
      if (!cloth) {
        const base = new pc.StandardMaterial();
        base.diffuseMap = this.texture(key, 64, 32, () => campFlagPixels(f.kind), false);
        base.diffuseMap.srgb = true;
        base.cull = pc.CULLFACE_NONE;
        base.gloss = 0.05;
        base.update();
        cloth = this.wind.strength > 0 ? this.windMaterial(base, "flag", key) : base;
        this.materials.set(key, cloth);
      }
      // The sector flag's cloth (src/flag.ts) with a picture on it: its
      // vertices run pole to fly in 11 columns of 5, once per side.
      const shape = flagCloth(f.length, f.height, flagDroop(this.wind)),
        mesh = new pc.Mesh(device),
        uvs: number[] = [];
      for (let side = 0; side < 2; side++) for (let c = 0; c <= 10; c++) for (let r = 0; r <= 4; r++) uvs.push(c / 10, 1 - r / 4);
      mesh.setPositions(shape.positions);
      mesh.setNormals(shape.normals);
      mesh.setUvs(0, uvs);
      mesh.setVertexStream(windSemantic, clothSway(shape.positions, f.length), 4);
      mesh.setIndices(shape.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const flag = this.joint("camp flag", root, f.x + 0.06, f.y, f.z);
      flag.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, cloth, flag)], castShadows: false });
      flag.setLocalEulerAngles(0, this.downwindYaw, 0);
    }
  }
  // The Railhead goods yard (src/railhead-yard.ts): one vertex-coloured mesh,
  // and the town and railway outside its walls (src/railhead-backdrop.ts):
  // one more that casts no shadow, with the burning town's smoke.
  private buildRailheadYard() {
    const upload = (data: CampMesh) => {
      const mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setColors(data.colors);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      return mesh;
    };
    const root = this.joint("railhead yard", this.mapRoot);
    root.addComponent("render", {
      meshInstances: [new pc.MeshInstance(upload(railheadYard(this.map)), this.paintedMaterial(), root)],
      castShadows: true,
      receiveShadows: true,
    });
    const beyond = this.joint("railhead backdrop", this.mapRoot);
    beyond.addComponent("render", {
      meshInstances: [new pc.MeshInstance(upload(railheadBackdrop()), this.paintedMaterial(), beyond)],
      castShadows: false,
      receiveShadows: true,
    });
    const chimneys = railheadSmokeColumns();
    this.campSmoke = {
      chimneys,
      ...this.billboards("railhead town smoke", beyond, chimneys.length * campSmokeRules.puffs, "#3d3a37", 0.8),
    };
  }
  private campSmoke?: { chimneys: ReturnType<typeof campChimneys>; buffer: BillboardBuffer; mesh: pc.Mesh };
  private drawCampSmoke(g: Game, alpha: number) {
    const c = this.campSmoke;
    if (!c || !(trainingCampDressed(this.map) || railheadDressed(this.map))) return;
    const smoke = this.beginBillboards(c),
      seconds = (this.drawTick(g, alpha) + 1) / 30;
    for (const chimney of c.chimneys)
      for (let i = 0; i < campSmokeRules.puffs; i++) {
        const p = campSmokePuff(chimney, i, seconds, this.wind);
        smoke.add(p.x, p.y, p.z, p.size, p.size * 1.1, i * 41 + chimney.x, p.alpha);
      }
    this.endBillboards(c);
  }
  private buildTrenchDressing() {
    const device = this.app.graphicsDevice,
      root = this.joint("trench dressing", this.mapRoot);
    const props = trenchProps(this.map, brazierSites(this.map));
    // Loose props settle, tilt or go when a crater changes the ground under
    // them (src/prop-settle.ts); pieces built into the banks only go.
    const ground = (x: number, z: number) => groundHeight(x, z, this.map);
    const german = germanLineParts(this.map),
      gallipoli = gallipoliDressingParts(this.map);
    this.propFollow = new PropFollow(
      [
        ...groupProps(paradosBags(this.map).filter(clearOfMebus(this.map))),
        ...groupProps(props.boxes),
        ...groupProps(scalingLadders(this.map)),
        ...groupProps(german.loose),
        ...groupProps(gallipoli.loose),
        ...groupProps([...dugouts(this.map).flatMap(dugoutBoxes), ...german.fixed, ...gallipoli.fixed], true),
      ],
      ground,
      terrainPatchSize,
    );
    this.propMeshes = this.propFollow.chunks.map((chunk) => {
      const mesh = new pc.Mesh(device);
      mesh.setPositions(chunk.positions);
      mesh.setNormals(chunk.normals);
      mesh.setColors(chunk.colors);
      mesh.setIndices(chunk.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const instance = new pc.MeshInstance(mesh, this.paintedMaterial(), root);
      instance.castShadow = true;
      return { mesh, instance };
    });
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
      const y = groundHeight(p.x, p.z, this.map) + 0.012,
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
      water.setIndices(wi);
      water.update(pc.PRIMITIVE_TRIANGLES);
    }
    // Sump water goes from a sump the ground changed under; a stretch of
    // telephone cable goes with the wall it is pegged to.
    const spot = (x: number, z: number, fixed: boolean) =>
      propFooting({ boxes: [{ x, y: 0, z, w: 0.3, h: 0.1, d: 0.3, color: "#000000" }], fixed }, ground);
    this.propStrands = [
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
    const cableInstance = new pc.MeshInstance(cable, this.wireMaterial("#1f1c18"), root),
      waterInstance = new pc.MeshInstance(water, this.sumpWater(), root);
    cableInstance.castShadow = waterInstance.castShadow = false;
    // Short lines (Gallipoli's) may have no cable or sump water: leave empty meshes out.
    const instances = [
      ...this.propMeshes.map((p) => p.instance),
      ...[
        [cableInstance, cableLines.length],
        [waterInstance, wi.length],
      ]
        .filter(([, n]) => n)
        .map(([m]) => m as pc.MeshInstance),
    ];
    root.addComponent("render", { meshInstances: instances });
    // A lone piece follows the ground under `foot` (or the wall it hangs on) and goes with it.
    const piece = (entity: pc.Entity, foot: { x: number; z: number }, fixed = false) => {
      const footing = propFooting({ boxes: [{ x: foot.x, y: 0, z: foot.z, w: 0.3, h: 0.1, d: 0.3, color: "#000000" }], fixed }, ground);
      this.propPieces.push({ entity, footing, y: entity.getLocalPosition().y });
      return entity;
    };
    for (const e of props.embers) {
      const glow = piece(this.cube("brazier embers", e.x, (e.y ?? 0) + 0.02, e.z, 0.36, 0.04, 0.36, "#000000", false, root), e);
      glow.render!.material = this.glowMaterial("#ff7a2a");
    }
    for (const l of props.lanterns) {
      // Hung on the rear wall: it goes when the wall does.
      const wall = { x: l.x + (l.rear ?? Math.sign(l.x)) * 0.5, z: l.z };
      piece(this.cube("lantern", l.x, l.y, l.z, 0.12, 0.18, 0.12, "#000000", false, root), wall, true).render!.material =
        this.glowMaterial("#ffcf7a");
      piece(this.cube("lantern cap", l.x, l.y + 0.12, l.z, 0.14, 0.05, 0.14, "#2a2621", false, root), wall, true);
    }
    for (const d of dugouts(this.map))
      piece(this.cube("dugout lantern", d.x - d.rear * 0.16, d.floor + 1.55, d.z + 0.8, 0.11, 0.16, 0.11, "#000000", false, root), d, true)
        .render!.material = this.glowMaterial("#ffcf7a");
    if (typeof document === "undefined") return;
    for (const sign of signboards(this.map)) {
      const post = { x: sign.x, z: sign.z - 0.55 };
      piece(
        this.cube("signboard post", sign.x + sign.facing * 0.02, sign.y - 0.9, sign.z - 0.55, 0.08, 1.9, 0.08, "#4a3c2b", false, root),
        post,
      );
      const canvas = document.createElement("canvas"),
        ctx = canvas.getContext("2d");
      if (!ctx) continue;
      canvas.width = 256;
      canvas.height = 96;
      ctx.fillStyle = "#6f5c40";
      ctx.fillRect(0, 0, 256, 96);
      for (let y = 6; y < 96; y += 11) {
        ctx.fillStyle = y % 2 ? "#64533a" : "#7a6747";
        ctx.fillRect(0, y, 256, 2);
      }
      ctx.fillStyle = "#1c1915";
      ctx.textAlign = "center";
      const [name, direction] = sign.text.split("\n");
      ctx.font = "bold 30px Georgia, serif";
      ctx.fillText(name, 128, 40, 236);
      ctx.font = "bold 34px Georgia, serif";
      ctx.fillText(direction, 128, 82);
      const texture = new pc.Texture(device, {
        width: 256,
        height: 96,
        format: pc.PIXELFORMAT_RGBA8,
        mipmaps: true,
        minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
        magFilter: pc.FILTER_LINEAR,
        addressU: pc.ADDRESS_CLAMP_TO_EDGE,
        addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      });
      texture.setSource(canvas);
      texture.srgb = true;
      const material = new pc.StandardMaterial();
      material.diffuseMap = texture;
      material.gloss = 0.1;
      material.update();
      // A quad facing into the trench, wound counter-clockwise for its reader,
      // whose right hand points along (0, 0, -facing).
      const right = -sign.facing,
        quad = new pc.Mesh(device),
        corners = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ];
      quad.setPositions(corners.flatMap(([u, v]) => [sign.x + sign.facing * 0.01, sign.y + v * 0.19, sign.z + u * right * 0.5]));
      quad.setNormals(corners.flatMap(() => [sign.facing, 0, 0]));
      // The canvas uploads with its top row at v = 0.
      quad.setUvs(
        0,
        corners.flatMap(([u, v]) => [(u + 1) / 2, (1 - v) / 2]),
      );
      quad.setIndices([0, 1, 2, 0, 2, 3]);
      quad.update(pc.PRIMITIVE_TRIANGLES);
      const board = piece(this.joint("signboard", root), post);
      board.addComponent("render", { meshInstances: [new pc.MeshInstance(quad, material, board)], castShadows: true });
      piece(this.cube("signboard backing", sign.x - sign.facing * 0.02, sign.y, sign.z, 0.04, 0.42, 1.06, "#4a3c2b", false, root), post);
    }
  }
  // A dynamic mesh of camera-facing quads sharing one smoke material.
  private billboards(name: string, parent: pc.Entity, capacity: number, hex: string, opacity: number) {
    const buffer = new BillboardBuffer(capacity),
      mesh = new pc.Mesh(this.app.graphicsDevice),
      material = this.dustMaterial(hex);
    material.opacity = opacity;
    material.opacityVertexColor = true;
    material.opacityVertexColorChannel = "a";
    material.update();
    mesh.setPositions(buffer.positions);
    mesh.setUvs(0, buffer.uvs);
    mesh.setColors32(buffer.colors);
    mesh.setIndices(buffer.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const entity = this.joint(name, parent),
      instance = new pc.MeshInstance(mesh, material, entity);
    instance.castShadow = false;
    // The quads move every frame and span the map; never cull the batch.
    instance.cull = false;
    entity.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    return { buffer, mesh };
  }
  private beginBillboards(batch: { buffer: BillboardBuffer }) {
    const r = this.camera.right,
      u = this.camera.up;
    batch.buffer.begin([r.x, r.y, r.z], [u.x, u.y, u.z]);
    return batch.buffer;
  }
  private endBillboards(batch: { buffer: BillboardBuffer; mesh: pc.Mesh }) {
    batch.buffer.end();
    batch.mesh.setPositions(batch.buffer.positions);
    batch.mesh.setColors32(batch.buffer.colors);
    batch.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }
  private buildAtmosphere() {
    const atmosphere = this.look.atmosphere!,
      root = this.joint("atmosphere", this.mapRoot);
    const banks = mistBanks(this.map, atmosphere.fieldWidth),
      sites = brazierSites(this.map);
    const cloth = clothGeometry(clothScraps(this.map)),
      clothMesh = new pc.Mesh(this.app.graphicsDevice);
    clothMesh.setPositions(cloth.positions);
    clothMesh.setNormals(cloth.normals);
    clothMesh.setColors(cloth.colors);
    clothMesh.setIndices(cloth.indices);
    clothMesh.update(pc.PRIMITIVE_TRIANGLES);
    const scraps = this.joint("cloth on wire", root),
      clothInstance = new pc.MeshInstance(clothMesh, this.paintedMaterial(), scraps);
    clothInstance.castShadow = false;
    scraps.addComponent("render", { meshInstances: [clothInstance], castShadows: false });
    this.atmosphere = {
      root,
      banks,
      sites,
      fieldMist: this.billboards("field mist", root, banks.filter((b) => !b.trench).length || 1, "#bcc1c3", atmosphere.fieldMist),
      trenchMist: this.billboards("trench mist", root, banks.filter((b) => b.trench).length || 1, "#b4b9bb", atmosphere.trenchMist),
      brazierSmoke: this.billboards("brazier smoke", root, Math.max(1, sites.length * 6), "#9c9d99", 0.22),
      craterSmoke: this.billboards("smouldering craters", root, 30, "#5e5a55", 0.34),
      smoulders: Array.from({ length: 6 }, () => ({ at: null, bornAt: -1e9 })),
      cloth,
      clothMesh,
    };
    root.enabled = this.quality !== "low";
  }
  private drawAtmosphere(g: Game, alpha: number) {
    const a = this.atmosphere;
    if (!a?.root.enabled) return;
    const tick = this.drawTick(g, alpha) + 1,
      t = tick / 30;
    // Field banks drift downwind (src/wind.ts) and wrap within their field;
    // trench banks only sway along the wind, held in by the trench walls.
    // A bank closer than 7 m is left out rather than filling the screen.
    const eye = this.camera.getPosition(),
      span = playArea(this.map).depth + 30,
      width = this.look.atmosphere!.fieldWidth ?? 64;
    const wind = this.wind,
      travel = t * driftSpeed(wind.strength) * 0.25;
    const wrap = (v: number, size: number) => ((((v + size / 2) % size) + size) % size) - size / 2;
    const field = this.beginBillboards(a.fieldMist),
      trench = this.beginBillboards(a.trenchMist);
    a.banks.forEach((bank, i) => {
      let x = bank.x,
        z = bank.z,
        y = bank.y;
      if (bank.trench) {
        const sway = Math.sin(t * 0.2 + i) * 1.2;
        x += wind.dir.x * sway;
        z += wind.dir.z * sway;
      } else {
        // Each bank keeps its own pace; banks are a sheet's height off the hills.
        const d = travel * (bank.drift / 0.4);
        x = wrap(bank.x + wind.dir.x * d, width);
        z = wrap(bank.z + wind.dir.z * d, span);
        y += hillHeight(x, z, this.map) - hillHeight(bank.x, bank.z, this.map);
      }
      if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) > 7) (bank.trench ? trench : field).add(x, y, z, bank.w, bank.h, ((i * 23) % 9) - 4);
    });
    this.endBillboards(a.fieldMist);
    this.endBillboards(a.trenchMist);
    const braziers = this.beginBillboards(a.brazierSmoke);
    a.sites.forEach((site, n) => {
      const y = groundHeight(site.x, site.z, this.map) + 0.6;
      for (let i = 0; i < 6; i++) {
        const rise = (t * 0.09 + i / 6 + n * 0.37) % 1,
          size = 0.5 + rise * 1.9;
        const lean = rise * smokeLean(wind, t, site.x, site.z) * 1.6,
          waver = Math.sin(t * 0.7 + i) * 0.15;
        braziers.add(
          site.x + wind.dir.x * lean - wind.dir.z * waver,
          y + rise * 6.5,
          site.z + wind.dir.z * lean + wind.dir.x * waver + Math.sin(i * 2.3 + n) * 0.2,
          size,
          size * 1.2,
          i * 41 + n * 17,
        );
      }
    });
    this.endBillboards(a.brazierSmoke);
    const craters = this.beginBillboards(a.craterSmoke);
    for (const slot of a.smoulders) {
      const life = Math.max(0, 1 - (tick - slot.bornAt) / 30 / 25);
      if (!slot.at || life <= 0) continue;
      for (let i = 0; i < 5; i++) {
        const rise = (t * 0.07 + i / 5) % 1,
          size = 0.9 + rise * 3.4;
        const lean = rise * smokeLean(wind, t, slot.at.x, slot.at.z) * 2.4;
        craters.add(
          slot.at.x + wind.dir.x * lean,
          slot.at.y + 0.3 + rise * 7,
          slot.at.z + wind.dir.z * lean + Math.sin(i * 1.9) * 0.4,
          size,
          size * 1.15,
          i * 53,
          life,
        );
      }
    }
    this.endBillboards(a.craterSmoke);
    a.cloth.update(t, wind);
    a.clothMesh.setPositions(a.cloth.positions);
    a.clothMesh.setNormals(a.cloth.normals);
    a.clothMesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }
  // The viewer's own night sight follows the camera, and each burning flare
  // carries a light down with it (src/flares.ts gives its place and strength).
  private drawNight(g: Game, alpha: number) {
    const eye = this.camera.getPosition(),
      tick = this.drawTick(g, alpha) + 1;
    this.nightVision?.setPosition(eye.x, eye.y + 1.4, eye.z);
    const burning = g.flares.flares
      .map((flare) => ({ at: starShellPosition(flare, tick), strength: flareBrightness(flare, tick) }))
      .filter((f): f is { at: NonNullable<ReturnType<typeof starShellPosition>>; strength: number } => !!f.at)
      .sort((a, b) => Math.hypot(a.at.x - eye.x, a.at.z - eye.z) - Math.hypot(b.at.x - eye.x, b.at.z - eye.z));
    this.flareRigs.forEach((rig, i) => {
      const flare = burning[i];
      rig.light.enabled = rig.core.enabled = rig.halo.enabled = !!flare;
      if (!flare) return;
      const { at, strength } = flare;
      rig.light.setPosition(at.x, at.y, at.z);
      rig.light.light!.intensity = flareLightIntensity * strength;
      // Reach the edge of the lit circle from wherever it hangs, and no farther,
      // so the ground a player sees lit is the ground the rule calls lit.
      rig.light.light!.range = Math.hypot(at.y, flareRules.radius) + 6;
      for (const [quad, size, opacity] of [
        [rig.core, 2.2, 1],
        [rig.halo, 15, 0.3],
      ] as const) {
        quad.setPosition(at.x, at.y, at.z);
        this.faceCamera(quad);
        quad.setLocalScale(size, 1, size);
        quad.render!.meshInstances[0].setParameter("material_opacity", opacity * strength);
      }
    });
    // A burst's flash lasts as long as the rule says it shows the ground.
    for (const burst of this.burstLights) {
      const age = tick - burst.bornAt;
      burst.light.enabled = age >= 0 && age < nightRules.burstTicks;
      if (burst.light.enabled) burst.light.light!.intensity = burstLightIntensity * (1 - age / nightRules.burstTicks) ** 2;
    }
    // Fresh craters glow for twenty seconds, sharing the slots of their smoke.
    this.craterGlows.forEach((glow, i) => {
      const slot = this.atmosphere?.smoulders[i],
        age = slot?.at ? (tick - slot.bornAt) / 30 : Infinity;
      glow.enabled = age < 20;
      if (!slot?.at || age >= 20) return;
      glow.setPosition(slot.at.x, slot.at.y + 0.25, slot.at.z);
      this.faceCamera(glow);
      glow.setLocalScale(2.4, 1, 1.2);
      glow.render!.meshInstances[0].setParameter("material_opacity", 0.55 * (1 - age / 20) * (0.85 + 0.15 * Math.sin(tick * 0.4 + i)));
    });
  }
  private drawBackdrop(g: Game, alpha: number) {
    const b = this.backdrop;
    if (!b?.life.enabled) return;
    const tick = this.drawTick(g, alpha) + 1,
      t = tick / 30;
    const { balloons, smoke: columns } = backdropLife(this.map);
    b.balloons.forEach((balloon, i) => {
      const spec = balloons[i];
      balloon.setPosition(spec.x, spec.y + Math.sin(t * 0.31 + i * 2) * 1.4, spec.z);
      balloon.setEulerAngles(Math.sin(t * 0.23 + i) * 2, (spec.yaw * 180) / Math.PI + Math.sin(t * 0.07 + i) * 6, 0);
    });
    const smoke = this.beginBillboards(b.smoke),
      columnLean = 0.45 + 1.3 * this.wind.strength;
    for (const column of columns) {
      // Rise from the land the fire is on, which climbs toward the horizon.
      const base = backdropHeight(this.map, column.x, column.z);
      for (let i = 0; i < 12; i++) {
        const rise = (t * 0.035 + i / 12) % 1,
          size = (4 + rise * 16) * column.scale;
        // Columns past the edge bend downwind like the smoke on the field.
        const bend = rise ** 1.4 * 16 * column.scale * columnLean;
        smoke.add(
          column.x + bend * this.wind.dir.x,
          base + rise * 40 * column.scale,
          column.z + bend * this.wind.dir.z + Math.sin(i * 2.1) * 2,
          size,
          size * 1.1,
          i * 37,
        );
      }
    }
    this.endBillboards(b.smoke);
    const bursts = distantFlashes(this.map, g.tick - 45, g.tick + 1);
    b.flashes.forEach((slot, i) => {
      const flash = bursts[bursts.length - 1 - i],
        age = flash ? (tick - flash.tick) / 30 : Infinity;
      slot.glow.enabled = age < 0.35;
      slot.plume.enabled = age < 1.5;
      if (!flash) return;
      const glow = Math.max(0, 1 - age / 0.35);
      slot.glow.setPosition(flash.x, flash.y + 2, flash.z);
      this.faceCamera(slot.glow);
      slot.glow.setLocalScale(6 + age * 20, 1, 6 + age * 20);
      // Per-instance opacity: updating the material would rebuild its shader every frame.
      slot.glow.render!.meshInstances[0].setParameter("material_opacity", glow);
      slot.plume.setPosition(flash.x, flash.y + 3 + age * 5, flash.z);
      this.faceCamera(slot.plume, i * 50);
      slot.plume.setLocalScale(5 + age * 9, 1, 6 + age * 10);
      slot.plume.render!.meshInstances[0].setParameter("material_opacity", 0.55 * Math.max(0, 1 - age / 1.5));
    });
    const burning = distantFlares(g.tick - flareTicks, g.tick + 1);
    b.flares.forEach((slot, i) => {
      const flare = burning[burning.length - 1 - i],
        at = flare && flarePosition(flare, tick);
      slot.glow.enabled = !!at?.burning;
      if (!at?.burning) return;
      slot.glow.setPosition(at.x, at.y, at.z);
      this.faceCamera(slot.glow);
      const flicker = 0.8 + 0.2 * Math.sin(tick * 1.7 + i);
      slot.glow.setLocalScale(2.6 * flicker, 1, 2.6 * flicker);
      slot.glow.render!.meshInstances[0].setParameter("material_opacity", flicker);
    });
  }
  // One mesh of pickets and one of line wires for the whole boundary belt.
  private buildBoundaryWire() {
    const wire = boundaryWireGeometry(this.map);
    if (!wire.lines.length) return;
    const device = this.app.graphicsDevice,
      root = this.joint("boundary wire", this.mapRoot);
    const pickets = new pc.Mesh(device);
    pickets.setPositions(wire.pickets.positions);
    pickets.setNormals(wire.pickets.normals);
    pickets.setIndices(wire.pickets.indices);
    pickets.update(pc.PRIMITIVE_TRIANGLES);
    const strands = new pc.Mesh(device);
    strands.setPositions(wire.lines);
    strands.setNormals(new Float32Array(wire.lines.length).map((_, i) => (i % 3 === 1 ? 1 : 0)));
    strands.update(pc.PRIMITIVE_LINES);
    const posts = new pc.MeshInstance(pickets, this.material("#3a332a"), root);
    posts.castShadow = true;
    const wires = new pc.MeshInstance(strands, this.wireMaterial("#2b2824"), root);
    wires.castShadow = false;
    root.addComponent("render", { meshInstances: [posts, wires] });
  }
  // The canal's still water: the coastal water material, ripples drifting.
  private buildCanal() {
    if (!this.materials.has("canal water")) {
      const water = new pc.StandardMaterial();
      water.diffuse = color("#34473f");
      water.specular = color("#4f5a56");
      water.gloss = 0.55;
      water.normalMap = this.texture("coastal ripples", 256, 256, () => coastalWaterNormals());
      water.normalMapTiling.set(1, 1);
      water.bumpiness = 0.18;
      water.update();
      this.materials.set("canal water", water);
    }
    const water = this.materials.get("canal water")!;
    this.coastalSea ??= { water, foam: new pc.StandardMaterial(), time: 0, pending: 0 };
    const e = this.cube("canal water", 0, 0, 0, 1, 1, 1, "#ffffff", false, this.mapRoot);
    e.render!.meshInstances = [
      new pc.MeshInstance(
        this.modelMesh("canal-" + this.map.id, () => canalWaterGeometry(this.map)),
        water,
        e,
      ),
    ];
    e.render!.castShadows = false;
    // Swing spans (src/swing-bridge.ts): an iron deck and its two side
    // girders on a pivot at the Nimy quay, turned along the bank while open
    // and swung across once the gear closes it. Not batched: it moves.
    const previous = this.batchGroup;
    this.batchGroup = -1;
    const bank = this.map.terrain?.bankHeight ?? 0,
      span = this.map.canal!.width + 4;
    for (const c of this.map.canal!.crossings) {
      if (!c.swing) continue;
      const pivot = new pc.Entity("swing span " + c.id);
      pivot.setLocalPosition(c.swing.pivot.x, bank, c.swing.pivot.z);
      this.mapRoot.addChild(pivot);
      const across = c.z - c.swing.pivot.z;
      this.cube("swing deck", span / 2, -0.08, across, span, 0.16, c.d - 0.4, "#4c4740", false, pivot);
      this.cube("swing deck boards", span / 2, 0.005, across, span - 0.4, 0.02, c.d - 1.6, "#5d5245", false, pivot);
      for (const side of [-1, 1]) {
        const z = across + side * (c.d / 2 - 0.35);
        this.cube("swing girder", span / 2, 0.45, z, span, 0.9, 0.22, "#3b3d3c", false, pivot);
        this.cube("swing girder flange", span / 2, 0.93, z, span, 0.08, 0.42, "#333534", false, pivot);
        for (let x = 1; x < span; x += 2) this.cube("swing girder rib", x, 0.45, z, 0.12, 0.86, 0.3, "#2f3130", false, pivot);
      }
      this.cube("swing under girder", span / 2, -0.5, across, span, 0.7, c.d - 2.4, "#2f312f", false, pivot);
      const closed = swingClosed(c, this.map);
      pivot.setLocalEulerAngles(0, closed ? 0 : swingOpenAngle, 0);
      this.swingSpans.push({ crossing: c, pivot, angle: closed ? 0 : swingOpenAngle });
    }
    this.batchGroup = previous;
  }
  private buildCoast() {
    const map = this.map,
      previous = this.batchGroup,
      meshes = coastalGeometry(map);
    if (!this.materials.has("coastal rock")) {
      const material = this.surfaceMaterial("stone", "#ffffff").clone();
      material.diffuseVertexColor = true;
      material.gloss = 0.12;
      material.update();
      this.materials.set("coastal rock", material);
    }
    if (!this.materials.has("coastal water")) {
      const water = new pc.StandardMaterial();
      water.diffuse = color("#3d626c");
      water.specular = color("#bbc9c4");
      water.gloss = 0.58;
      water.normalMap = this.texture("coastal ripples", 256, 256, () => coastalWaterNormals());
      water.normalMapTiling.set(38, 32);
      water.bumpiness = 0.3;
      water.update();
      this.materials.set("coastal water", water);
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
      this.materials.set("coastal foam", foam);
    }
    const water = this.materials.get("coastal water")!,
      foam = this.materials.get("coastal foam")!;
    this.coastalSea = { water, foam, time: 0, pending: 0 };
    const ocean = this.cube("sea", 0, coastalRules.seaLevel - 0.05, 0, map.width + 600, 0.1, map.depth + 600, "#33586a");
    ocean.render!.material = water;
    ocean.render!.castShadows = false;
    for (const [name, data, material] of [
      ["rock", meshes.rock, this.materials.get("coastal rock")!],
      ["foam", meshes.foam, foam],
    ] as const) {
      // A coast that is all beach (Gallipoli) has no rock to draw.
      if (!data.indices.length) continue;
      const e = this.cube("coastal " + name, 0, 0, 0, 1, 1, 1, "#ffffff", false, this.mapRoot);
      e.render!.meshInstances = [
        new pc.MeshInstance(
          this.modelMesh("coast-" + map.id + "-" + name, () => data),
          material,
          e,
        ),
      ];
      e.render!.castShadows = false;
    }
    for (const [i, prop] of coastalGrass(map).entries()) {
      this.batchGroup = this.worldBatch(this.boardBatch, prop.x, prop.z);
      const root = this.joint("wind-shaped coastal grass", this.mapRoot, prop.x, prop.y, prop.z);
      root.setLocalEulerAngles(0, prop.yaw, 0);
      const e = this.forestPart("coastal grass", "grass", i % 4, 0, 0, 0, ...prop.scale, prop.tint, root);
      e.render!.castShadows = false;
      this.groundDecor.push({ root, x: prop.x, z: prop.z, radius: 0.6, batched: true });
    }
    this.batchGroup = previous;
  }
  private dirtyWorldBatches?: Set<number>;
  private queueWorldBatch(id: number) {
    (this.dirtyWorldBatches ??= new Set()).add(id);
  }
  private flushWorldBatches() {
    if (!this.dirtyWorldBatches?.size) return;
    const start = battlePerformance.begin();
    this.app.batcher!.generate([...this.dirtyWorldBatches]);
    battlePerformance.count("sceneryBatches", this.dirtyWorldBatches.size);
    battlePerformance.end("sceneryBatch", start);
    this.dirtyWorldBatches.clear();
    // Meshes of a room light baked again: nothing draws them any more.
    for (const key of this.retiredMeshes?.splice(0) ?? []) {
      this.kitMeshes?.get(key)?.destroy();
      this.kitMeshes?.delete(key);
    }
  }
  // A breach opened in a kit building: bake its rooms' light again once the
  // shelling there pauses for a second, a few pieces a frame.
  private noteBreaches(change: DestructionChange) {
    const objects = this.map.destruction?.objects,
      tick = this.activeGame?.tick ?? 0;
    if (!objects || !this.map.buildings?.some((b) => b.kit)) return;
    for (const o of change.objects) {
      const a = objects[o.id]?.original.architecture;
      if (a && (a.part === "wall" || a.part === "roof" || a.part === "ceiling"))
        this.relightDue.set(a.building, tick + relightRules.settleTicks);
    }
  }
  private relightRooms(tick: number) {
    if (this.relightDue.size)
      for (const [id, due] of this.relightDue) {
        if (tick < due) continue;
        this.relightDue.delete(id);
        for (const o of Object.values(this.map.destruction?.objects ?? {}))
          if (
            o.stage < 2 &&
            o.original.architecture?.building === id &&
            !o.original.architecture.roofPitch &&
            !this.relightQueue.includes(o.id)
          )
            this.relightQueue.push(o.id);
      }
    if (!this.relightQueue.length) return;
    const start = battlePerformance.begin(),
      failing = this.map.destruction?.failing;
    for (let n = 0; n < relightRules.perFrame && this.relightQueue.length; n++) {
      const id = this.relightQueue.shift()!,
        object = this.map.destruction?.objects[id];
      // Pieces falling or about to fall are the collapse view's.
      if (!object || failing?.[id] !== undefined || this.kitCollapseView?.holds(id) || !this.objectVisuals.has(id)) continue;
      if (this.buildDestructible(object)) {
        this.roomRelights++;
        this.queueWorldBatch(this.worldBatch(this.coverBatch, object.original.x, object.original.z));
      }
    }
    battlePerformance.end("roomRelight", start);
  }
  private texture(name: string, width: number, height: number, pixels: () => Uint8Array, repeat = true) {
    if (!this.textures.has(name)) {
      const t = new pc.Texture(this.app.graphicsDevice, {
        name,
        width,
        height,
        format: pc.PIXELFORMAT_RGBA8,
        mipmaps: true,
        minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
        magFilter: pc.FILTER_LINEAR,
        anisotropy: 4,
        addressU: repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE,
        addressV: repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE,
      });
      (t.lock() as Uint8Array).set(pixels());
      t.unlock();
      this.textures.set(name, t);
    }
    return this.textures.get(name)!;
  }
  // A surface's textures (and, for the ground, the shared earth tile), baked
  // as a job: the ground's atlas alone is a million texels.
  private *prepareSurface(kind: SurfaceKind | ArchitecturalTexture): Work {
    const ground = kind === "mud";
    const architectural = architecturalTextures.includes(kind as ArchitecturalTexture);
    const size = ground ? 1024 : architectural ? 256 : 512;
    if (!this.textures.has(`${kind}-diffuse`)) {
      const data = ground
        ? yield* groundSurfacePixelsWork(this.map, size)
        : (this.surfaceBaker?.take(kind as BakedSurface) ??
          (architectural ? architecturePixels(kind as ArchitecturalTexture, size) : surfacePixels(kind as SurfaceKind, size)));
      for (const channel of ["diffuse", "normal", "gloss"] as const) {
        this.texture(`${kind}-${channel}`, size, size, () => data[channel], !ground);
        yield "ground texture";
      }
    }
    if (ground && !this.textures.has("earth-diffuse")) {
      const earth = yield* earthPixelsWork();
      this.texture("earth-diffuse", 512, 512, () => earth.diffuse);
      yield "ground texture";
      this.texture("earth-normal", 512, 512, () => earth.normal);
      yield "ground texture";
    }
    if (ground && chalkCountry(this.map) && !this.textures.has("chalk-diffuse")) {
      const chalk = yield* earthPixelsWork(512, true);
      this.texture("chalk-diffuse", 512, 512, () => chalk.diffuse);
      yield "ground texture";
    }
  }
  // Textures a battle can first need when buildings break (each costs a
  // 100+ ms bake on the main thread). Only maps with kit-built architecture.
  private *prepareBreakageSurfaces(): Work {
    const objects = Object.values(this.map.destruction?.objects ?? {});
    if (!objects.some((object) => object.original.architecture)) return;
    const kinds: (SurfaceKind | ArchitecturalTexture)[] = [
      "plaster",
      "floorboards",
      "wood",
      ...architecturalTextures.filter((kind) => this.map.fort || !kind.startsWith("fort-")),
    ];
    for (const kind of kinds)
      if (!this.textures.has(`${kind}-diffuse`)) {
        yield* this.prepareSurface(kind);
        yield "surfaces";
      }
  }
  // Uploads the surfaces the worker baked during the terrain steps, one per
  // step. Yielding the promise makes runSliced wait for the rest without
  // holding the page; finish() runs straight on and bakes what is missing.
  private *collectBakedSurfaces(): Work {
    const baker = this.surfaceBaker;
    if (!baker) return;
    const kinds = battlefieldSurfaces(!!this.map.fort);
    const waiting = baker.ready(kinds);
    if (waiting) yield waiting;
    for (const kind of kinds) {
      const set = baker.take(kind);
      if (!set || this.textures.has(`${kind}-diffuse`)) continue;
      const size = surfaceSize(kind);
      for (const channel of ["diffuse", "normal", "gloss"] as const) {
        this.texture(`${kind}-${channel}`, size, size, () => set[channel]);
        yield "surfaces";
      }
    }
  }
  // Felled timber: not one smooth drum but a stack of real logs. Each has its
  // own girth and length, tapers from butt to top in two slightly bent
  // lengths of barked wood, and shows pale end grain with darker rings at
  // its sawn ends. A low, long box becomes a stack; a short or thin one a
  // single log (beams and posts stay single).
  private buildLogs(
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
    const alongX = b.w > b.d,
      length = Math.max(b.w, b.d),
      across = Math.min(b.w, b.d);
    const rand = (i: number) => {
      const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    const bark = ["#6e5a44", "#5f4e3c", "#76624a", "#665846", "#58493a"];
    const logs: { c: number; y: number; dia: number }[] = [];
    const lying = h < length * 0.6 && across < length * 0.6;
    if (lying && h >= 0.5 && length > 2.4 * Math.min(across, h)) {
      const n = Math.max(2, Math.min(4, Math.round(across / (h * 0.55)))),
        dia = Math.min(across / n, h * 0.56);
      for (let i = 0; i < n; i++) logs.push({ c: (i - (n - 1) / 2) * dia, y: dia / 2, dia });
      for (let i = 0; i < n - 1; i++) logs.push({ c: (i - (n - 2) / 2) * dia, y: dia / 2 + dia * 0.84, dia });
    } else logs.push({ c: 0, y: h / 2, dia: lying ? Math.min(across, h) : across });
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
  private surfaceMaterial(kind: SurfaceKind | ArchitecturalTexture, tint: string) {
    const key = `surface-${kind}-${tint}`;
    if (!this.materials.has(key)) {
      const ground = kind === "mud";
      const architectural = architecturalTextures.includes(kind as ArchitecturalTexture);
      // Shared 1.6 m architectural tiles need no per-house large textures.
      const size = ground ? 1024 : architectural ? 256 : 512;
      if (!this.textures.has(`${kind}-diffuse`)) finish(this.prepareSurface(kind));
      const m = new pc.StandardMaterial();
      m.diffuse = color(tint);
      m.diffuseMap = this.textures.get(`${kind}-diffuse`)!;
      // Authored color texels are sRGB; decode both terrain layers in hardware.
      // Normal/roughness textures remain linear data.
      if (ground || kind === "plaster" || kind === "wood" || kind === "floorboards" || architectural) m.diffuseMap.srgb = true;
      m.normalMap = this.textures.get(`${kind}-normal`)!;
      m.bumpiness = ground ? 0.4 : kind === "wood" || kind === "floorboards" ? 0.35 : 0.7;
      m.glossMap = this.textures.get(`${kind}-gloss`)!;
      m.glossMapChannel = "r";
      // Broad soil highlights must not bleach an entire bank as its normal
      // turns toward the sun. Separate puddles retain their glossy water finish.
      m.gloss = ground ? 0.35 : kind === "bark" ? 0.18 : kind === "floorboards" ? 0.25 : 0.6;
      m.specular = color(ground ? "#343b30" : "#252728");
      if (ground) {
        for (const channel of ["diffuse", "normal", "gloss"] as const) {
          m[`${channel}MapTiling`].set(3 / this.map.width, 3 / this.map.depth);
          m[`${channel}MapOffset`].set(0.5, 0.5);
        }
        const earthDiffuse = this.textures.get("earth-diffuse")!;
        earthDiffuse.srgb = true;
        m.setParameter("earthDiffuse", earthDiffuse);
        m.setParameter("earthNormal", this.textures.get("earth-normal")!);
        // Chalk downland: cut faces below the topsoil are white chalk.
        const chalky = chalkCountry(this.map);
        const chalkDiffuse = chalky ? this.textures.get("chalk-diffuse")! : earthDiffuse;
        chalkDiffuse.srgb = true;
        m.setParameter("chalkDiffuse", chalkDiffuse);
        m.setParameter("chalkLine", chalky ? (this.map.terrain?.bankHeight ?? 0) - 0.45 : -1e4);
        m.setParameter("cutTint", gallipoliDressed(this.map) ? gallipoliCutTint : [1, 1, 1]);
        m.setParameter("freshCraters[0]", this.freshCraterUniform);
        this.setEarthDetailRange(m);
        m.setParameter("cloud_map", this.cloudTexture());
        m.getShaderChunks().set("diffusePS", earthDiffusePS);
        m.getShaderChunks().set("glossPS", earthGlossPS);
        m.getShaderChunks().set("normalMapPS", earthNormalPS);
      }
      m.update();
      this.materials.set(key, m);
    }
    return this.materials.get(key)!;
  }
  private buildGroundDressing() {
    this.batchGroup = this.boardBatch;
    for (const [i, b] of groundRubble(this.map).entries()) {
      const root = this.joint("worn-route rubble", this.mapRoot);
      this.worldParent = root;
      const part = this.cube("earth and stone", b.x, b.y + b.h / 2, b.z, b.w, b.h, b.d, i % 3 ? "#6f6551" : "#8a7b61");
      part.render!.type = "sphere";
      part.setLocalEulerAngles(0, b.yaw, 0);
      part.render!.castShadows = false;
      this.groundDecor.push({
        root,
        x: b.x,
        z: b.z,
        radius: 0.35,
        batched: true,
      });
    }
    this.worldParent = this.mapRoot;
    this.batchGroup = -1;
    const material = this.sumpWater();
    for (const p of groundPuddles(this.map)) {
      const root = this.joint("shallow puddle", this.mapRoot);
      const mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(p.positions);
      mesh.setNormals(p.positions.map((_, i) => (i % 3 === 1 ? 1 : 0)));
      mesh.setIndices(p.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const instance = new pc.MeshInstance(mesh, material, root);
      instance.castShadow = false;
      root.addComponent("render", { meshInstances: [instance] });
      this.waterMeshes.push(mesh);
      this.groundDecor.push({ root, x: p.x, z: p.z, radius: p.radius });
    }
  }
  private landmarkAssets = new Map<string, Promise<pc.Asset>>();
  // Landmark exteriors load once per model and are instanced per placement.
  // If a model cannot be loaded, the plain collision box is shown instead.
  private placeLandmark(b: Box, fallback: pc.Entity) {
    const model = b.model!,
      parent = this.mapRoot,
      group = fallback.parent as pc.Entity | null;
    let asset = this.landmarkAssets.get(model.name);
    if (!asset) {
      asset = new Promise<pc.Asset>((resolve, reject) =>
        this.app.assets.loadFromUrl(publicAsset(`models/${model.name}.glb`), "container", (error, loaded) =>
          error || !loaded ? reject(error) : resolve(loaded),
        ),
      );
      this.landmarkAssets.set(model.name, asset);
    }
    asset.then(
      (loaded) => {
        if (this.mapRoot !== parent) return;
        const entity = (loaded.resource as pc.ContainerResource).instantiateRenderEntity({ castShadows: true, receiveShadows: true });
        entity.setLocalPosition(model.x ?? b.x, b.baseY ?? 0, model.z ?? b.z);
        entity.setLocalEulerAngles(0, model.yaw ?? 0, 0);
        parent.addChild(entity);
      },
      () => {
        if (this.mapRoot !== parent) return;
        for (const child of group?.children ?? [])
          if (child instanceof pc.Entity && child.name === "building" && child.render) child.render.enabled = true;
      },
    );
  }
  // The visible sky and the ambient light come from one generated cubemap,
  // so shade facing the sky is bluer and surfaces facing the ground warmer.
  // The scene's light, fog and sky from this.look; again when the weather changes.
  private applyLook() {
    finish(this.applyLookSteps());
  }
  private *applyLookSteps(): Work {
    const look = this.look,
      trenches = !mapTraits(this.map).testRange;
    this.app.scene.ambientLight = color(look.sky.horizon);
    this.app.scene.exposure = look.exposure;
    this.app.scene.fog.type = "linear";
    this.app.scene.fog.color = color(look.sky.horizon);
    this.app.scene.fog.start = look.fog.start;
    this.app.scene.fog.end = look.fog.end;
    const camera = this.camera.camera!;
    camera.clearColor = color(look.sky.horizon);
    camera.farClip = look.farClip ?? (trenches ? 210 : 180);
    const light = this.sun.light!;
    light.color = color(look.sun.color);
    light.intensity = look.sun.intensity;
    light.shadowIntensity = look.sun.shadowStrength;
    // A night sky casts no shadows, which also spares the shadow pass.
    light.castShadows = look.sun.shadowStrength > 0;
    this.sun.setEulerAngles(90 - look.sun.elevation, look.sun.azimuth, 0);
    const skybox = this.app.scene.skybox,
      atlas = this.app.scene.envAtlas;
    this.skyBake?.return(undefined);
    this.skyBake = undefined;
    yield* this.buildSkySteps();
    this.skyBakedSun = { elevation: look.sun.elevation, azimuth: look.sun.azimuth };
    if (skybox && skybox !== this.app.scene.skybox) skybox.destroy();
    if (atlas && atlas !== this.app.scene.envAtlas) atlas.destroy();
  }
  // Light and weather over a match (src/match-light.ts): the sun's climb,
  // showers opening and closing the distance, and a morning fog that thins
  // over the opening minutes (MapLook.fogLift). The sky is baked again, a
  // slice per frame, each time the sun has moved a few degrees.
  matchLightTime?: number;
  private skyBake?: Work;
  private skyBakedSun?: { elevation: number; azimuth: number };
  private sunColor = new pc.Color();
  private applyMatchLight(g: Game, alpha: number) {
    const seconds = this.matchLightTime ?? (this.drawTick(g, alpha) + 1) / 30,
      look = this.look;
    if (!look.sunPath && !this.raining && !look.fogLift) return;
    const dry = lookFor(this.map),
      light = matchLight(dry, seconds, this.raining ? look : undefined, this.raining ? rainIntensity(seconds) : 1);
    const sun = this.sun.light!;
    if (look.sunPath || this.raining) {
      this.sun.setEulerAngles(90 - light.elevation, light.azimuth, 0);
      sun.intensity = light.intensity;
      sun.color = this.sunColor.set(light.color[0], light.color[1], light.color[2]);
      sun.shadowIntensity = light.shadowStrength;
    }
    const lift = look.fogLift;
    const film = this.filmCamera,
      filmHeight = film && !this.map.sky ? film.y - groundHeight(film.x, film.z, this.map) : undefined;
    const k = !lift || (this.reviewCamera && this.matchLightTime === undefined) ? 1 : fogLiftProgress(lift, seconds, filmHeight);
    this.app.scene.fog.start = lift ? lift.start + (light.fogStart - lift.start) * k : light.fogStart;
    this.app.scene.fog.end = lift ? lift.end + (light.fogEnd - lift.end) * k : light.fogEnd;
    if (!look.sunPath) return;
    const baked = (this.skyBakedSun ??= { elevation: look.sun.elevation, azimuth: look.sun.azimuth });
    if (!this.skyBake && Math.hypot(light.elevation - baked.elevation, light.azimuth - baked.azimuth) >= skyRebakeDegrees) {
      this.skyBakedSun = { elevation: light.elevation, azimuth: light.azimuth };
      const up = this.sun.up;
      this.skyBake = this.rebakeSkyWork([up.x, up.y, up.z]);
    }
    if (this.skyBake && this.skyBake.next().done) this.skyBake = undefined;
  }
  private *rebakeSkyWork(sun: [number, number, number]): Work {
    const start = battlePerformance.begin();
    const skybox = this.app.scene.skybox,
      atlas = this.app.scene.envAtlas;
    yield* this.buildSkySteps(sun, 8);
    if (skybox && skybox !== this.app.scene.skybox) skybox.destroy();
    if (atlas && atlas !== this.app.scene.envAtlas) atlas.destroy();
    battlePerformance.end("skyRebake", start);
  }
  private *buildSkySteps(sunAt?: [number, number, number], rows = 32): Work {
    const up = this.sun.up,
      sun: [number, number, number] = sunAt ?? [up.x, up.y, up.z],
      device = this.app.graphicsDevice;
    // Both cubemaps are stored dimmer by skyIntensity, which the scene restores.
    // The lighting copy is brighter by look.ambient, so shade isn't near black
    // while the visible sky keeps its colour.
    const skyIntensity = 1.6;
    const cubemap = (name: string, size: number, faces: Uint8Array[]) =>
      new pc.Texture(device, {
        name,
        cubemap: true,
        width: size,
        height: size,
        format: pc.PIXELFORMAT_SRGBA8,
        mipmaps: true,
        addressU: pc.ADDRESS_CLAMP_TO_EDGE,
        addressV: pc.ADDRESS_CLAMP_TO_EDGE,
        levels: [faces],
      });
    const skyFaces = yield* skyCubemapFacesWork(this.look, sun, 256, 1 / skyIntensity, rows);
    const lightingFaces = yield* skyCubemapFacesWork(this.look, sun, 64, this.look.ambient / skyIntensity, rows);
    this.app.scene.skybox = cubemap("generated sky", 256, skyFaces);
    this.app.scene.skyboxIntensity = skyIntensity;
    const lighting = cubemap("generated sky lighting", 64, lightingFaces);
    const source = pc.EnvLighting.generateLightingSource(lighting);
    this.app.scene.envAtlas = pc.EnvLighting.generateAtlas(source);
    source.destroy();
    lighting.destroy();
  }
  private readonly toneCurve = toneCurveFor();
  // Low grades and vignettes in each material's tone map; Medium and High
  // leave that to CameraFrame. Cheap enough to run every frame, which keeps it
  // right through rain, sun climbs, canvas resizes and quality changes.
  private applyTone() {
    const device = this.app.graphicsDevice as pc.GraphicsDevice,
      look = this.look;
    applyToneState(device, {
      gradeOn: !this.frame,
      curve: this.toneCurve,
      grade: {
        brightness: look.grade.brightness,
        contrast: look.grade.contrast,
        saturation: look.grade.saturation,
        tint: hexColor(look.grade.tint),
      },
      vignette: look.vignette,
      viewport: [device.width, device.height],
    });
  }
  // Drifting cloud sheet and its shadow on the ground (src/cloud-layer.ts).
  private cloudLayer?: CloudLayer;
  private cloudMap?: pc.Texture;
  private cloudCover() {
    return cloudsEnabled() ? cloudCoverFor(this.look ?? lookFor(this.map), !!this.map.night, !!this.map.sky || !!this.map.fort) : 0;
  }
  // The cloud noise, shared by the sheet and the ground's shade.
  private cloudTexture() {
    if (!this.cloudMap) {
      const device = this.app.graphicsDevice as pc.GraphicsDevice;
      this.cloudMap = cloudTexture(device, this.cloudCover());
      // No shade until the sheet first draws.
      device.scope.resolve("cloud_shadow").setValue(new Float32Array(4));
      device.scope.resolve("cloud_sun").setValue(new Float32Array(3));
    }
    return this.cloudMap;
  }
  private clouds() {
    if (!this.cloudLayer) {
      this.cloudLayer = new CloudLayer(
        this.app,
        this.app.root,
        this.look,
        this.cloudTexture(),
        this.look.farClip ?? (!mapTraits(this.map).testRange ? 210 : 180),
      );
      this.cloudLayer.entity.enabled = this.cloudCover() > 0;
    }
    return this.cloudLayer;
  }
  private drawClouds() {
    const layer = this.clouds(),
      wind = this.wind,
      eye = this.camera?.getPosition();
    if (!eye) return;
    const pace = 0.5 + wind.strength;
    layer.update(
      this.simSeconds * pace,
      wind.dir,
      eye,
      this.sun.up,
      layer.entity.enabled && this.quality !== "low",
      this.app.graphicsDevice as pc.GraphicsDevice,
    );
  }
  private fogLook?: MapLook;
  private fogSettings?: ReturnType<typeof heightFogFor>;
  private applyFog() {
    const look = this.look;
    if (this.fogLook !== look) {
      this.fogLook = look;
      this.fogSettings = heightFogFor(look, !!this.map.night);
    }
    const up = this.sun.up;
    applyHeightFog(
      this.app.graphicsDevice as pc.GraphicsDevice,
      this.camera.camera!,
      this.fogSettings,
      [up.x, up.y, up.z],
      hexColor(look.sky.glow).map((v) => v ** 2.2) as [number, number, number],
    );
  }
  // Where the ground's triplanar detail hands over to one cheap read (S1).
  // A uniform, so a quality change mid-match compiles nothing.
  private setEarthDetailRange(m: pc.StandardMaterial) {
    const range = earthDetailRange(this.quality);
    m.setParameter("earthDiffuseFar", range);
    m.setParameter("earthNormalFar", range);
  }
  // Applies a graphics quality level: shadow cascades, and on Medium and High
  // post-processing (tone mapping, grade, vignette and ambient occlusion).
  setQuality(quality: Quality) {
    this.quality = quality;
    for (const [key, m] of this.materials) if (key.startsWith("surface-mud-")) this.setEarthDetailRange(m);
    if (this.backdrop) this.backdrop.life.enabled = quality !== "low";
    if (this.atmosphere) this.atmosphere.root.enabled = quality !== "low";
    this.rainView?.setQuality(quality);
    this.heatView?.setQuality(quality);
    const profile = qualityProfiles[quality],
      light = this.sun.light!,
      look = this.look;
    light.numCascades = profile.cascades;
    light.cascadeDistribution = 0.6;
    light.shadowDistance = profile.shadowDistance;
    light.shadowResolution = profile.shadowResolution;
    light.shadowType = quality === "high" ? pc.SHADOW_PCF5 : pc.SHADOW_PCF3;
    // High draws the canvas at the screen's pixel ratio, with the scene's
    // scale stepped by frame times (src/dynamic-resolution.ts).
    const ratio =
      quality === "high" && dynamicResolutionEnabled() && typeof window !== "undefined" ? pixelRatioFor(window.devicePixelRatio) : 1;
    this.dynamicResolution = ratio > 1 ? new DynamicResolution(ratio) : undefined;
    this.setPixelRatio(this.dynamicResolution?.pixelRatio ?? 1);
    if (!profile.postProcessing) {
      this.frame?.destroy();
      this.frame = undefined;
      this.camera.camera!.toneMapping = pc.TONEMAP_NEUTRAL;
      return;
    }
    const frame = (this.frame ??= new ResolvedDepthCameraFrame(this.app, this.camera.camera!));
    frame.rendering.toneMapping = pc.TONEMAP_NEUTRAL;
    frame.rendering.samples = profile.samples;
    frame.grading.enabled = true;
    frame.grading.brightness = 1 + look.grade.brightness;
    frame.grading.contrast = look.grade.contrast;
    frame.grading.saturation = look.grade.saturation;
    frame.grading.tint = color(look.grade.tint);
    frame.vignette.intensity = look.vignette;
    frame.vignette.inner = 0.55;
    frame.vignette.outer = 1.35;
    frame.vignette.curvature = 0.6;
    frame.ssao.type = profile.ssao ? pc.SSAOTYPE_COMBINE : pc.SSAOTYPE_NONE;
    if (profile.ssao) {
      frame.ssao.intensity = 0.45;
      frame.ssao.radius = 1.4;
      frame.ssao.power = 4;
      frame.ssao.samples = profile.ssao.samples;
      frame.ssao.scale = ssaoScaleFor(profile.ssao.scale);
      frame.ssao.blurEnabled = true;
    }
    applyPostFinish(this.app, frame, postFinishFor(!!this.map.night, postFinishEnabled()));
    // Light shafts through the mist on misty maps, High only (src/light-shafts.ts).
    const shafts = quality === "high" && !this.raining ? lightShaftsFor(this.map, lightShaftsEnabled(this.map)) : undefined;
    frame.volumetricFog.enabled = !!shafts;
    if (shafts) {
      const fog = frame.volumetricFog;
      fog.light = this.sun.light!;
      fog.tint = color(look.sky.horizon);
      fog.ambientColor = color(look.sky.horizon);
      fog.ambientIntensity = shaftAir.ambientIntensity;
      fog.extinction = shaftAir.extinction;
      fog.heightBase = 0;
      Object.assign(fog, {
        density: shafts.density,
        heightFalloff: shafts.heightFalloff,
        anisotropy: shafts.anisotropy,
        intensity: shafts.intensity,
        maxDistance: shafts.maxDistance,
        steps: shafts.steps,
        scale: shafts.scale,
      });
    }
    frame.update();
  }
  // Automatic resolution on High: one frame's interval, and whether the
  // battle is live (menus, pause and review frames only learn the refresh).
  private dynamicResolution?: DynamicResolution;
  resolutionFrame(ms: number, active: boolean) {
    if (this.dynamicResolution?.frame(ms, active) !== undefined) this.setPixelRatio(this.dynamicResolution.pixelRatio);
  }
  private setPixelRatio(ratio: number) {
    const device = this.app.graphicsDevice;
    if (device.maxPixelRatio === ratio) return;
    device.maxPixelRatio = ratio;
    this.app.resizeCanvas();
  }
  // The canvas's share of the screen's pixel ratio (1 = native), for profiles.
  get resolutionScale() {
    return this.dynamicResolution?.scale ?? 1;
  }
  // Smoke and dust are drawn unlit. At night that would make them glow, so
  // unless a cloud is itself a light (`glow`), it is dimmed to the dark.
  private dustMaterial(hex: string, glow = false) {
    const m = new pc.StandardMaterial();
    m.diffuse = color("#000000");
    m.emissive = color(hex);
    if (this.map.night && !glow) m.emissiveIntensity = 0.14;
    const texture = this.texture("dust", 128, 128, () => dustPixels(), false);
    m.emissiveMap = texture;
    m.opacityMap = texture;
    m.opacityMapChannel = "a";
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.useLighting = false;
    m.opacity = 0;
    m.update();
    return m;
  }
  private faceCamera(entity: pc.Entity, roll = 0) {
    entity.setRotation(this.camera.getRotation());
    entity.rotateLocal(90, 0, 0);
    entity.rotateLocal(0, roll, 0);
  }
  private strawDummies = new Map<number, { root: pc.Entity; sack: pc.Entity }>();
  private drawStrawDummy(p: Soldier, tick: number) {
    let dummy = this.strawDummies.get(p.id);
    if (!dummy) {
      const root = new pc.Entity("straw dummy"),
        sack = new pc.Entity("straw sack pivot");
      sack.setLocalPosition(0, strawDummyRules.bar, 0);
      root.addChild(sack);
      for (const part of strawDummyParts()) {
        const e = new pc.Entity(part.name);
        e.addComponent("render", { type: part.shape, material: this.material(part.tint), castShadows: true, receiveShadows: true });
        e.setLocalScale(...part.size);
        if (part.hangs) {
          e.setLocalPosition(part.at[0], part.at[1] - strawDummyRules.bar, part.at[2]);
          sack.addChild(e);
        } else {
          e.setLocalPosition(...part.at);
          root.addChild(e);
        }
      }
      this.app.root.addChild(root);
      dummy = { root, sack };
      this.strawDummies.set(p.id, dummy);
    }
    dummy.root.setLocalScale(pc.Vec3.ONE);
    dummy.root.setPosition(p.x, groundHeight(p.x, p.z, this.map), p.z);
    // -z faces the lane, the way the stand-in looks.
    dummy.root.setEulerAngles(0, -p.yaw * pc.math.RAD_TO_DEG, 0);
    const blow = p.recentDamage?.at(-1);
    const kind = !blow ? undefined : blow.weapon === "Bayonet charge" ? "charge" : blow.weapon === "Rifle butt" ? "butt" : "bayonet";
    const { swing, twist } = strawDummySwing(blow ? tick - blow.tick : -1, kind);
    // Positive swing carries the sack's foot toward the frame's back (+z).
    dummy.sack.setLocalEulerAngles(-swing * pc.math.RAD_TO_DEG, twist * pc.math.RAD_TO_DEG, 0);
  }
  material(c: string) {
    if (!this.materials.has(c)) {
      const m = new pc.StandardMaterial();
      m.diffuse = color(c);
      m.gloss = 0.1;
      m.update();
      this.materials.set(c, m);
    }
    return this.materials.get(c)!;
  }
  // Line strands (wire, cable): lit like material(c), with alpha-to-coverage
  // from their apparent thickness (src/wire-lines.ts).
  wireMaterial(c: string) {
    const key = `wire:${c}`;
    if (!this.materials.has(key)) {
      const m = this.material(c).clone();
      m.alphaToCoverage = true;
      m.getShaderChunks().set("opacityPS", wireOpacityPS);
      m.update();
      this.materials.set(key, m);
    }
    return this.materials.get(key)!;
  }
  cube(
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    solid = false,
    parent?: pc.Entity,
    rotationZ = 0,
  ) {
    const e = new pc.Entity(name);
    e.addComponent("render", {
      type: "box",
      material: this.map.terrain && ["wood", "wood post", "duckboard"].includes(name) ? this.surfaceMaterial("wood", c) : this.material(c),
      castShadows: true,
      receiveShadows: true,
      batchGroupId: this.batchGroup,
    });
    e.setLocalPosition(x, y, z);
    e.setLocalScale(w, h, d);
    e.setLocalEulerAngles(0, 0, rotationZ);
    (parent ?? this.worldParent ?? this.app.root).addChild(e);
    if (solid) {
      e.addComponent("collision", {
        type: "box",
        halfExtents: new pc.Vec3(w / 2, h / 2, d / 2),
      });
      e.addComponent("rigidbody", { type: "static", friction: 0 });
    }
    return e;
  }
  // The player's own death seen from the eye: down with the body, on the
  // ground looking towards the killer, then up out of it to look down on
  // where he lies. Returns false when the old over-the-shoulder view applies
  // (a voluntary redeploy, `?deathcam=0`, or no record of the fall).
  private deathCamera(g: Game, p: Soldier, visual: pc.Vec3, alpha: number) {
    const rig = this.soldiers[g.localPlayerId],
      living = this.livingEye,
      report = p.lastDeath;
    const hideOwn = (hide: boolean) => {
      const corpse = this.localCorpse;
      if (corpse && this.casualties.includes(corpse)) corpse.entity.enabled = !hide;
      else this.localCorpse = undefined;
      if (hide) this.people[g.localPlayerId].setLocalScale(pc.Vec3.ZERO);
    };
    if (
      p.hp > 0 ||
      !this.deathSequenceOn ||
      !rig ||
      rig.deathAt === null ||
      rig.deathAt === undefined ||
      !living ||
      (report && report.life === p.deaths && report.kind === "redeploy")
    ) {
      hideOwn(false);
      return false;
    }
    const style: DeathStyle = rig.deathStyle ?? "fall",
      land = deathLandings[style];
    const age = this.drawTick(g, alpha) - rig.deathAt,
      low = living.y - living.ground < 0.8;
    const frame = deathFrame(style, age, deathSide(p.id, p.deaths), low, this.deathAgeSeen <= age ? this.deathAgeSeen : age);
    this.deathAgeSeen = age;
    this.deathFrame = frame;
    // The body goes away from the killing fire, or forward with no record of it.
    const from = report && report.life === p.deaths ? report.from : undefined;
    const away =
      from && Math.hypot(visual.x - from.x, visual.z - from.z) > 0.6 ? Math.atan2(visual.x - from.x, -(visual.z - from.z)) : living.yaw;
    const reach = low ? 0.3 : land.reach;
    const out = { x: Math.sin(away), z: -Math.cos(away) };
    const body = { x: visual.x, y: visual.y + 0.55, z: visual.z };
    let rest = { x: visual.x + out.x * reach, z: visual.z + out.z * reach, y: 0 };
    rest.y = supportHeight(rest.x, rest.z, this.map, visual.y + 0.6, 0.1) + 0.2;
    // Not through a wall or a parapet: the head stops short of it.
    const block = this.ray(body, rest) * 0.9;
    rest = {
      x: body.x + (rest.x - body.x) * block,
      y: Math.max(rest.y, body.y + (rest.y - body.y) * block),
      z: body.z + (rest.z - body.z) * block,
    };
    const f = Math.max(-0.2, frame.fall);
    const eye = {
      x: living.x + (rest.x - living.x) * Math.max(0, f),
      y: living.y + (rest.y - living.y) * f + frame.knock,
      z: living.z + (rest.z - living.z) * Math.max(0, f),
    };
    // Looking: the fall's turn and pitch, then round towards the killer.
    let yaw = living.yaw + frame.turn,
      pitch = frame.pitch + living.pitch * (1 - Math.min(1, Math.max(0, f)));
    if (from) {
      const dx = from.x - rest.x,
        dz = from.z - rest.z;
      const bearing = Math.atan2(dx, -dz),
        up = Math.max(-0.4, Math.min(0.4, Math.atan2((from.y ?? 0) + 1.2 - rest.y, Math.hypot(dx, dz))));
      yaw += angleDelta(yaw, bearing) * frame.towardKiller;
      if (!land.back) pitch += (up - pitch) * frame.towardKiller;
    }
    let roll = frame.roll,
      pos = eye;
    if (frame.lift > 0) {
      // Up out of the body: over and a little behind where it lies.
      const target = { x: (visual.x + rest.x) / 2, y: visual.y + 0.25, z: (visual.z + rest.z) / 2 };
      const orbit = living.yaw + Math.PI + 0.5 + Math.max(0, age - 120) * 0.004;
      const high = { x: target.x - Math.sin(orbit) * 2.1, y: target.y + 3.2, z: target.z + Math.cos(orbit) * 2.1 };
      const clear = this.ray(target, high) * 0.92;
      const over = {
        x: target.x + (high.x - target.x) * clear,
        y: target.y + (high.y - target.y) * clear,
        z: target.z + (high.z - target.z) * clear,
      };
      const l = frame.lift;
      pos = { x: eye.x + (over.x - eye.x) * l, y: eye.y + (over.y - eye.y) * l, z: eye.z + (over.z - eye.z) * l };
      const dx = target.x - pos.x,
        dy = target.y - pos.y,
        dz = target.z - pos.z;
      // Tipped a little past the body, so it shows above the death card.
      const lookYaw = Math.atan2(dx, -dz),
        lookPitch = Math.max(-1.45, Math.atan2(dy, Math.hypot(dx, dz) || 1e-3) - 0.24);
      yaw += angleDelta(yaw, lookYaw) * l;
      pitch += (lookPitch - pitch) * l;
      roll *= 1 - l;
    }
    this.camera.setPosition(pos.x, pos.y, pos.z);
    this.camera.lookAt(
      pos.x + Math.sin(yaw) * Math.cos(pitch) * 20,
      pos.y + Math.sin(pitch) * 20,
      pos.z - Math.cos(yaw) * Math.cos(pitch) * 20,
    );
    if (Math.abs(roll) > 0.01) this.camera.rotateLocal(0, 0, roll);
    // The body shows again once the eye has left it.
    hideOwn(frame.lift < 0.35);
    return true;
  }
  ray(a: V3, b: V3) {
    const hit = this.app.systems.rigidbody!.raycastFirst(new pc.Vec3(a.x, a.y, a.z), new pc.Vec3(b.x, b.y, b.z));
    return Math.min(hit?.hitFraction ?? 1, this.terrainPhysics.ray(a, b));
  }
  move(p: Vec, d: Vec) {
    return moveOnMap(p, d, this.map);
  }
  private joint(name: string, parent: pc.Entity, x = 0, y = 0, z = 0) {
    const joint = new pc.Entity(name);
    parent.addChild(joint);
    joint.setLocalPosition(x, y, z);
    return joint;
  }
  private forestPart(
    name: string,
    shape: ForestShape,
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
    const entity = this.cube(name, x, y, z, w, h, d, tint, false, parent);
    const key = `forest-${shape}-${variant % 4}`;
    // Standing plants sway in the map's wind (src/wind.ts); ground litter does not.
    const sway = forestSway[shape];
    if (!this.kitMeshes.has(key)) {
      const data = forestGeometry(shape, variant),
        mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setUvs(0, data.uvs);
      mesh.setIndices(data.indices);
      mesh.setVertexStream(pc.SEMANTIC_TANGENT, pc.calculateTangents(data.positions, data.normals, data.uvs, data.indices), 4);
      if (sway) mesh.setVertexStream(windSemantic, rootedSway(data.positions, sway === "tree" ? 0 : 1), 4);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      mesh.incRefCount();
      this.kitMeshes.set(key, mesh);
    }
    const bark = ["trunk", "snag", "limbs", "deadLimbs", "branch", "root"].includes(shape);
    const base = bark ? this.surfaceMaterial("bark", tint) : this.material(tint);
    entity.render!.meshInstances = [
      new pc.MeshInstance(this.kitMeshes.get(key)!, sway ? this.windMaterial(base, sway, (bark ? "bark:" : "") + tint) : base, entity),
    ];
    return entity;
  }
  // The map's wind, for the shader's uniforms and the smoke and mist on the CPU.
  private windFor?: { id: string; fort: boolean; wind: Wind };
  get wind(): Wind {
    // Partial renderers in tests may have no map: still air.
    if (!this.map) return { dir: { x: 1, z: 0 }, strength: 0, gust: 0 };
    if (this.windFor?.id !== this.map.id || this.windFor.fort !== !!this.map.fort)
      this.windFor = { id: this.map.id, fort: !!this.map.fort, wind: mapWind(this.map) };
    return this.windFor.wind;
  }
  // Once a frame: every swaying material reads these from the device scope.
  private setWindUniforms(seconds: number) {
    const wind = this.wind,
      scope = this.app.graphicsDevice.scope;
    this.windState[0] = wind.dir.x;
    this.windState[1] = wind.dir.z;
    // Wrapped so the shader's sines keep their precision in a long match.
    this.windState[2] = seconds % 3600;
    this.windState[3] = wind.strength;
    this.windGust[0] = wind.gust;
    scope.resolve("wind_state").setValue(this.windState);
    scope.resolve("wind_gust").setValue(this.windGust);
    // Line strands' apparent thickness, from last frame's camera.
    const camera = this.camera?.camera,
      eye = this.camera?.getPosition();
    if (camera && eye) {
      const v = this.wireView,
        height = this.app.graphicsDevice.height;
      v[0] = eye.x;
      v[1] = eye.y;
      v[2] = eye.z;
      v[3] = wireRules.thickness * pixelsPerMetre(camera.fov, height);
      scope.resolve("wire_view").setValue(v);
    }
  }
  private windState = new Float32Array(4);
  private wireView = new Float32Array([0, 0, 0, 1e4]);
  private windGust = new Float32Array(4);
  // A copy of a material whose vertices bend with the wind. The mesh must carry
  // the sway stream (src/wind.ts); the cost is a few vertex instructions.
  private windMaterial(base: pc.StandardMaterial, kind: SwayKind, key: string) {
    const cacheKey = `wind:${kind}:${key}`;
    if (!this.materials.has(cacheKey)) {
      const m = base.clone(),
        amp = swayKinds[kind];
      m.setAttribute("wind_sway", windSemantic);
      m.getShaderChunks().set("transformVS", windTransformVS);
      m.setParameter("wind_amp", [amp.bend, amp.flutter, amp.cloth]);
      m.update();
      this.materials.set(cacheKey, m);
    }
    return this.materials.get(cacheKey)! as pc.StandardMaterial;
  }
  // Unit sphere, cone or box like the engine's primitives, with the sway stream.
  private windPrimitive(type: "sphere" | "cone" | "box", base: number, flutter: number) {
    const key = `wind-${type}-${base}-${flutter}`;
    if (!this.kitMeshes.has(key)) {
      const geometry = type === "sphere" ? new pc.SphereGeometry() : type === "cone" ? new pc.ConeGeometry() : new pc.BoxGeometry();
      // Built stream by stream: Mesh.fromGeometry uploads a finished vertex
      // buffer, and a stream added to it afterwards is silently dropped.
      const mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(geometry.positions!);
      mesh.setNormals(geometry.normals!);
      mesh.setUvs(0, geometry.uvs!);
      mesh.setIndices(geometry.indices!);
      mesh.setVertexStream(windSemantic, centredSway(geometry.positions!, base, flutter), 4);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      mesh.incRefCount();
      this.kitMeshes.set(key, mesh);
    }
    return this.kitMeshes.get(key)!;
  }
  // Swap a plant primitive's mesh for its swaying twin, keeping its batch.
  private swayPrimitive(e: pc.Entity, type: "sphere" | "cone" | "box", kind: SwayKind, base: number, flutter: number, tint: string) {
    if (!e.render || !this.app.graphicsDevice) return e;
    e.render.meshInstances = [
      new pc.MeshInstance(this.windPrimitive(type, base, flutter), this.windMaterial(this.material(tint), kind, tint), e),
    ];
    return e;
  }
  // The cloth on a flag pole: swaying outdoors, still in the fort.
  flagMaterial(tint: string) {
    const wind = this.wind;
    return wind.strength > 0 ? this.windMaterial(this.material(tint), "flag", tint) : this.material(tint);
  }
  flagMesh(length: number, height: number, droop = flagDroop(this.wind)) {
    const cloth = flagCloth(length, height, droop),
      mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(cloth.positions);
    mesh.setNormals(cloth.normals);
    mesh.setVertexStream(windSemantic, clothSway(cloth.positions, length), 4);
    mesh.setIndices(cloth.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    return mesh;
  }
  // Yaw (degrees) that turns a cloth running out along +x to fly downwind.
  get downwindYaw() {
    const { dir } = this.wind;
    return (Math.atan2(-dir.z, dir.x) * 180) / Math.PI;
  }
  private modelMesh(
    key: string,
    build: () => { positions: number[]; normals: number[]; indices: number[]; uvs: number[]; colors?: number[] },
  ) {
    this.kitMeshes ??= new Map();
    if (!this.kitMeshes.has(key)) {
      const data = build(),
        mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setUvs(0, data.uvs);
      mesh.setIndices(data.indices);
      if (data.colors) mesh.setColors(data.colors);
      mesh.setVertexStream(
        pc.SEMANTIC_TANGENT,
        pc.calculateTangents(data.positions, data.normals, data.uvs, data.indices).map((v) => (Number.isFinite(v) ? v : 0)),
        4,
      );
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      mesh.incRefCount();
      this.kitMeshes.set(key, mesh);
    }
    return this.kitMeshes.get(key)!;
  }
  private modelMaterial(tint: string, merged = false) {
    this.textures ??= new Map();
    if (!this.textures.has("model-atlas-diffuse")) {
      const maps = modelSurfaceAtlas();
      for (const channel of ["diffuse", "normal", "gloss"] as const) {
        const texture = new pc.Texture(this.app.graphicsDevice, {
          name: `soldier ${channel}`,
          width: modelAtlasSize.width,
          height: modelAtlasSize.height,
          format: pc.PIXELFORMAT_RGBA8,
          mipmaps: true,
          minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
          magFilter: pc.FILTER_LINEAR,
          addressU: pc.ADDRESS_CLAMP_TO_EDGE,
          addressV: pc.ADDRESS_CLAMP_TO_EDGE,
        });
        (texture.lock() as Uint8Array).set(maps[channel]);
        texture.unlock();
        this.textures.set(`model-atlas-${channel}`, texture);
      }
    }
    const key = merged ? "soldier-kit-textured" : `model-material-${tint}`;
    if (!this.materials.has(key)) {
      const material = new pc.StandardMaterial();
      material.diffuse = color(tint);
      material.diffuseVertexColor = merged;
      material.diffuseMap = this.textures.get("model-atlas-diffuse")!;
      material.normalMap = this.textures.get("model-atlas-normal")!;
      material.bumpiness = 0.45;
      material.glossMap = this.textures.get("model-atlas-gloss")!;
      material.glossMapChannel = "r";
      material.gloss = 0.7;
      material.specular = color("#45473e");
      material.update();
      this.materials.set(key, material);
    }
    return this.materials.get(key)!;
  }
  private gripHand(name: string, parent: pc.Entity, side: "left" | "right") {
    const e = this.cube(name, 0, 0, 0, 1, 1, 1, "#bba185", false, parent);
    if (!this.app.graphicsDevice || !e.render) return e;
    for (const detail of ["world", "far"] as const) this.modelMesh(`hand-${side}-${detail}`, () => gripHandGeometry(side, detail));
    e.render.meshInstances = [new pc.MeshInstance(this.kitMeshes.get(`hand-${side}-world`)!, this.modelMaterial("#bba185"), e)];
    e.tags.add(`model-near:hand-${side}-world`, `model-far:hand-${side}-far`, `hand-side:${side}`);
    return e;
  }
  // Up from the chest over the face as it goes on; gone while it is off.
  private poseGasMask(rig: SoldierRig, on: number) {
    if (!rig.gasMask || rig.maskShown === on) return;
    rig.maskShown = on;
    const scale = on > 0 ? 0.75 + 0.25 * on : 0;
    rig.gasMask.setLocalScale(scale, scale, scale);
    rig.gasMask.setLocalPosition(0, -0.4 * (1 - on), -0.1 * (1 - on));
  }
  private createGasView() {
    const root = this.joint("gas", this.mapRoot);
    return new GasView({
      map: this.map,
      billboards: (name, capacity, hex, opacity) => this.billboards(name, root, capacity, hex, opacity),
      begin: (batch) => this.beginBillboards(batch),
      end: (batch) => this.endBillboards(batch as { buffer: BillboardBuffer; mesh: pc.Mesh }),
      enable: (on) => {
        if (root.enabled !== on) root.enabled = on;
      },
    });
  }
  private applyModelDetail(p: Soldier, rig: SoldierRig) {
    const distance = this.people[p.id].getPosition().distance(this.camera.getPosition());
    const far = p.id !== this.localPlayerId && distance > (rig.farDetail ? 32 : 42);
    if (rig.farDetail === far) return;
    rig.farDetail = far;
    // This single torso/head/equipment mesh is deliberately outside actor
    // batches: swapping a batched source would leave the copied batch stale,
    // or force a whole-roster rebuild on every distance transition.
    const prefix = far ? "model-far:" : "model-near:";
    const tag = rig.upper.tags.list().find((t) => t.startsWith(prefix));
    if (rig.upper.render?.batchGroupId === -1 && tag)
      rig.upper.render.meshInstances[0].mesh = this.kitMeshes.get(tag.slice(prefix.length))!;
  }
  private organic(
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: string,
    parent: pc.Entity,
    shape: CharacterShape = "soft",
    surface?: ModelSurface,
    coarse = false,
  ) {
    const entity = this.cube(name, x, y, z, w, h, d, tint, false, parent);
    if (this.app.graphicsDevice && entity.render) {
      this.kitMeshes ??= new Map();
      // Small kit (pouches, buttons, brows) reads as round with half the sides.
      const key = `organic-${shape}${surface ? `-${surface}` : ""}${coarse ? "-coarse" : ""}`;
      for (const detail of ["near", "far"] as const) {
        const meshKey = `${key}-${detail}`;
        this.modelMesh(meshKey, () => {
          const data = characterGeometry(shape, surface ? (detail === "near" ? (coarse ? 8 : 16) : 6) : 10);
          if (surface) data.uvs = data.uvs.flatMap((_, i, a) => (i % 2 ? [] : modelUV(a[i], a[i + 1], surface)));
          // Baked shade (eye sockets, helmet insides) for the merged torso
          // mesh only: batched limbs keep one vertex format.
          const colors = shadedFigureShapes.has(shape) && data.shade ? data.shade.flatMap((v) => [v, v, v, 1]) : undefined;
          return { ...data, colors };
        });
      }
      entity.render.meshInstances = [
        new pc.MeshInstance(this.kitMeshes.get(`${key}-near`)!, surface ? this.modelMaterial(tint) : this.material(tint), entity),
      ];
      entity.tags.add(`model-near:${key}-near`, `model-far:${key}-far`);
    }
    return entity;
  }
  // Weapon materials (src/weapon-surfaces.ts): oiled walnut, blued steel,
  // bare worn steel, and "dark" (the blued maps, blacker and duller). One
  // material per tint, shared by every weapon in the view and the world.
  private weaponMaterial(tint: string, base: string) {
    const materialKey = `rifle-material-${tint}`;
    const material = new pc.StandardMaterial();
    material.diffuse = color(base);
    const look = weaponLooks[tint] ?? weaponLooks.steel;
    material.gloss = look.gloss;
    material.specular = color(look.specular);
    if (this.app.graphicsDevice) {
      const kind: WeaponSurface = tint === "walnut" ? "walnut" : tint === "edge" || tint === "brass" ? "edge" : "steel";
      let maps = this.weaponMaps.get(kind);
      if (!maps) {
        const data = weaponSurfaceMaps(kind);
        maps = {} as Record<"diffuse" | "normal" | "gloss", pc.Texture>;
        for (const channel of ["diffuse", "normal", "gloss"] as const) {
          const texture = new pc.Texture(this.app.graphicsDevice, {
            name: `weapon ${kind} ${channel}`,
            width: weaponSurfaceSize,
            height: weaponSurfaceSize,
            format: channel === "diffuse" ? pc.PIXELFORMAT_SRGBA8 : pc.PIXELFORMAT_RGBA8,
            mipmaps: true,
            minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
            magFilter: pc.FILTER_LINEAR,
            addressU: pc.ADDRESS_REPEAT,
            addressV: pc.ADDRESS_REPEAT,
            anisotropy: 4,
          });
          (texture.lock() as Uint8Array).set(data[channel]);
          texture.unlock();
          this.textures.set(`weapon-${kind}-${channel}`, texture);
          maps[channel] = texture;
        }
        this.weaponMaps.set(kind, maps);
      }
      material.diffuseMap = maps.diffuse;
      material.normalMap = maps.normal;
      material.glossMap = maps.gloss;
      material.glossMapChannel = "r";
      material.bumpiness = look.bump;
      const [r, g, b] = look.tint ?? [1, 1, 1];
      material.diffuse = new pc.Color(look.shade * r, look.shade * g, look.shade * b);
    }
    material.update();
    this.materials.set(materialKey, material);
    this.weaponTints.set(material, color(base));
    return material;
  }
  // The flat colour each weapon material stands for where a mesh is baked
  // into vertex colours (casualties, distant stand-ins).
  private weaponTintMap?: Map<pc.Material, pc.Color>;
  private get weaponTints() {
    return (this.weaponTintMap ??= new Map());
  }
  private weaponMapCache?: Map<WeaponSurface, Record<"diffuse" | "normal" | "gloss", pc.Texture>>;
  private get weaponMaps() {
    return (this.weaponMapCache ??= new Map());
  }
  private riflePart(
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
    const base =
      tint === "walnut" ? "#5e3b22" : tint === "edge" ? "#6f716e" : tint === "dark" ? "#131517" : tint === "brass" ? "#a07a3c" : "#2c2f33";
    const entity = this.cube(name, x, y, z, w, h, d, base, false, parent);
    if (!this.app.graphicsDevice || !entity.render) return entity;
    this.modelMesh(`rifle-${shape}-world`, () => rifleGeometry(shape, "world"));
    entity.tags.add(`rifle-shape:${shape}`, `rifle-tint:${tint}`);
    const materialKey = `rifle-material-${tint}`;
    let material = this.materials.get(materialKey);
    if (!material) material = this.weaponMaterial(tint, base);
    entity.render.meshInstances = [new pc.MeshInstance(this.kitMeshes.get(`rifle-${shape}-world`)!, material, entity)];
    return entity;
  }
  // In co-op the player's own soldier is drawn ahead of the server while it
  // walks (prediction) but from the server's copy while it climbs, hops or
  // falls. Where it switches, the gap (the round trip's worth of walking) is
  // eased out over a few frames instead of snapping the eye.
  private localHandover = { source: "", last: { x: 0, y: 0, z: 0 }, offset: { x: 0, y: 0, z: 0 } };
  private easeLocalHandover(source: string, at: V3, reset: boolean, dt: number): V3 {
    const h = this.localHandover,
      o = h.offset;
    if (reset || !h.source) o.x = o.y = o.z = 0;
    else if (source !== h.source) {
      const gx = h.last.x - at.x,
        gy = h.last.y - at.y,
        gz = h.last.z - at.z;
      if (Math.hypot(gx, gy, gz) < 1.5) {
        o.x = gx;
        o.y = gy;
        o.z = gz;
      } else o.x = o.y = o.z = 0;
    } else {
      const keep = Math.exp(-14 * Math.max(0, dt));
      o.x *= keep;
      o.y *= keep;
      o.z *= keep;
    }
    h.source = source;
    const out = { x: at.x + o.x, y: at.y + o.y, z: at.z + o.z };
    h.last = out;
    return out;
  }
  private createSoldier(p: Soldier) {
    const root = this.joint(`soldier-${p.id}`, this.app.root);
    root.setPosition(p.x, p.y, p.z);
    root.setEulerAngles(0, (-p.yaw * 180) / Math.PI, 0);
    const body = this.joint("body", root, 0, 0.94);
    const hips = this.joint("hips", body);
    const upper = this.joint("upper body", body, 0, 0.08);
    const faction = factions[p.faction ?? (p.team === "blue" ? "trainingBlue" : "trainingRed")];
    const refined = isKitFaction(p.faction),
      look = soldierLookFor(p.id);
    const shirt = faction.shirt,
      trousers = faction.trousers;
    const equipment = "#68634d",
      skin = refined ? looksFor(p.faction)[look].skin : "#bba185",
      leather = "#403b30";
    const part = (
      name: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: string,
      parent: pc.Entity,
      shape: CharacterShape = "soft",
      coarse = false,
    ) => {
      const shaped: Record<string, CharacterShape> = {
        torso: "coat",
        "upper arm": "sleeve",
        forearm: "sleeve",
        thigh: "trouser",
        shin: "trouser",
        boot: "ankleBoot",
        puttee: "puttee",
        head: "sculptHead",
        backpack: "pouch",
        "ammunition pouch": "pouch",
        helmet: p.faction === "french" ? "adrian" : p.faction === "british" ? "brodie" : "stahlhelm",
      };
      // The head and all it wears (helmet, hat, face, gas mask) are drawn at
      // life size: the whole group shrinks about the middle of the head.
      if (headParents.has(parent) && y > 0.55) {
        x *= headScale;
        y = headPivot + (y - headPivot) * headScale;
        z *= headScale;
        w *= headScale;
        h *= headScale;
        d *= headScale;
      }
      return this.organic(
        name,
        x,
        y,
        z,
        w,
        h,
        d,
        c,
        parent,
        refined ? (shaped[name] ?? shape) : shape,
        refined ? modelSurfaceFor(name) : undefined,
        coarse,
      );
    };
    const headParents = new Set<pc.Entity>([upper]);
    // Life-size limbs for the national armies (src/soldier-kit.ts bodyFit);
    // the training figures keep their chunkier pattern.
    const fit = bodyFit(refined);
    part("pelvis", 0, -0.015, 0, ...fit.pelvis, trousers, hips);
    part("torso", 0, 0.25, 0, ...fit.torso, shirt, upper, "tunic");
    if (!refined) part("vest", 0, 0.27, -0.166, 0.39, 0.34, 0.035, equipment, upper, "tunic");
    // The national armies carry their own back kit (soldier-kit.ts backKit).
    if (!refined) part("backpack", 0, 0.27, 0.22, 0.32, 0.36, 0.17, equipment, upper, "tunic");
    // The throat sits in the shadow of the chin.
    part("neck", 0, refined ? 0.535 : 0.53, refined ? 0.005 : 0, ...fit.neck, refined ? shadeHex(skin, 0.86) : skin, upper, "limb");
    part("head", 0, 0.66, -0.005, 0.255, 0.32, 0.27, skin, upper, "head");
    if (!refined) part("nose", 0, 0.665, -0.145, 0.043, 0.067, 0.075, skin, upper);
    if (!refined) part("chin", 0, 0.55, -0.075, 0.14, 0.075, 0.12, skin, upper);
    for (const side of [-1, 1]) {
      // Life-size armies: a flatter ear set close to the head; the eyes are
      // face kit (soldier-kit.ts faceParts).
      if (refined) {
        part("ear", side * 0.126, 0.668, 0.012, 0.026, 0.075, 0.052, skin, upper).setLocalEulerAngles(0, side * -14, 0);
        continue;
      }
      part("ear", side * 0.131, 0.665, 0, 0.045, 0.085, 0.06, skin, upper);
      part("eye", side * 0.052, 0.695, -0.132, 0.025, 0.012, 0.012, "#444236", upper);
    }
    const helmetTint = faction.helmet;
    const brodie = p.faction === "british" && refined;
    // Hats and the kabalak are kit parts (src/soldier-kit.ts), not a shaped helmet.
    const hat = wearsHat(p.faction, this.map.era);
    if (hat) {
      /* drawn with the faction kit below */
    } else if (brodie) part("helmet", 0, 0.79, -0.008, 0.47, 0.19, 0.5, helmetTint, upper, "helmet");
    else
      part(
        "helmet",
        0,
        refined ? 0.845 : 0.83,
        0,
        refined ? 0.41 : 0.375,
        refined ? 0.28 : 0.2,
        refined ? 0.47 : 0.395,
        helmetTint,
        upper,
        "helmet",
      );
    if (!refined)
      part(
        "helmet brim",
        0,
        0.752,
        -0.012,
        p.faction === "german" ? 0.39 : p.faction === "french" ? 0.41 : 0.465,
        p.faction === "german" ? 0.12 : 0.035,
        0.475,
        helmetTint,
        upper,
        "disc",
      );
    if (!refined) part("helmet band", 0, 0.77, 0, 0.378, 0.028, 0.398, leather, upper, "disc");
    if (p.faction === "french") part("Adrian helmet crest", 0, 0.91, 0, 0.04, 0.08, 0.33, helmetTint, upper);
    if (refined) {
      for (const side of [-1, 1]) {
        // (No chin straps: most men wore them up over the brim, and hanging
        // down the cheeks they read as rods at any distance.)
        // The tunic's turned-down collar points, either side of the throat.
        part("turned coat collar", side * 0.05, 0.478, -0.122, 0.07, 0.075, 0.026, shirt, upper, "pouch").setLocalEulerAngles(
          -18,
          side * -20,
          side * 30,
        );
      }
      // The collar stands round the neck, the national dye for its facing.
      part("collar", 0, 0.49, 0.005, 0.165, 0.075, 0.155, collarTint(p.faction as KitFaction, shirt), upper, "limb");
      // A single short hem overlaps the waist. Separate thigh-shaped panels
      // stayed vertical during the gait and looked like extra dangling legs.
      part(
        "coat hem",
        0,
        0.015,
        0,
        0.51,
        p.faction === "french" ? 0.18 : p.faction === "british" ? 0.12 : 0.14,
        0.34,
        shirt,
        hips,
        "coatHem",
      );
      for (let i = 0; i < 5; i++)
        part("coat button", p.faction === "french" ? 0.045 : 0, 0.09 + i * 0.073, -0.185, 0.017, 0.017, 0.009, "#515345", upper, "disc");
      part("belt buckle", 0, 0.025, -0.201, 0.085, 0.057, 0.022, "#767867", upper, "pouch");
      const back = p.weapon === "flamethrower" ? [] : backKit(p.faction as KitFaction, shirt);
      for (const kit of [
        ...factionKit(p.faction as KitFaction, shirt, helmetTint, look, this.map.era),
        ...uniformParts(p.faction as KitFaction, shirt, look),
        ...back,
        ...faceParts(look, p.faction),
      ]) {
        const e = part(
          kit.name,
          ...kit.at,
          ...kit.size,
          kit.tint,
          kit.parent === "hips" ? hips : upper,
          kit.shape,
          Math.max(...kit.size) < 0.13,
        );
        if (kit.rotation) e.setLocalEulerAngles(...kit.rotation);
        if (kit.small) e.tags.add("far-omit");
      }
    }
    part("team recognition band", 0.278, 0.25, 0, 0.018, 0.09, 0.29, this.shownTeam(p) === "blue" ? "#5c9bb5" : "#b47c6c", upper);
    part("web belt", 0, 0.025, 0, 0.56, 0.075, 0.38, equipment, upper, "disc");
    for (const side of [-1, 1]) {
      part("webbing strap", side * 0.16, 0.28, -0.169, 0.038, 0.41, 0.027, "#8b8061", upper, "limb");
      if (!refined) part("ammunition pouch", side * 0.2, 0.07, -0.205, 0.12, 0.16, 0.1, "#817152", upper, "tunic");
    }
    if (!refined) {
      part("pack flap", 0, 0.405, 0.29, 0.29, 0.1, 0.04, "#8a8166", upper);
      const blanket = part("rolled blanket", 0, 0.52, 0.23, 0.13, 0.42, 0.13, "#79745d", upper, "limb");
      blanket.setLocalEulerAngles(0, 0, 90);
    }
    // ANZAC shirt sleeves are rolled above the elbow, and some men wear shorts.
    const anzac = p.faction === "anzac" && refined,
      shorts = anzac && anzacDress(look).shorts;
    const mud = mudLook(this.map),
      mudPatches: NonNullable<SoldierRig["mudPatches"]> = [];
    const legs = [-1, 1].map((side) => {
      const hip = this.joint("hip", hips, side * 0.145);
      part("thigh", 0, shorts ? -0.15 : -0.21, 0, fit.thigh[0], shorts ? 0.32 : 0.46, fit.thigh[1], trousers, hip, "limb");
      if (shorts) part("bare knee", 0, -0.35, 0, fit.knee[0] * 0.92, 0.16, fit.knee[2] * 0.95, skin, hip, "limb");
      const knee = this.joint("knee", hip, 0, -0.42);
      part("knee joint", 0, 0, 0, ...fit.knee, shorts ? skin : trousers, knee, "soft", refined);
      part("shin", 0, -0.185, 0, fit.shin[0], 0.4, fit.shin[1], shorts ? skin : trousers, knee, "limb");
      // Puttees (refined armies) are wound from the trouser cloth's own dye.
      part(
        "puttee",
        0,
        refined ? -0.245 : -0.23,
        0,
        ...fit.puttee,
        refined ? putteeTint(p.faction as KitFaction, trousers) : "#77715a",
        knee,
        "limb",
      );
      const ankle = this.joint("ankle", knee, 0, -0.4);
      part("boot", 0, refined ? -0.02 : -0.04, refined ? -0.05 : -0.065, ...fit.boot, leather, ankle);
      if (mud) {
        // Shin: boot top to knee. Thigh: its lower half (kneeling, wading).
        for (const [parent, bottom, height, w, d, thigh] of [
          [knee, -0.4, 0.4, 0.21, 0.235, false],
          [hip, -0.42, 0.24, 0.245, 0.27, true],
        ] as const) {
          const patch = this.organic("mud", 0, bottom + height / 2, 0, w, height, d, mud.color, parent, "limb");
          patch.tags.add("far-omit", "wound-patch");
          const scale = patch.getLocalScale().clone();
          patch.setLocalScale(0, 0, 0);
          mudPatches.push({ part: patch, scale, bottom, height, thigh });
        }
      }
      return { hip, knee, ankle };
    });
    const arms = [-1, 1].map((side) => {
      const support = side < 0;
      const shoulder = this.joint("shoulder", upper, support ? -0.27 : 0.29, 0.41, support ? -0.12 : 0);
      part("shoulder cap", 0, refined ? 0.01 : 0, 0, ...fit.shoulder, shirt, shoulder);
      part("upper arm", 0, -armLengths.upper / 2, 0, fit.upperArm[0], armLengths.upper + 0.045, fit.upperArm[1], shirt, shoulder, "limb");
      part("team armband", 0, -0.12, 0, ...fit.armband, this.shownTeam(p) === "blue" ? "#428fae" : "#b45e4c", shoulder, "disc");
      const elbow = this.joint("elbow", shoulder, 0, -armLengths.upper);
      if (anzac)
        part(
          "rolled sleeve",
          0,
          -armLengths.upper + 0.035,
          0,
          fit.upperArm[0] * 1.1,
          0.075,
          fit.upperArm[1] * 1.1,
          shirt,
          shoulder,
          "pouch",
        );
      part("elbow joint", 0, 0, 0, ...fit.elbow, anzac ? skin : shirt, elbow, "soft", refined);
      part(
        "forearm",
        0,
        -armLengths.forearm / 2,
        0,
        fit.forearm[0] * (anzac ? 0.88 : 1),
        armLengths.forearm + 0.04,
        fit.forearm[1] * (anzac ? 0.88 : 1),
        anzac ? skin : shirt,
        elbow,
        "limb",
      );
      if (p.unarmed) part("relaxed hand", 0, -armLengths.forearm - 0.035, 0, 0.095, 0.14, 0.065, skin, elbow, "limb");
      else if (!support && !refined) part("hand", 0, -armLengths.forearm, 0, 0.115, 0.15, 0.145, skin, elbow);
      if (!p.unarmed && !support && refined) this.gripHand("hand", elbow, "right").setLocalPosition(0, -armLengths.forearm, 0);
      if (refined && !anzac)
        part("sleeve cuff", 0, -armLengths.forearm + 0.03, 0, fit.forearm[0] * 1.08, 0.065, fit.forearm[1] * 1.08, shirt, elbow, "pouch");
      return { shoulder, elbow };
    });
    const heldGrenade = this.joint("held grenade", arms[1].elbow, 0, -armLengths.forearm - 0.055, -0.025);
    part("held grenade body", 0, 0, 0, 0.07, 0.11, 0.07, "#3e4236", heldGrenade, "limb");
    heldGrenade.setLocalScale(0, 0, 0);
    // The weapon is its own piece (buildWeapon) in the soldier-weapons batch:
    // a weapon change swaps only it (swapWeapon), not the whole soldier.
    const previousGroup = this.batchGroup;
    if (this.weaponBatches?.length && previousGroup !== -1) this.batchGroup = this.weaponBatchFor(p.id);
    const { rifle, design, supportHand, bolt, magazine, reloadMagazine } = this.buildWeapon(p, upper, arms, part, refined, skin);
    this.batchGroup = previousGroup;
    if (p.unarmed) for (const component of heldGrenade.findComponents("render")) component.entity.removeComponent("render");
    if (this.app.graphicsDevice) this.mergeSoldierKit(upper, p, refined ? look : undefined);
    // The gas mask, each army's own (src/gas-mask-look.ts): a joint of its
    // own, scaled away while it is not worn, so masking never rebuilds the
    // soldier's batched kit.
    const gasMask = this.joint("gas mask", upper),
      maskKind = maskKindFor(p.faction, p.team);
    headParents.add(gasMask);
    if (maskKind === "sbr") {
      // Small box respirator: khaki rubberised facepiece, glass eyepieces, the
      // corrugated hose down to the box's haversack worn high on the chest.
      part("mask facepiece", 0, 0.635, -0.07, 0.25, 0.275, 0.2, "#6a6648", gasMask, "head");
      for (const side of [-1, 1])
        part("mask eyepiece", side * 0.057, 0.69, -0.168, 0.074, 0.026, 0.074, "#a9b7ae", gasMask, "disc").setLocalEulerAngles(90, 0, 0);
      part("mask hose", -0.035, 0.45, -0.215, 0.042, 0.25, 0.042, "#34352b", gasMask, "limb").setLocalEulerAngles(-8, 0, -16);
      part("respirator haversack", 0, 0.3, -0.215, 0.27, 0.16, 0.09, "#7d7656", gasMask, "pouch");
    } else if (maskKind === "gummimaske") {
      // Gummimaske / Ledermaske: dark oiled leather, small round eyepieces,
      // the filter drum screwed straight onto the snout.
      part("mask facepiece", 0, 0.635, -0.075, 0.245, 0.27, 0.2, "#3d3226", gasMask, "head");
      for (const side of [-1, 1])
        part("mask eyepiece", side * 0.054, 0.69, -0.168, 0.064, 0.03, 0.064, "#b4b298", gasMask, "disc").setLocalEulerAngles(90, 0, 0);
      part("mask filter drum", 0, 0.56, -0.225, 0.1, 0.085, 0.1, "#5f6350", gasMask, "limb").setLocalEulerAngles(68, 0, 0);
    } else {
      // French M2: a soaked gauze pad under a waterproof cover, no canister,
      // yellowish celluloid eyepieces sewn into the cloth.
      part("mask facepiece", 0, 0.63, -0.075, 0.26, 0.285, 0.2, "#6f7464", gasMask, "head");
      part("mask pad", 0, 0.575, -0.165, 0.18, 0.12, 0.08, "#646a5a", gasMask, "soft");
      for (const side of [-1, 1])
        part("mask eyepiece", side * 0.058, 0.69, -0.168, 0.078, 0.024, 0.072, "#cdbd84", gasMask, "disc").setLocalEulerAngles(90, 0, 0);
    }
    gasMask.setLocalScale(0, 0, 0);
    // Wounds darken the cloth: a patch per mark, moved onto the wound and shown
    // only once there is one. Each stays its own bone in the actor batch.
    // The tunic's own colour, soaked dark: no red.
    const darkCloth =
      "#" +
      [1, 3, 5]
        .map((i) =>
          Math.round(parseInt(shirt.slice(i, i + 2), 16) * 0.5)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
    const woundPatches = Array.from({ length: 3 }, () => {
      const part = this.organic("wound patch", 0, 0.3, -0.2, 0.13, 0.14, 0.035, darkCloth, upper, "soft");
      part.tags.add("far-omit", "wound-patch");
      const scale = part.getLocalScale().clone();
      part.setLocalScale(0, 0, 0);
      return { part, scale };
    });
    this.people.push(root);
    this.soldiers.push({
      woundPatches,
      mudPatches,
      gasMask,
      maskShown: 0,
      body,
      design,
      hips,
      upper,
      legs,
      arms,
      rifle,
      supportHand,
      bolt,
      magazine,
      reloadMagazine,
      magazineScale: magazine.getLocalScale().clone(),
      reloadMagazineScale: reloadMagazine.getLocalScale().clone(),
      style: soldierStyle(p.id),
      look: refined ? look : undefined,
      heldGrenade,
      forward: 0,
      sideways: 0,
      deathAt: null,
      remnantCreated: false,
      x: p.x,
      z: p.z,
      phase: p.id * 1.7,
      motion: 0,
      sprint: 0,
      crouch: 0,
      alive: p.hp > 0,
    });
    // The human's own soldier keeps its separate parts: they are the pattern
    // the first-person rifle is cloned from.
    if (p.id !== this.localPlayerId) {
      const legJoints = legs.flatMap((leg) => [leg.hip, leg.knee, leg.ankle]),
        armJoints = arms.flatMap((arm) => [arm.shoulder, arm.elbow]);
      this.mergeRigidParts(
        root,
        new Set<pc.GraphNode>([
          body,
          hips,
          upper,
          rifle,
          supportHand,
          bolt,
          magazine,
          reloadMagazine,
          heldGrenade,
          ...legJoints,
          ...armJoints,
          ...woundPatches.map((w) => w.part),
          ...mudPatches.map((m) => m.part),
        ]),
      );
    }
  }
  // A new weapon in the same soldier's hands: the old weapon's parts go, the
  // new ones are built in place, and only that weapon group is regenerated.
  private swapWeapon(p: Soldier) {
    const rig = this.soldiers[p.id];
    if (!rig) return;
    const refined = isKitFaction(p.faction),
      look = soldierLookFor(p.id);
    const skin = refined ? looksFor(p.faction as KitFaction)[look].skin : "#bba185";
    const part = (
      name: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: string,
      parent: pc.Entity,
      shape: CharacterShape = "soft",
      coarse = false,
    ) => this.organic(name, x, y, z, w, h, d, c, parent, shape, refined ? modelSurfaceFor(name) : undefined, coarse);
    // The new weapon starts from the shoulder, as one built with it would.
    rig.carry = undefined;
    const shown = rifleShown(rig),
      rifleScale = rig.rifle.getLocalScale().clone();
    const position = rig.rifle.getLocalPosition().clone(),
      rotation = rig.rifle.getLocalRotation().clone();
    const reloadScale = rig.reloadMagazine.getLocalScale().clone(),
      magazineScale = rig.magazine.getLocalScale().clone();
    const magazineHidden = magazineScale.x === 0;
    rig.rifle.destroy();
    rig.reloadMagazine.destroy();
    const previousGroup = this.batchGroup;
    this.batchGroup = this.weaponBatchFor(p.id);
    let built: ReturnType<Renderer["buildWeapon"]>;
    try {
      built = this.buildWeapon(p, rig.upper, rig.arms, part, refined, skin);
    } finally {
      this.batchGroup = previousGroup;
    }
    Object.assign(rig, {
      rifle: built.rifle,
      design: built.design,
      supportHand: built.supportHand,
      bolt: built.bolt,
      magazine: built.magazine,
      reloadMagazine: built.reloadMagazine,
      magazineScale: built.magazine.getLocalScale().clone(),
      reloadMagazineScale: built.reloadMagazine.getLocalScale().clone(),
    });
    // Carry over the pose the animation last gave the old weapon.
    built.rifle.setLocalPosition(position);
    built.rifle.setLocalRotation(rotation);
    if (!shown) built.rifle.setLocalScale(rifleScale);
    if (magazineHidden) built.magazine.setLocalScale(0, 0, 0);
    if (reloadScale.x === 0) built.reloadMagazine.setLocalScale(0, 0, 0);
    if (this.app.graphicsDevice)
      this.mergeRigidParts(
        built.rifle,
        new Set<pc.GraphNode>([built.rifle, built.supportHand, built.bolt, built.magazine, built.reloadMagazine]),
      );
    this.app.batcher!.generate([this.weaponBatchFor(p.id)]);
    this.boundSoldiers();
  }
  // The carried weapon: its parts, bolt, magazines and the support hand that
  // grips it. Nothing else of the soldier depends on which weapon he holds.
  private buildWeapon(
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
    const rifle = this.joint("weapon", upper, weaponMount.x, weaponMount.y, weaponMount.z);
    const design = weaponDesign(p);
    const service = p.weapon === "serviceRifle",
      gunner = p.weapon === "machineGun";
    if (design) {
      for (const spec of design.parts) {
        const piece = this.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, rifle, spec.shape);
        if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
      }
    } else if (p.weapon === "flamethrower") {
      // The Wex lance: a steel tube with the fuel valve at the back, a wooden
      // grip under it and another forward, the igniter box under the nozzle
      // and the armoured hose running back from the valve to the tanks.
      const lance = (
        name: string,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        tint: string,
        shape: RifleShape,
        rotation?: [number, number, number],
      ) => {
        const e = this.riflePart(name, x, y, z, w, h, d, tint, rifle, shape);
        if (rotation) e.setLocalEulerAngles(...rotation);
        return e;
      };
      lance("flame lance", 0, 0.025, -0.24, 0.034, 0.62, 0.034, "steel", "barrel", [90, 0, 0]);
      lance("flame lance sleeve", 0, 0.025, -0.04, 0.046, 0.2, 0.046, "steel", "shroud", [90, 0, 0]);
      lance("flame nozzle", 0, 0.025, -0.565, 0.052, 0.07, 0.052, "edge", "barrel", [90, 0, 0]);
      lance("flame nozzle collar", 0, 0.025, -0.52, 0.06, 0.02, 0.06, "steel", "shroud", [90, 0, 0]);
      lance("flame igniter box", 0, -0.022, -0.5, 0.036, 0.04, 0.075, "dark", "slot");
      lance("flame igniter wire", 0.014, -0.008, -0.32, 0.006, 0.34, 0.006, "brass", "pin", [90, 0, 0]);
      lance("flame valve body", 0, 0.03, 0.09, 0.055, 0.065, 0.1, "steel", "slot");
      lance("flame valve wheel", 0.04, 0.05, 0.09, 0.06, 0.01, 0.06, "edge", "sling", [0, 90, 0]);
      lance("flame valve stem", 0.025, 0.05, 0.09, 0.012, 0.03, 0.012, "steel", "pin", [0, 0, 90]);
      lance("flame grip", 0, -0.08, 0.05, 0.042, 0.18, 0.062, "walnut", "handguard", [-8, 0, 0]);
      lance("flame trigger lever", 0, -0.03, -0.005, 0.01, 0.07, 0.016, "steel", "slot", [-30, 0, 0]);
      lance("flame fore grip", 0, -0.035, -0.22, 0.04, 0.1, 0.05, "walnut", "handguard");
      lance("flame hose", 0, -0.055, 0.24, 0.034, 0.3, 0.034, "dark", "shroud", [60, 0, 0]);
      for (let i = 0; i < 5; i++)
        lance("flame hose ring", 0, -0.012 - i * 0.022, 0.15 + i * 0.04, 0.04, 0.008, 0.04, "steel", "shroud", [60, 0, 0]);
      for (const side of [-1, 1]) part("fuel cylinder", side * 0.12, 0.25, 0.29, 0.18, 0.52, 0.18, "#535d42", upper, "limb");
      part("fuel hose", 0.21, 0.05, 0.14, 0.035, 0.3, 0.035, "#3b3930", upper, "limb");
    } else if (p.weapon === "pistol") {
      part("pistol grip", 0, -0.08, 0.07, 0.075, 0.19, 0.09, "#544333", rifle);
      part("pistol receiver", 0, 0.025, -0.06, 0.075, 0.07, 0.26, "#434b49", rifle);
      part("pistol barrel", 0, 0.025, -0.25, 0.04, 0.28, 0.04, "#555f5b", rifle, "limb").setLocalEulerAngles(90, 0, 0);
      if (p.faction === "british")
        part("revolver cylinder", 0, 0.02, 0.005, 0.09, 0.09, 0.13, "#515b55", rifle, "limb").setLocalEulerAngles(90, 0, 0);
      part("pistol front sight", 0, 0.1, -0.35, 0.012, 0.035, 0.02, "#9da59a", rifle);
    } else if (service) {
      for (const spec of detailedRifleParts) {
        const piece = this.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, rifle, spec.shape);
        if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
      }
      this.cube("ejection port", 0.01, 0.063, 0.04, 0.04, 0.005, 0.12, "#151b1c", false, rifle);
      const trigger = this.cube("curved trigger", 0, -0.085, 0.165, 0.008, 0.043, 0.012, "#626961", false, rifle);
      trigger.setLocalEulerAngles(-18, 0, 0);
    } else if (gunner) {
      const stock = part("wooden stock", 0, -0.045, 0.04, 0.105, 0.94, 0.14, "#715037", rifle, "stock");
      stock.setLocalEulerAngles(90, 0, 0);
      const receiver = part("receiver", 0, 0.025, 0.04, 0.075, 0.34, 0.075, "#353c3a", rifle, "disc");
      receiver.setLocalEulerAngles(90, 0, 0);
      const barrel = part(
        "barrel",
        0,
        0.025,
        gunner ? -0.55 : -0.53,
        gunner ? 0.09 : 0.04,
        gunner ? 0.44 : 0.34,
        gunner ? 0.09 : 0.04,
        "#303735",
        rifle,
        "disc",
      );
      barrel.setLocalEulerAngles(90, 0, 0);
      for (const z of [-0.35, -0.13]) {
        const band = part("barrel band", 0, -0.018, z, 0.105, 0.035, 0.13, "#414741", rifle, "disc");
        band.setLocalEulerAngles(90, 0, 0);
      }
      const trigger = part("trigger guard", 0, -0.105, 0.18, 0.055, 0.09, 0.14, "#393d34", rifle, "disc");
      trigger.setLocalEulerAngles(90, 0, 0);
      if (gunner)
        for (const side of [-1, 1]) this.cube("folded bipod", side * 0.07, -0.05, -0.4, 0.025, 0.035, 0.4, "#424b48", false, rifle);
    } else {
      this.cube("rifle", 0, 0, 0, 0.14, 0.16, 0.76, "#232d2e", false, rifle);
      this.cube("barrel", 0, 0.025, -0.45, 0.07, 0.08, 0.25, "#232d2e", false, rifle);
    }
    if (design) this.riflePart("front sight base", 0, 0.055, design.front, 0.03, 0.06, 0.045, "steel", rifle, "buttplate");
    // A real open notch and front post share a horizontal sight line.
    this.cube(
      "front sight",
      0,
      sightHeight - 0.02,
      design?.front ?? (service ? -0.65 : gunner ? -0.72 : p.weapon === "pistol" ? -0.35 : -0.54),
      0.008,
      0.04,
      0.018,
      "#202724",
      false,
      rifle,
    );
    // A pistol's notch is cut in a slim frame: narrower ears and bridge.
    const notch = p.weapon === "pistol" ? 0.55 : 1;
    for (const side of [-1, 1]) {
      const ear = this.cube(
        "rear sight ear",
        side * 0.018 * notch,
        sightHeight - 0.0125,
        design?.rear ?? (service ? -0.13 : 0.08),
        0.008,
        0.025,
        0.025,
        "#202724",
        false,
        rifle,
      );
      if (service && ear.render) ear.removeComponent("render");
    }
    const bridge = this.cube(
      "rear sight bridge",
      0,
      sightHeight - 0.0315,
      design?.rear ?? (service ? -0.13 : 0.08),
      0.044 * notch,
      0.014,
      0.025,
      "#202724",
      false,
      rifle,
    );
    if (service && bridge.render) bridge.removeComponent("render");
    if (design && service) {
      this.riflePart("V-notch rear sight", 0, 0.1005, design.rear, 0.075, 0.035, 0.04, "steel", rifle, "notch");
      this.riflePart("rear sight base", 0, 0.064, design.rear, 0.055, 0.045, 0.085, "steel", rifle, "buttplate");
    }
    if (service) {
      // Mounted at this rifle's own muzzle, wherever that is.
      const mount = bayonetMount(design?.muzzle ?? -0.7);
      this.riflePart("bayonet blade", ...mount.blade.at, ...mount.blade.size, "edge", rifle, "blade").setLocalEulerAngles(90, 0, 0);
      this.riflePart("bayonet guard", ...mount.guard.at, ...mount.guard.size, "steel", rifle, "slot");
    }
    if (!design && service && p.faction === "british") part("SMLE box magazine", 0, -0.11, 0.03, 0.09, 0.12, 0.16, "#414945", rifle);
    if (!design && service && p.faction === "french")
      part("Berthier extended magazine", 0, -0.12, 0.04, 0.075, 0.15, 0.13, "#424a46", rifle);
    if (scoped(p)) {
      for (const z of [-0.14, 0.09]) {
        this.riflePart("scope mounting foot", -0.035, 0.103, z, 0.035, 0.075, 0.04, "steel", rifle, "buttplate");
        this.riflePart("scope mounting ring", -0.035, 0.16, z, 0.085, 0.035, 0.085, "steel", rifle, "band").setLocalEulerAngles(90, 0, 0);
      }
      part("four power scope tube", -0.035, 0.18, -0.03, 0.065, 0.4, 0.065, "#343e3d", rifle, "limb").setLocalEulerAngles(90, 0, 0);
      part("scope lens", -0.035, 0.18, 0.18, 0.06, 0.02, 0.06, "#45646a", rifle, "disc").setLocalEulerAngles(90, 0, 0);
    }
    const bolt = this.joint("bolt", rifle, ...(design?.actionOrigin ?? ([0.05, 0.045, 0.13] as [number, number, number])));
    if (design) {
      for (const spec of design.actionParts) {
        const piece = this.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, bolt, spec.shape);
        if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
      }
    } else if (service) {
      for (const spec of detailedBoltParts) {
        const piece = this.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, bolt, spec.shape);
        if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
      }
      this.cube("safety lever", -0.05, 0.048, 0.06, 0.045, 0.012, 0.012, "#70776d", false, bolt);
      this.cube("bayonet lug", 0, -0.012, -0.65, 0.028, 0.08, 0.04, "#353c3a", false, rifle);
    }
    if (design?.family === "webley")
      for (const name of ["front sight", "front sight base"]) {
        const sight = rifle.findByName(name) as pc.Entity;
        const position = sight.getLocalPosition().clone();
        sight.reparent(bolt);
        sight.setLocalPosition(
          position.x - design.actionOrigin[0],
          position.y - design.actionOrigin[1],
          position.z - design.actionOrigin[2],
        );
      }
    const magazine = design
      ? this.riflePart(
          "weapon magazine",
          ...design.magazine.at,
          ...design.magazine.size,
          design.magazine.tint,
          rifle,
          design.magazine.shape,
        )
      : gunner
        ? part("weapon magazine", 0, 0.13, 0, 0.32, 0.065, 0.32, "#454d3d", rifle, "disc")
        : this.cube(
            "weapon magazine",
            0,
            service ? -0.085 : -0.16,
            0.14,
            service ? 0.065 : 0.1,
            service ? 0.025 : 0.23,
            0.16,
            "#343d37",
            false,
            rifle,
          );
    if (design?.magazine.rotation) magazine.setLocalEulerAngles(...design.magazine.rotation);
    if (!design && gunner && p.faction !== "british" && p.faction !== undefined) {
      magazine.setLocalScale(p.faction === "french" ? 0.16 : 0.45, 1.7, 0.7);
      magazine.setLocalPosition(0, -0.14, 0.05);
      if (p.faction === "german")
        part("MG water jacket", 0, 0.02, -0.47, 0.13, 0.48, 0.13, "#3d4a44", rifle, "limb").setLocalEulerAngles(90, 0, 0);
    }
    const reloadMagazine =
      design && !["clip", "tube", "revolver"].includes(design.reload)
        ? this.riflePart(
            "carried magazine",
            0,
            -armLengths.forearm - 0.025,
            0,
            ...design.magazine.size,
            design.magazine.tint,
            arms[1].elbow,
            design.magazine.shape,
          )
        : service
          ? this.joint("stripper clip", arms[1].elbow, 0, -armLengths.forearm - 0.025, 0)
          : part(
              "carried magazine",
              0,
              -armLengths.forearm - 0.025,
              0,
              gunner ? 0.32 : 0.1,
              gunner ? 0.065 : 0.23,
              gunner ? 0.32 : 0.16,
              "#4e5442",
              arms[1].elbow,
              gunner ? "disc" : "soft",
            );
    if (service && design?.reload !== "tube") {
      this.cube("clip bridge", 0, 0, 0, 0.085, 0.015, 0.025, "#6f7568", false, reloadMagazine);
      for (let i = 0; i < 5; i++) part("brass cartridge", (i - 2) * 0.016, 0.035, 0, 0.013, 0.07, 0.013, "#b29b58", reloadMagazine, "limb");
    }
    if (design?.reload === "tube" || design?.reload === "revolver") {
      for (const render of reloadMagazine.findComponents("render") as pc.RenderComponent[]) render.entity.removeComponent("render");
      for (let i = 0; i < 3; i++)
        this.riflePart("loose cartridge", (i - 1) * 0.017, 0.015, 0, 0.013, 0.065, 0.013, "edge", reloadMagazine, "pin");
    }
    if (design?.family === "webley") {
      magazine.reparent(bolt);
      magazine.setLocalPosition(...(design.magazine.at.map((v, i) => v - design.actionOrigin[i]) as [number, number, number]));
      for (let i = 0; i < 6; i++)
        this.riflePart(
          "cylinder flute",
          Math.sin((i * Math.PI) / 3) * 0.46,
          0,
          Math.cos((i * Math.PI) / 3) * 0.46,
          0.12,
          0.8,
          0.12,
          "dark",
          magazine,
          "pin",
        );
    }
    if (design?.family === "lewis")
      for (let i = 0; i < 20; i++) {
        const rib = this.cube(
          "pan radial rib",
          Math.cos((i * Math.PI) / 10) * 0.1,
          0.175,
          -0.055 + Math.sin((i * Math.PI) / 10) * 0.1,
          0.12,
          0.005,
          0.006,
          "#686f65",
          false,
          magazine,
        );
        rib.setLocalPosition(Math.cos((i * Math.PI) / 10) * 0.28, 0.52, Math.sin((i * Math.PI) / 10) * 0.28);
        rib.setLocalEulerAngles(0, -i * 18, 0);
        rib.setLocalScale(0.3, 0.06, 0.02);
      }
    if (design?.family === "mg08")
      for (let i = 0; i < 8; i++)
        this.riflePart("belt cartridge", (i - 3.5) * 0.1, 0, 0, 0.025, 0.7, 0.025, "edge", magazine, "pin").setLocalEulerAngles(90, 0, 0);
    const carryHand = arms[1].elbow.findByName("hand") as pc.Entity;
    if (carryHand?.tags.has("hand-side:right")) {
      reloadMagazine.reparent(carryHand);
      reloadMagazine.setLocalPosition(0, 0.012, -0.01);
    }
    const supportHand = this.joint(
      "left hand grip",
      rifle,
      design?.grip[0] ?? -0.035,
      design?.grip[1] ?? (service ? -0.06 : -0.1),
      design?.grip[2] ?? (service ? -0.16 : -0.1),
    );
    if (refined) this.gripHand("left hand", supportHand, "left");
    else part("left hand", 0, 0, 0, 0.115, 0.15, 0.15, skin, supportHand);
    if (p.unarmed)
      // Keep the shared rig joints, but remove equipment meshes before batching.
      for (const equipment of [rifle, reloadMagazine])
        for (const component of equipment.findComponents("render")) component.entity.removeComponent("render");
    return { rifle, design, supportHand, bolt, magazine, reloadMagazine };
  }
  // A warm-up soldier put back as it would be built: at the player's spawn,
  // unmasked, with none of the warm-up's animation state.
  private reuseSoldier(p: Soldier, root: pc.Entity, rig: SoldierRig) {
    root.setPosition(p.x, p.y, p.z);
    root.setEulerAngles(0, (-p.yaw * 180) / Math.PI, 0);
    root.setLocalScale(1, 1, 1);
    rig.gasMask?.setLocalScale(0, 0, 0);
    rig.heldGrenade?.setLocalScale(0, 0, 0);
    rig.magazine.setLocalScale(rig.magazineScale);
    showRifle(rig, true);
    for (const patch of rig.woundPatches ?? []) {
      patch.part.reparent(rig.upper);
      patch.part.setLocalScale(0, 0, 0);
    }
    for (const patch of rig.mudPatches ?? []) patch.part.setLocalScale(0, 0, 0);
    this.people.push(root);
    this.soldiers.push({
      woundPatches: rig.woundPatches,
      mudPatches: rig.mudPatches,
      bounds: rig.bounds,
      gasMask: rig.gasMask,
      maskShown: 0,
      body: rig.body,
      design: rig.design,
      hips: rig.hips,
      upper: rig.upper,
      legs: rig.legs,
      arms: rig.arms,
      rifle: rig.rifle,
      supportHand: rig.supportHand,
      bolt: rig.bolt,
      magazine: rig.magazine,
      reloadMagazine: rig.reloadMagazine,
      magazineScale: rig.magazineScale,
      reloadMagazineScale: rig.reloadMagazineScale,
      style: soldierStyle(p.id),
      look: rig.look,
      heldGrenade: rig.heldGrenade,
      forward: 0,
      sideways: 0,
      deathAt: null,
      remnantCreated: false,
      x: p.x,
      z: p.z,
      phase: p.id * 1.7,
      motion: 0,
      sprint: 0,
      crouch: 0,
      alive: p.hp > 0,
    });
  }
  // Parts that never move against their joint are drawn as one mesh per
  // material. A rifle is some 25 pieces and a soldier 59; each separate piece is
  // a bone the batch must carry, a transform to refresh every frame and a box
  // to bound. Identical sets of parts share one mesh. `keep` lists the entities
  // the animation moves on their own.
  // `view`: the first-person weapon, which is in no batch; merging its rigid
  // pieces per material keeps the detailed view weapon to a few draw calls.
  private mergeRigidParts(root: pc.Entity, keep: Set<pc.GraphNode>, view = false) {
    if (!this.app.graphicsDevice) return;
    const joints: pc.Entity[] = [];
    root.forEach((node) => {
      joints.push(node as pc.Entity);
    });
    for (const joint of joints) {
      const groups = new Map<pc.Material, pc.Entity[]>();
      for (const child of joint.children as pc.Entity[]) {
        const render = child.render;
        if (
          !render ||
          !child.enabled ||
          child.children.length ||
          keep.has(child) ||
          child.name === "Luger toggle front link" ||
          child.name === "head" ||
          (!view && !this.isActorBatch(render.batchGroupId)) ||
          render.meshInstances.length !== 1 ||
          !render.meshInstances[0].mesh
        )
          continue;
        const material = render.meshInstances[0].material;
        if (!material) continue;
        groups.set(material, [...(groups.get(material) ?? []), child]);
      }
      for (const [material, parts] of groups) {
        if (parts.length < 2) continue;
        const signature = parts
          .map((part) => {
            const at = part.getLocalPosition(),
              turn = part.getLocalRotation(),
              size = part.getLocalScale();
            return [
              part.render!.meshInstances[0].mesh!.id,
              ...[at.x, at.y, at.z, turn.x, turn.y, turn.z, turn.w, size.x, size.y, size.z].map((v) => Math.round(v * 1e4)),
            ].join(",");
          })
          .join("|");
        const mesh = this.modelMesh(`rigid:${signature}`, () => {
          const positions: number[] = [],
            normals: number[] = [],
            indices: number[] = [],
            uvs: number[] = [];
          const v = new pc.Vec3();
          for (const part of parts) {
            const source = part.render!.meshInstances[0].mesh!,
              matrix = part.getLocalTransform(),
              normalMatrix = matrix.clone().invert().transpose();
            const points: number[] = [],
              ns: number[] = [],
              is: number[] = [],
              sourceUV: number[] = [];
            source.getPositions(points);
            source.getNormals(ns);
            source.getIndices(is);
            source.getUvs(0, sourceUV);
            const base = positions.length / 3;
            for (let i = 0; i < points.length; i += 3) {
              matrix.transformPoint(v.set(points[i], points[i + 1], points[i + 2]), v);
              positions.push(v.x, v.y, v.z);
              normalMatrix.transformVector(v.set(ns[i], ns[i + 1], ns[i + 2]), v).normalize();
              normals.push(v.x, v.y, v.z);
              uvs.push(sourceUV[(i / 3) * 2] ?? 0, sourceUV[(i / 3) * 2 + 1] ?? 0);
            }
            for (const index of is) indices.push(index + base);
          }
          return { positions, normals, indices, uvs };
        });
        const first = parts[0].render!,
          merged = new pc.Entity(`${parts[0].name} and ${parts.length - 1} more`);
        joint.addChild(merged);
        merged.addComponent("render", {
          meshInstances: [new pc.MeshInstance(mesh, material, merged)],
          batchGroupId: first.batchGroupId,
          castShadows: first.castShadows,
          receiveShadows: first.receiveShadows,
        });
        // The view weapon's merged pieces still answer to their names.
        if (view) merged.tags.add(...parts.map((part) => `part:${part.name}`));
        for (const part of parts) part.destroy();
      }
    }
  }
  // Each shadow cascade is a full extra pass over the scene. The nearest is
  // redrawn every frame; the second every other frame and the third one frame
  // in four, on different frames, so no frame draws all three, while the view
  // holds still. A cascade the view has drifted away from since it was drawn
  // is drawn now (shadowCascadeStale): on High the second cascade starts only
  // 17 m out, where a stale map flickered on walls as the player turned.
  private cascadeViews: ({ x: number; y: number; z: number; fx: number; fy: number; fz: number } | undefined)[] = [];
  private scheduleShadowCascades() {
    const light = this.sun?.light;
    if (!light?.castShadows || light.numCascades < 2 || !this.camera) {
      if (light?.shadowUpdateOverrides) light.shadowUpdateOverrides = null;
      this.cascadeViews.length = 0;
      return;
    }
    const overrides = (light.shadowUpdateOverrides ??= []);
    const at = this.camera.getPosition(),
      forward = this.camera.forward;
    for (let cascade = 0; cascade < light.numCascades; cascade++) {
      const due = shadowCascadeDue(cascade, this.drawCount) || shadowCascadeStale(this.cascadeViews[cascade], at, forward);
      overrides[cascade] = due ? pc.SHADOWUPDATE_THISFRAME : pc.SHADOWUPDATE_NONE;
      if (due) this.cascadeViews[cascade] = { x: at.x, y: at.y, z: at.z, fx: forward.x, fy: forward.y, fz: forward.z };
    }
  }
  // Soldiers are drawn as dynamic batches. Every frame the engine merges the
  // world bounds of each batched part into the batch's box, which means
  // transforming some 3,000 boxes to learn that soldiers are spread over the
  // field. Each soldier's parts share one box instead, moved with the soldier.
  private boundSoldiers() {
    this.people.forEach((root, i) => {
      const rig = this.soldiers[i];
      if (!rig) return;
      rig.bounds ??= new pc.BoundingBox(root.getPosition().clone().add(pc.Vec3.UP), new pc.Vec3(1.7, 1.5, 1.7));
      for (const render of root.findComponents("render") as pc.RenderComponent[]) {
        if (!this.isActorBatch(render.batchGroupId)) continue;
        for (const instance of render.meshInstances) {
          // The engine keeps this flag private; with it off, `aabb` is used as given.
          (instance as unknown as { _updateAabb: boolean })._updateAabb = false;
          instance.aabb = rig.bounds;
        }
      }
    });
  }
  private mergeSoldierKit(upper: pc.Entity, p: Soldier, look?: number) {
    this.kitMeshes ??= new Map();
    const key = `${p.team}-${p.faction}-${p.weapon}-${p.weaponId}${look === undefined ? "" : `-look${look}`}`;
    const textured = isKitFaction(p.faction);
    const parts = upper.children.filter((e) => (e as pc.Entity).render) as pc.Entity[];
    for (const detail of (textured ? ["near", "far"] : ["near"]) as ("near" | "far")[]) {
      const meshKey = `${key}-${detail}`;
      if (this.kitMeshes.has(meshKey)) continue;
      const positions: number[] = [],
        normals: number[] = [],
        indices: number[] = [],
        colors: number[] = [],
        uvs: number[] = [];
      const basis = upper.getWorldTransform().clone().invert();
      const kept = parts.filter((e) => !(detail === "far" && e.tags.has("far-omit")));
      const occluders = textured ? kitOccluders(kept.map((e) => new pc.Mat4().mul2(basis, e.getWorldTransform()))) : undefined;
      for (const [index, e] of kept.entries()) {
        const matrix = new pc.Mat4().mul2(basis, e.getWorldTransform()),
          normalMatrix = matrix.clone().invert().transpose();
        const tag = e.tags.list().find((t) => t.startsWith(`model-${detail}:`));
        for (const instance of e.render!.meshInstances) {
          const mesh = tag ? this.kitMeshes.get(tag.slice(`model-${detail}:`.length)) : instance.mesh;
          if (!mesh) continue;
          const points: number[] = [],
            ns: number[] = [],
            is: number[] = [],
            sourceUV: number[] = [],
            baked: number[] = [];
          mesh.getPositions(points);
          mesh.getNormals(ns);
          mesh.getIndices(is);
          mesh.getUvs(0, sourceUV);
          mesh.getColors(baked);
          // Alpha weights the rain's sheen (wetKit): steel helmets shine most.
          const base = positions.length / 3,
            tint = (instance.material as pc.StandardMaterial).diffuse,
            wet = /helmet|crest|cape|groundsheet/i.test(e.name) ? 1 : /head|face|hand|ear|nose|neck/i.test(e.name) ? 0.3 : 0.62;
          for (let i = 0; i < points.length; i += 3) {
            const v = matrix.transformPoint(new pc.Vec3(points[i], points[i + 1], points[i + 2]));
            positions.push(v.x, v.y, v.z);
            const n = normalMatrix.transformVector(new pc.Vec3(ns[i], ns[i + 1], ns[i + 2])).normalize();
            normals.push(n.x, n.y, n.z);
            // Baked light: the shape's own creases times where other kit
            // crowds it (under pouches, the collar, the helmet's brim).
            const shade = (baked[(i / 3) * 4] ?? 1) * (occluders ? kitShade(occluders, index, v.x, v.y, v.z, n.x, n.y, n.z) : 1);
            colors.push(tint.r ** 2.2 * shade, tint.g ** 2.2 * shade, tint.b ** 2.2 * shade, wet);
            uvs.push(sourceUV[(i / 3) * 2] ?? modelUV(0.5, 0.5, "solid")[0], sourceUV[(i / 3) * 2 + 1] ?? modelUV(0.5, 0.5, "solid")[1]);
          }
          indices.push(...is.map((i) => i + base));
        }
      }
      this.modelMesh(meshKey, () => ({ positions, normals, indices, uvs, colors }));
    }
    // Merged parts stay as named markers, but disabled ones skip the
    // per-frame transform sync; the head is still read when a soldier falls.
    for (const part of parts) {
      part.removeComponent("render");
      if (part.name !== "head" && !part.children.length) part.enabled = false;
    }
    let material = textured ? this.modelMaterial("#ffffff", true) : this.materials.get("soldier-kit");
    if (!material) {
      material = new pc.StandardMaterial();
      material.diffuse = new pc.Color(1, 1, 1);
      material.diffuseVertexColor = true;
      material.gloss = 0.1;
      material.update();
      this.materials.set("soldier-kit", material);
    }
    if (this.raining) material = this.wetKit(material, textured);
    upper.addComponent("render", {
      meshInstances: [new pc.MeshInstance(this.kitMeshes.get(`${key}-near`)!, material, upper)],
      batchGroupId: textured ? -1 : this.actorBatchFor(p.id),
      castShadows: true,
      receiveShadows: true,
    });
    upper.tags.add(`model-near:${key}-near`, `model-far:${key}-${textured ? "far" : "near"}`);
  }
  // Soaked kit for rain (polish E4): wool a shade darker, and a sheen that
  // the vertex alpha (mergeSoldierKit) puts mostly on helmets and capes.
  private wetKit(dry: pc.StandardMaterial, textured: boolean) {
    const key = textured ? "soldier-kit-textured-wet" : "soldier-kit-wet";
    let m = this.materials.get(key);
    if (!m) {
      m = dry.clone() as pc.StandardMaterial;
      m.diffuse = new pc.Color(dry.diffuse.r * 0.82, dry.diffuse.g * 0.82, dry.diffuse.b * 0.84);
      m.glossVertexColor = true;
      m.glossVertexColorChannel = "a";
      m.gloss = textured ? 0.92 : 0.45;
      m.specular = color(textured ? "#5a5f58" : "#4d524c");
      m.update();
      this.materials.set(key, m);
    }
    return m;
  }
  private poseArm(rig: Pick<SoldierRig, "arms">, index: number, target: pc.Vec3, upperLength: number, forearmLength: number, weight = 1) {
    const arm = rig.arms[index];
    const shoulder = arm.shoulder.getLocalPosition();
    const direction = new pc.Vec3().sub2(target, shoulder);
    const distance = Math.max(0.001, Math.min(direction.length(), upperLength + forearmLength - 0.001));
    direction.normalize();
    const hand = shoulder.clone().add(direction.clone().mulScalar(distance));
    const bend = new pc.Vec3(index === 0 ? -0.7 : 0.7, -1, 0.1);
    bend.sub(direction.clone().mulScalar(bend.dot(direction))).normalize();
    const along = (upperLength ** 2 - forearmLength ** 2 + distance ** 2) / (2 * distance);
    const height = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
    const elbow = shoulder.clone().add(direction.mulScalar(along)).add(bend.mulScalar(height));
    const upper = new pc.Quat().setFromDirections(pc.Vec3.DOWN, elbow.clone().sub(shoulder).normalize());
    const forearm = new pc.Quat().setFromDirections(pc.Vec3.DOWN, hand.sub(elbow).normalize());
    // At full weight set the joints outright: pc.Quat.slerp averages two
    // nearly equal rotations (or keeps the first), so a hand that moves a
    // little each frame would trail its grip by up to a millimetre.
    const bent = upper.clone().invert().mul(forearm);
    if (weight >= 1) {
      arm.shoulder.setLocalRotation(upper);
      arm.elbow.setLocalRotation(bent);
      return;
    }
    arm.shoulder.setLocalRotation(new pc.Quat().slerp(arm.shoulder.getLocalRotation(), upper, weight));
    arm.elbow.setLocalRotation(new pc.Quat().slerp(arm.elbow.getLocalRotation(), bent, weight));
  }
  private alignGripHand(rig: Pick<SoldierRig, "arms" | "rifle" | "bolt">, p: Soldier, tick: number) {
    const hand = rig.arms[1].elbow.findByName("hand") as pc.Entity;
    if (!hand?.tags.has("hand-side:right")) return;
    const pose = handlingWrist(p, tick),
      rotation = new pc.Quat().slerp(rig.rifle.getRotation(), rig.bolt.getRotation(), pose.bolt);
    rotation.mul(new pc.Quat().setFromEulerAngles(pose.pitch, 0, pose.roll));
    hand.setLocalRotation(rig.arms[1].elbow.getRotation().clone().invert().mul(rotation));
  }
  private poseGestureWrist(rig: Pick<SoldierRig, "arms">, gesture: CoopGesture) {
    const hand = rig.arms[1].elbow.findByName("hand");
    if (!hand?.tags.has("hand-side:right")) return;
    const wrist = new pc.Quat();
    if (gesture.kind === "beckon") wrist.setFromEulerAngles(-18 - 58 * gesture.sweep, -20, -38);
    else wrist.setFromEulerAngles(-8, 0, -18);
    hand.setLocalRotation(new pc.Quat().slerp(hand.getLocalRotation(), wrist, gesture.lift));
  }
  // Cosmetic sentries and a ration party behind each line (src/rear-figures.ts),
  // as stand-in instances, only far from the eye and clear of any enemy.
  private rearPlan?: { map: string; figures: RearFigure[] };
  private drawRearFigures(g: Game, eye: { x: number; z: number }) {
    if (!this.distantSoldiers) return;
    if (this.rearPlan?.map !== this.map.id) this.rearPlan = { map: this.map.id, figures: rearFigures(this.map) };
    if (!this.rearPlan.figures.length) return;
    const seconds = g.tick / 30;
    for (const team of ["blue", "red"] as const) {
      let key = this.distantSoldiers.anyKey(`${team}|`);
      // The depot's figures are drawn near the course, where every soldier
      // may still be close enough to be fully modelled: bake one to borrow.
      if (!key && this.rearPlan.figures.some((f) => f.team === team && f.near !== undefined)) {
        const q = g.players.find(
          (o) =>
            o.team === team &&
            o.id !== this.localPlayerId &&
            o.hp > 0 &&
            this.actorKits.has(o.id) &&
            !o.downed &&
            o.mountedGun === undefined,
        );
        if (q) {
          const kit = `${team}|${this.actorKits.get(q.id)}`;
          this.bakeStandIn(q, kit);
          if (this.distantSoldiers.has(kit)) key = kit;
        }
      }
      if (!key) continue;
      const enemies = g.players.filter((q) => q.team !== team && q.hp > 0);
      for (const f of this.rearPlan.figures) {
        if (f.team !== team) continue;
        const pose = rearPose(f, seconds);
        if (!rearVisible(pose, eye, enemies, f.near)) continue;
        const swing = Math.sin(pose.phase) * standInRules.swing * 0.55 * pose.walking;
        this.distantSoldiers.add(
          key,
          pose.x,
          groundHeight(pose.x, pose.z, this.map),
          pose.z,
          (-pose.yaw * 180) / Math.PI,
          swing,
          0,
          crouchRules.drop,
        );
      }
    }
  }
  // Apply a grip shift (src/grip-shift.ts) to a rig, first person or third:
  // the weapon hefted and rolled about its bore, the support hand lifted off
  // the wood, slid along it and turned round it. The hand's rest is kept in
  // supportRest and put back at the start of the next frame.
  private shiftGrip(rig: Pick<SoldierRig, "rifle" | "supportHand" | "supportRest">, grip: GripShift) {
    if (grip.roll || grip.heft) {
      const at = rig.rifle.getLocalPosition();
      rig.rifle.setLocalPosition(at.x, at.y + grip.heft, at.z);
      rig.rifle.rotateLocal(0, 0, grip.roll);
    }
    if (grip.lift || grip.slide || grip.turn) {
      rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
      const rest = rig.supportRest;
      rig.supportHand.setLocalPosition(rest.at.x, rest.at.y + grip.lift, rest.at.z + grip.slide);
      rig.supportHand.setLocalRotation(new pc.Quat().setFromEulerAngles(0, 0, grip.turn).mul(rest.rotation));
    }
  }
  // Third person: the same shifts on a soldier holding his weapon still,
  // at ease or aiming. Only standing still (the carry while moving is the
  // gait's), never during a fidget, reload, throw or other handling.
  private poseGripShift(p: Soldier, rig: SoldierRig, tick: number, free: boolean, aiming: boolean) {
    const fidgeting = rig.idleSince !== undefined && idleFidget(p.id, (tick - rig.idleSince) / 30) !== null;
    const still =
      free &&
      rig.alive &&
      rig.motion < 0.05 &&
      !p.mantle &&
      !p.hop &&
      !p.fall &&
      !p.melee &&
      p.throwUntil <= tick &&
      p.mountedGun === undefined &&
      p.tank === undefined &&
      !p.downed &&
      tick - p.lastShotAt > 30 &&
      rifleShown(rig);
    if (!still || rig.gripSince === undefined) rig.gripSince = tick;
    const grip = !fidgeting && still ? gripShift(p.id, (tick - rig.gripSince) / 30, aiming) : null;
    if (!grip) return;
    this.shiftGrip(rig, grip);
    if (grip.drop) {
      const trigger = rig.rifle
        .getLocalTransform()
        .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
      trigger.add(rig.rifle.getLocalRotation().transformVector(new pc.Vec3(0, -grip.drop, grip.drop * 0.6)));
      this.poseArm(rig, 1, trigger, armLengths.upper, armLengths.forearm);
    }
  }
  // A soldier at ease fidgets now and then, and a bot waiting beside a
  // trench wall leans on it (src/idle-life.ts). Runs before the feet are
  // planted, so the legs bend to suit the shifted body.
  private poseIdleLife(p: Soldier, rig: SoldierRig, tick: number, dt: number, atEase: boolean) {
    const still =
      atEase &&
      rig.alive &&
      rig.motion < 0.05 &&
      !p.mantle &&
      !p.hop &&
      !p.fall &&
      !p.melee &&
      p.throwUntil <= tick &&
      p.mountedGun === undefined &&
      tick - p.lastShotAt > 45 &&
      p.tank === undefined;
    if (!still || rig.idleSince === undefined) rig.idleSince = tick;
    const idle = (tick - (rig.idleSince ?? tick)) / 30;
    // Lean on a wall: bots only (the player's own body follows his input).
    let leanTarget = 0;
    if (still && idle > 1.5 && p.id !== this.localPlayerId && !p.crouched && this.map.terrain) {
      if (rig.wallCheckedAt === undefined || tick - rig.wallCheckedAt > idleRules.wallEvery * 30) {
        rig.wallCheckedAt = tick;
        rig.wall = wallBeside(p.x, p.z, p.y, p.yaw, (x, z) => groundHeight(x, z, this.map));
      }
      if (rig.wall) leanTarget = 1;
    }
    rig.wallLean = (rig.wallLean ?? 0) + (leanTarget - (rig.wallLean ?? 0)) * (1 - Math.exp(-2.5 * dt));
    const lean = rig.wallLean;
    if (lean > 0.01 && rig.wall) {
      // Tilt toward the wall and settle a little against it.
      const { right, forward } = rig.wall,
        at = rig.body.getLocalPosition();
      rig.body.setLocalPosition(at.x + right * 0.1 * lean, at.y - 0.03 * lean, at.z - forward * 0.1 * lean);
      rig.body.rotateLocal(-forward * 9 * lean, 0, -right * 8 * lean);
      rig.upper.rotateLocal(-forward * 6 * lean, 0, 0);
    }
    const fidget = still ? idleFidget(p.id, idle) : null;
    if (!fidget) return;
    const w = fidget.weight,
      side = fidget.side;
    const trigger = () =>
      rig.rifle
        .getLocalTransform()
        .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
    switch (fidget.kind) {
      case "weight": {
        const at = rig.body.getLocalPosition();
        rig.body.setLocalPosition(at.x + side * 0.05 * w, at.y - 0.015 * w, at.z);
        rig.body.rotateLocal(0, 0, -side * 3.5 * w);
        rig.upper.rotateLocal(0, 0, side * 2.5 * w);
        break;
      }
      case "glance":
        rig.upper.rotateLocal(-3 * w, side * 38 * w, 0);
        break;
      case "helmet": {
        // The right hand leaves the rifle to straighten the helmet brim.
        const from = trigger(),
          brim = new pc.Vec3(0.07, 0.66, -0.12);
        rig.upper.rotateLocal(4 * w, 0, 0);
        this.poseArm(rig, 1, from.lerp(from, brim, w), armLengths.upper, armLengths.forearm);
        break;
      }
      case "bolt": {
        // Rifle rolled over toward the body to look at the action; the right
        // hand works the bolt handle.
        const at = rig.rifle.getLocalPosition();
        rig.rifle.setLocalPosition(at.x - 0.06 * w, at.y + 0.08 * w, at.z - 0.05 * w);
        rig.rifle.rotateLocal(12 * w, 0, 28 * w);
        rig.upper.rotateLocal(6 * w, 0, 0);
        const bolt = rig.rifle.getLocalTransform().transformPoint(rig.bolt.getLocalPosition());
        const from = trigger();
        this.poseArm(rig, 1, from.lerp(from, bolt, w), armLengths.upper, armLengths.forearm);
        break;
      }
    }
  }
  // Over a parapet, sill or wall (src/mantle-pose.ts): both hands plant on
  // the edge, the rifle laid across it under the left, and the body rolls
  // over a raised knee. The sim's mantlePosition still moves the root.
  private poseMantle(rig: SoldierRig, m: Mantle, tick: number) {
    const pose = mantlePose(mantleKind(m), mantleProgress(m, tick), rig.style.side);
    const w = pose.weight;
    const mix = (from: pc.Quat, x: number, y: number, z: number) => new pc.Quat().slerp(from, new pc.Quat().setFromEulerAngles(x, y, z), w);
    rig.body.setLocalPosition(
      rig.body
        .getLocalPosition()
        .clone()
        .lerp(rig.body.getLocalPosition(), new pc.Vec3(0, 0.94 - pose.drop, pose.ahead), w),
    );
    rig.body.setLocalRotation(mix(rig.body.getLocalRotation(), pose.pitch, pose.yaw, pose.roll));
    rig.upper.setLocalRotation(mix(rig.upper.getLocalRotation(), pose.upper, 0, 0));
    rig.hips.setLocalEulerAngles(0, 0, 0);
    for (let i = 0; i < 2; i++) {
      const leg = pose.legs[i];
      rig.legs[i].hip.setLocalRotation(mix(rig.legs[i].hip.getLocalRotation(), leg.hip, 0, 0));
      rig.legs[i].knee.setLocalRotation(mix(rig.legs[i].knee.getLocalRotation(), leg.knee, 0, 0));
      rig.legs[i].ankle.setLocalRotation(mix(rig.legs[i].ankle.getLocalRotation(), leg.ankle, 0, 0));
    }
    const right = new pc.Vec3(Math.cos(m.yaw), 0, Math.sin(m.yaw));
    const toUpper = rig.upper.getWorldTransform().clone().invert();
    // Carried low in the left hand, then laid across the edge under it.
    const carry = new pc.Vec3(weaponMount.x - 0.12, 0.2, weaponMount.z + 0.3),
      carryTilt = new pc.Quat().setFromEulerAngles(-40, 0, 25);
    const grip = toUpper.transformPoint(new pc.Vec3(m.edge.x, m.edge.y + 0.05, m.edge.z).add(right.clone().mulScalar(-0.32)));
    // Barrel along the edge to the left, lying flat in the world.
    const laidWorld = new pc.Quat().setFromEulerAngles(0, (-m.yaw * 180) / Math.PI + 90, 0);
    const laid = rig.upper.getRotation().clone().invert().mul(laidWorld);
    const laidAt = grip.clone().sub(laid.transformVector(rig.supportHand.getLocalPosition()));
    const carried = new pc.Quat().slerp(rig.rifle.getLocalRotation(), carryTilt, w);
    rig.rifle.setLocalRotation(new pc.Quat().slerp(carried, laid, pose.left));
    const carriedAt = rig.rifle.getLocalPosition().clone();
    carriedAt.lerp(carriedAt, carry, w);
    rig.rifle.setLocalPosition(carriedAt.lerp(carriedAt, laidAt, pose.left));
    if (pose.right > 0) {
      const hand = toUpper.transformPoint(new pc.Vec3(m.edge.x, m.edge.y + 0.04, m.edge.z).add(right.mulScalar(0.3)));
      this.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm, pose.right);
    }
  }
  // A carried rifle is drawn in toward the shoulders until both hands reach
  // their grips, whatever its length and wherever its forend grip sits.
  private keepCarryInReach(rig: SoldierRig, trigger?: readonly number[]) {
    const reach = supportUpperLength + supportForearmLength - 0.012;
    for (let pass = 0; pass < 2; pass++) {
      const local = rig.rifle.getLocalTransform();
      const grip = local.transformPoint(rig.supportHand.getLocalPosition(), carryGrip);
      const shoulder = rig.arms[0].shoulder.getLocalPosition();
      let over = grip.distance(shoulder) - reach,
        from = shoulder;
      const hand = local.transformPoint(carryTrigger.set(trigger?.[0] ?? 0, trigger?.[1] ?? -0.03, trigger?.[2] ?? 0.14), carryTrigger);
      const right = rig.arms[1].shoulder.getLocalPosition(),
        overRight = hand.distance(right) - (armLengths.upper + armLengths.forearm - 0.012);
      let point = grip;
      if (overRight > over) {
        over = overRight;
        from = right;
        point = hand;
      }
      if (over <= 0) return;
      const pull = carryPull
          .copy(from)
          .sub(point)
          .normalize()
          .mulScalar(over + 0.002),
        at = rig.rifle.getLocalPosition();
      rig.rifle.setLocalPosition(at.x + pull.x, at.y + pull.y, at.z + pull.z);
    }
  }
  private attachSupportArm(rig: SoldierRig) {
    const hand = rig.rifle.getLocalTransform().transformPoint(rig.supportHand.getLocalPosition());
    this.poseArm(rig, 0, hand, supportUpperLength, supportForearmLength);
  }
  private createFirstPersonRig(faction?: FactionId) {
    this.firstPersonRig?.root.destroy();
    const source = this.soldiers[this.localPlayerId];
    const root = this.joint("first-person weapon and arms", this.camera);
    const rifle = source.rifle.clone();
    rifle.setLocalScale(pc.Vec3.ONE); // The body's own may be hidden.
    root.addChild(rifle);
    // Charger and stripper clips stand in the guides while the thumb strips
    // them, then the bolt flicks them out: a copy of the carried clip.
    const clipStyle = source.design?.clip;
    let seated: pc.Entity | undefined;
    if (clipStyle === "charger" || clipStyle === "stripper") {
      seated = source.reloadMagazine.clone();
      seated.name = "seated clip";
      rifle.addChild(seated);
      seated.setLocalRotation(seatedClipRotation);
      seated.setLocalScale(0, 0, 0);
    }
    const arms = source.arms.map((arm) => {
      const shoulder = arm.shoulder.clone();
      root.addChild(shoulder);
      return { shoulder, elbow: shoulder.findByName("elbow") as pc.Entity };
    });
    const grenade = this.joint("held throwable", root);
    const explosive = this.joint("held explosive", grenade),
      smoke = this.joint("held smoke", grenade);
    const bomb = factionGrenade(faction);
    if (bomb.shape === "tin") {
      // A jam tin bound with wire, its fuse standing out of the lid.
      this.cube("held jam tin", 0, 0.015, 0, 0.09, 0.12, 0.09, bomb.body, false, explosive);
      for (const y of [-0.02, 0.05]) this.cube("held jam tin wire", 0, y, 0, 0.096, 0.012, 0.096, "#6d5f47", false, explosive);
      this.cube("held jam tin fuse", 0.015, 0.11, 0, 0.012, 0.07, 0.012, bomb.fuse, false, explosive, 12);
    } else if (bomb.shape === "ball") {
      const ball = new pc.Entity("held cricket-ball bomb");
      ball.addComponent("render", { type: "sphere", material: this.material(bomb.body) });
      ball.setLocalPosition(0, 0.015, 0);
      ball.setLocalScale(0.11, 0.11, 0.11);
      explosive.addChild(ball);
      this.cube("held bomb fuse", 0, 0.075, 0, 0.025, 0.03, 0.025, bomb.fuse, false, explosive);
    } else {
      // A cast-iron segmented bomb: the body cut into a grid of squares, a
      // base plug, the striker lever down its side and the ring of the pin.
      this.riflePart("held grenade shell", 0, 0.015, 0, 0.1, 0.13, 0.1, "dark", explosive, "knob");
      for (const y of [-0.025, 0.015, 0.055])
        this.riflePart(
          "held grenade groove",
          0,
          y,
          0,
          0.1 * Math.sqrt(1 - (y - 0.015) ** 2 / 0.0042),
          0.006,
          0.1 * Math.sqrt(1 - (y - 0.015) ** 2 / 0.0042),
          "steel",
          explosive,
          "shroud",
        );
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        this.riflePart("held grenade rib", 0, 0.015, 0, 0.103, 0.125, 0.006, "steel", explosive, "knob").setLocalEulerAngles(
          0,
          (a * 180) / Math.PI,
          0,
        );
      }
      this.riflePart("held grenade base plug", 0, -0.052, 0, 0.04, 0.014, 0.04, "edge", explosive, "shroud");
      this.riflePart("held grenade striker top", 0, 0.08, 0, 0.032, 0.02, 0.032, "steel", explosive, "shroud");
      this.riflePart("held grenade lever", 0.042, 0.04, 0, 0.012, 0.09, 0.022, "steel", explosive, "slot").setLocalEulerAngles(0, 0, 12);
      this.riflePart("held grenade pin", -0.012, 0.085, 0, 0.032, 0.032, 0.008, "edge", explosive, "hood");
    }
    this.riflePart("held smoke canister", 0, 0.025, 0, 0.085, 0.16, 0.085, "edge", smoke, "shroud");
    this.cube("held smoke cap", 0, 0.115, 0, 0.05, 0.025, 0.05, "#414d29", false, smoke);
    grenade.enabled = false;
    // Your own sleeves fill the bottom of the screen: faction cuffs and a
    // wrist, which the world model is too small to need.
    const player = this.activeGame?.localPlayer;
    if (isKitFaction(player?.faction))
      for (const arm of arms)
        for (const cuff of viewCuffParts(player.faction, factions[player.faction].shirt, looksFor(player.faction)[source.look ?? 0].skin)) {
          const e = this.organic(
            cuff.name,
            cuff.at[0],
            -armLengths.forearm + cuff.at[1],
            cuff.at[2],
            ...cuff.size,
            cuff.tint,
            arm.elbow,
            cuff.shape,
            modelSurfaceFor(cuff.name),
          );
          if (cuff.rotation) e.setLocalEulerAngles(...cuff.rotation);
        }
    // Service insignia the career has earned (src/career-insignia.ts).
    // Only the left (support) forearm is in view. On the Training Grounds
    // main sets only the crossed rifles, the course's own gold award.
    if (player)
      for (const mark of insigniaParts(viewInsignia, player.faction === "anzac" ? { x: 0.065, z: 0.075 } : undefined)) {
        const e = this.organic(
          mark.name,
          mark.at[0],
          -armLengths.forearm + mark.at[1],
          mark.at[2],
          ...mark.size,
          mark.tint,
          arms[0].elbow,
          mark.shape,
          modelSurfaceFor(mark.name),
        );
        if (mark.rotation) e.setLocalEulerAngles(...mark.rotation);
      }
    // These moving meshes are independent of the world actor batches.
    for (const component of root.findComponents("render") as pc.RenderComponent[]) {
      component.batchGroupId = -1;
      component.enabled = true;
      component.castShadows = false;
      for (const mesh of component.meshInstances) mesh.visible = true;
    }
    for (const component of root.findComponents("render") as pc.RenderComponent[]) {
      const tags = component.entity.tags.list(),
        shape = tags.find((t) => t.startsWith("rifle-shape:"))?.slice(12) as RifleShape | undefined;
      const side = tags.find((t) => t.startsWith("hand-side:"))?.slice(10) as "left" | "right" | undefined;
      if (shape) component.meshInstances[0].mesh = this.modelMesh(`rifle-${shape}-view`, () => rifleGeometry(shape, "view"));
      if (side) component.meshInstances[0].mesh = this.modelMesh(`hand-${side}-view`, () => gripHandGeometry(side, "view"));
      // Sleeves and cloth at close range: the same profiles with many more sides.
      const organic = tags.find((t) => t.startsWith("model-near:organic-"))?.slice(11, -5);
      if (organic && !side) {
        const [, shape, surface] = organic.split("-") as [string, CharacterShape, ModelSurface | "coarse" | undefined];
        component.meshInstances[0].mesh = this.modelMesh(`${organic}-view`, () => {
          const data = characterGeometry(shape, 28);
          if (surface && surface !== "coarse") data.uvs = data.uvs.flatMap((_, i, a) => (i % 2 ? [] : modelUV(a[i], a[i + 1], surface)));
          return data;
        });
      }
    }
    for (const spec of source.design?.viewParts ?? []) {
      const e = this.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, rifle, spec.shape);
      if (spec.rotation) e.setLocalEulerAngles(...spec.rotation);
      if (e.render) {
        e.render.meshInstances[0].mesh = this.modelMesh(`rifle-${spec.shape}-view`, () => rifleGeometry(spec.shape, "view"));
        e.render.batchGroupId = -1;
        e.render.castShadows = false;
      }
    }
    // One mesh per material for everything that never moves on the weapon.
    const keepView = new Set<pc.GraphNode>(
      [rifle.findByName("left hand grip"), rifle.findByName("bolt"), rifle.findByName("weapon magazine"), seated].filter(
        (n): n is pc.GraphNode => !!n,
      ),
    );
    this.mergeRigidParts(rifle, keepView, true);
    // The last hand's breadth of barrel, which glows when it gets hot.
    const heatGlow = this.heatGlow(rifle, (source.design?.muzzle ?? -0.7) + 0.07, 0.042, 0.14);
    this.firstPersonRig = {
      root,
      rifle,
      arms,
      grenade,
      explosive,
      smoke,
      pullback: 0,
      heatGlow,
      supportHand: rifle.findByName("left hand grip") as pc.Entity,
      bolt: rifle.findByName("bolt") as pc.Entity,
      magazine: rifle.findByName("weapon magazine") as pc.Entity,
      reloadMagazine: arms[1].shoulder.findByName(source.reloadMagazine.name) as pc.Entity,
      rightHand: arms[1].elbow.findByName("hand") as pc.Entity,
      handPose: "grip",
    };
    const carriedClip = clipParts(this.firstPersonRig.reloadMagazine),
      seatedParts = seated && clipParts(seated);
    if (carriedClip) this.firstPersonRig.carriedClip = carriedClip;
    if (seated && seatedParts) {
      const feed = source.design!.feed;
      this.firstPersonRig.seatedClip = { ...seatedParts, root: seated, at: new pc.Vec3(0, 0.1, feed[2] + 0.04) };
    }
    root.enabled = false;
  }
  private handsOnMachine(p: Soldier) {
    if (p.sidecar === undefined || !this.activeGame) return false;
    const seat = rideOf(this.activeGame, p)?.seat;
    return seat === "driver" || seat === "gunner";
  }
  private drawFirstPerson(p: Soldier, tick: number, dt = 1 / 60, gesture?: CoopGesture) {
    const rig = this.firstPersonRig;
    if (!rig) return;
    // On a motorcycle's handlebars or its sidecar gun the hands are on the machine.
    rig.root.enabled = firstPersonView(p, true) && !this.handsOnMachine(p);
    if (!rig.root.enabled) {
      rig.pullback = 0;
      rig.grenade.enabled = false;
      return;
    }
    rig.flagStaff = false;
    if (this.flagCarriers.has(p.id) && p.hp > 0 && !p.downed) {
      if (rig.supportRest) {
        rig.supportHand.setLocalPosition(rig.supportRest.at);
        rig.supportHand.setLocalRotation(rig.supportRest.rotation);
        rig.supportRest = undefined;
      }
      this.drawFlagHands(rig, p, tick);
      return;
    }
    if (p.mantle) {
      this.drawMantleHands(rig, p, tick);
      return;
    }
    if (rig.supportRest) {
      rig.supportHand.setLocalPosition(rig.supportRest.at);
      rig.supportHand.setLocalRotation(rig.supportRest.rotation);
      rig.supportRest = undefined;
    }
    const source = this.soldiers[this.localPlayerId];
    const ads = sighted(p, tick, true);
    const lift = gesture?.lift ?? 0;
    rig.ads = aimBlend(p, tick) * (1 - lift);
    const change = switchPose(p, tick);
    const charge = chargePresentation(p, tick, source.phase, source.motion);
    const throwing = throwPresentation(p, tick);
    const loading = reloadMotion(p, tick);
    const sprint = source.sprint * (1 - charge.ready) * (throwing || loading ? 0 : 1);
    const hip = viewWeaponPosition(false, p.weapon),
      aimed = viewWeaponPosition(true, p.weapon);
    const target = {
      x: hip.x + (aimed.x - hip.x) * rig.ads,
      y: hip.y + (aimed.y - hip.y) * rig.ads,
      z: hip.z + (aimed.z - hip.z) * rig.ads,
    };
    // The existing travel-driven sprint blend also shoulders the rifle smoothly
    // when aim interrupts a run; settled ADS keeps exact camera-ray alignment.
    const position = {
      x: target.x + (hip.x - target.x) * sprint,
      y: target.y + (hip.y - target.y) * sprint,
      z: target.z + (hip.z - target.z) * sprint,
    };
    // A clip reload keeps the rifle at the hip, lifted a little and canted so
    // the open bolt and the guides face the eye, instead of dropping it below
    // the frame where the clip work can't be seen.
    const present = loading?.plan ? loading.lower : 0;
    const lower = (loading?.lower ?? 0) - present;
    const melee = p.melee ? meleePose(p.melee, heldTick(p.melee, tick)) : null;
    // The bayonet comes into view when a lunge would find a man, or a thrust starts.
    const game = this.activeGame;
    const bladeWanted =
      p.weapon === "serviceRifle" &&
      p.hp > 0 &&
      ((!!p.melee && p.melee.kind !== "charge") ||
        (!p.melee &&
          !p.command.aim &&
          !p.reloadAt &&
          !throwing &&
          !!game &&
          game.humanPlayerIds.includes(p.id) &&
          !!lungeTarget(game, game.players[p.id] ?? p)));
    rig.blade = presentToward(rig.blade ?? 0, bladeWanted ? 1 : 0, dt);
    const blade = bladeView(p.melee, tick, (rig.blade ?? 0) * (1 - rig.ads), melee?.thrust ?? 0);
    const throwLower = throwing?.lower ?? 0;
    const sway = (1 - rig.ads) * Math.sin(source.phase) * source.motion * 0.008;
    // The weapon's own kick: driven back, muzzle up, rolled, and for automatic
    // weapons a buzz that jumps side to side with each round.
    const feel = feelFor(p) ?? recoilFeel.rifle,
      kick = recoilPulse(p, tick);
    const buzz = feel.buzz ? recoilBuzz(p.recoilShots, p.id) : 1;
    const hipBob =
      !p.command.sprint && !p.melee && !loading && !throwing ? (1 - rig.ads) * (Math.cos(source.phase * 2) - 1) * source.motion * 0.004 : 0;
    // Badly wounded, the rifle heaves with slow, heavy breaths (never in the sights).
    const heave = (1 - rig.ads) * woundedPosture(p).weight * Math.sin((tick / 30) * Math.PI * 2 * 0.42) * 0.011;
    rig.rifle.setLocalPosition(
      position.x +
        sway +
        lower * 0.06 +
        present * viewClipPose.x +
        sprint * (0.07 + Math.sin(source.phase) * 0.012) -
        charge.ready * 0.045 +
        charge.side * 0.016 -
        lift * 0.12,
      position.y +
        hipBob +
        heave -
        change.lower * 0.55 -
        lower * 0.12 +
        present * viewClipPose.y -
        throwLower * 0.15 -
        sprint * 0.09 +
        charge.ready * 0.11 +
        charge.bob * 0.006 +
        kick * feel.push * 0.12 -
        lift * 0.15,
      position.z +
        change.lower * 0.22 +
        present * viewClipPose.z +
        sprint * 0.05 +
        kick * feel.push -
        (melee?.thrust ?? 0) * 0.18 -
        charge.ready * 0.04 +
        charge.bob * 0.008,
    );
    rig.rifle.setLocalEulerAngles(
      -30 * change.lower +
        heave * 160 -
        24 * lower +
        present * viewClipPose.pitch -
        throwLower * 18 -
        sprint * 22 +
        charge.ready * 4 +
        charge.bob * 0.8 +
        kick * feel.rise -
        lift * 22,
      10 * lower + present * viewClipPose.yaw + charge.side + kick * feel.buzz * buzz * 0.9,
      20 * change.lower -
        28 * lower +
        present * viewClipPose.roll -
        sprint * 18 -
        charge.ready * 5 +
        charge.side * 1.2 +
        kick * feel.roll * buzz,
    );
    if (blade.x || blade.y || blade.z || blade.pitch || blade.roll) {
      const at = rig.rifle.getLocalPosition();
      rig.rifle.setLocalPosition(at.x + blade.x, at.y + blade.y, at.z + blade.z);
      rig.rifle.rotateLocal(blade.pitch, blade.yaw, blade.roll);
    }
    if (blade.eyePush) this.camera.translateLocal(0, 0, -blade.eyePush);
    if (blade.eyePitch || blade.eyeRoll) this.camera.rotateLocal(blade.eyePitch, 0, blade.eyeRoll);
    // A charge: the eye pounds with each stride and rolls with the run.
    if (charge.ready) {
      this.camera.translateLocal(0, charge.bob * 0.028, 0);
      this.camera.rotateLocal(0, 0, charge.side * 0.9);
    }
    // Weight: the weapon trails fast turns, carries on when a run stops, and
    // the eye and weapon dip on landing (presentation only; gone in the sights).
    const weight = stepViewWeight(
      (rig.weight ??= viewWeight()),
      {
        yaw: p.yaw,
        pitch: p.pitch,
        vx: p.vx,
        vz: p.vz,
        airborne: !!(p.hop || p.fall),
        landedAt: p.landedAt,
        tick,
        ads: rig.ads,
      },
      dt,
    );
    const held = rig.rifle.getLocalPosition();
    rig.rifle.setLocalPosition(held.x + weight.x, held.y + weight.y, held.z + weight.z);
    rig.rifle.rotateLocal(weight.pitch, weight.yaw, weight.roll);
    if (weight.eye) this.camera.translateLocal(0, weight.eye, 0);
    const eye = this.camera.getPosition();
    const muzzle = rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, 0.025, barrelEnd(p.weapon, p.weaponId)));
    const along = rig.rifle.forward;
    this.fpMuzzle = { at: { x: muzzle.x, y: muzzle.y, z: muzzle.z }, dir: { x: along.x, y: along.y, z: along.z } };
    const hot = p.weapon === "pistol" ? 0 : p.barrel.heat;
    this.showHeat(rig.heatGlow, hot, tick);
    if (hot > 0.18)
      this.fx().heat(
        {
          key: "first-person",
          at: this.fpMuzzle.at,
          dir: this.fpMuzzle.dir,
          length: 0.45,
          heat: hot,
          overheated: p.barrel.overheated,
          water: this.waterCooled(p.weaponId, false),
          near: true,
        },
        dt,
      );
    let needed = weaponPullback(eye, muzzle, this.camera.forward, (a, b) => this.ray(a, b), rig.ads);
    if (p.weapon === "serviceRifle") {
      // The real point of this rifle's bayonet, wherever its muzzle puts it.
      const { blade } = bayonetMount(weaponDesign(p)?.muzzle ?? -0.7);
      const tip = rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, blade.at[1], blade.at[2] - blade.size[1] / 2));
      needed = Math.max(
        needed,
        weaponPullback(eye, tip, this.camera.forward, (a, b) => this.ray(a, b), rig.ads),
      );
    }
    // Respond immediately toward cover, settle smoothly away; no clipping lag.
    rig.pullback = Math.max(needed, rig.pullback * Math.exp(-14 * dt));
    const weapon = rig.rifle.getLocalPosition();
    rig.rifle.setLocalPosition(weapon.x, weapon.y, weapon.z + rig.pullback);
    rig.bolt.setLocalPosition(source.bolt.getLocalPosition());
    rig.bolt.setLocalRotation(source.bolt.getLocalRotation());
    rig.magazine.setLocalScale(source.magazine.getLocalScale());
    rig.magazine.setLocalRotation(source.magazine.getLocalRotation());
    const toggle = rig.bolt.findByName("Luger toggle front link") as pc.Entity;
    if (toggle) toggle.setLocalRotation((source.bolt.findByName("Luger toggle front link") as pc.Entity).getLocalRotation());
    rig.reloadMagazine.setLocalScale(source.reloadMagazine.getLocalScale());
    this.showViewClips(rig, source, loading);
    // A thrust drives the shoulders forward with the rifle (the body lunges),
    // so both hands stay on it at full stretch.
    const lunge = blade.shoulders;
    rig.arms[0].shoulder.setLocalPosition(-0.22, -0.3, -0.12 + rig.pullback - lunge);
    // A throw or a raised fist leaves the rifle: that arm stays out of a wall's pull-back.
    rig.arms[1].shoulder.setLocalPosition(0.24, -0.3, -0.1 + (throwing ? 0 : rig.pullback * (1 - lift)) - lunge);
    // Now and then a hand loosens and settles again (src/grip-shift.ts).
    const gripStill =
      source.motion < 0.05 &&
      !loading &&
      !throwing &&
      !melee &&
      !charge.ready &&
      !change.active &&
      !lift &&
      tick - p.lastShotAt > 30 &&
      !boltMotion(p, tick) &&
      p.weapon !== "flamethrower";
    if (!gripStill || rig.gripSince === undefined) rig.gripSince = tick;
    const grip = gripShift(p.id, (tick - rig.gripSince) / 30, rig.ads > 0.5);
    if (grip) this.shiftGrip(rig, grip);
    const left = rig.rifle.getLocalTransform().transformPoint(rig.supportHand.getLocalPosition());
    this.poseArm(rig, 0, left, armLengths.upper, armLengths.forearm);
    let right = rig.rifle
      .getLocalTransform()
      .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
    if (grip) right.add(rig.rifle.getLocalRotation().transformVector(new pc.Vec3(0, -grip.drop, grip.drop * 0.6)));
    if (loading || boltMotion(p, tick)) {
      // Reuse the actual clip/bolt hand path in the new weapon's coordinate space.
      const hand = source.arms[1].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
      const local = source.rifle.getWorldTransform().clone().invert().transformPoint(hand);
      right = rig.rifle.getLocalTransform().transformPoint(local);
    }
    if (throwing) right.lerp(right, new pc.Vec3(throwing.hand.x, throwing.hand.y, throwing.hand.z), throwing.weight);
    if (gesture?.kind === "beckon") {
      const { sweep } = gesture;
      right.lerp(right, new pc.Vec3(0.36 - 0.19 * sweep, 0.015 + 0.04 * sweep, -0.49 + 0.15 * sweep), lift);
    } else if (gesture) {
      right.lerp(right, new pc.Vec3(0.24, 0.07 + 0.04 * gesture.punch, -0.45 - 0.08 * gesture.punch), lift);
    }
    rig.grenade.enabled = !!throwing?.held;
    rig.explosive.enabled = !p.throwAction?.smoke;
    rig.smoke.enabled = !!p.throwAction?.smoke;
    if (throwing?.held) rig.grenade.setLocalPosition(right.x, right.y + 0.035, right.z - 0.025);
    this.poseArm(rig, 1, right, armLengths.upper, armLengths.forearm);
    // The right hand's fingers follow the action: index on the trigger,
    // thumb and finger on the bolt knob, thumb down on a clip, round a grenade.
    if (rig.rightHand?.tags.has("hand-side:right")) {
      const cycling = boltMotion(p, tick),
        service = p.weapon === "serviceRifle";
      const wanted: HandPose = throwing?.held
        ? "grenade"
        : loading?.clip
          ? loading.clip.pressing
            ? "press"
            : "pinch"
          : loading
            ? service && loading.progress > 0.46 && loading.progress < 0.68
              ? "press"
              : service
                ? "pinch"
                : "grip"
            : gesture?.kind === "beckon" && lift > 0.35
              ? "beckon"
              : cycling && !gesture
                ? "pinch"
                : gesture || sprint > 0.5 || change.active || p.melee
                  ? "grip"
                  : "trigger";
      if (wanted !== rig.handPose) {
        rig.handPose = wanted;
        rig.rightHand.render!.meshInstances[0].mesh = this.modelMesh(`hand-right-view-${wanted}`, () =>
          gripHandGeometry("right", "view", wanted),
        );
      }
    }
    this.alignGripHand(rig, p, tick);
    if (gesture) this.poseGestureWrist(rig, gesture);
  }
  // Mud climbs a living soldier's legs; a fresh life starts clean.
  private showMud(p: Soldier, rig: SoldierRig, dt: number, wade: number) {
    const patches = rig.mudPatches;
    if (!patches?.length) return;
    if (p.hp <= 0) {
      rig.mudLevel = -1;
      return;
    }
    const level = (rig.mudLevel = gatherMud(Math.max(0, rig.mudLevel ?? 0), dt, this.map, rig.motion, wade, this.raining));
    // Redrawn in steps, so most frames touch no transform.
    const step = Math.floor(level * 40) / 40;
    if (rig.mudShown === step) return;
    rig.mudShown = step;
    const cover = mudCover(step);
    for (const patch of patches) {
      const c = patch.thigh ? cover.thigh : cover.shin;
      if (c <= 0) {
        patch.part.setLocalScale(0, 0, 0);
        continue;
      }
      patch.part.setLocalPosition(0, patch.bottom + (patch.height * c) / 2, 0);
      patch.part.setLocalScale(patch.scale.x, patch.scale.y * c, patch.scale.z);
    }
  }
  // Climbing out or vaulting in first person: the rifle swings down out of
  // view and both hands come up to plant on the ledge either side of the eye,
  // take the weight, and let go as the body goes over.
  // Capture the flag: both hands on the staff (src/flag-carry.ts), the
  // carrier's own weapon slung across his back. The left hand is the one
  // built on the weapon: it is borrowed for the staff and given back at the
  // next pose.
  private poseFlagCarry(rig: SoldierRig) {
    rig.rifle.setLocalPosition(0.05, 0.28, 0.24);
    rig.rifle.setLocalEulerAngles(72, 0, 28);
    const hands = bodyGrip.hands.map((up) => new pc.Vec3(...gripPoint(bodyGrip, up)));
    this.poseArm(rig, 0, hands[0], supportUpperLength, supportForearmLength);
    this.poseArm(rig, 1, hands[1], armLengths.upper, armLengths.forearm);
    this.gripStaff(rig, rig.upper.getRotation().clone().mul(staffRotation(bodyGrip.along)));
  }
  // Driving the patrol car or working its gun (src/sidecar-render.ts
  // handHolds): the rifle slung as a flag carrier's is, both hands on the
  // wheel's rim or the gun's grips. The passenger keeps his rifle.
  private poseCarHands(g: Game, p: Soldier, rig: SoldierRig) {
    const ride = rideOf(g, p),
      holds = ride && this.sidecarView?.handHolds(ride.bike.id, ride.seat);
    if (!holds) return;
    rig.rifle.setLocalPosition(0.05, 0.28, 0.24);
    rig.rifle.setLocalEulerAngles(72, 0, 28);
    const into = carHandFrame.copy(rig.upper.getWorldTransform()).invert();
    this.poseArm(rig, 0, into.transformPoint(holds[0], carHandLeft), supportUpperLength, supportForearmLength);
    this.poseArm(rig, 1, into.transformPoint(holds[1], carHandRight), armLengths.upper, armLengths.forearm);
    // Fists closed round a bar across the hands.
    const across = carHandAcross.sub2(holds[1], holds[0]).normalize();
    this.gripStaff(rig, carHandGrip.setFromDirections(pc.Vec3.UP, across));
  }
  // A soldier whose place in a patrol car changed is drawn stepping from
  // where he was last drawn to the new place (src/car-boarding.ts).
  private carStep(g: Game, p: Soldier, rig: SoldierRig, at: { x: number; y: number; z: number; yaw: number }, tick: number) {
    const ride = p.hp > 0 ? rideOf(g, p) : undefined,
      place = ride ? `${ride.bike.id}:${ride.seat}` : "";
    const seated = !!ride && ride.seat !== "gunner";
    if (p.hp <= 0) rig.carStep = undefined;
    else if (place !== rig.carPlace) {
      const placed = rig.placed,
        wasSeated = rig.carFrame ? rig.carFrame.seated > 0.5 : !!rig.carPlace && !rig.carPlace.endsWith(":gunner");
      const from =
        placed && Number.isFinite(placed.x) ? { x: placed.x, y: placed.y, z: placed.z, yaw: (-placed.yaw * Math.PI) / 180 } : undefined;
      rig.carStep = startCarStep(rig.carPlace, place, from, at, tick, wasSeated, seated);
    }
    rig.carPlace = place;
    rig.carFrame = rig.carStep ? carStepFrame(rig.carStep, at, tick) : undefined;
    if (!rig.carFrame) rig.carStep = undefined;
    return rig.carFrame;
  }
  // The leading leg comes up over the car's side, and the body bends a
  // little into the climb.
  private poseCarStep(rig: SoldierRig, frame: CarStepFrame) {
    const leg = rig.legs[1],
      lift = frame.leg;
    leg.hip.rotateLocal(62 * lift, 0, 0);
    leg.knee.rotateLocal(-85 * lift, 0, 0);
    rig.legs[0].knee.rotateLocal(-18 * lift, 0, 0);
    rig.body.rotateLocal(-10 * lift, 0, 0);
  }
  private gripStaff(rig: Pick<SoldierRig, "arms" | "supportHand" | "supportRest">, staff: pc.Quat) {
    rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
    rig.supportHand.setPosition(rig.arms[0].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0)));
    // The hand meshes are built in the weapon's frame, fingers round its
    // length (-z): turn that length onto the staff.
    const fist = staff.clone().mul(new pc.Quat().setFromEulerAngles(90, 0, 0));
    rig.supportHand.setRotation(fist);
    const right = rig.arms[1].elbow.findByName("hand") as pc.Entity | null;
    if (right?.tags.has("hand-side:right")) right.setRotation(fist);
  }
  /** A flag carrier's upper-body frame, while his full model is drawn (src/ctf-render.ts). */
  flagStaffFrame(id: number): pc.Mat4 | undefined {
    const rig = this.soldiers[id];
    if (!rig || rig.standIn || !rig.alive || !this.flagCarriers.has(id)) return undefined;
    return rig.upper.getWorldTransform();
  }
  /** The first-person frame, while the local carrier sees his own staff. */
  viewStaffFrame(): pc.Mat4 | undefined {
    const rig = this.firstPersonRig;
    return rig?.root.enabled && rig.flagStaff ? rig.root.getWorldTransform() : undefined;
  }
  private drawFlagHands(rig: FirstPersonRig, p: Soldier, tick: number) {
    rig.grenade.enabled = false;
    rig.pullback = 0;
    // Out of view, not scaled away (keeps the meshes in their batches).
    rig.rifle.setLocalPosition(0, -4, 0);
    const source = this.soldiers[this.localPlayerId];
    // The staff sways with the walk.
    const bob = Math.sin(source.phase) * source.motion * 0.012,
      dip = (Math.cos(source.phase * 2) - 1) * source.motion * 0.006;
    rig.flagStaff = true;
    rig.flagBob = [bob, dip];
    for (let i = 0; i < 2; i++) {
      rig.arms[i].shoulder.setLocalPosition(...viewGrip.shoulders![i]);
      const [x, y, z] = gripPoint(viewGrip, viewGrip.hands[i]);
      this.poseArm(rig, i, new pc.Vec3(x + bob, y + dip, z), armLengths.upper, armLengths.forearm);
    }
    this.gripStaff(rig, rig.root.getRotation().clone().mul(staffRotation(viewGrip.along)));
    if (rig.rightHand?.tags.has("hand-side:right") && rig.handPose !== "grip") {
      rig.handPose = "grip";
      rig.rightHand.render!.meshInstances[0].mesh = this.modelMesh(`hand-right-view-grip`, () => gripHandGeometry("right", "view", "grip"));
    }
    void p;
    void tick;
  }
  private drawMantleHands(rig: FirstPersonRig, p: Soldier, tick: number) {
    const m = p.mantle!,
      t = mantleProgress(m, tick),
      up = m.to.y > m.from.y;
    rig.grenade.enabled = false;
    rig.pullback = 0;
    // Out of view, not scaled away (keeps the meshes in their batches).
    rig.rifle.setLocalPosition(0, -4, 0);
    const reach = up ? smooth(t / 0.16) : smooth((t - 0.3) / 0.14);
    const release = up ? smooth((t - 0.62) / 0.16) : smooth((t - 0.74) / 0.14);
    const plant = reach * (1 - release);
    const toRoot = rig.root.getWorldTransform().clone().invert();
    const shoulders = [new pc.Vec3(-0.25, -0.58, 0.02), new pc.Vec3(0.27, -0.58, 0.02)];
    for (let i = 0; i < 2; i++) {
      rig.arms[i].shoulder.setLocalPosition(shoulders[i]);
      const side = i === 0 ? -1 : 1;
      // Palms a shoulder's width apart on the lip, just short of the edge.
      const edge = toRoot.transformPoint(
        new pc.Vec3(
          m.edge.x + Math.cos(m.yaw) * 0.27 * side - Math.sin(m.yaw) * 0.05,
          m.edge.y + 0.03,
          m.edge.z + Math.sin(m.yaw) * 0.27 * side + Math.cos(m.yaw) * 0.05,
        ),
      );
      // Keep the planted palms where the eye can see them, below the shoulders so
      // the forearms are seen from above: a body's lift can carry the eye well
      // above the ledge, and the view cuffs hide a hand seen down its forearm.
      edge.y = Math.max(-0.17, Math.min(-0.12, edge.y));
      edge.z = Math.max(-0.58, Math.min(-0.46, edge.z));
      edge.x = side * Math.min(Math.abs(edge.x), 0.13);
      // Hands come up from low beside the body, and drop back there after.
      const rest = new pc.Vec3(shoulders[i].x + side * 0.04, -0.48, -0.3);
      const hand = rest.clone().lerp(rest, edge, plant);
      // Pushing down, the arms lock out and the hands sink a little.
      hand.y -= 0.025 * plant * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.2) / 0.45)));
      this.poseArm(rig, i, hand, armLengths.upper, armLengths.forearm);
    }
    // The left hand lives on the rifle's fore-end: borrow it for the left
    // wrist, and give it back when the climb is over.
    rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
    const wrist = rig.arms[0].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
    rig.supportHand.setPosition(wrist);
    // Both hand meshes are built in the rifle's frame: hold them as if the
    // rifle pointed where the eye does, tipped down onto the ledge.
    const flat = rig.root
      .getRotation()
      .clone()
      .mul(new pc.Quat().setFromEulerAngles(-mantleHandTilt * plant, 0, 0));
    rig.supportHand.setRotation(flat.clone().mul(rig.supportRest.rotation));
    rig.rightHand?.setRotation(flat);
    if (rig.rightHand?.tags.has("hand-side:right") && rig.handPose !== "plant") {
      rig.handPose = "plant";
      rig.rightHand.render!.meshInstances[0].mesh = this.modelMesh(`hand-right-view-plant`, () =>
        gripHandGeometry("right", "view", "plant"),
      );
    }
  }
  // The first-person clips: how many rounds are on the one in the hand, and the
  // one standing in the guides as the thumb strips it and the bolt throws it out.
  private showViewClips(rig: FirstPersonRig, source: SoldierRig, loading: ReturnType<typeof reloadMotion>) {
    const clip = loading?.clip,
      carried = rig.carriedClip,
      seated = rig.seatedClip;
    if (carried) {
      const plan = loading?.plan;
      rig.reloadMagazine.setLocalScale(
        clip?.carrying ? source.reloadMagazineScale : clip ? pc.Vec3.ZERO : source.reloadMagazine.getLocalScale(),
      );
      const rounds = clip ? clip.rounds : 5,
        single = plan?.loading === "single",
        packet = plan?.loading === "enbloc";
      // The Berthier's packet wraps the cartridge heads; one Tankgewehr round has no clip at all.
      carried.bridge.setLocalScale(
        single
          ? pc.Vec3.ZERO
          : packet
            ? new pc.Vec3(carried.bridgeScale.x, carried.bridgeScale.y * 3.2, carried.bridgeScale.z * 1.25)
            : carried.bridgeScale,
      );
      carried.brass.forEach((b, i) => {
        b.setLocalScale(i < rounds ? carried.brassScale[i] : pc.Vec3.ZERO);
        const at = carried.brassAt[i];
        b.setLocalPosition(single ? 0 : at.x, at.y, at.z);
      });
    }
    if (!seated) return;
    const showing = !!clip && (!!clip.seated || clip.flick !== null);
    if (!showing) {
      seated.root.setLocalScale(0, 0, 0);
      return;
    }
    seated.root.setLocalScale(source.reloadMagazineScale);
    const strip = clip!.seated?.strip ?? 1,
      f = clip!.flick ?? 0;
    // Thrown up and out to the right, tumbling, by the bolt going forward.
    seated.root.setLocalPosition(seated.at.x + 0.16 * f, seated.at.y + 0.2 * f - 0.16 * f * f, seated.at.z - 0.03 * f);
    seated.root.setLocalRotation(seatedClipRotation);
    if (f) seated.root.rotateLocal(0, 0, -400 * f);
    seated.bridge.setLocalScale(seated.bridgeScale);
    // Stripped rounds slide down into the magazine (the clip's local +x) and are gone.
    seated.brass.forEach((b, i) => {
      const at = seated.brassAt[i];
      b.setLocalPosition(at.x + 0.06 * strip, at.y, at.z);
      b.setLocalScale(strip < 0.97 ? seated.brassScale[i] : pc.Vec3.ZERO);
    });
  }
  // Moves the dark patches onto the soldier's wounds when they change.
  private showWounds(p: Soldier, rig: SoldierRig) {
    const marks = p.woundMarks ?? [],
      patches = rig.woundPatches;
    if (!patches) return;
    let key = marks.length;
    for (const m of marks)
      key = key * 31 + (["chest", "stomach", "arms", "head", "legs"].indexOf(m.zone) * 4 + (m.side > 0 ? 2 : 0) + (m.front ? 1 : 0));
    if (rig.woundsShown === key) return;
    rig.woundsShown = key;
    patches.forEach((patch, i) => {
      const mark: WoundMark | undefined = marks[i];
      if (!mark) {
        patch.part.setLocalScale(0, 0, 0);
        return;
      }
      const place = markPlacement(mark);
      const parent = place.joint === "leg" ? rig.legs[mark.side < 0 ? 0 : 1].hip : rig.upper;
      if (patch.part.parent !== parent) patch.part.reparent(parent);
      patch.part.setLocalPosition(place.x, place.y, place.z);
      patch.part.setLocalEulerAngles(0, 0, place.roll);
      patch.part.setLocalScale(patch.scale);
    });
  }
  // Samples the ground every few tens of centimetres of travel and eases the
  // gait toward what it asks for. Stand-ins and soldiers out of view never get
  // here, so the cost is a handful of height samples per posed soldier.
  private groundShape(
    p: Soldier,
    rig: SoldierRig,
    x: number,
    z: number,
    dx: number,
    dz: number,
    distance: number,
    speed: number,
    dt: number,
  ) {
    const shape = (rig.groundShape ??= flatShape());
    if (!rig.alive || p.mantle || p.hop || p.fall || p.mountedGun !== undefined || p.sidecar !== undefined)
      return easeShape(shape, flatShape(), dt * 4);
    let ground = rig.ground;
    if (!ground || Math.hypot(x - ground.x, z - ground.z) > groundGaitRules.resample || distance >= 2) {
      const y = this.people[p.id].getPosition().y;
      ground = rig.ground = { ...groundGait(this.map, { x, y, z }, this.gaitFlood), x, z };
    }
    const moving = speed > 0.3 && distance > 0 && distance < 2;
    const dirX = moving ? dx / distance : Math.sin(p.yaw),
      dirZ = moving ? dz / distance : -Math.cos(p.yaw);
    const target = gaitShape(ground, dirX, dirZ, p.yaw);
    // Standing still the legs don't wade or brake; only the slope lean stays.
    if (!moving) {
      target.uphill = target.downhill = 0;
      target.cadence = 1;
    }
    return distance >= 2 ? Object.assign(shape, target) : easeShape(shape, target, dt);
  }
  private plantFeet(p: Soldier, rig: SoldierRig, dt: number, tick: number, teleported: boolean) {
    const root = this.people[p.id],
      at = root.getPosition(),
      distance = at.distance(this.camera.getPosition());
    // A rider's boots go with the car: nothing to plant on the ground.
    if (p.hp <= 0 || p.mantle || p.hop || p.fall || teleported || p.sidecar !== undefined) {
      rig.feetActive = false;
      rig.feet = undefined;
      return;
    }
    // Near soldiers fit each boot to the terrain; past that range the same
    // planted-foot gait runs on flat ground at the root, which costs no terrain
    // samples but still keeps every visible boot from skating.
    const near =
      (p.id === this.localPlayerId || distance < (rig.feetActive ? footRules.far : footRules.near)) &&
      Math.abs(supportHeight(at.x, at.z, this.map, at.y + 0.23) - at.y) <= 0.34;
    if (near !== rig.feetActive) rig.feet = undefined;
    rig.feetActive = near;
    rig.feet ??= [];
    const rootY = at.y,
      revision = this.map.destruction?.revision ?? 0,
      facing = rig.facing ?? p.yaw,
      shape = rig.groundShape ?? flatShape();
    for (let i = 0; i < 2; i++) {
      const other = rig.feet[1 - i];
      const result = updateFootContact(
        rig.feet[i],
        {
          x: at.x,
          z: at.z,
          rootY,
          yaw: p.yaw,
          facing,
          phase: rig.phase + i * Math.PI,
          cadence: rig.style.cadence * shape.cadence,
          wade: shape.wade,
          mud: shape.mud,
          motion: rig.motion,
          sprint: rig.sprint,
          crouch: rig.crouch,
          forward: rig.forward,
          sideways: rig.sideways,
          side: i ? 1 : -1,
          revision,
          dt,
          still: rig.still,
          turnSign: rig.standTurn?.sign,
          turnTo: rig.standTurn?.turning ? p.yaw : undefined,
          mayStep: !other || (other.stance && other.step === undefined),
        },
        near ? this.map : null,
      );
      footResults[i] = result;
      rig.feet[i] = result?.contact;
    }
    // Sink the hips just enough for the current stride to stay within reach.
    const position = rig.body.getLocalPosition(),
      gait = footCycle(rig.phase, rig.motion, rig.sprint, rig.crouch, rig.style.cadence * shape.cadence, shape.wade, shape.mud);
    // Mud: the body settles onto each boot as it goes in. Downhill the knees
    // stay bent to brake.
    let sink = shape.downhill * groundGaitRules.downhillSink * Math.min(1, rig.motion * 2);
    if (shape.mud > 0.01 && rig.motion >= 0.06)
      for (let i = 0; i < 2; i++) {
        const cycle = footCycle(
          rig.phase + i * Math.PI,
          rig.motion,
          rig.sprint,
          rig.crouch,
          rig.style.cadence * shape.cadence,
          shape.wade,
          shape.mud,
        ).cycle;
        if (cycle < 0.18) sink += Math.sin((cycle / 0.18) * Math.PI) * groundGaitRules.mudSink * shape.mud;
      }
    const hip = position.y - footRules.sole,
      dip = (rig.motion < 0.06 ? 0 : strideDip(gait.stride, hip) - strideDip(0, hip)) + sink;
    rig.strideDip = (rig.strideDip ?? dip) + (dip - (rig.strideDip ?? dip)) * (1 - Math.exp(-10 * dt));
    let low = 0;
    for (const r of footResults) if (r) low = Math.min(low, r.contact.y - footRules.sole - rootY);
    rig.body.setLocalPosition(
      position.x,
      position.y - rig.strideDip - 0.02 * rig.sprint * rig.motion + Math.max(-0.08, low * 0.35),
      position.z,
    );
    const inverse = legInverse.copy(rig.hips.getWorldTransform()).invert();
    // Heel strike, roll to the toe and toe off, and a runner's heel kick
    // (src/locomotion-pose.ts), on top of the planted contact.
    const rolling = rig.motion >= 0.06 && !rig.still,
      travelX = Math.sin(p.yaw) * rig.forward + Math.cos(p.yaw) * rig.sideways,
      travelZ = -Math.cos(p.yaw) * rig.forward + Math.sin(p.yaw) * rig.sideways;
    for (let i = 0; i < 2; i++) {
      const result = footResults[i];
      if (!result) continue;
      const leg = rig.legs[i],
        hip = leg.hip.getLocalPosition();
      const roll = rolling
        ? footRoll(rig.phase + i * Math.PI, rig.motion, rig.sprint, rig.crouch, rig.style.cadence * shape.cadence, shape.wade, shape.mud)
        : noRoll;
      const target = inverse.transformPoint(
        legTarget.set(result.contact.x - travelX * roll.back, result.contact.y + roll.raise, result.contact.z - travelZ * roll.back),
        legTarget,
      );
      const direction = legDirection.copy(target).sub(hip),
        distance = Math.max(0.06, Math.min(direction.length(), footRules.thigh + footRules.calf - 0.0005));
      direction.normalize();
      const bend = legBend.set(0, 0, -1);
      bend.sub(legScratch.copy(direction).mulScalar(bend.dot(direction))).normalize();
      const along = (footRules.thigh ** 2 - footRules.calf ** 2 + distance ** 2) / (2 * distance),
        height = Math.sqrt(Math.max(0, footRules.thigh ** 2 - along ** 2));
      const knee = legKnee.copy(hip).add(legScratch.copy(direction).mulScalar(along)).add(bend.mulScalar(height));
      const upper = legUpper.setFromDirections(pc.Vec3.DOWN, legScratch.copy(knee).sub(hip).normalize());
      const end = legScratch.copy(hip).add(direction.mulScalar(distance));
      const lower = legLower.setFromDirections(pc.Vec3.DOWN, end.sub(knee).normalize());
      leg.hip.setLocalRotation(upper);
      leg.knee.setLocalRotation(legInvert.copy(upper).invert().mul(lower));
      const foot = legFoot.setFromEulerAngles(
        (result.pitch * 180) / Math.PI + roll.pitch,
        (-result.contact.yaw * 180) / Math.PI,
        (result.roll * 180) / Math.PI,
      );
      leg.ankle.setLocalRotation(legInvert.copy(leg.knee.getRotation()).invert().mul(foot));
    }
  }
  private animateSoldier(p: Soldier, x: number, z: number, dt: number, tick: number, gesture?: CoopGesture) {
    const rig = this.soldiers[p.id],
      design = weaponDesign(p);
    rig.arms[0].shoulder.setLocalPosition(-0.27, 0.41, -0.12);
    const shoulderTarget =
      (p.weapon === "serviceRifle" || p.weapon === "machineGun") &&
      !p.reloadAt &&
      !p.mantle &&
      !p.melee &&
      p.throwUntil <= tick &&
      (p.command.aim || p.command.fire || tick - p.lastShotAt < 18)
        ? 1
        : 0;
    rig.shoulderReady = (rig.shoulderReady ?? 0) + (shoulderTarget - (rig.shoulderReady ?? 0)) * (1 - Math.exp(-14 * dt));
    rig.arms[1].shoulder.setLocalPosition(0.29 - 0.04 * rig.shoulderReady, 0.41 + 0.03 * rig.shoulderReady, 0.02 * rig.shoulderReady);
    let magazineVisible = true,
      carryingMagazine = false;
    const dx = x - rig.x,
      dz = z - rig.z;
    const distance = Math.hypot(dx, dz);
    // Animate actual travel, not requested velocity against a wall or a respawn jump.
    const moved = p.hp > 0 && rig.alive && !p.mantle && !p.hop && !p.fall && distance < 2 && p.sidecar === undefined ? distance : 0;
    const speed = moved / Math.max(dt, 0.001);
    const blend = 1 - Math.exp(-12 * dt);
    const travelForward = speed > 0.05 ? (dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw)) / Math.max(distance, 0.001) : 0;
    const travelSideways = speed > 0.05 ? (dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)) / Math.max(distance, 0.001) : 0;
    rig.forward += (travelForward - rig.forward) * blend;
    rig.sideways += (travelSideways - rig.sideways) * blend;
    const forward = rig.forward,
      sideways = rig.sideways;
    rig.x = x;
    rig.z = z;
    rig.alive = p.hp > 0;
    const wasStill = rig.motion < 0.04;
    rig.motion = rig.alive ? rig.motion + (Math.min(1, speed / 4.5) - rig.motion) * blend : 0;
    const sprint = p.command.sprint && !p.command.aim && !p.crouched ? Math.max(0, Math.min(1, (speed - 4) / 3)) : 0;
    rig.sprint = rig.alive ? rig.sprint + (sprint - rig.sprint) * blend : 0;
    const shape = this.groundShape(p, rig, x, z, dx, dz, distance, speed, dt);
    const cadence = rig.style.cadence * shape.cadence;
    if (wasStill && speed > 0.2 && distance < 2)
      rig.phase =
        Math.PI * footCycle(0, rig.motion, rig.sprint, rig.crouch, cadence, shape.wade, shape.mud).duty +
        (rig.style.side < 0 ? Math.PI : 0);
    rig.phase = (rig.phase + moved * gaitFrequency(rig.motion, rig.sprint, rig.crouch) * cadence) % (Math.PI * 2);
    const crouchTarget = p.crouched && !p.mantle && !p.hop && p.hp > 0 ? 1 : 0;
    rig.weight ??= movementWeight(p.yaw, rig.crouch);
    advanceMovementWeight(
      rig.weight,
      travelForward * speed,
      travelSideways * speed,
      p.yaw,
      crouchTarget,
      dt,
      distance >= 2 || !rig.alive || !!p.mantle || !!p.hop || !!p.fall,
    );
    const weight = rig.weight;
    rig.crouch = weight.crouch.value;
    const crouchDrop = crouchRules.drop * rig.crouch;
    const squatAngle = (Math.acos(clamp01((0.82 - crouchDrop) / 0.82)) * 180) / Math.PI;
    const stride = Math.sin(rig.phase) * rig.motion;
    const kick = recoilPulse(p, tick + 1);
    const ready = p.command.aim || p.command.fire || p.reloadAt > 0;
    // Pelvis rise and fall, side to side over the standing leg, the free
    // hip's drop and the pelvis swinging with the legs (src/locomotion-pose.ts).
    const gb = gaitBody(rig.phase, rig.motion, rig.sprint, rig.crouch, cadence);
    rig.body.setLocalPosition(
      -weight.side.value * 0.003 + gb.sway,
      0.94 - crouchDrop - (p.duckUntil > tick && !p.crouched ? 0.09 : 0) + gb.bob,
      weight.forward.value * 0.003,
    );
    // A runner banks into a curve like a cyclist, by the turn's sideways pull
    // (atan(v·ω/g)), scaled down and capped so it reads without toppling.
    const heading = speed > 1 ? Math.atan2(dx, -dz) : (rig.heading ?? p.yaw);
    const headingRate =
      rig.heading === undefined || distance >= 2
        ? 0
        : Math.atan2(Math.sin(heading - rig.heading), Math.cos(heading - rig.heading)) / Math.max(dt, 0.001);
    rig.heading = heading;
    rig.still = speed < 0.3;
    const leanTarget0 =
      rig.alive && speed > 3
        ? Math.max(-11, Math.min(11, ((Math.atan((speed * headingRate) / 9.81) * 180) / Math.PI) * 0.55)) * Math.min(1, (speed - 3) / 2.5)
        : 0;
    rig.turnLean = (rig.turnLean ?? 0) + (leanTarget0 - (rig.turnLean ?? 0)) * (1 - Math.exp(-6 * dt));
    // A wader rolls from hip to hip with each heavy step and leans into the
    // water; on a slope the body leans into the climb or back off the drop.
    const wadeRoll = Math.sin(rig.phase) * 3.5 * shape.wade * rig.motion;
    // Leaning into the run, harder at a sprint; a start pitches the body
    // forward into it and a hard stop throws it back over the braking feet.
    rig.body.setLocalEulerAngles(
      gaitLean(forward, rig.motion, rig.sprint, rig.crouch, weight.forward.value / 0.35) -
        8 * rig.crouch +
        shape.lean * (0.35 + 0.65 * Math.min(1, rig.motion * 2)) * (1 - 0.6 * rig.crouch),
      0,
      -sideways * rig.motion * 4 + weight.side.value + weight.turn.value * 0.15 - rig.turnLean + wadeRoll,
    );
    // Standing, the legs keep facing where the boots are planted until the aim
    // has turned past about 35 degrees, then step round after it.
    rig.standTurn ??= { legYaw: p.yaw, turning: false };
    advanceStandTurn(rig.standTurn, p.yaw, rig.motion < 0.06 && speed < 0.2 && rig.alive && p.sidecar === undefined, dt);
    const standTwist = Math.atan2(Math.sin(rig.standTurn.legYaw - p.yaw), Math.cos(rig.standTurn.legYaw - p.yaw));
    const hipsYaw =
      -Math.atan2(sideways, Math.abs(forward) + 0.001) * 40 * rig.motion + weight.turn.value * 1.5 - (standTwist * 180) / Math.PI;
    rig.facing = p.yaw - (hipsYaw * Math.PI) / 180;
    rig.hips.setLocalEulerAngles(0, hipsYaw + gb.hipYaw, gb.roll);
    // The torso takes part of the aim pitch, so a soldier firing uphill leans
    // back and one firing down into a trench bends over it. The rifle keeps the
    // exact aim; the lean eases out for reloads, throws, melee and climbing.
    const reloading = reloadMotion(p, tick);
    const leanTarget =
      p.mantle || p.hop || p.melee || p.throwUntil > tick
        ? 0
        : Math.max(-16, Math.min(18, ((weaponAim(p).pitch * 180) / Math.PI) * 0.4)) * (ready ? 1 : 0.5) * (1 - (reloading?.lower ?? 0));
    rig.aimLean = rig.alive ? (rig.aimLean ?? leanTarget) + (leanTarget - (rig.aimLean ?? leanTarget)) * (1 - Math.exp(-10 * dt)) : 0;
    const lean = rig.aimLean;
    const breath = Math.sin((tick / 30) * 1.7 + rig.style.phase);
    const idleTurn = Math.sin((tick / 30) * 0.65 + rig.style.phase) * rig.style.sway * (ready ? 0.25 : 1.6) * (1 - rig.motion);
    rig.upper.setLocalPosition(0, 0.08 + breath * 0.003 * (1 - rig.motion), 0);
    // The chest turns against the pelvis and stays level over the hip drop;
    // with the rifle up it holds steadier on the aim.
    rig.upper.setLocalEulerAngles(
      lean - kick * 2 * (feelFor(p)?.shoulder ?? 1) + breath * 0.35 * (1 - rig.motion) + gb.chestPitch,
      gb.chestYaw * (ready ? 0.3 : 1) * rig.style.sway + idleTurn + weight.turn.value * 0.3,
      gb.chestRoll * rig.style.sway,
    );
    for (let i = 0; i < rig.legs.length; i++) {
      const phase = rig.phase + i * Math.PI;
      const swing = Math.sin(phase) * (30 + 18 * rig.sprint) * rig.motion * (1 - 0.7 * rig.crouch);
      const bend = -Math.max(0, -Math.sin(phase)) * (38 + 24 * rig.sprint) * rig.motion * (1 - 0.65 * rig.crouch);
      const hip = squatAngle + swing,
        knee = -2 * squatAngle + bend;
      rig.legs[i].hip.setLocalEulerAngles(hip, 0, 0);
      rig.legs[i].knee.setLocalEulerAngles(knee, 0, 0);
      rig.legs[i].ankle.setLocalEulerAngles(rig.crouch > 0 ? -hip - knee + 8 * rig.crouch : -swing * 0.25 - bend * 0.35, 0, 0);
    }
    if (p.unarmed) {
      for (const [i, arm] of rig.arms.entries()) {
        const side = i === 0 ? -1 : 1;
        arm.shoulder.setLocalPosition(side * 0.29, 0.41, 0);
        arm.shoulder.setLocalEulerAngles(3 + breath, 0, side * 6);
        arm.elbow.setLocalEulerAngles(9, 0, 0);
      }
      return;
    }
    const armSwing = stride * (ready ? 3 : 16 + 12 * rig.sprint) * (1 - 0.6 * shape.wade);
    rig.arms[1].shoulder.setLocalEulerAngles(65 - rig.sprint * 12 - armSwing * 0.35, 0, -8);
    rig.arms[1].elbow.setLocalEulerAngles(25 + rig.sprint * 10, 0, 0);
    // Wading, the rifle is carried up out of the water.
    const carryHigh = shape.wade * (ready ? 0 : 1) * Math.min(1, rig.motion * 3);
    // Off the aim, a rifle rides at the low ready on the move and at the port
    // across the chest at a sprint; it comes up to the shoulder to fire.
    const longGun = p.weapon === "serviceRifle" || p.weapon === "rifle";
    const carry = advanceCarry(
      (rig.carry ??= { low: 0, port: 0 }),
      ready || tick - p.lastShotAt < 45 || !!p.melee || p.mountedGun !== undefined || !rig.alive,
      rig.motion,
      rig.sprint,
      longGun,
      dt,
    );
    const held = carryOffset(carry, rig.phase, rig.motion, rig.crouch),
      sprintDrop = longGun ? 0 : rig.sprint;
    rig.rifle.setLocalPosition(
      weaponMount.x + held.x,
      weaponMount.y - sprintDrop * 0.08 + rifleHeight(this.map) - 1.45 + 0.1 * carryHigh + held.y,
      weaponMount.z + kick * 0.09 * (feelFor(p)?.shoulder ?? 1) + held.z,
    );
    rig.rifle.setLocalEulerAngles(
      -sprintDrop * 20 +
        stride * 2 +
        ((weaponAim(p).pitch * 180) / Math.PI - lean) * (1 - carry.low - carry.port) +
        kick * 5 * (feelFor(p)?.shoulder ?? 1),
      (p.recoilYaw * 180) / Math.PI,
      p.reloadAt ? 12 : 0,
    );
    if (carry.low + carry.port > 0.001)
      rig.rifle.setLocalRotation(carryTurn.copy(rig.rifle.getLocalRotation()).mul(carryRotation(held, carryStep)));
    const landing = Math.max(0, Math.min(1, 1 - (tick - p.landedAt) / 7));
    if (p.hop || p.fall || landing > 0) {
      const flight = p.hop ? Math.max(0, Math.min(1, (tick - p.hop.startTick) / ((30 * 2 * hopSpeed) / hopGravity))) : 0;
      const tuck = p.hop ? Math.sin(flight * Math.PI) : p.fall ? Math.min(0.45, -p.fall.velocity / 16) : Math.sin(landing * Math.PI) * 0.55;
      rig.body.setLocalPosition(0, 0.94 - crouchDrop - (p.hop || p.fall ? 0.025 : 0.1) * tuck, 0);
      rig.body.setLocalEulerAngles(-8 * rig.crouch - 7 * tuck, 0, 0);
      rig.hips.setLocalEulerAngles(0, 0, 0);
      for (let i = 0; i < 2; i++) {
        rig.legs[i].hip.setLocalEulerAngles(squatAngle + (i === 0 ? 38 : 28) * tuck, 0, 0);
        rig.legs[i].knee.setLocalEulerAngles(-2 * squatAngle + (i === 0 ? -70 : -55) * tuck, 0, 0);
        rig.legs[i].ankle.setLocalEulerAngles(squatAngle + 30 * tuck, 0, 0);
      }
    }
    if (p.mantle) this.poseMantle(rig, p.mantle, tick);
    if (carry.low + carry.port > 0.01) this.keepCarryInReach(rig, design?.trigger);
    if ((this.map.terrain || carry.low + carry.port > 0.01) && !p.mantle) {
      const trigger = rig.rifle
        .getLocalTransform()
        .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
      this.poseArm(rig, 1, trigger, armLengths.upper, armLengths.forearm);
    }
    const loading = reloadMotion(p, tick);
    if (loading && !p.mantle && p.throwUntil <= tick) {
      const { progress: t, lower } = loading;
      rig.rifle.setLocalPosition(
        weaponMount.x - 0.05 * lower,
        0.36 - 0.14 * lower + rifleHeight(this.map) - 1.45,
        weaponMount.z + 0.15 * lower,
      );
      rig.rifle.setLocalEulerAngles(-24 * lower - lean, 10 * lower, -28 * lower);
      const trigger = rig.rifle
        .getLocalTransform()
        .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
      const service = p.weapon === "serviceRifle";
      const feed = design?.feed ? new pc.Vec3(...design.feed) : null;
      if (feed && design?.reload === "revolver") {
        const pivot = new pc.Vec3(...design.actionOrigin);
        feed.sub(pivot);
        new pc.Quat().setFromEulerAngles(55 * loading.lower, 0, 0).transformVector(feed, feed);
        feed.add(pivot);
      }
      const well = rig.rifle
        .getLocalTransform()
        .transformPoint(feed ?? (service ? new pc.Vec3(0.025, 0.16, 0.06) : new pc.Vec3(0.025, -0.23, 0.14)));
      const belt = new pc.Vec3(0.23, 0.02, -0.27);
      const bolt = rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(0.1, 0.08, 0.22));
      const anchor = { trigger, bolt, belt, feed: well };
      const keys = loading.plan
        ? loading.plan.keys.map((k) => ({
            t: k.t,
            contact: k.contact,
            p:
              k.offset && (k.at === "feed" || k.at === "bolt")
                ? rig.rifle
                    .getLocalTransform()
                    .transformPoint((k.at === "feed" ? feed! : new pc.Vec3(0.1, 0.08, 0.22)).clone().add(new pc.Vec3(...k.offset)))
                : k.offset
                  ? anchor[k.at].clone().add(new pc.Vec3(...k.offset))
                  : anchor[k.at],
          }))
        : service
          ? [
              { t: 0, p: trigger },
              { t: 0.14, p: bolt, contact: true },
              { t: 0.32, p: belt },
              { t: 0.48, p: well, contact: true },
              { t: 0.65, p: well.clone().add(new pc.Vec3(0, -0.09, 0)), contact: true },
              { t: 0.84, p: bolt, contact: true },
              { t: 1, p: trigger },
            ]
          : [
              { t: 0, p: trigger },
              { t: 0.18, p: well },
              { t: 0.4, p: belt },
              { t: 0.64, p: well, contact: true },
              { t: 0.79, p: bolt },
              { t: 1, p: trigger },
            ];
      const sampled = handlingPath(keys, t),
        hand = new pc.Vec3(sampled.x, sampled.y, sampled.z);
      if ((design?.reload === "tube" || design?.reload === "revolver") && t > 0.2 && t < 0.78) {
        const stroke = (((t - 0.2) / 0.58) * (design.reload === "tube" ? 5 : 6)) % 1;
        hand.lerp(belt, well, smooth(Math.min(1, stroke * 2)) * (1 - smooth(Math.max(0, (stroke - 0.8) * 5))));
      }
      this.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
      magazineVisible = !loading.removed;
      carryingMagazine = loading.carrying;
    }
    const cycling = boltMotion(p, tick);
    const ease = (v: number) => smooth(clamp01(v));
    const clipBoltPose = loading?.plan ? clipBolt(loading.plan, loading.progress) : null;
    const boltLift = clipBoltPose
      ? clipBoltPose.lift
      : loading && p.weapon === "serviceRifle"
        ? ease(loading.progress / 0.12) * (1 - ease((loading.progress - 0.78) / 0.16))
        : (cycling?.lift ?? 0);
    const boltPull = clipBoltPose
      ? clipBoltPose.pull
      : loading && p.weapon === "serviceRifle"
        ? ease((loading.progress - 0.1) / 0.12) * (1 - ease((loading.progress - 0.73) / 0.15))
        : (cycling?.pull ?? 0);
    const origin = design?.actionOrigin ?? [0.05, 0.045, 0.13];
    rig.bolt.setLocalPosition(origin[0], origin[1], origin[2] + boltPull * (design?.travel ?? 0.13));
    rig.bolt.setLocalEulerAngles(0, 0, (design?.lift ?? 65) * boltLift);
    if (design?.kind === "pistol") {
      const kick = recoilPulse(p, tick),
        rack = loading ? Math.sin(Math.PI * clamp01((loading.progress - 0.73) / 0.2)) : 0;
      if (design.family === "webley") {
        rig.bolt.setLocalEulerAngles(55 * (loading?.lower ?? 0), 0, 0);
        rig.magazine.setLocalEulerAngles(90, 0, 0);
        rig.magazine.rotateLocal(0, (8 - p.ammo) * 60, 0);
      } else {
        rig.bolt.setLocalPosition(origin[0], origin[1], origin[2] + design.travel * Math.max(kick, rack));
        rig.bolt.setLocalEulerAngles(design.family === "luger" ? 40 * Math.max(kick, rack) : 0, 0, 0);
        if (design.family === "luger")
          (rig.bolt.findByName("Luger toggle front link") as pc.Entity).setLocalEulerAngles(-80 * Math.max(kick, rack), 0, 0);
      }
    } else if (design?.kind === "machineGun" && loading) {
      const rack = Math.sin(Math.PI * clamp01((loading.progress - 0.74) / 0.2));
      rig.bolt.setLocalPosition(origin[0], origin[1], origin[2] + rack * design.travel);
      if (design.reload === "belt") rig.bolt.setLocalEulerAngles(-60 * loading.lower, 0, 0);
    }
    if (cycling && !p.mantle && p.throwUntil <= tick) {
      rig.rifle.rotateLocal(-5 * cycling.reach, 0, -6 * cycling.reach);
      const hand = rig.rifle
        .getLocalTransform()
        .transformPoint(
          rig.bolt
            .getLocalTransform()
            .transformPoint(new pc.Vec3(...((design?.boltGrip ?? [boltGrip.x, boltGrip.y, boltGrip.z]) as [number, number, number]))),
        );
      this.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm, cycling.reach);
    }
    const throwing = !p.mantle ? throwBody(p, tick) : null;
    if (throwing) {
      // Rifle down in the left hand; the body winds up and comes through.
      rig.body.rotateLocal(throwing.lean * throwing.weight, 0, 0);
      rig.upper.rotateLocal(0, throwing.twist * throwing.weight, 0);
      rig.rifle.setLocalEulerAngles(-30, 0, 15);
      rig.arms[1].shoulder.setLocalEulerAngles(throwing.shoulder, 0, -15);
      rig.arms[1].elbow.setLocalEulerAngles(throwing.elbow, 0, 0);
    }
    rig.heldGrenade?.setLocalScale(throwing?.held ? pc.Vec3.ONE : pc.Vec3.ZERO);
    if (p.melee && p.hp > 0 && !p.mantle) {
      const pose = meleePose(p.melee, tick);
      const charge = chargePresentation(p, tick, rig.phase, rig.motion);
      const butt = p.melee.kind === "butt";
      rig.body.rotateLocal(pose.lean, 0, 0);
      rig.upper.rotateLocal(0, -8 * pose.ready + 12 * pose.thrust, 0);
      rig.arms[0].shoulder.setLocalPosition(-0.27, 0.41, -0.12 - 0.13 * pose.thrust);
      rig.arms[1].shoulder.setLocalPosition(0.29, 0.41, -0.13 * pose.thrust);
      rig.rifle.setLocalPosition(
        weaponMount.x - (butt ? 0.1 : 0.02) * pose.ready + charge.side * 0.012,
        weaponMount.y +
          rifleHeight(this.map) -
          1.45 +
          (p.melee.kind === "charge" ? 0.08 : -0.04) * pose.ready +
          charge.ready * 0.04 +
          charge.bob * 0.006,
        weaponMount.z + 0.1 * pose.ready - 0.13 * pose.thrust + charge.bob * 0.008,
      );
      rig.rifle.setLocalEulerAngles(
        (p.melee.kind === "charge" ? 8 * pose.ready : 0) + charge.bob * 0.8,
        (butt ? 60 * pose.ready + 35 * pose.thrust : 0) + charge.side,
        -8 * pose.ready + charge.side * 1.2,
      );
      // The lunge or butt-stroke itself (src/melee-pose.ts).
      const drive = meleeBody(p.melee, tick);
      if (drive.ahead || drive.lean || drive.twist) {
        const at = rig.body.getLocalPosition();
        rig.body.setLocalPosition(at.x, at.y - drive.drop, at.z - drive.ahead);
        rig.body.rotateLocal(-drive.lean, 0, 0);
        rig.upper.rotateLocal(0, drive.twist, 0);
        const gun = rig.rifle.getLocalPosition();
        rig.rifle.setLocalPosition(gun.x, gun.y + drive.rifleLift, gun.z - drive.reach);
        rig.rifle.rotateLocal(drive.riflePitch, drive.rifleYaw, 0);
      }
      const hand = rig.rifle
        .getLocalTransform()
        .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
      this.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
      carryingMagazine = false;
    }
    // Struck in melee: rocked back from the blow, rifle knocked across the chest.
    const parry = p.hp > 0 && !p.mantle ? parryFlinch(tick - p.staggerAt) : null;
    if (parry) {
      const at = rig.body.getLocalPosition();
      rig.body.setLocalPosition(at.x, at.y, at.z + parry.back);
      rig.body.rotateLocal(parry.pitch, 0, parry.roll);
      rig.upper.rotateLocal((-4 * parry.pitch) / 12, parry.twist, 0);
      const gun = rig.rifle.getLocalPosition();
      rig.rifle.setLocalPosition(gun.x, gun.y + parry.rifleLift, gun.z);
      rig.rifle.rotateLocal(0, 0, parry.rifleRoll);
      const trigger = rig.rifle
        .getLocalTransform()
        .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
      this.poseArm(rig, 1, trigger, armLengths.upper, armLengths.forearm);
    }
    if (p.hp > 0 && !p.mantle && !p.hop) {
      const { brace, side } = combatReactionPose(p, tick);
      rig.upper.rotateLocal(12 * brace, 0, side * 5 * brace);
    }
    // Hit: the chest turns away from the round, the body stumbles from it, a
    // leg buckles or a blast knocks the soldier back into a crouch. The feet
    // stay planted (plantFeet below bends the knees to suit).
    const wounded = p.hp > 0 && !p.mantle && !p.hop && !p.fall ? woundedPosture(p) : null;
    if (wounded) {
      const flinch = hitFlinch(p.lastHit, tick);
      if (flinch.drop || flinch.twist || flinch.pitch) {
        const at = rig.body.getLocalPosition();
        rig.body.setLocalPosition(at.x, at.y - flinch.drop, at.z);
        rig.body.rotateLocal(flinch.pitch, 0, -flinch.roll);
        rig.upper.rotateLocal(flinch.upper, flinch.twist, 0);
      }
    }
    // Badly hurt: hunched over the wound, and a limp on a wounded leg, the
    // body dropping onto it each time it takes the weight.
    if (wounded?.weight) {
      const w = wounded.weight;
      rig.body.rotateLocal(-5 * w, 0, 0);
      rig.upper.rotateLocal(-4 * w, wounded.side * 5 * w, 0);
      if (wounded.limp && rig.motion > 0.06) {
        const leg = footCycle(
          rig.phase + (wounded.limp < 0 ? 0 : Math.PI),
          rig.motion,
          rig.sprint,
          rig.crouch,
          cadence,
          shape.wade,
          shape.mud,
        );
        if (leg.stance) {
          const load = Math.sin(Math.min(1, leg.cycle / leg.duty) * Math.PI) * w * Math.min(1, rig.motion * 2);
          const at = rig.body.getLocalPosition();
          rig.body.setLocalPosition(at.x, at.y - 0.05 * load, at.z);
          rig.body.rotateLocal(0, 0, -wounded.limp * 5 * load);
        }
      }
    }
    // The free hand goes to the wound while the rifle isn't in use.
    const handTarget =
      wounded?.weight &&
      wounded.zone &&
      !(wounded.zone === "arms" && wounded.side < 0) &&
      !ready &&
      !reloading &&
      p.throwUntil <= tick &&
      rig.sprint < 0.3 &&
      !p.melee &&
      !gesture &&
      p.mountedGun === undefined &&
      !periscopeLift(p)
        ? 1
        : 0;
    rig.woundHand = (rig.woundHand ?? 0) + (handTarget - (rig.woundHand ?? 0)) * (1 - Math.exp(-6 * dt));
    this.showWounds(p, rig);
    this.showMud(p, rig, dt, shape.wade);
    // Keep all actor renderers in their batches. Visibility is an animated
    // transform, using the ordinary bind pose captured before the first draw.
    rig.magazine.setLocalScale(magazineVisible ? rig.magazineScale : pc.Vec3.ZERO);
    rig.reloadMagazine.setLocalScale(carryingMagazine ? rig.reloadMagazineScale : pc.Vec3.ZERO);
    const change = switchPose(p, tick);
    if (change.active && !p.mantle) {
      const position = rig.rifle.getLocalPosition();
      rig.rifle.setLocalPosition(position.x, position.y - change.lower * 0.25, position.z + change.lower * 0.1);
      rig.rifle.rotateLocal(-25 * change.lower, 0, 15 * change.lower);
      const hand = rig.rifle
        .getLocalTransform()
        .transformPoint(new pc.Vec3(...((design?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
      this.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
    }
    if (rig.shoulderReady && this.map.terrain && !loading && !cycling && !p.mantle && !p.melee && p.throwUntil <= tick) {
      const position = rig.rifle.getLocalPosition().clone(),
        shift = 0.018 * rig.shoulderReady;
      const grip = rig.rifle.getLocalTransform().transformPoint(rig.supportHand.getLocalPosition());
      grip.x += shift;
      if (grip.distance(rig.arms[0].shoulder.getLocalPosition()) < supportUpperLength + supportForearmLength - 0.005) {
        rig.rifle.setLocalPosition(position.x + shift, position.y, position.z);
        this.poseArm(
          rig,
          1,
          rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(...((design?.trigger ?? [0, -0.03, 0.14]) as [number, number, number]))),
          armLengths.upper,
          armLengths.forearm,
        );
      }
    }
    // A raised periscope rifle rides above the head: the hands hold the frame
    // below it, the right on the lower grip and the left on the upright.
    const raisedBy = !p.mantle && !p.melee ? periscopeLift(p) : 0;
    if (raisedBy > 0.01) {
      const position = rig.rifle.getLocalPosition();
      rig.rifle.setLocalPosition(position.x, position.y + raisedBy, position.z);
      this.poseArm(rig, 1, rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(0, -1.0, 0.14)), armLengths.upper, armLengths.forearm);
    }
    if (gesture) {
      const { lift } = gesture;
      const position = rig.rifle.getLocalPosition();
      rig.rifle.setLocalPosition(position.x - 0.1 * lift, position.y - 0.13 * lift, position.z + 0.04 * lift);
      rig.rifle.rotateLocal(-24 * lift, 0, 12 * lift);
      rig.upper.rotateLocal(0, -7 * lift, -4 * lift);
      const trigger = rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(...(design?.trigger ?? [0, -0.03, 0.14])));
      const raised =
        gesture.kind === "beckon"
          ? new pc.Vec3(0.49 - 0.31 * gesture.sweep, 0.76 + 0.07 * gesture.sweep, -0.35 + 0.18 * gesture.sweep)
          : new pc.Vec3(0.42, 0.86 + 0.1 * gesture.punch, -0.24 - 0.09 * gesture.punch);
      const hand = trigger.lerp(trigger, raised, lift);
      this.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
    }
    this.poseIdleLife(
      p,
      rig,
      tick,
      dt,
      !ready && !reloading && !loading && !cycling && !gesture && !raisedBy && !change.active && !wounded?.weight,
    );
    if (distance < 40)
      this.poseGripShift(
        p,
        rig,
        tick,
        !reloading && !loading && !cycling && !gesture && !raisedBy && !change.active && !wounded?.weight,
        !!ready,
      );
    this.plantFeet(p, rig, dt, tick, distance >= 2);
    this.attachSupportArm(rig);
    if (raisedBy > 0.01)
      this.poseArm(
        rig,
        0,
        rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(0, -0.62, -0.02)),
        supportUpperLength,
        supportForearmLength,
      );
    else this.alignGripHand(rig, p, tick);
    if (wounded && rig.woundHand > 0.01) {
      const side = wounded.side,
        zone = wounded.zone;
      const press =
        zone === "chest"
          ? woundPress.set(side * 0.1, 0.32, -0.21)
          : zone === "arms"
            ? woundPress.set(0.25, 0.34, -0.08)
            : zone === "legs"
              ? woundPress.set(side * 0.15, -0.08, -0.17)
              : woundPress.set(side * 0.09, 0.1, -0.22);
      this.poseArm(rig, 0, press, supportUpperLength, supportForearmLength, rig.woundHand);
    }
    if (gesture) this.poseGestureWrist(rig, gesture);
  }
  private ragdollPose(p: Soldier) {
    const rig = this.soldiers[p.id],
      root = this.people[p.id];
    const parts: RagdollPart[] = [];
    const bindings = new Map<pc.Entity, string>([
      [rig.body, "pelvis"],
      [rig.hips, "pelvis"],
      [rig.upper, "torso"],
      [rig.rifle, "weapon"],
      [rig.supportHand, "left forearm"],
    ]);
    const right = rig.upper.getWorldTransform().transformVector(pc.Vec3.RIGHT).normalize();
    const up = rig.upper.getWorldTransform().transformVector(pc.Vec3.UP).normalize();
    const hipCenter = rig.hips.getPosition().clone();
    parts.push({
      name: "pelvis",
      position: hipCenter,
      rotation: rig.hips.getRotation().clone(),
      mass: 11,
      shape: "box",
      size: new pc.Vec3(0.2, 0.12, 0.14),
    });
    parts.push({
      name: "torso",
      position: rig.upper.getWorldTransform().transformPoint(new pc.Vec3(0, 0.22, 0.045)),
      rotation: rig.upper.getRotation().clone(),
      mass: 24,
      shape: "box",
      size: new pc.Vec3(0.24, 0.25, 0.245),
      parent: "pelvis",
      anchor: hipCenter.clone().add(up.clone().mulScalar(0.13)),
      axis: up,
      swing: 25,
      twist: 20,
    });
    const head = root.findByName("head") as pc.Entity;
    parts.push({
      name: "head",
      position: head.getPosition().clone().add(up.clone().mulScalar(0.06)),
      rotation: head.getRotation().clone(),
      mass: 5,
      shape: "capsule",
      size: new pc.Vec3(0.18, 0.42, 0),
      parent: "torso",
      anchor: head.getPosition().clone().sub(up.clone().mulScalar(0.17)),
      axis: up,
      swing: 45,
      twist: 50,
    });
    const segment = (name: string, a: pc.Vec3, b: pc.Vec3, radius: number, mass: number, parent: string, hinge?: [number, number]) => {
      const direction = b.clone().sub(a),
        length = direction.length();
      direction.normalize();
      parts.push({
        name,
        position: a.clone().lerp(a, b, 0.5),
        rotation: new pc.Quat().setFromDirections(pc.Vec3.UP, direction),
        mass,
        shape: "capsule",
        size: new pc.Vec3(radius, length, 0),
        parent,
        anchor: a.clone(),
        axis: hinge ? right : direction,
        hinge,
        swing: parent === "torso" ? 80 : 50,
        twist: 30,
      });
    };
    for (let i = 0; i < 2; i++) {
      const side = i ? "right" : "left",
        arm = rig.arms[i],
        leg = rig.legs[i];
      const shoulder = arm.shoulder.getPosition().clone(),
        elbow = arm.elbow.getPosition().clone();
      const wrist = arm.elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
      segment(`${side} upper arm`, shoulder, elbow, 0.075, 2.5, "torso");
      segment(`${side} forearm`, elbow, wrist, 0.065, 1.5, `${side} upper arm`, [-5, 125]);
      bindings.set(arm.shoulder, `${side} upper arm`);
      bindings.set(arm.elbow, `${side} forearm`);
      const hip = leg.hip.getPosition().clone(),
        knee = leg.knee.getPosition().clone(),
        ankle = leg.ankle.getPosition().clone();
      segment(`${side} thigh`, hip, knee, 0.1, 8, "pelvis");
      segment(`${side} calf`, knee, ankle, 0.08, 5, `${side} thigh`, [-125, 5]);
      parts.push({
        name: `${side} foot`,
        position: leg.ankle.getWorldTransform().transformPoint(new pc.Vec3(0, -0.04, -0.065)),
        rotation: leg.ankle.getRotation().clone(),
        mass: 1,
        shape: "box",
        size: new pc.Vec3(0.09, 0.065, 0.13),
        parent: `${side} calf`,
        anchor: ankle,
        axis: right,
        swing: 25,
        twist: 15,
      });
      bindings.set(leg.hip, `${side} thigh`);
      bindings.set(leg.knee, `${side} calf`);
      bindings.set(leg.ankle, `${side} foot`);
    }
    const wrist = rig.arms[1].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
    if (rifleShown(rig))
      parts.push({
        name: "weapon",
        position: rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, -0.03, -0.2)),
        rotation: rig.rifle.getRotation().clone(),
        mass: 4,
        shape: "box",
        size: new pc.Vec3(0.045, 0.07, 0.7),
        parent: "right forearm",
        anchor: wrist,
        axis: rig.rifle.getWorldTransform().transformVector(pc.Vec3.FORWARD).normalize(),
        swing: 65,
        twist: 55,
      });
    return { parts, bindings, head: head.getPosition().clone(), up };
  }
  // A body whose ragdoll time is up stays where it lies as a settled body,
  // if its kit has a stand-in; otherwise it leaves a helmet or rifle there.
  private settleCasualty(c: (typeof this.casualties)[number]) {
    const s = c.settle;
    if (!s || s.pelvis < 0 || s.torso < 0) return;
    c.ragdoll.read();
    const bone = (i: number) => ({ position: c.ragdoll.positions[i].clone(), rotation: c.ragdoll.rotations[i].clone() });
    const pelvis = bone(s.pelvis);
    const at = { x: pelvis.position.x, y: pelvis.position.y, z: pelvis.position.z };
    if (this.distantSoldiers?.has(s.key)) {
      const pieces = settledPieces(pelvis, bone(s.torso), groundHeight(at.x, at.z, this.map), 0.08 + (s.seed % 7) * 0.03);
      (this.settled ??= []).push({ key: s.key, ...pieces });
      if (this.settled.length > settledRules.max) this.settled.shift();
      this.soldierStats.settled++;
      const kit = droppedKitFor(s.seed, at, s.helmet);
      if (kit) this.dropKit(kit);
    } else {
      const kit = droppedKitFor(s.seed, at, s.helmet, true);
      if (kit) this.dropKit(kit);
    }
  }
  private dropKit(kit: DroppedKit) {
    (this.droppedKit ??= []).push(kit);
    if (this.droppedKit.length > settledRules.kit) this.droppedKit.shift();
    this.droppedKitDirty = true;
  }
  // Settled bodies join this frame's stand-in instances; dropped kit is
  // rebuilt only when it changes.
  private drawSettled() {
    if (this.distantSoldiers)
      for (const body of this.settled ?? []) this.distantSoldiers.addPosed(body.key, body.torso, body.left, body.right);
    if (!this.droppedKitDirty || !this.app.graphicsDevice) return;
    this.droppedKitDirty = false;
    this.droppedKitEntity?.destroy();
    this.droppedKitEntity = undefined;
    if (!this.droppedKit?.length) return;
    const data = backdropBoxMesh(droppedKitBoxes(this.droppedKit, (x, z) => groundHeight(x, z, this.map)));
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setColors(data.colors);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const entity = this.joint("dropped kit", this.app.root);
    const instance = new pc.MeshInstance(mesh, this.paintedMaterial(), entity);
    instance.castShadow = false;
    entity.addComponent("render", { meshInstances: [instance], castShadows: false });
    this.droppedKitEntity = entity;
  }
  private releaseCasualty(c: (typeof this.casualties)[number]) {
    c.ragdoll.destroy();
    c.entity.destroy();
  }
  // Knees give and the body drops and twists away from the hit. The ragdoll
  // starts from this pose once the fall has played (`fallReady`).
  private poseDeathFall(p: Soldier, rig: SoldierRig, age: number, lieDown: boolean) {
    if (rig.settled) return;
    const hit = this.deathHits.get(p.id);
    const local = hit ? this.people[p.id].getRotation().clone().invert().transformVector(hit) : pc.Vec3.ZERO;
    const style = rig.deathStyle ?? "fall";
    const fall = deathFall(lieDown ? age : Math.min(age, deathStyleTicks[style].fall), local, style);
    rig.body.setLocalPosition(0, 0.94 - fall.drop, fall.back);
    rig.body.setLocalEulerAngles(fall.pitch, fall.yaw, fall.roll);
    rig.hips.setLocalEulerAngles(0, 0, 0);
    rig.upper.setLocalEulerAngles(fall.slump, fall.twist, 0);
    for (const leg of rig.legs) {
      leg.hip.setLocalEulerAngles(fall.hip, 0, 0);
      leg.knee.setLocalEulerAngles(fall.knee, 0, 0);
      leg.ankle.setLocalEulerAngles(fall.ankle, 0, 0);
    }
    // The rifle sags out of the aim, still in the left hand.
    rig.rifle.setLocalEulerAngles(-35 * fall.arm, 0, 20 * fall.arm);
    rig.arms[1].shoulder.setLocalEulerAngles(65 - 45 * fall.arm, 0, -8);
    rig.arms[1].elbow.setLocalEulerAngles(25 - 15 * fall.arm, 0, 0);
    this.attachSupportArm(rig);
    if (fall.fallen) rig.fallReady = true;
    if (lieDown ? fall.lying : fall.fallen) rig.settled = true;
  }
  // Down and bleeding, dragging a comrade, or kneeling to bandage one
  // (src/downed-pose.ts): laid over the ordinary pose.
  // Says whether the soldier's weapon lies on the ground.
  private poseCasualtyCare(g: Game, p: Soldier, rig: SoldierRig, tick: number, dt: number): boolean {
    const rescuer = p.downed?.rescuer !== undefined ? g.players[p.downed.rescuer] : undefined;
    const dragged = !!rescuer?.tending?.dragging && rescuer.tending.target === p.id;
    rig.crawl = ((rig.crawl ?? 0) + Math.hypot(p.vx, p.vz) * dt * 6) % (Math.PI * 2);
    const party = g.stretchers?.parties.length ? partyOf(g, p) : undefined;
    const lifted = party?.liftedAt !== undefined;
    const pose = p.downed
      ? downedPose(p, tick, rig.crawl, dragged, lifted ? stretcherHeight : undefined)
      : party && lifted
        ? bearerPose(party.front === p.id)
        : p.tending
          ? rescuerPose(p, tick)
          : pronePose(p, tick, rig.crawl);
    if (!pose) return false;
    rig.feetActive = false;
    rig.feet = undefined;
    rig.body.setLocalPosition(0, pose.bodyY, pose.bodyZ ?? 0);
    rig.body.setLocalEulerAngles(pose.bodyPitch, 0, pose.bodyRoll);
    rig.hips.setLocalEulerAngles(pose.hipsPitch, 0, 0);
    rig.upper.setLocalEulerAngles(pose.upperPitch, pose.upperTwist, 0);
    // Backing away with a casualty or carrying a stretcher, the legs keep their walk.
    if (!p.tending?.dragging && !(party && lifted && !p.downed))
      rig.legs.forEach((leg, i) => {
        const l = pose.legs[i];
        leg.hip.setLocalEulerAngles(l.hip, 0, 0);
        leg.knee.setLocalEulerAngles(l.knee, 0, 0);
        leg.ankle.setLocalEulerAngles(l.ankle, 0, 0);
      });
    const grounded = pose.weapon === "ground";
    if (pose.weapon === "aim") {
      if (pose.weaponAt) rig.rifle.setLocalPosition(pose.weaponAt.x, pose.weaponAt.y, pose.weaponAt.z);
      else rig.rifle.setLocalPosition(weaponMount.x - 0.02, weaponMount.y - 0.08, weaponMount.z + 0.06);
      rig.rifle.setLocalEulerAngles(pose.weaponPitch, 0, 0);
      const trigger = weaponDesign(p)?.trigger ?? [0, -0.03, 0.14];
      this.poseArm(
        rig,
        1,
        rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(...(trigger as [number, number, number]))),
        armLengths.upper,
        armLengths.forearm,
      );
    } else if (pose.weapon === "slung") {
      rig.rifle.setLocalPosition(0.04, 0.3, 0.3);
      rig.rifle.setLocalEulerAngles(70, 0, 25);
    }
    pose.hands.forEach((hand, i) => {
      if (hand)
        this.poseArm(
          rig,
          i,
          new pc.Vec3(hand.x, hand.y, hand.z),
          i ? armLengths.upper : supportUpperLength,
          i ? armLengths.forearm : supportForearmLength,
        );
    });
    if (pose.support) this.attachSupportArm(rig);
    return grounded;
  }
  // One stretcher per party: two poles and a canvas, on the ground beside
  // the casualty while the bearers arrive, then carried between them.
  private stretcherMeshes = new Map<number, pc.Entity>();
  private drawStretchers(g: Game) {
    const live = new Set<number>();
    for (const party of g.stretchers?.parties ?? []) {
      const place = stretcherPlacement(g, party);
      if (!place) continue;
      live.add(party.id);
      let e = this.stretcherMeshes.get(party.id);
      if (!e) {
        e = new pc.Entity("stretcher");
        const L = stretcherRules.length + 0.3;
        for (const side of [-1, 1]) this.cube("stretcher pole", side * 0.27, 0, 0, 0.045, 0.045, L, "#6b5434", false, e);
        this.cube("stretcher canvas", 0, -0.01, 0, 0.5, 0.02, 1.85, "#8d8466", false, e);
        for (const end of [-1, 1]) this.cube("stretcher spreader", 0, -0.03, end * 0.95, 0.56, 0.03, 0.04, "#5a4a30", false, e);
        this.app.root.addChild(e);
        this.stretcherMeshes.set(party.id, e);
      }
      // Waiting, it lies on the ground beside the casualty.
      const side = place.lifted ? 0 : 0.75;
      e.setPosition(
        place.at.x + Math.cos(place.yaw) * side,
        place.at.y + (place.lifted ? stretcherHeight : 0.05),
        place.at.z + Math.sin(place.yaw) * side,
      );
      e.setEulerAngles(0, (-place.yaw * 180) / Math.PI, 0);
    }
    for (const [id, e] of this.stretcherMeshes)
      if (!live.has(id)) {
        e.destroy();
        this.stretcherMeshes.delete(id);
      }
  }
  private queueCasualty(p: Soldier) {
    this.visualWork ??= new VisualWorkQueue();
    this.pendingCasualties ??= new Map();
    const rig = this.soldiers[p.id],
      actor = this.people[p.id];
    if (rig.remnantCreated) return;
    rig.remnantCreated = true;
    rig.fallReady = false;
    rig.settled = false;
    if (Math.hypot(p.x - this.camera.getPosition().x, p.z - this.camera.getPosition().z) > casualtyRules.range) {
      // Too far for a ragdoll: the rig falls and stays down instead of vanishing.
      rig.downAtRange = true;
      return;
    }
    const pending = { rig, blasts: [] as { at: pc.Vec3; radius: number; power: number }[] };
    this.pendingCasualties.set(p.id, pending);
    const hit = this.deathHits.get(p.id);
    const shove = hit ? deathImpulse(rig.deathStyle ?? "fall", hit, p.yaw) : undefined;
    const impulse = shove ? new pc.Vec3(shove.x, shove.y, shove.z) : undefined;
    const game = this.activeGame;
    this.visualWork.set(`casualty:${p.id}`, {
      kind: "casualty",
      ready: () => rig.fallReady !== false,
      run: () => {
        this.pendingCasualties.delete(p.id);
        // A respawn, kit replacement or map reset invalidates the old death.
        if (this.activeGame !== game || this.soldiers[p.id] !== rig || p.hp > 0) return;
        actor.setLocalScale(pc.Vec3.ONE);
        try {
          const corpse = this.retainCasualty(p, impulse);
          if (corpse) for (const blast of pending.blasts) corpse.ragdoll.blast(blast.at, blast.radius, blast.power);
        } finally {
          actor.setLocalScale(pc.Vec3.ZERO);
        }
      },
    });
  }
  private retainCasualty(p: Soldier, impulse = new pc.Vec3(0.5, 0, 1.5)) {
    const start = battlePerformance.begin();
    try {
      return this.buildCasualty(p, impulse);
    } finally {
      battlePerformance.end("ragdollCreate", start);
    }
  }
  private buildCasualty(p: Soldier, impulse: pc.Vec3) {
    if (Math.hypot(p.x - this.camera.getPosition().x, p.z - this.camera.getPosition().z) > casualtyRules.range) return;
    if (this.casualties.length >= casualtyRules.max) {
      const old = this.casualties.shift()!;
      this.settleCasualty(old);
      this.releaseCasualty(old);
      this.soldierStats.evicted++;
    }
    const pose = this.ragdollPose(p);
    const mesh = this.casualtyMesh(p, pose);
    if (!mesh) return;
    this.ragdollPhysics ??= new RagdollPhysics(this.terrainPhysics.world, this.map);
    const ragdoll = this.ragdollPhysics.create(pose.parts, new pc.Vec3(p.vx, 0, p.vz));
    ragdoll.hit(impulse, pose.parts[1].position.clone().add(new pc.Vec3(0.08, 0.08, 0)));
    const entity = this.joint("fallen soldier", this.app.root);
    let material = this.materials.get("casualty");
    if (!material) {
      material = this.modelMaterial("#ffffff", true).clone();
      material.blendType = pc.BLEND_NORMAL;
      material.depthWrite = false;
      material.update();
      this.materials.set("casualty", material);
    }
    const instance = new pc.MeshInstance(mesh, material, entity);
    const bones = pose.parts.map((part) => {
      const bone = this.joint(part.name, entity);
      bone.setPosition(part.position);
      bone.setRotation(part.rotation);
      return bone;
    });
    const skin = new pc.SkinInstance(mesh.skin!);
    skin.bones = bones;
    skin.rootBone = entity;
    instance.skinInstance = skin;
    instance.castShadow = false;
    entity.addComponent("render", { meshInstances: [instance] });
    const part = (name: string) => pose.parts.findIndex((q) => q.name === name);
    const settle = {
      key: `${p.team}|${this.actorKits?.get(p.id) ?? ""}`,
      seed: p.id * 7919 + (this.activeGame?.tick ?? 0),
      helmet: factions[p.faction ?? (p.team === "blue" ? "trainingBlue" : "trainingRed")].helmet,
      pelvis: part("pelvis"),
      torso: part("torso"),
    };
    const corpse = { entity, mesh, skin, bones, ragdoll, x: p.x, z: p.z, age: 0, settle };
    this.casualties.push(corpse);
    if (p.id === this.localPlayerId) this.localCorpse = corpse;
    this.soldierStats.remnants++;
    this.soldierStats.peakRemnants = Math.max(this.soldierStats.peakRemnants, this.casualties.length);
    return corpse;
  }
  // Bake a kit's stand-in from this soldier as it is posed now: its far-detail
  // parts split into the body above the hips and each leg.
  private bakeStandIn(p: Soldier, key: string) {
    const rig = this.soldiers[p.id],
      root = this.people[p.id];
    if (!rig || !root || !this.distantSoldiers) return;
    const atlas = this.textures?.get("model-atlas-diffuse");
    const walnut = this.materials.get("rifle-material-walnut"),
      steel = this.materials.get("rifle-material-steel");
    const parts: BakePart[] = [];
    for (const component of root.findComponents("render") as pc.RenderComponent[]) {
      const entity = component.entity;
      if (!entity.enabled || !component.enabled || entity.tags.has("far-omit")) continue;
      let piece: BakePart["piece"] = "torso",
        skip = false;
      for (let node: pc.GraphNode | null = entity; node && node !== root; node = node.parent) {
        if (node === rig.reloadMagazine || node === rig.gasMask || node === rig.heldGrenade || (node === rig.rifle && !rifleShown(rig))) {
          skip = true;
          break;
        }
        if (node === rig.legs[0].hip) piece = "left";
        else if (node === rig.legs[1].hip) piece = "right";
      }
      if (skip) continue;
      const farTag = entity.tags.list().find((t) => t.startsWith("model-far:"));
      for (const instance of component.meshInstances) {
        const material = instance.material as pc.StandardMaterial;
        const mesh = (farTag && this.kitMeshes.get(farTag.slice("model-far:".length))) || instance.mesh;
        if (!mesh || !material) continue;
        const tile = material === walnut ? "walnut" : material === steel ? "steel" : "solid";
        const tint = this.weaponTints.get(material) ?? material.diffuse ?? new pc.Color(0.4, 0.4, 0.35);
        parts.push({
          mesh,
          world: entity.getWorldTransform(),
          tint,
          atlased: !!atlas && material.diffuseMap === atlas,
          tile: (u, v) => modelUV(u, v, tile),
          piece,
        });
      }
    }
    const inverseRoot = root.getWorldTransform().clone().invert();
    const hip = inverseRoot.transformPoint(rig.legs[0].hip.getPosition(), new pc.Vec3());
    this.distantSoldiers.bake(
      key,
      {
        root: root.getWorldTransform(),
        body: rig.body.getWorldTransform(),
        left: rig.legs[0].hip.getWorldTransform(),
        right: rig.legs[1].hip.getWorldTransform(),
      },
      parts,
      hip.y,
    );
  }
  private casualtyMesh(p: Soldier, pose = this.ragdollPose(p)) {
    this.casualtyTemplates ??= new Map();
    const look = this.soldiers[p.id]?.look;
    const key = `${p.team}-${this.actorKits?.get(p.id) ?? `${p.faction}-${p.weapon}-${p.weaponId}`}${look === undefined ? "" : `-look${look}`}${this.soldiers[p.id] && !rifleShown(this.soldiers[p.id]) ? "-bare" : ""}`;
    const existing = this.casualtyTemplates.get(key);
    if (existing) return existing;
    const positions: number[] = [],
      normals: number[] = [],
      indices: number[] = [],
      colors: number[] = [],
      uvs: number[] = [],
      weights: number[] = [],
      blendIndices: number[] = [];
    const scratch = new pc.Vec3();
    for (const component of this.people[p.id].findComponents("render") as pc.RenderComponent[]) {
      if (!component.entity.enabled || component.entity === this.soldiers[p.id].reloadMagazine || component.entity.tags.has("wound-patch"))
        continue;
      let carried: pc.GraphNode | null = component.entity;
      while (
        carried &&
        carried !== this.soldiers[p.id].reloadMagazine &&
        !(carried === this.soldiers[p.id].rifle && !rifleShown(this.soldiers[p.id]))
      )
        carried = carried.parent;
      if (carried) continue;
      const world = component.entity.getWorldTransform(),
        normalMatrix = world.clone().invert().transpose();
      let ancestor: pc.GraphNode | null = component.entity,
        bone = "torso";
      while (ancestor) {
        const mapped = pose.bindings.get(ancestor as pc.Entity);
        if (mapped) {
          bone = mapped;
          break;
        }
        ancestor = ancestor.parent;
      }
      for (const instance of component.meshInstances) {
        if (!instance.mesh) continue;
        const points: number[] = [],
          ns: number[] = [],
          is: number[] = [],
          sourceColors: number[] = [],
          sourceUV: number[] = [];
        instance.mesh.getColors(sourceColors);
        instance.mesh.getUvs(0, sourceUV);
        instance.mesh.getPositions(points);
        instance.mesh.getNormals(ns);
        instance.mesh.getIndices(is);
        const base = positions.length / 3;
        let tint = (instance.material as pc.StandardMaterial).diffuse ?? new pc.Color(0.4, 0.4, 0.35);
        tint = this.weaponTints.get(instance.material as pc.StandardMaterial) ?? tint;
        // Per-vertex work only: one army's kit is merged several times at
        // deployment (once per face), so nothing here allocates or searches.
        const material = instance.material as pc.StandardMaterial,
          atlas = this.textures?.get("model-atlas-diffuse");
        const tile =
          material === this.materials.get("rifle-material-walnut")
            ? "walnut"
            : material === this.materials.get("rifle-material-steel")
              ? "steel"
              : "solid";
        const atlased = !!atlas && material.diffuseMap === atlas,
          torso = component.entity === this.soldiers[p.id].upper;
        const boneIndex = pose.parts.findIndex((part) => part.name === bone),
          headIndex = pose.parts.findIndex((part) => part.name === "head");
        const r = tint.r ** 2.2,
          g = tint.g ** 2.2,
          b = tint.b ** 2.2;
        for (let i = 0; i < points.length; i += 3) {
          const v = world.transformPoint(scratch.set(points[i], points[i + 1], points[i + 2]), scratch);
          positions.push(v.x, v.y, v.z);
          const head = torso && (v.x - pose.head.x) * pose.up.x + (v.y - pose.head.y) * pose.up.y + (v.z - pose.head.z) * pose.up.z > -0.17;
          blendIndices.push(head ? headIndex : boneIndex, 0, 0, 0);
          weights.push(1, 0, 0, 0);
          const n = normalMatrix.transformVector(scratch.set(ns[i], ns[i + 1], ns[i + 2]), scratch).normalize();
          normals.push(n.x, n.y, n.z);
          const sourceU = sourceUV[(i / 3) * 2] ?? 0.5,
            sourceV = sourceUV[(i / 3) * 2 + 1] ?? 0.5;
          if (atlased) uvs.push(sourceU, sourceV);
          else {
            const [u, w] = modelUV(sourceU, sourceV, tile);
            uvs.push(u, w);
          }
          const ci = (i / 3) * 4;
          colors.push(r * (sourceColors[ci] ?? 1), g * (sourceColors[ci + 1] ?? 1), b * (sourceColors[ci + 2] ?? 1), 1);
        }
        for (const index of is) indices.push(index + base);
      }
    }
    if (!indices.length) return;
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setNormals(normals);
    mesh.setColors(colors);
    mesh.setUvs(0, uvs);
    mesh.setVertexStream(
      pc.SEMANTIC_TANGENT,
      pc.calculateTangents(positions, normals, uvs, indices).map((v) => (Number.isFinite(v) ? v : 0)),
      4,
    );
    mesh.setIndices(indices);
    mesh.setVertexStream(pc.SEMANTIC_BLENDINDICES, blendIndices, 4, undefined, pc.TYPE_UINT8);
    mesh.setVertexStream(pc.SEMANTIC_BLENDWEIGHT, weights, 4);
    mesh.skin = new pc.Skin(
      this.app.graphicsDevice,
      pose.parts.map((part) => new pc.Mat4().setTRS(part.position, part.rotation, pc.Vec3.ONE).invert()),
      pose.parts.map((p) => p.name),
    );
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    // Retain a template reference so evicting its last corpse keeps buffers warm.
    mesh.incRefCount();
    this.casualtyTemplates.set(key, mesh);
    return mesh;
  }
  private blastCasualties(e: Extract<Event, { type: "grenadeExplosion" | "artilleryImpact" }>) {
    const at = new pc.Vec3(e.at.x, e.at.y, e.at.z);
    // Death events precede the impact effect. Preserve that killing impulse
    // for bodies whose physical setup is deferred to a later frame.
    for (const [id, pending] of this.pendingCasualties ?? []) {
      const p = this.activeGame!.players[id];
      if (Math.hypot(p.x - e.at.x, p.y + 1 - e.at.y, p.z - e.at.z) > e.radius * 1.25) continue;
      const cover = this.ray(e.at, { x: p.x, y: p.y + 1, z: p.z }) < 0.98 ? 0.25 : 1;
      if (pending.blasts.length < 4)
        pending.blasts.push({ at, radius: e.radius * 1.25, power: (e.type === "artilleryImpact" ? 140 : 90) * cover });
    }
    for (const c of this.casualties) {
      c.ragdoll.read();
      const p = c.ragdoll.positions[0];
      const cover = this.ray(e.at, p) < 0.98 ? 0.25 : 1;
      c.ragdoll.blast(at, e.radius * 1.25, (e.type === "artilleryImpact" ? 140 : 90) * cover);
    }
  }
  private drawCasualties(dt: number) {
    this.ragdollPhysics?.step(dt);
    this.casualties = this.casualties.filter((c) => {
      c.age += dt;
      if (c.age >= casualtyRules.lifetime) {
        this.settleCasualty(c);
        this.releaseCasualty(c);
        this.soldierStats.expired++;
        return false;
      }
      c.ragdoll.read();
      if (c.poseVersion !== c.ragdoll.poseVersion) {
        for (let i = 0; i < c.bones.length; i++) {
          c.bones[i].setPosition(c.ragdoll.positions[i]);
          c.bones[i].setRotation(c.ragdoll.rotations[i]);
        }
        c.poseVersion = c.ragdoll.poseVersion;
      }
      c.entity.render!.meshInstances[0].setParameter("material_opacity", Math.min(1, (casualtyRules.lifetime - c.age) / 2));
      return true;
    });
  }
  // Rain changes the light and sky, wets the ground and floods the holes.
  setRain(on: boolean) {
    if (on === this.raining && (!on || this.rainView)) return;
    this.raining = on;
    this.look = lookFor(this.map, on);
    this.applyLook();
    this.setQuality(this.quality);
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
  reset(g: Game) {
    finish(this.resetSteps(g));
  }
  // reset as a job that yields after each soldier it builds, for the warm-up.
  private *resetSteps(g: Game): Work {
    this.patientShaders = this.patientInBattle;
    this.setRain(g.rain);
    this.visualWork.clear();
    this.machineGunPreview = undefined;
    for (const mesh of this.emplacementMeshes.values()) mesh.root.destroy();
    this.emplacementMeshes.clear();
    this.tankView?.reset();
    this.sidecarView?.reset();
    this.batteryView?.reset();
    this.gunGhost?.root.destroy();
    this.gunGhost = undefined;
    for (const bomb of this.mortarBombs.values()) bomb.destroy();
    this.mortarBombs.clear();
    if (this.mortarRing) this.mortarRing.root.enabled = false;
    this.pendingCasualties.clear();
    this.dirtyWorldBatches?.clear();
    this.clearEnvironmentEffects();
    for (const c of this.casualties) {
      this.releaseCasualty(c);
    }
    this.casualties = [];
    this.settled = [];
    this.droppedKit = [];
    this.droppedKitDirty = true;
    this.ragdollPhysics?.destroy();
    this.ragdollPhysics = undefined;
    // Soldiers from the shader warm-up whose kit this match deploys again.
    // Their armbands are coloured from the stand-in's side, so a match seen from
    // the other side builds its own.
    const standIns =
      this.standIns?.game !== g && this.standIns?.map === this.map.id && viewerOf(this.standIns.game) === viewerOf(g)
        ? this.standIns
        : undefined;
    this.standIns = undefined;
    const kept = new Map<number, { root: pc.Entity; rig: SoldierRig }>();
    if (standIns) {
      for (const p of g.players)
        if (
          (p.id === standIns.game.localPlayerId) === (p.id === g.localPlayerId) &&
          standIns.kits[p.id] === standInKit(p) &&
          this.people[p.id] &&
          this.soldiers[p.id]
        )
          kept.set(p.id, { root: this.people[p.id], rig: this.soldiers[p.id] });
      for (const instance of standIns.hidden) instance.visible = true;
    } else {
      for (const mesh of this.casualtyTemplates.values()) {
        mesh.decRefCount();
        mesh.destroy();
      }
      this.casualtyTemplates.clear();
    }
    const keptRoots = new Set([...kept.values()].map((v) => v.root));
    this.activeGame = g;
    this.deathHits.clear();
    this.deathCauses?.clear();
    for (const key of Object.keys(this.soldierStats) as (keyof typeof this.soldierStats)[]) this.soldierStats[key] = 0;
    for (const e of [
      ...this.people.filter((root) => !keptRoots.has(root)),
      ...this.rings,
      ...this.projectiles.values(),
      ...this.grenades.values(),
      ...this.shells.values(),
      ...this.artilleryMarkers.values(),
      ...this.effects.map((v) => v.e),
    ])
      e.destroy();
    this.projectiles.clear();
    this.previousProjectiles.clear();
    this.grenades.clear();
    this.shells.clear();
    this.previousShells.clear();
    this.artilleryMarkers.clear();
    this.artilleryPreview = null;
    this.blastSequence = 0;
    this.cameraReaction = { pitch: 0, yaw: 0, roll: 0 };
    this.weaponFx?.clear();
    this.battleFxView?.core.clear();
    this.deathView = null;
    this.previousGrenades.clear();
    for (const smoke of this.smokeVolumes.values()) {
      smoke.root.destroy();
      smoke.material.destroy();
    }
    this.smokeVolumes.clear();
    this.charred.clear();
    for (const marker of this.flamePickups.values()) marker.destroy();
    this.flamePickups.clear();
    for (const entity of this.droppedWeapons.values()) entity.destroy();
    this.droppedWeapons.clear();
    this.people = [];
    this.actorKits.clear();
    this.rings = [];
    this.objectiveTerrainRevision = -1;
    this.effects = [];
    this.remember(g);
    this.soldiers = [];
    let built = 0;
    const standInCount = standIns ? standIns.kits.length : 0;
    for (const p of g.players) {
      const reuse = kept.get(p.id);
      if (reuse) this.reuseSoldier(p, reuse.root, reuse.rig);
      else {
        this.batchGroup = this.actorBatchFor(p.id);
        this.createSoldier(p);
        built++;
        yield "soldiers";
      }
      this.actorKits.set(p.id, actorKit(p));
    }
    // Merge each distinct rendered kit once during deployment, not mid-blast.
    for (const p of g.players) {
      this.casualtyMesh(p);
      yield "soldiers";
    }
    this.batchGroup = -1;
    // Stand-ins left over or rebuilt change the batch; otherwise it is current.
    if (built || kept.size < standInCount || !standIns) this.app.batcher!.generate([...this.actorBatches, ...this.weaponBatches]);
    this.boundSoldiers();
    this.createFirstPersonRig(g.localPlayer?.faction);
    for (const rig of this.soldiers) rig.reloadMagazine.setLocalScale(0, 0, 0);
    this.soldiers.forEach((rig, i) => {
      if (!rig.standIn) return;
      rig.standIn = false;
      rig.gait = undefined;
      rig.placed = undefined;
      this.people[i].setLocalScale(1, 1, 1);
    });
    this.distantSoldiers?.destroy();
    this.distantSoldiers = this.app.graphicsDevice
      ? new SoldierStandIns(
          this.app,
          this.app.root,
          this.modelMaterial("#ffffff", true),
          g.players.length + settledRules.max + rearRules.sentries * 2 + rearRules.party * 2,
        )
      : undefined;
    this.ctfMarkers.reset(g);
    for (const s of g.scoring !== "eliminations" && g.scoring !== "ctf" ? g.sectors : []) {
      const ring = new pc.Entity(s.id);
      this.app.root.addChild(ring);
      ring.setPosition(s.x, (s.y ?? groundHeight(s.x, s.z, this.map)) + (this.map.fort?.waterHeight ?? 0) + 0.04, s.z);
      // The painted ring is one mesh of 40 or 64 short strips. Each strip is
      // an entity without a render, kept for its place on the ground; the
      // mesh is rebuilt from them when they move (see drawRing). Strips 5 cm
      // high cast no shadow worth a draw.
      const segments = this.map.fort ? 40 : 64,
        radius = g.scoring === "domination" ? dominationRules.radius : 8;
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const e = new pc.Entity("boundary");
        ring.addChild(e);
        e.setLocalPosition(Math.sin(a) * radius, 0, Math.cos(a) * radius);
        e.setLocalScale(this.map.fort ? 0.1 : 0.16, this.map.fort ? 0.028 : 0.05, this.map.fort ? 0.46 : 0.65);
        e.setLocalEulerAngles(0, (a * 180) / Math.PI, 0);
      }
      const strips = new pc.Entity("boundary ring");
      ring.addChild(strips);
      strips.addComponent("render", {
        meshInstances: [new pc.MeshInstance(new pc.Mesh(this.app.graphicsDevice), this.material("#d4c699"), strips)],
        castShadows: false,
        receiveShadows: true,
      });
      this.drawRing(ring);
      if (g.scoring === "domination") {
        const flagScale = this.map.fort ? 0.64 : 1;
        this.cube("flagpole", 0, 1.9 * flagScale, 0, 0.07, 3.8 * flagScale, 0.07, "#a5a697", false, ring);
        // A hanging cloth instead of a board: limp under the fort's vaults,
        // lifted a little by the wind outdoors.
        // Outdoors it flies downwind and ripples in the map's wind (src/wind.ts).
        const clothMesh = this.flagMesh(1.3, 0.75 * flagScale, this.map.fort ? 56 : flagDroop(this.wind));
        const flag = new pc.Entity("flag cloth");
        flag.addComponent("render", {
          meshInstances: [new pc.MeshInstance(clothMesh, this.flagMaterial(flagColor("neutral", this.map)), flag)],
          castShadows: false,
        });
        ring.addChild(flag);
        flag.setLocalPosition(0.035, 3.475 * flagScale, 0);
        if (!this.map.fort) flag.setLocalEulerAngles(0, this.downwindYaw, 0);
      } else this.cube("beacon", 0, 1, 0, 0.25, 2, 0.25, "#d4c699", false, ring);
      this.rings.push(ring);
    }
  }
  // Rebuilds a flag ring's strip mesh from its enabled "boundary" strips.
  private drawRing(ring: pc.Entity) {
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
  warmShaders(g: Game) {
    finish(this.warmShadersWork(g));
  }
  // warmShaders as a job: the stand-in soldiers are built a few at a time.
  // Stop it (generator return) before deploying a real match.
  *warmShadersWork(g: Game): Work {
    const main = this.camera.camera!;
    const position = this.camera.getPosition().clone(),
      rotation = this.camera.getRotation().clone();
    const projection = main.projection,
      orthoHeight = main.orthoHeight,
      nearClip = main.nearClip,
      fov = main.fov;
    // The stand-in deployment is not a match: its shaders may still compile patiently.
    const patient = this.patientShaders;
    yield* this.resetSteps(g);
    this.patientShaders = patient;
    // Weapon and battle effects: build their sprite sheets now rather than on
    // the first shot, and let their materials compile in the draw below.
    this.fx();
    yield "weapon effects";
    this.battle();
    yield "battle effects";
    // Broken kit buildings show surfaces (brick, plaster, floorboards…) the
    // intact village may not: bake them now, not on the first shell to land.
    yield* this.prepareBreakageSurfaces();
    this.skyLife();
    this.scatterBudget = 60;
    try {
      this.draw(g, 1, 0, false);
    } finally {
      this.scatterBudget = 1.5;
    }
    const device = this.app.graphicsDevice;
    const color = new pc.Texture(device, { width: 4, height: 4, format: pc.PIXELFORMAT_RGBA8, mipmaps: false });
    const target = new pc.RenderTarget({ colorBuffer: color, depth: true });
    const warm = new pc.Entity("shader warm-up");
    warm.addComponent("camera", {
      clearColor: main.clearColor,
      fov: main.fov,
      nearClip: main.nearClip,
      farClip: main.farClip,
      layers: main.layers,
      toneMapping: main.toneMapping,
      gammaCorrection: main.gammaCorrection,
      frustumCulling: false,
      renderTarget: target,
      priority: main.priority - 1,
    });
    warm.setPosition(this.camera.getPosition());
    warm.setRotation(this.camera.getRotation());
    this.app.root.addChild(warm);
    this.camera.setPosition(position);
    this.camera.setRotation(rotation);
    Object.assign(main, { projection, orthoHeight, nearClip, fov });
    // Only the stand-ins: Begin may already have deployed the real match.
    const people = [...this.people],
      others = [...this.rings, ...(this.firstPersonRig ? [this.firstPersonRig.root] : [])];
    this.app.once("frameend", () => {
      warm.destroy();
      target.destroy();
      color.destroy();
      if (this.activeGame !== g) return;
      for (const entity of others) entity.enabled = false;
      // Soldiers are hidden rather than disabled: disabling would mark the
      // actor batch dirty, and Begin would pay to rebuild it.
      const hidden: pc.MeshInstance[] = [];
      for (const root of people)
        for (const render of root.findComponents("render") as pc.RenderComponent[]) hidden.push(...render.meshInstances);
      for (const batch of (this.app.batcher as unknown as { _batchList: { batchGroupId: number; meshInstance: pc.MeshInstance | null }[] })
        ._batchList)
        if (this.isActorBatch(batch.batchGroupId) && batch.meshInstance) hidden.push(batch.meshInstance);
      for (const instance of hidden) instance.visible = false;
      this.standIns = { game: g, map: this.map.id, kits: g.players.map(standInKit), hidden };
    });
  }
  // The landing page's live battle (src/showcase.ts) hands its soldiers on, as
  // the shader warm-up's stand-ins do: the match deployed next keeps each one
  // whose kit it deploys again instead of building it afresh.
  keepAsStandIns(g: Game) {
    if (this.activeGame !== g) return;
    this.standIns = { game: g, map: this.map.id, kits: g.players.map(standInKit), hidden: [] };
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
  remember(g: Game) {
    this.previousShells = new Map(g.artillery.shells.map((s) => [s.id, { x: s.x, y: s.y, z: s.z }]));
    this.previous = g.players.map((p) => ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, hp: p.hp }));
    this.previousProjectiles = new Map(g.projectiles.map((p) => [p.id, { x: p.x, y: p.y, z: p.z }]));
    this.previousGrenades = new Map(g.grenades.map((p) => [p.id, { x: p.x, y: p.y, z: p.z }]));
  }
  machineGunPreview?: Placement;
  // Metres past which living soldiers become stand-ins; Infinity turns them off (?standIns=).
  standInDistance = standInRules.enter;
  private emplacementMeshes = new Map<number, EmplacementMesh>();
  private gunGhost?: EmplacementMesh;
  private tankView?: TankView;
  private sidecarView?: SidecarView;
  private batteryView?: BatteryView;
  private gunGhostValid?: boolean;
  private previewMaterials = new Map<boolean, pc.StandardMaterial>();

  // Each nation's mounted gun: the Vickers with its fluted water jacket and
  // steam condenser, the MG 08 on its sled with a smooth jacket and muzzle
  // booster, and the air-cooled Hotchkiss with brass fins and a feed strip.
  // A trench mortar: baseplate, tube on its elevation joint, and a bipod.
  private buildMortar(name: string): EmplacementMesh {
    const root = this.joint(name, this.app.root);
    const steel = "#363c38",
      plate = "#4c5248",
      dark = "#1b201f";
    // The Ottoman thrower is drawn as the Granatenwerfer it stands in for.
    const german = name === "Granatenwerfer 16" || name === "Light bomb thrower",
      french = name.startsWith("Mortier");
    const garland = name === "Garland trench mortar",
      wood = "#6b5136",
      tin = "#9a978b";
    // The baseplate the tube's foot sits in; Garland's is a wooden block.
    if (garland) {
      this.cube("wooden base", 0, 0.05, 0.02, 0.46, 0.1, 0.5, wood, false, root);
      for (const x of [-0.17, 0.17]) this.cube("base batten", x, 0.105, 0.02, 0.06, 0.02, 0.52, "#54402b", false, root);
    } else {
      this.riflePart("baseplate", 0, 0.03, 0.02, german ? 0.42 : 0.56, 0.05, german ? 0.36 : 0.46, "steel", root, "slot");
      this.riflePart("baseplate rib", 0, 0.065, 0.02, 0.06, 0.025, german ? 0.34 : 0.44, "edge", root, "slot");
    }
    const yaw = this.joint("traverse", root, 0, 0.07, 0);
    const barrel = this.joint("elevation", yaw);
    const slide = this.joint("recoiling tube", barrel);
    const length = german ? 0.62 : french ? 0.78 : garland ? 0.5 : 1.05,
      bore = german ? 0.07 : french ? 0.1 : garland ? 0.085 : 0.095;
    // Steel parts take the weapon materials (blued steel, worn edges, the
    // black bore); anything painted keeps its flat colour.
    const metal: Record<string, string> = { [steel]: "steel", [plate]: "steel", [dark]: "dark" };
    const cylinder = (label: string, y: number, diameter: number, height: number, color: string) => {
      if (metal[color]) {
        const part = this.riflePart(label, 0, y, 0, diameter, height, diameter, metal[color], slide, "shroud");
        if (part.render) part.render.castShadows = true;
        return part;
      }
      const part = this.joint(label, slide, 0, y, 0);
      part.addComponent("render", { type: "cylinder", material: this.material(color), castShadows: true, receiveShadows: true });
      part.setLocalScale(diameter, height, diameter);
      return part;
    };
    if (german) {
      // A spigot: a thin rod on which the finned bomb sits, over a small cradle.
      cylinder("spigot", length / 2, 0.035, length, steel);
      cylinder("spigot collar", 0.08, 0.08, 0.1, plate);
      cylinder("bomb body on spigot", length + 0.04, 0.11, 0.22, "#5b5f48");
    } else {
      cylinder("tube", length / 2, bore, length, steel);
      cylinder("breech cap", 0.04, bore + 0.03, 0.08, plate);
      cylinder("muzzle band", length - 0.03, bore + 0.018, 0.05, plate);
      cylinder("bore", length + 0.002, bore * 0.72, 0.004, dark);
    }
    if (garland) {
      // No bipod: the short barrel sits in a wooden cradle bolted to the
      // base, the shaft of a jam-tin bomb standing out of its muzzle. Range
      // was set by propping the base up, aim by turning the whole mortar.
      for (const side of [-1, 1]) this.cube("cradle cheek", side * 0.075, 0.12, -0.02, 0.025, 0.2, 0.26, wood, false, yaw);
      this.cube("cradle bolt", 0, 0.12, -0.02, 0.2, 0.03, 0.03, steel, false, yaw);
      this.cube("range prop", 0, -0.02, -0.2, 0.3, 0.06, 0.08, "#54402b", false, yaw);
      cylinder("bomb shaft", length + 0.06, 0.022, 0.14, "#7b6446");
      for (let i = 0; i < 3; i++) {
        const spare = this.joint("spare jam-tin bomb", root, 0.36, 0.08, -0.12 + i * 0.13);
        this.cube("tin", 0, 0, 0, 0.09, 0.1, 0.09, tin, false, spare);
        this.cube("shaft", 0, 0, 0.12, 0.022, 0.022, 0.2, "#7b6446", false, spare);
      }
      return { root, yaw, barrel, slide, name };
    }
    // The bipod stands ahead of the baseplate and holds the tube at its collar.
    const collar = new pc.Vec3(0, 0.07 + length * 0.55 * Math.sin(1.13), -length * 0.55 * Math.cos(1.13));
    for (const side of [-1, 1]) {
      const foot = new pc.Vec3(side * (german ? 0.2 : 0.26), -0.06, collar.z - 0.2);
      const center = new pc.Vec3().add2(foot, collar).mulScalar(0.5);
      const leg = this.cube("bipod leg", center.x, center.y, center.z, 0.03, 0.03, foot.distance(collar), steel, false, yaw);
      leg.lookAt(yaw.getWorldTransform().transformPoint(collar));
      this.cube("bipod foot", foot.x, foot.y + 0.01, foot.z, 0.07, 0.02, 0.07, plate, false, yaw);
    }
    this.cube("traversing screw", 0, collar.y, collar.z, 0.24, 0.035, 0.035, plate, false, yaw);
    // Spare bombs stacked beside the plate.
    for (let i = 0; i < 3; i++) this.cube("spare bomb", 0.42, 0.06, -0.12 + i * 0.13, 0.09, 0.09, 0.26, "#5b5f48", false, root);
    return { root, yaw, barrel, slide, name };
  }

  // A field gun (src/field-guns.ts): carriage, wheels and shield on the
  // traverse joint, cradle and sight on the elevation joint, the barrel and
  // breech on the recoiling slide. One mesh per material on each.
  private buildFieldGun(name: string, model: FieldGunModel): EmplacementMesh {
    const root = this.joint(name, this.app.root);
    const yaw = this.joint("traverse", root);
    // The carriage tilts to sit on rough ground: wheels and spade on the earth.
    const tilt = this.joint("carriage", yaw);
    const barrel = this.joint("cradle", tilt, 0, fieldGunRules.boreHeight, 0);
    const slide = this.joint("recoiling barrel", barrel);
    const meshes = fieldGunMeshes(model);
    const paint = this.fieldGunPaintMaterial(fieldGunPaint[model]);
    const wood = this.fieldGunPaintMaterial(model === "m1897" ? "#4b5553" : model === "fk96" ? "#4e5046" : "#424636");
    const edge = this.materials.get("rifle-material-edge") ?? this.weaponMaterial("edge", "#6f716e");
    const steel = this.materials.get("rifle-material-steel") ?? this.weaponMaterial("steel", "#2c2f33");
    const dark = this.materials.get("rifle-material-dark") ?? this.weaponMaterial("dark", "#131517");
    const part = (label: string, key: keyof typeof meshes, material: pc.Material, parent: pc.Entity) => {
      const entity = new pc.Entity(label);
      parent.addChild(entity);
      if (!this.app.graphicsDevice) return entity;
      const mesh = this.modelMesh(`field-gun-${model}-${key}`, () => meshes[key]);
      // Lit, not shadowed by itself: from the layer's seat the backs of the
      // shield and carriage would otherwise go black.
      entity.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mesh, material, entity)],
        castShadows: true,
        receiveShadows: false,
      });
      return entity;
    };
    part("carriage and shield", "paint", paint, tilt);
    part("wheels", "wood", wood, tilt);
    part("tyres and spade", "iron", edge, tilt);
    part("fittings", "dark", dark, tilt);
    part("cradle and recoil gear", "cradle", paint, barrel);
    part("sight and handwheel", "sight", steel, barrel);
    part("barrel", "barrel", paint, slide);
    part("breech", "breech", steel, slide);
    part("bore", "bore", dark, slide);
    return { root, yaw, barrel, slide, name, tilt, trail: gunShapes[model].trailLength, track: gunShapes[model].track };
  }
  // Seen from the layer's seat the backs of the shield and carriage face
  // away from the sun and would go black: there each material is swapped for
  // a copy carrying some of its own colour in the shade.
  private fieldGunViewMaterial(material: pc.Material) {
    const key = `field-gun-view-${material.id}`;
    let view = this.materials.get(key);
    if (view) return view;
    const copy = (material as pc.StandardMaterial).clone();
    // Weapon steels carry their colour in a texture: lift them by their tint.
    const d = this.weaponTints.get(material) ?? copy.diffuse,
      k = this.weaponTints.has(material) ? 0.8 : 1;
    copy.emissive = new pc.Color(d.r * k + 0.02, d.g * k + 0.02, d.b * k + 0.02);
    copy.update();
    this.materials.set(key, copy);
    return copy;
  }
  private setFieldGunView(mesh: EmplacementMesh, near: boolean) {
    if (mesh.near === near) return;
    mesh.near = near;
    for (const render of mesh.root.findComponents("render") as pc.RenderComponent[])
      for (const instance of render.meshInstances) {
        const own = instance as pc.MeshInstance & { ownMaterial?: pc.Material };
        own.ownMaterial ??= instance.material ?? undefined;
        if (own.ownMaterial) instance.material = near ? this.fieldGunViewMaterial(own.ownMaterial) : own.ownMaterial;
      }
  }
  // Painted steel: flat colour and a dull sheen. No normal map: the carriage's
  // box faces have no usable tangents and would shade black.
  private fieldGunPaintMaterial(tint: string) {
    const key = `field-gun-paint-${tint}`;
    let material = this.materials.get(key);
    if (material) return material;
    const paint = new pc.StandardMaterial();
    paint.diffuse = color(tint);
    paint.gloss = 0.32;
    paint.specular = color("#1c1d1b");
    paint.cull = pc.CULLFACE_NONE;
    paint.update();
    this.materials.set(key, paint);
    return paint;
  }

  private buildEmplacement(name: string): EmplacementMesh {
    if (isMortarWeapon(name) || name === "Mortar preview") return this.buildMortar(name);
    const fieldModel = fieldGunModelOf(name);
    if (fieldModel) return this.buildFieldGun(name, fieldModel);
    const root = this.joint(name, this.app.root);
    const steel = "#343d3a",
      plate = "#51584e",
      brass = "#a8843c",
      canvas = "#6d6448";
    // The Ottoman Maxim is the MG 08 on its sled; ANZAC's Maxim stands on the Vickers tripod.
    const mg08 = name === "MG 08" || name === "Maxim M1909",
      hotchkiss = name === "Hotchkiss M1914";
    const beam = (label: string, from: pc.Vec3, to: pc.Vec3, width: number, parent = root, tint = steel) => {
      const center = new pc.Vec3().add2(from, to).mulScalar(0.5);
      const leg = this.cube(label, center.x, center.y, center.z, width, width, from.distance(to), tint, false, parent);
      leg.lookAt(parent.getWorldTransform().transformPoint(to));
    };
    const top = new pc.Vec3(0, emplacementRules.pivotHeight - 0.08, 0);
    if (mg08) {
      // Schlitten 08: two runners on the ground, braced, with the front legs
      // raised to put the gun at firing-step height.
      for (const side of [-1, 1]) {
        this.cube("sled runner", side * 0.27, 0.035, 0.05, 0.06, 0.05, 1.25, plate, false, root);
        this.cube("runner tip", side * 0.27, 0.07, -0.6, 0.06, 0.05, 0.12, plate, false, root).setLocalEulerAngles(25, 0, 0);
        beam("sled front leg", new pc.Vec3(side * 0.27, 0.06, -0.42), new pc.Vec3(side * 0.07, top.y, -0.04), 0.055);
      }
      beam("sled rear upright", new pc.Vec3(0, 0.06, 0.52), new pc.Vec3(0, top.y - 0.05, 0.06), 0.06);
      for (const z of [-0.42, 0.1, 0.52]) this.cube("sled cross bar", 0, 0.06, z, 0.6, 0.035, 0.05, steel, false, root);
      this.cube("sled cradle", 0, top.y - 0.02, 0, 0.18, 0.06, 0.22, plate, false, root);
    } else {
      for (const [x, z] of hotchkiss
        ? [
            [-0.48, -0.34],
            [0.48, -0.34],
            [0, 0.5],
          ]
        : [
            [-0.43, -0.39],
            [0.43, -0.39],
            [0, 0.47],
          ]) {
        beam("tripod leg", new pc.Vec3(x, 0.08, z), top, 0.068);
        this.cube("tripod foot", x, 0.038, z, 0.16, 0.075, 0.18, plate, false, root);
      }
      this.cube("tripod head", 0, top.y, 0, 0.16, 0.07, 0.16, plate, false, root);
    }

    const yaw = this.joint("traverse", root, 0, emplacementRules.pivotHeight, 0);
    const barrel = this.joint("elevation", yaw);
    // Everything that recoils on the mount.
    const slide = this.joint("recoiling gun", barrel);
    const tube = (label: string, z: number, diameter: number, length: number, color: string, x = 0, y = 0) => {
      const part = this.joint(label, slide, x, y, z);
      part.addComponent("render", { type: "cylinder", material: this.material(color), castShadows: true, receiveShadows: true });
      part.setLocalEulerAngles(90, 0, 0);
      part.setLocalScale(diameter, length, diameter);
      return part;
    };
    let glow: pc.Entity;
    if (hotchkiss) {
      this.riflePart("receiver", 0, -0.01, 0.1, 0.11, 0.13, 0.46, "steel", slide, "buttplate");
      this.riflePart("receiver top", 0, 0.06, 0.06, 0.1, 0.03, 0.3, "edge", slide, "buttplate");
      tube("air-cooled barrel", -0.47, 0.05, 0.8, "#2b302e");
      tube("gas cylinder", -0.3, 0.028, 0.46, steel, 0, -0.05);
      // Five broad brass cooling fins just ahead of the breech.
      for (let i = 0; i < 5; i++) tube("brass cooling fin", -0.11 - i * 0.045, 0.13, 0.012, brass);
      tube("muzzle", -0.86, 0.06, 0.04, plate);
      tube("muzzle opening", -0.882, 0.034, 0.012, "#181e1d");
      // A 30-round strip entering from the left, its rounds showing.
      this.cube("feed strip", -0.2, 0.025, 0.03, 0.3, 0.008, 0.05, "#6e705f", false, slide);
      for (let i = 0; i < 8; i++) this.cube("strip cartridge", -0.08 - i * 0.034, 0.04, 0.03, 0.012, 0.018, 0.075, brass, false, slide);
      this.riflePart("pistol grip", 0, -0.11, 0.25, 0.05, 0.13, 0.06, "walnut", slide, "knob");
      this.riflePart("butt", 0, -0.02, 0.4, 0.07, 0.1, 0.14, "walnut", slide, "buttplate");
      this.cube("sight post", 0, 0.06, -0.8, 0.012, 0.045, 0.02, steel, false, slide);
      glow = this.heatGlow(slide, -0.55, 0.062, 0.62);
    } else {
      this.riflePart("receiver", 0, -0.014, 0.07, mg08 ? 0.17 : 0.15, mg08 ? 0.17 : 0.15, mg08 ? 0.44 : 0.4, "steel", slide, "buttplate");
      this.riflePart("receiver cover", 0, mg08 ? 0.066 : 0.058, 0.046, mg08 ? 0.18 : 0.16, 0.034, 0.34, "steel", slide, "buttplate");
      this.riflePart("hinge", 0, 0.071, -0.093, 0.148, 0.043, 0.038, "edge", slide, "buttplate");
      tube("water jacket", -0.41, mg08 ? 0.16 : 0.145, 0.65, steel);
      tube("jacket rear cap", -0.09, mg08 ? 0.172 : 0.158, 0.03, plate);
      tube("jacket front cap", -0.735, mg08 ? 0.15 : 0.135, 0.03, plate);
      if (mg08) {
        this.cube("water filler cap", 0.02, 0.09, -0.2, 0.04, 0.03, 0.04, "#858d85", false, slide);
        tube("muzzle booster", -0.8, 0.095, 0.11, plate);
        tube("booster cone", -0.87, 0.07, 0.04, steel);
        this.cube("steam vent", 0, -0.085, -0.66, 0.03, 0.03, 0.05, plate, false, slide);
      } else {
        // The corrugated jacket: raised flutes all round it.
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.cube(
            "jacket flute",
            Math.cos(a) * 0.073,
            Math.sin(a) * 0.073,
            -0.41,
            0.014,
            0.014,
            0.6,
            "#3c4542",
            false,
            slide,
          ).setLocalEulerAngles(0, 0, (a * 180) / Math.PI);
        }
        tube("muzzle cup", -0.784, 0.084, 0.13, plate);
        tube("steam tube port", -0.7, 0.03, 0.05, plate, -0.06, -0.06);
      }
      tube("muzzle opening", -0.866, 0.047, 0.022, "#181e1d");
      for (const side of [-1, 1]) {
        this.riflePart("spade grip", side * 0.096, -0.046, 0.29, 0.038, 0.14, 0.043, "walnut", slide, "knob");
        this.riflePart("rear notch", side * 0.021, 0.103, 0.17, 0.02, 0.034, 0.02, "steel", slide, "buttplate");
        this.riflePart("fastener", side * 0.075, 0.005, 0.09, 0.012, 0.031, 0.031, "edge", slide, "pin").setLocalEulerAngles(0, 0, 90);
      }
      this.cube("sight post", 0, 0.085, -0.73, 0.015, 0.05, 0.027, steel, false, slide);
      // The cloth belt feeds in from the right and hangs to the box.
      this.cube("ammunition belt", 0.14, -0.02, 0.02, 0.12, 0.012, 0.06, canvas, false, slide).setLocalEulerAngles(0, 0, -35);
      for (let i = 0; i < 4; i++)
        this.cube("belt cartridge", 0.1 + i * 0.027, -0.004 - i * 0.019, 0.02, 0.014, 0.014, 0.07, brass, false, slide);
      glow = this.heatGlow(slide, -0.81, mg08 ? 0.1 : 0.09, mg08 ? 0.15 : 0.17);
    }
    this.cube("ammunition box", 0.27, 0.145, 0.16, 0.3, 0.28, 0.42, "#505743", false, root);
    this.cube("ammunition box lid", 0.27, 0.29, 0.16, 0.32, 0.035, 0.43, "#62694f", false, root);
    this.cube("box handle", 0.27, 0.32, 0.16, 0.125, 0.035, 0.04, steel, false, root);
    if (!mg08 && !hotchkiss) {
      // The condenser can the steam hose runs down to.
      const can = this.joint("condenser can", root, -0.36, 0.17, -0.25);
      can.addComponent("render", { type: "cylinder", material: this.material("#59614c"), castShadows: true, receiveShadows: true });
      can.setLocalScale(0.18, 0.32, 0.18);
      beam("condenser hose", new pc.Vec3(-0.34, 0.33, -0.27), new pc.Vec3(-0.08, 0.86, -0.55), 0.03, root, "#2a2a24");
    }
    return { root, yaw, barrel, slide, glow, name };
  }

  // The barrel runs back a long way on its recoil and is eased home by the
  // recuperator; the carriage jumps and settles. Knocked out, it lies over.
  private drawFieldGun(gun: Emplacement, mesh: EmplacementMesh, tick: number) {
    const age = (tick - gun.lastShotAt) / 30;
    const run = age < 0 ? 0 : age < 0.05 ? age / 0.05 : Math.max(0, 1 - (age - 0.05) / 0.55) ** 2;
    const jump = age >= 0 ? Math.exp(-9 * age) * Math.sin(Math.min(Math.PI, age * 14)) : 0;
    const down = gun.field?.downUntil !== undefined;
    this.setFieldGunView(mesh, gun.operator === this.localPlayerId && !this.filmCamera);
    mesh.root.setPosition(gun.at.x, gun.at.y + (down ? -0.18 : 0), gun.at.z);
    mesh.root.setEulerAngles(down ? -7 : jump * -1.6, -gun.baseYaw * pc.math.RAD_TO_DEG, down ? 16 : 0);
    mesh.yaw.setLocalEulerAngles(0, (gun.baseYaw - gun.yaw) * pc.math.RAD_TO_DEG, 0);
    // Sit the wheels and the spade on the ground under them.
    const fx = Math.sin(gun.yaw),
      fz = -Math.cos(gun.yaw),
      rx = Math.cos(gun.yaw),
      rz = Math.sin(gun.yaw);
    const half = (mesh.track ?? 1.55) / 2,
      trail = mesh.trail ?? 3;
    const left = groundHeight(gun.at.x - rx * half, gun.at.z - rz * half, this.map),
      right = groundHeight(gun.at.x + rx * half, gun.at.z + rz * half, this.map);
    const spade = groundHeight(gun.at.x - fx * trail, gun.at.z - fz * trail, this.map);
    const lift = (left + right) / 2 - gun.at.y;
    const pitch = -Math.asin(Math.max(-0.5, Math.min(0.5, (spade - gun.at.y - lift) / trail))),
      roll = Math.atan2(right - left, half * 2);
    mesh.tilt?.setLocalPosition(0, lift, 0);
    mesh.tilt?.setLocalEulerAngles(pitch * pc.math.RAD_TO_DEG, 0, roll * pc.math.RAD_TO_DEG);
    mesh.barrel.setLocalEulerAngles(((down ? -0.12 : gun.pitch) - pitch) * pc.math.RAD_TO_DEG, 0, 0);
    mesh.slide.setLocalPosition(0, 0, run * 0.42);
  }

  private drawEmplacements(g: Game, alpha = 1) {
    for (const [id, mesh] of this.emplacementMeshes) {
      const gun = g.emplacements.get(id);
      if (!gun || gun.weaponId !== mesh.name) {
        mesh.root.destroy();
        this.emplacementMeshes.delete(id);
        this.weaponFx?.forget(`gun-${id}`);
      }
    }
    const tick = this.drawTick(g, alpha);
    for (const gun of g.emplacements.values()) {
      let mesh = this.emplacementMeshes.get(gun.owner);
      if (!mesh) {
        mesh = this.buildEmplacement(gun.weaponId);
        this.emplacementMeshes.set(gun.owner, mesh);
      }
      if (gun.field) {
        this.drawFieldGun(gun, mesh, tick);
        continue;
      }
      // The gun slams back on each round and the whole mount shudders.
      const age = (tick - gun.lastShotAt) / 30,
        kick = age >= 0 ? Math.exp(-22 * age) : 0;
      const shake = kick * recoilBuzz(gun.lastShotAt, gun.owner);
      mesh.root.setPosition(gun.at.x, gun.at.y, gun.at.z);
      mesh.root.setEulerAngles(shake * 0.35, -gun.baseYaw * pc.math.RAD_TO_DEG, shake * 0.3);
      const setup = Math.max(0, (gun.readyAt - g.tick) / emplacementRules.setupTicks);
      mesh.root.setLocalScale(1, 1 - 0.25 * setup, 1);
      mesh.yaw.setLocalEulerAngles(0, (gun.baseYaw - gun.yaw) * pc.math.RAD_TO_DEG, 0);
      if (gun.mortar) {
        // Tilted forward from upright to the range table's elevation; each bomb jolts the tube down.
        mesh.barrel.setLocalEulerAngles(-(90 - tubeElevation(gun.mortar.range) * pc.math.RAD_TO_DEG), 0, 0);
        mesh.slide.setLocalPosition(0, -kick * 0.05, 0);
        continue;
      }
      mesh.barrel.setLocalEulerAngles(gun.pitch * pc.math.RAD_TO_DEG, 0, 0);
      mesh.slide.setLocalPosition(0, kick * 0.004, kick * recoilFeel.emplaced.push);
      mesh.slide.setLocalEulerAngles(shake * 0.9, 0, 0);
      this.showHeat(mesh.glow, gun.barrel.heat, tick);
      if (gun.barrel.heat > 0.18) {
        const view = emplacementView(gun);
        this.fx().heat(
          {
            key: `gun-${gun.owner}`,
            at: view.muzzle,
            dir: viewDirection(gun.yaw, gun.pitch),
            length: 0.75,
            heat: gun.barrel.heat,
            overheated: gun.barrel.overheated,
            water: this.waterCooled(gun.weaponId, true),
            near: gun.operator === 0,
          },
          this.frameDt,
        );
      }
    }

    this.drawMortarBombs(g, alpha);
    this.drawMortarRing(g);
    const preview = this.machineGunPreview;
    if (!preview) {
      if (this.gunGhost) this.gunGhost.root.enabled = false;
      return;
    }
    const ghostName = preview.mortar ? "Mortar preview" : "Placement preview";
    if (this.gunGhost && this.gunGhost.name !== ghostName) {
      this.gunGhost.root.destroy();
      this.gunGhost = undefined;
    }
    if (!this.gunGhost) {
      this.gunGhost = this.buildEmplacement(ghostName);
      const root = this.gunGhost.root;
      this.cube("operator position", 0, 0.045, emplacementRules.operatorOffset, 0.62, 0.032, 0.6, "#ffffff", false, root);
      for (const edge of [-1, 1]) {
        const guide = this.joint("traverse limit", root);
        guide.setLocalEulerAngles(0, edge * emplacementRules.traverse * pc.math.RAD_TO_DEG, 0);
        this.cube("traverse guide", 0, 0.045, -1.28, 0.042, 0.025, 1.2, "#ffffff", false, guide);
      }
      this.gunGhostValid = undefined;
    }
    const ghost = this.gunGhost.root;
    ghost.enabled = true;
    ghost.setPosition(preview.at.x, preview.at.y, preview.at.z);
    ghost.setEulerAngles(0, -preview.baseYaw * pc.math.RAD_TO_DEG, 0);
    if (this.gunGhostValid === preview.valid) return;
    this.gunGhostValid = preview.valid;
    let material = this.previewMaterials.get(preview.valid);
    if (!material) {
      material = new pc.StandardMaterial();
      material.emissive = color(preview.valid ? "#579c8e" : "#bc6152");
      material.opacity = 0.52;
      material.blendType = pc.BLEND_NORMAL;
      material.depthWrite = false;
      material.useLighting = false;
      material.update();
      this.previewMaterials.set(preview.valid, material);
    }
    for (const render of ghost.findComponents("render") as pc.RenderComponent[]) {
      render.material = material;
      render.castShadows = false;
    }
  }

  // Bombs in flight, drawn from their velocity between ticks.
  private mortarBombs = new Map<number, pc.Entity>();
  private drawMortarBombs(g: Game, alpha: number) {
    const bombs = g.mortars?.bombs ?? [];
    const active = new Set(bombs.map((b) => b.id));
    for (const [id, entity] of this.mortarBombs)
      if (!active.has(id)) {
        entity.destroy();
        this.mortarBombs.delete(id);
      }
    for (const bomb of bombs) {
      let entity = this.mortarBombs.get(bomb.id);
      if (!entity) {
        entity = this.joint("mortar bomb", this.app.root);
        const body = this.joint("mortar bomb body", entity);
        body.addComponent("render", { type: "cylinder", material: this.material("#5b5f48") });
        body.setLocalScale(0.09, 0.26, 0.09);
        this.cube("mortar bomb fins", 0, -0.16, 0, 0.13, 0.08, 0.02, "#3c4033", false, entity);
        this.cube("mortar bomb fins", 0, -0.16, 0, 0.02, 0.08, 0.13, "#3c4033", false, entity);
        this.mortarBombs.set(bomb.id, entity);
      }
      const back = (1 - alpha) / 30;
      entity.setPosition(bomb.x - bomb.vx * back, bomb.y - bomb.vy * back, bomb.z - bomb.vz * back);
      // Nose along the flight path.
      const speed = Math.hypot(bomb.vx, bomb.vy, bomb.vz) || 1;
      entity.lookAt(bomb.x + bomb.vx / speed, bomb.y + bomb.vy / speed, bomb.z + bomb.vz / speed);
      entity.rotateLocal(-90, 0, 0);
      // A fuse sputtering after dark, a faint wisp by day.
      const tail = entity.getPosition();
      this.battle().core.trail(
        { x: tail.x - (bomb.vx / speed) * 0.2, y: tail.y - (bomb.vy / speed) * 0.2, z: tail.z - (bomb.vz / speed) * 0.2 },
        bomb.id * 31 + g.tick * 7 + alpha,
      );
    }
  }

  // The landing ring for the player's laid tube: its size is the spread the next
  // bomb will land in, so it blooms when the tube moves and tightens as it settles.
  private mortarRing?: { root: pc.Entity; marks: pc.Entity[]; cross: pc.Entity[]; refused?: boolean };
  private ringMaterials = new Map<boolean, pc.StandardMaterial>();
  private ringMaterial(refused: boolean) {
    let material = this.ringMaterials.get(refused);
    if (!material) {
      material = new pc.StandardMaterial();
      material.emissive = color(refused ? "#ff4a3a" : "#6ff2ff");
      material.diffuse = color("#000000");
      material.useLighting = false;
      material.opacity = 0.9;
      material.blendType = pc.BLEND_NORMAL;
      material.depthTest = false;
      material.depthWrite = false;
      material.update();
      this.ringMaterials.set(refused, material);
    }
    return material;
  }
  private drawMortarRing(g: Game) {
    const p = g.localPlayer,
      gun = mountedGun(g, p);
    if (!gun?.mortar || p.hp <= 0) {
      if (this.mortarRing) this.mortarRing.root.enabled = false;
      return;
    }
    if (!this.mortarRing) {
      const root = this.joint("mortar aim ring", this.app.root);
      const marks = Array.from({ length: 28 }, () => this.cube("mortar ring mark", 0, 0, 0, 0.16, 0.05, 1, "#f2d48a", false, root));
      // A ground cross and a thin post over the aim point, readable from a trench at 80 m.
      const cross = [0, 1, 2].map((i) =>
        this.cube(
          "mortar aim cross",
          0,
          0,
          0,
          i === 1 ? 0.12 : i ? 0.07 : 1.2,
          i === 2 ? 2.4 : 0.05,
          i === 1 ? 1.2 : i ? 0.07 : 0.12,
          "#f2d48a",
          false,
          root,
        ),
      );
      for (const part of [...marks, ...cross]) part.render!.castShadows = false;
      this.mortarRing = { root, marks, cross };
    }
    const ring = this.mortarRing;
    ring.root.enabled = true;
    const aim = mortarAim(g, gun),
      radius = mortarSpread(gun),
      refused = mortarTargetBlocked(g, aim);
    if (ring.refused !== refused) {
      ring.refused = refused;
      const material = this.ringMaterial(refused);
      for (const part of [...ring.marks, ...ring.cross]) part.render!.material = material;
    }
    // Each mark rides the ground (or parapet) where it falls, so the ring
    // drapes over trench lips. It shows through cover: a mortarman lays the
    // tube from the bottom of a trench.
    const top = (x: number, z: number) => {
      const floor = groundHeight(x, z, g.map);
      return floor + 40 * (1 - this.ray({ x, y: floor + 40, z }, { x, y: floor - 0.02, z })) + 0.07;
    };
    // Stakes grow with range so they read the same size at 40 m and 80 m.
    const n = ring.marks.length,
      chord = (2 * Math.PI * radius) / n,
      k = gun.mortar.range / 25;
    ring.marks.forEach((mark, i) => {
      const a = (i / n) * Math.PI * 2,
        x = aim.x + Math.cos(a) * radius,
        z = aim.z + Math.sin(a) * radius;
      // Short stakes rather than a flat line: seen nearly edge-on from the
      // tube, their spread across the view shows the ring's width.
      mark.setPosition(x, top(x, z) + 0.25 * k, z);
      mark.setEulerAngles(0, -a * pc.math.RAD_TO_DEG, 0);
      mark.setLocalScale(0.07 * k, 0.5 * k, chord * 0.45);
    });
    const centre = top(aim.x, aim.z);
    ring.cross.forEach((part, i) => {
      part.setPosition(aim.x, centre + (i === 2 ? 1.2 * k : 0), aim.z);
      if (i === 2) part.setLocalScale(0.05 * k, 2.4 * k, 0.05 * k);
      part.setEulerAngles(0, -gun.yaw * pc.math.RAD_TO_DEG, 0);
    });
  }

  private charred = new Set<string>();
  private flamePickups = new Map<number, pc.Entity>();
  private actorKits = new Map<number, string>();
  // Weapons lying on the battlefield (src/weapon-drops.ts): one entity per
  // live drop, drawn from a per-weapon template of merged parts.
  private droppedWeapons = new Map<number, pc.Entity>();
  private weaponTemplates = new Map<string, { mesh: pc.Mesh; material: pc.Material }[]>();
  // Merge a weapon's parts under `source` into one mesh per material, in the
  // weapon's own frame. Transforms are chained from `source` down, so a hidden
  // (zero-scaled) soldier still bakes correctly.
  private bakeWeapon(source: pc.Entity, skip: Set<pc.GraphNode>) {
    const groups = new Map<pc.Material, { positions: number[]; normals: number[]; uvs: number[]; indices: number[] }>();
    const v = new pc.Vec3();
    const visit = (node: pc.GraphNode, parent: pc.Mat4) => {
      if (skip.has(node)) return;
      const entity = node as pc.Entity;
      if (entity.enabled === false || entity.tags?.has("wound-patch")) return;
      const local = node === source ? new pc.Mat4() : new pc.Mat4().mul2(parent, node.getLocalTransform());
      const scale = node.getLocalScale();
      if (node !== source && (scale.x === 0 || scale.y === 0 || scale.z === 0)) return;
      const normalMatrix = local.clone().invert().transpose();
      for (const instance of entity.render?.enabled !== false ? (entity.render?.meshInstances ?? []) : []) {
        if (!instance.mesh || !instance.material) continue;
        let group = groups.get(instance.material);
        if (!group) groups.set(instance.material, (group = { positions: [], normals: [], uvs: [], indices: [] }));
        const points: number[] = [],
          ns: number[] = [],
          is: number[] = [],
          uv: number[] = [];
        instance.mesh.getPositions(points);
        instance.mesh.getNormals(ns);
        instance.mesh.getIndices(is);
        instance.mesh.getUvs(0, uv);
        const base = group.positions.length / 3;
        for (let i = 0; i < points.length; i += 3) {
          local.transformPoint(v.set(points[i], points[i + 1], points[i + 2]), v);
          group.positions.push(v.x, v.y, v.z);
          normalMatrix.transformVector(v.set(ns[i] ?? 0, ns[i + 1] ?? 1, ns[i + 2] ?? 0), v).normalize();
          group.normals.push(v.x, v.y, v.z);
          group.uvs.push(uv[(i / 3) * 2] ?? 0.5, uv[(i / 3) * 2 + 1] ?? 0.5);
        }
        for (const index of is) group.indices.push(index + base);
      }
      for (const child of node.children) visit(child, local);
    };
    visit(source, new pc.Mat4());
    const out: { mesh: pc.Mesh; material: pc.Material }[] = [];
    for (const [material, d] of groups) {
      if (!d.indices.length) continue;
      const mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(d.positions);
      mesh.setNormals(d.normals);
      mesh.setUvs(0, d.uvs);
      mesh.setIndices(d.indices);
      mesh.setVertexStream(
        pc.SEMANTIC_TANGENT,
        pc.calculateTangents(d.positions, d.normals, d.uvs, d.indices).map((x) => (Number.isFinite(x) ? x : 0)),
        4,
      );
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      mesh.incRefCount();
      out.push({ mesh, material });
    }
    return out;
  }
  // The template for a dropped weapon: from the carrier's own model while it
  // still holds that weapon, else built from the weapon's design.
  private weaponTemplate(drop: DroppedWeapon) {
    const key = `${drop.weapon.kind}|${drop.weapon.id}`;
    const cached = this.weaponTemplates.get(key);
    if (cached) return cached;
    let template: { mesh: pc.Mesh; material: pc.Material }[] = [];
    const rig = this.soldiers[drop.owner];
    if (rig && this.actorKits.get(drop.owner)?.endsWith(`-${drop.weapon.kind}-${drop.weapon.id}`)) {
      const skip = new Set<pc.GraphNode>([rig.supportHand, rig.reloadMagazine, rig.heldGrenade].filter(Boolean) as pc.GraphNode[]);
      // Bake it whole: shown, and with its magazine in even if mid-reload.
      const shown = rifleShown(rig),
        magazine = rig.magazine.getLocalScale().clone();
      showRifle(rig, true);
      rig.magazine.setLocalScale(rig.magazineScale);
      template = this.bakeWeapon(rig.rifle, skip);
      showRifle(rig, shown);
      rig.magazine.setLocalScale(magazine);
    }
    if (!template.length) {
      const design = weaponDesign({ weapon: drop.weapon.kind, weaponId: drop.weapon.id });
      const temp = this.joint("weapon bake", this.app.root),
        group = this.batchGroup;
      this.batchGroup = -1;
      try {
        if (design)
          for (const spec of [...design.parts, design.magazine]) {
            const piece = this.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, temp, spec.shape);
            if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
          }
        else {
          this.cube("rifle", 0, 0, 0, 0.07, 0.1, 0.9, "#4b3a2a", false, temp);
          this.cube("barrel", 0, 0.03, -0.55, 0.04, 0.04, 0.4, "#2c3331", false, temp);
        }
        template = this.bakeWeapon(temp, new Set());
      } finally {
        temp.destroy();
        this.batchGroup = group;
      }
    }
    // Only cache what can be drawn again: a template from the carrier counts.
    if (template.length) this.weaponTemplates.set(key, template);
    return template;
  }
  private drawDroppedWeapons(g: Game, alpha: number) {
    const list = g.weaponDrops?.list ?? [];
    if (!list.length && !this.droppedWeapons.size) return;
    const live = new Set<number>();
    const eye = this.camera.getPosition();
    const m = new pc.Mat4(),
      q = new pc.Quat();
    const points = [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
    ] as DropPoints;
    for (const drop of list) {
      live.add(drop.id);
      let entity = this.droppedWeapons.get(drop.id);
      if (!entity) {
        const template = this.weaponTemplate(drop);
        if (!template.length) continue;
        entity = new pc.Entity(`dropped ${drop.weapon.id}`);
        entity.addComponent("render", {
          meshInstances: template.map((t) => new pc.MeshInstance(t.mesh, t.material, entity)),
          castShadows: true,
          receiveShadows: true,
        });
        this.app.root.addChild(entity);
        this.droppedWeapons.set(drop.id, entity);
      }
      const c = drop.points[0];
      const near = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) < 90;
      entity.enabled = near;
      if (!near) continue;
      const t = drop.resting ? 1 : alpha;
      for (let i = 0; i < 3; i++) {
        const a = drop.previous[i],
          b = drop.points[i];
        points[i].x = a.x + (b.x - a.x) * t;
        points[i].y = a.y + (b.y - a.y) * t;
        points[i].z = a.z + (b.z - a.z) * t;
      }
      const f = dropFrame(points, drop.local),
        d = m.data;
      d[0] = f.x.x;
      d[1] = f.x.y;
      d[2] = f.x.z;
      d[3] = 0;
      d[4] = f.y.x;
      d[5] = f.y.y;
      d[6] = f.y.z;
      d[7] = 0;
      d[8] = f.z.x;
      d[9] = f.z.y;
      d[10] = f.z.z;
      d[11] = 0;
      d[12] = f.origin.x;
      d[13] = f.origin.y;
      d[14] = f.origin.z;
      d[15] = 1;
      entity.setPosition(f.origin.x, f.origin.y, f.origin.z);
      entity.setRotation(q.setFromMat4(m));
    }
    for (const [id, entity] of this.droppedWeapons)
      if (!live.has(id)) {
        entity.destroy();
        this.droppedWeapons.delete(id);
      }
  }
  reviewCamera?: { eye: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } };
  draw(
    g: Game,
    alpha: number,
    dt: number,
    overview = false,
    predicted?: Soldier,
    salutes?: Snapshot["salutes"],
    rallies?: Snapshot["rallies"],
  ) {
    // Spread terrain rebuilds and presentation work over frames instead of
    // doing every shell's work in the frame it lands.
    // One heavy job a frame. The frame a shell lands already carries the
    // crater's simulation, so it does neither; after that, terrain rebuilds and
    // visual work (mesh uploads, casualty setup) take turns.
    this.setWindUniforms((this.drawTick(g, alpha) + 1) / 30);
    this.simSeconds = (this.drawTick(g, alpha) + 1) / 30;
    this.drawClouds();
    this.drawFreshCraters();
    const impact = this.worldChanged;
    this.worldChanged = false;
    const terrainStart = battlePerformance.begin();
    const rebuilt = impact || (this.visualTurn && this.visualWork.size) ? 0 : this.flushTerrainWork();
    battlePerformance.end("terrainWork", terrainStart);
    const visualStart = battlePerformance.begin();
    battlePerformance.count("visualJobs", impact || rebuilt ? 0 : this.visualWork.flush());
    battlePerformance.end("visualWork", visualStart);
    const blockStart = battlePerformance.begin();
    if (this.terrainBlocks?.flush()) battlePerformance.end("terrainBlocks", blockStart);
    this.visualTurn = rebuilt > 0;
    this.flushWorldBatches();
    this.frameDt = dt;
    this.drawEmplacements(g, alpha);
    const batteryStart = battlePerformance.begin();
    (this.batteryView ??= new BatteryView(
      this.app,
      () => this.fx(),
      () => this.battle(),
    )).draw(g, this.timeAlpha(alpha), dt, this.camera?.getPosition());
    battlePerformance.end("batteries", batteryStart);
    if (g.tanks?.list.length || this.tankView) this.tanks().draw(g, alpha, this.timeAlpha(alpha));
    if (g.sidecars?.list.length || this.sidecarView)
      (this.sidecarView ??= new SidecarView(
        this.app,
        (...a) => this.cube(...a),
        (c) => this.material(c),
        {
          meshMaterial: () => this.modelMaterial("#ffffff", true),
          fx: () => this.battle().core,
          ground: (x, z) => groundHeight(x, z, this.map),
          wet: () => groundMaterial(this.map) === "mud",
        },
      )).draw(g, alpha, overview || !g.localPlayer ? undefined : { id: g.localPlayerId, ...weaponAim(predicted ?? g.localPlayer) });
    this.drawDroppedWeapons(g, alpha);
    for (const kit of g.flames?.kits ?? []) {
      let marker = this.flamePickups.get(kit.id);
      if (!marker) {
        marker = this.joint("flame supply kit", this.app.root);
        this.cube("supply crate", 0, 0.25, 0, 0.7, 0.5, 0.6, "#535d42", false, marker);
        this.cube("fuel label", 0, 0.52, 0, 0.4, 0.02, 0.3, "#c4a86a", false, marker);
        this.flamePickups.set(kit.id, marker);
      }
      marker.enabled = !!kit.at;
      if (kit.at) marker.setPosition(kit.at.x, groundHeight(kit.at.x, kit.at.z, g.map), kit.at.z);
    }
    this.drawCount++;
    const eye = this.camera.getPosition(),
      look = this.camera.forward,
      zoomed = this.camera.camera!.fov < 45;
    const gestureFor = (p: Soldier, tick: number) => coopGesture(p, tick, salutes?.[p.id], rallies?.[p.id]);
    this.distantSoldiers?.begin();
    // Flag carriers (src/flag-carry.ts): always drawn in full, holding the staff.
    const carriers = this.flagCarriers;
    carriers.clear();
    for (const f of g.ctf?.flags ?? []) if (f.state === "carried" && f.carrier !== null) carriers.add(f.carrier);
    this.gaitFlood = g.rain ? floodAt(this.drawTick(g, alpha) + 1 - g.rainSince) : undefined;
    for (const soldier of g.players) {
      let p = soldier.id === g.localPlayerId ? (predicted ?? soldier) : soldier;
      // A predicted soldier is drawn where it will be, climbing too.
      const blend = p === predicted ? 1 : alpha;
      // Co-op snapshots come 15 times a second: other soldiers turn and look
      // between them too, instead of stepping round in 15 Hz jerks.
      if (this.tickSpan > 1 && p.id !== g.localPlayerId && p.hp > 0 && blend < 1) p = blendLook(this.previous[p.id], p, blend);
      // Training reserves inactive actors for other stations.
      if (mapTraits(g.map).practice && p.id !== this.localPlayerId && p.hp <= 0 && p.deaths === 0) {
        this.people[p.id].setLocalScale(pc.Vec3.ZERO);
        continue;
      }
      // A straw sack on its frame stands where the bayonet lane's stand-in is.
      if (p.strawDummy) {
        this.people[p.id].setLocalScale(pc.Vec3.ZERO);
        this.drawStrawDummy(p, this.drawTick(g, alpha));
        continue;
      }
      this.strawDummies.get(p.id)?.root.setLocalScale(pc.Vec3.ZERO);
      const visible = visualWeapon(p, this.drawTick(g, alpha));
      const kit = actorKit(visible);
      const previousKit = this.actorKits.get(p.id);
      if (
        previousKit !== undefined &&
        previousKit !== kit &&
        p.hp > 0 &&
        p.id !== this.localPlayerId &&
        previousKit.endsWith("-unarmed") === !!visible.unarmed &&
        this.weaponBatches?.length
      ) {
        this.swapWeapon(visible);
      } else if (previousKit !== undefined && previousKit !== kit && p.hp > 0) {
        const old = this.people[p.id];
        this.batchGroup = this.actorBatchFor(p.id);
        this.createSoldier(visible);
        this.people[p.id] = this.people.pop()!;
        this.soldiers[p.id] = this.soldiers.pop()!;
        old.destroy();
        this.batchGroup = -1;
        this.app.batcher!.generate([this.actorBatchFor(p.id), this.weaponBatchFor(p.id)]);
        this.boundSoldiers();
        if (p.id === this.localPlayerId) this.createFirstPersonRig(p.faction);
      }
      // Dead actors keep the kit actually rendered at death while setup waits.
      if (p.hp > 0) this.actorKits.set(p.id, kit);
      // A tank's crew are out of sight inside it.
      if (p.tank !== undefined && p.hp > 0) {
        this.people[p.id].setLocalScale(pc.Vec3.ZERO);
        continue;
      }
      // The predicted soldier runs a round trip ahead of the last snapshot, more
      // than 2 m at a sprint on a slow link; measured from the last snapshot
      // that read as a teleport every frame and threw away the hand-over
      // easing, so the landing after a drop snapped instead of gliding. It
      // is measured from where the soldier was last drawn instead.
      const handover = this.localHandover,
        fromDrawn = p === predicted && !!handover.source,
        e = this.people[p.id],
        previous = this.previous[p.id] ?? p,
        teleported = fromDrawn
          ? Math.hypot(handover.last.x - p.x, handover.last.z - p.z) > 2
          : Math.hypot(previous.x - p.x, previous.z - p.z) > 2;
      let x = teleported ? p.x : previous.x + (p.x - previous.x) * blend,
        y = teleported ? p.y : previous.y + (p.y - previous.y) * blend,
        z = teleported ? p.z : previous.z + (p.z - previous.z) * blend;
      // Co-op, next snapshot late: other soldiers carry on along their last
      // move for up to one snapshot gap instead of standing still
      // (CoopClient.lead); the late snapshot picks them up from there.
      if (this.soldierLead > 0 && p.id !== g.localPlayerId && p.hp > 0 && !teleported) {
        x += (p.x - previous.x) * this.soldierLead;
        z += (p.z - previous.z) * this.soldierLead;
        if (!p.fall && !p.hop) y += (p.y - previous.y) * this.soldierLead;
      }
      if (p.id === g.localPlayerId)
        ({ x, y, z } = this.easeLocalHandover(predicted ? "predicted" : "server", { x, y, z }, teleported || p.hp <= 0, dt));
      const rig = this.soldiers[p.id],
        tick = this.drawTick(g, alpha);
      let gameYaw = p.mantle ? mantleBodyYaw(p.mantle, p.yaw, tick) : p.yaw;
      // Into or out of a patrol car: a short step instead of a jump cut.
      const carFrame = this.carStep(g, p, rig, { x, y, z, yaw: gameYaw }, tick);
      if (carFrame) ({ x, y, z, yaw: gameYaw } = carFrame);
      const yaw = (-gameYaw * 180) / Math.PI;
      const gesture = gestureFor(p, tick);
      rig.bounds?.center.set(x, y + 1, z);
      // Far enough away, a living soldier is drawn as a stand-in and its
      // jointed model is hidden and left alone (src/soldier-standins.ts).
      const standKey = `${p.team}|${kit}`;
      if (
        !gesture &&
        this.distantSoldiers &&
        p.id !== this.localPlayerId &&
        p.hp > 0 &&
        rig.alive &&
        !p.unarmed &&
        p.mountedGun === undefined &&
        p.sidecar === undefined &&
        !p.downed &&
        !p.tending &&
        !p.carrying &&
        !p.prone &&
        !carriers.has(p.id) &&
        standInDue(Math.hypot(x - eye.x, y + 1 - eye.y, z - eye.z), !!rig.standIn, zoomed, this.standInDistance)
      ) {
        if (!this.distantSoldiers.has(standKey)) this.bakeStandIn(p, standKey);
        if (!rig.standIn) {
          rig.standIn = true;
          rig.gait = { phase: rig.phase, x, z, crouch: rig.crouch, amplitude: Math.min(1, rig.motion) };
          // The hidden model is also put far below the field: collapsed in
          // place, its thousands of triangles would all land on one spot of
          // the screen, while out of view the GPU drops them before drawing.
          e.setLocalScale(0, 0, 0);
          e.setPosition(x, -10000, z);
        }
        const swing = advanceGait(rig.gait!, x, z, p.crouched, dt);
        this.distantSoldiers.add(standKey, x, y, z, yaw, swing, rig.gait!.crouch, crouchRules.drop);
        continue;
      }
      let woke = false;
      if (rig.standIn) {
        rig.standIn = false;
        rig.gait = undefined;
        rig.placed = undefined;
        rig.owedSeconds = 0;
        if (p.hp > 0) e.setLocalScale(1, 1, 1);
        woke = true;
      }
      // Posing a soldier re-derives every one of its parts' transforms, which is
      // the largest per-frame cost of a big battle. Soldiers the camera cannot
      // see are posed one frame in four, and distant ones every other frame;
      // the time skipped is owed to the next pose, so nothing runs slow.
      const { every, inView } = soldierCadence(
        p.id === this.localPlayerId || p.hp <= 0 || !rig.alive,
        x - eye.x,
        y + 1 - eye.y,
        z - eye.z,
        look,
        zoomed,
      );
      rig.owedSeconds = (rig.owedSeconds ?? 0) + dt;
      const pose = gesture || woke || every === 1 || (this.drawCount + p.id) % every === 0;
      // A soldier in view moves every frame, so a runner never judders. One
      // standing still keeps its transforms: moving the root would mark every
      // part for recalculation.
      if (pose || inView) {
        const placed = (rig.placed ??= { x: NaN, y: NaN, z: NaN, yaw: NaN });
        if (placed.x !== x || placed.y !== y || placed.z !== z) {
          e.setPosition(x, y, z);
          placed.x = x;
          placed.y = y;
          placed.z = z;
        }
        if (placed.yaw !== yaw) {
          e.setEulerAngles(0, yaw, 0);
          placed.yaw = yaw;
        }
      }
      if (!pose) continue;
      if (rig.supportRest) {
        rig.supportHand.setLocalPosition(rig.supportRest.at);
        rig.supportHand.setLocalRotation(rig.supportRest.rotation);
        rig.supportRest = undefined;
      }
      const owed = rig.owedSeconds;
      rig.owedSeconds = 0;
      if (p.hp > 0) {
        if (e.getLocalScale().x !== 1) e.setLocalScale(1, 1, 1);
        rig.deathAt = null;
        rig.remnantCreated = false;
        rig.fallReady = undefined;
        rig.downAtRange = false;
        rig.settled = false;
        rig.deathStyle = undefined;
        this.visualWork.delete(`casualty:${p.id}`);
        this.pendingCasualties.delete(p.id);
        this.animateSoldier(visible, x, z, owed, tick, gesture);
        const grounded =
          visible.downed || visible.tending || visible.carrying || proneAmount(visible, tick) > 0
            ? this.poseCasualtyCare(g, visible, rig, tick, owed)
            : false;
        showRifle(rig, p.mountedGun === undefined && !grounded);
        if (carriers.has(p.id) && !visible.downed) this.poseFlagCarry(rig);
        else if (p.sidecar !== undefined) this.poseCarHands(g, p, rig);
        if (rig.carFrame) this.poseCarStep(rig, rig.carFrame);
        this.applyModelDetail(p, rig);
        this.poseGasMask(rig, maskProgress(p, tick));
      } else {
        if (rig.deathAt === null) {
          rig.deathAt = tick;
          rig.deathStyle ??= deathStyle(this.deathCauses?.get(p.id));
          this.soldierStats.collapses++;
        }
        rig.alive = false;
        // The weapon in hand fell on its own (src/weapon-drops.ts).
        showRifle(rig, !p.weaponDropped);
        if (!rig.remnantCreated) {
          e.setLocalScale(pc.Vec3.ONE);
          this.queueCasualty(p);
        }
        const pending = this.pendingCasualties.has(p.id);
        // A distant body lies where it fell for as long as a ragdoll would last.
        const down = !!rig.downAtRange && tick - rig.deathAt < casualtyRules.lifetime * 30;
        e.setLocalScale(pending || down ? pc.Vec3.ONE : pc.Vec3.ZERO);
        if (pending || down) this.poseDeathFall(p, rig, tick - rig.deathAt, down);
      }
    }
    this.drawRearFigures(g, eye);
    this.drawStretchers(g);
    this.drawCasualties(dt);
    this.drawSettled();
    this.distantSoldiers?.end();
    const objectiveRevision = g.map.destruction?.terrainRevision ?? 0;
    const positionObjectives = this.objectiveTerrainRevision !== objectiveRevision;
    for (let i = 0; i < this.rings.length; i++) {
      const s = g.sectors[i],
        // Coloured from the player's side: their own flags blue, the enemy's red.
        state: FlagState = s.contested ? "contested" : s.owner ? hue(g, s.owner) : "neutral",
        // Domination flags are dyed cloth over a worn painted ring; other modes keep a bright beacon.
        flags = g.scoring === "domination",
        c = flags ? flagColor(state, this.map) : beaconColors[state],
        // Attack and defend: a ring that cannot change hands now fades to grey.
        ringColor = flagStatus(g, i) !== "open" ? lockedRingColor : flags ? flagRingColor(state, this.map) : c;
      const root = this.rings[i];
      if (g.scoring === "domination" && positionObjectives) {
        const water = this.map.fort && inFortRect(s, this.map.fort.water) ? this.map.fort.waterHeight : 0;
        root.setPosition(s.x, (s.y ?? groundHeight(s.x, s.z, this.map)) + water + 0.04, s.z);
      }
      for (const child of root.children) {
        const e = child as pc.Entity;
        // A render component built from its own mesh instances ignores `material`,
        // so the cloth's instance is dyed directly.
        if (e.name === "flag cloth") e.render!.meshInstances[0].material = this.flagMaterial(c);
        else if (e.name === "boundary ring") e.render!.meshInstances[0].material = this.material(ringColor);
        else if (e.name !== "flagpole" && e.name !== "boundary") e.render!.material = this.material(c);
        if (g.scoring === "domination" && positionObjectives && e.name === "boundary") {
          const local = e.getLocalPosition();
          const point = {
            x: s.x + local.x,
            z: s.z + local.z,
            // A deck flag's ring lies on the deck around it, and gaps over open drops.
            y:
              s.y !== undefined
                ? supportHeight(s.x + local.x, s.z + local.z, g.map, s.y + 0.23, 0.45)
                : groundHeight(s.x + local.x, s.z + local.z, g.map),
          };
          const surface = this.map.fort
            ? Math.max(
                supportHeight(point.x, point.z, this.map, 0.23),
                inFortRect(point, this.map.fort.water) ? this.map.fort.waterHeight : 0,
              )
            : point.y;
          e.setLocalPosition(local.x, surface - root.getPosition().y + 0.04, local.z);
          // Strips over open drops are left out of the ring's mesh.
          if (flagContains(g, point, s)) e.tags.remove("gap");
          else e.tags.add("gap");
        }
      }
      if (g.scoring === "domination" && positionObjectives) this.drawRing(root);
    }
    this.objectiveTerrainRevision = objectiveRevision;
    this.ctfMarkers.draw(g, overview);
    const p = predicted ?? g.localPlayer,
      watched =
        p.hp <= 0 && !overview && this.spectating !== null && g.players[this.spectating]?.hp > 0 ? g.players[this.spectating] : undefined,
      gun = mountedGun(g, p),
      crewed = p.hp > 0 && !overview ? crewTank(g, p) : undefined,
      firstPerson = (firstPersonView(p, true) || !!gun) && !overview && !watched && !crewed,
      deathView = p.hp <= 0 && !overview && !watched ? this.deathView : null,
      baseView = deathView ?? gun ?? weaponAim(watched ?? p),
      view = {
        yaw: baseView.yaw + (overview || firstPerson || deathView ? 0 : this.cameraReaction.yaw),
        pitch: baseView.pitch + (overview || firstPerson || deathView ? 0 : this.cameraReaction.pitch),
      },
      d = p.hp <= 0 ? 3.5 : p.command.aim ? 2.5 : 4,
      dir = {
        x: Math.sin(view.yaw) * Math.cos(view.pitch),
        y: Math.sin(view.pitch),
        z: -Math.cos(view.yaw) * Math.cos(view.pitch),
      };
    const visual = this.people[watched?.id ?? g.localPlayerId].getPosition();
    // Down and bleeding (src/downed.ts), the eye is near the ground.
    const lying = (watched ?? p).downed;
    const flat = proneAmount(watched ?? p, this.drawTick(g, alpha) + 1);
    const cameraDrop = lying
      ? downedDrop
      : flat > 0
        ? crouchRules.drop + (proneRules.drop - crouchRules.drop) * flat
        : crouchRules.drop *
          (firstPerson
            ? (this.soldiers[g.localPlayerId].carFrame?.seated ?? Number(p.crouched))
            : this.soldiers[watched?.id ?? g.localPlayerId].crouch);
    // A tank commander looks on from behind and above the hull.
    // The eye rides with the hull: it trails a moment behind as the tank
    // moves, bobs with its springs and shudders with the engine.
    const ride = crewed ? this.tankView?.rideOf(crewed.id) : undefined;
    const tankEye = crewed ? tankCamera(this.tankFollow(crewed, alpha, ride?.heave ?? 0), view.yaw, view.pitch) : undefined;
    if (!crewed) this.tankLag = undefined;
    // A raised periscope rifle lifts the eye to its top mirror.
    const raised = firstPerson && !gun ? periscopeLift(p) : 0;
    const pivot =
        tankEye?.pivot ?? (gun ? emplacementView(gun).eye : { x: visual.x, y: visual.y + 1.65 - cameraDrop + raised, z: visual.z }),
      desired = tankEye?.desired ?? {
        x: visual.x - dir.x * d + Math.cos(view.yaw) * 0.65,
        y: visual.y + 2.5 - cameraDrop - dir.y * d,
        z: visual.z - dir.z * d + Math.sin(view.yaw) * 0.65,
      },
      f = firstPerson ? 0 : this.ray(pivot, desired) * 0.95;
    const pos = new pc.Vec3(pivot.x + (desired.x - pivot.x) * f, pivot.y + (desired.y - pivot.y) * f, pivot.z + (desired.z - pivot.z) * f);
    this.camera.setPosition(pos);
    this.camera.lookAt(pos.x + dir.x * 20, pos.y + dir.y * 20, pos.z + dir.z * 20);
    // Lying wounded, the view lists to one side.
    if (lying && firstPerson && !watched) this.camera.rotateLocal(0, 0, -7 * Math.min(1, (g.tick - lying.since) / 14));
    // The player's own death, from the eye (src/death-sequence.ts).
    const dying = !overview && !watched && !this.reviewCamera && !this.filmCamera ? this.deathCamera(g, p, visual, alpha) : false;
    if (!dying) {
      this.deathFrame = null;
      if (this.localCorpse && this.casualties.includes(this.localCorpse)) this.localCorpse.entity.enabled = true;
    }
    if (p.hp > 0 && !overview) this.livingEye = { x: pivot.x, y: pivot.y, z: pivot.z, yaw: view.yaw, pitch: view.pitch, ground: visual.y };
    // Render review only: a fixed camera anywhere, for overviews of the map.
    if (this.reviewCamera) {
      const { eye, target } = this.reviewCamera;
      this.camera.setPosition(eye.x, eye.y, eye.z);
      this.camera.lookAt(target.x, target.y, target.z);
    }
    // Climbing out, the eye glances down at the ledge the hands go to, then
    // comes back up as the body goes over (no aim is possible mid-climb).
    if (firstPerson && p.mantle && p.hp > 0 && !this.reviewCamera)
      this.camera.rotateLocal(-mantleGlance(p.mantle, this.drawTick(g, alpha)), 0, 0);
    // Recoil is authoritative in weaponAim. Cosmetic blast angles cannot move
    // the first-person sight away from the direction used by the simulation.
    if (!overview && !firstPerson && !deathView && !dying) this.camera.rotateLocal(0, 0, this.cameraReaction.roll);
    // Inside a tank: the hull's roll comes through, the main gun kicks the
    // view, and the engine shakes it a little, harder under load.
    if (ride && !this.reviewCamera) {
      const time = (this.drawTick(g, alpha) + 1) / 30,
        shake = battleFxSettings.shake ? 1 : 0.3;
      this.camera.rotateLocal(-ride.recoil * 1.6 * shake, 0, ride.roll * 25 + Math.sin(time * 41) * ride.shudder * 6 * shake);
      this.camera.translateLocal(
        Math.sin(time * 53) * ride.shudder * 0.4 * shake,
        Math.sin(time * 67 + 1) * ride.shudder * 0.6 * shake,
        ride.recoil * 0.35 * shake,
      );
    }
    // A shot jolts the eye back and rolls the view about its own axis; the
    // centre of the sight stays on the line the round takes.
    if (firstPerson && p.hp > 0) {
      const feel = gun ? recoilFeel.emplaced : (feelFor(p) ?? recoilFeel.rifle);
      const last = gun ? gun.lastShotAt : p.lastShotAt,
        age = (this.drawTick(g, alpha) - last) / 30;
      const kick = age >= 0 ? Math.exp(-20 * age) : 0;
      if (kick > 0.002) {
        const buzz = feel.buzz ? recoilBuzz(gun ? gun.lastShotAt : p.recoilShots, p.id) : 1;
        this.camera.translateLocal(0, kick * feel.jolt * 0.15 * buzz, kick * feel.jolt);
        this.camera.rotateLocal(0, 0, kick * feel.roll * buzz);
      }
    }
    // A near blast shakes the eye: a jolt of position and roll only, so the
    // centre of a first-person sight stays on the simulation's aim line.
    const tremor =
      overview || this.reviewCamera || !battleFxSettings.shake
        ? 0
        : Math.max(
            this.battleFxView?.core.tremor(pos) ?? 0,
            this.map.fort ? thumpShake(this.drawTick(g, alpha) + 1, pos, g.standTo) * 0.3 : 0,
          );
    if (tremor > 0.01) {
      const t = (this.drawTick(g, alpha) + 1) / 30,
        n = (k: number) => Math.sin(t * 61 + k) * 0.6 + Math.sin(t * 37.3 + k * 2.1) * 0.4;
      this.camera.translateLocal(n(1) * tremor * 0.09, n(2) * tremor * 0.12, n(3) * tremor * 0.05);
      this.camera.rotateLocal(0, 0, n(4) * tremor * 1.6);
    }
    this.camera.camera!.projection = pc.PROJECTION_PERSPECTIVE;
    this.camera.camera!.fov +=
      ((crewed
        ? 65 + (ride?.recoil ?? 0) * 6
        : p.hp <= 0
          ? 70 - 15 * (deathView?.zoom ?? 0)
          : 70 +
            ((!gun && scoped(p) ? scopeFov : !gun && periscopeRaised(p) ? periscopeRules.fov : 50) - 70) *
              (gun ? Number(p.command.aim) : aimBlend(p, this.drawTick(g, alpha)))) -
        this.camera.camera!.fov) *
      (1 - Math.exp(-16 * dt));
    this.camera.camera!.nearClip = firstPerson || (dying && (this.deathFrame?.lift ?? 1) < 0.5) ? 0.04 : 0.08;
    if (this.fortRoof) this.fortRoof.enabled = !overview;
    this.applyMatchLight(g, alpha);
    if (overview) {
      // Opt-in observer view for reviewing whole-map layouts and bot routes.
      this.camera.camera!.projection = pc.PROJECTION_ORTHOGRAPHIC;
      this.camera.camera!.orthoHeight = this.map.depth / 2 + 5;
      this.camera.setPosition(0, 100, 0);
      this.camera.setEulerAngles(-90, 0, 0);
      this.app.scene.fog.type = "none";
      this.overviewLook();
    }
    this.drawFirstPerson(visualWeapon(p, this.drawTick(g, alpha)), this.drawTick(g, alpha), dt, gestureFor(p, this.drawTick(g, alpha)));
    if (this.firstPersonRig && ((scoped(p) && sighted(p, g.tick, true)) || periscopeRaised(p))) this.firstPersonRig.root.enabled = false;
    if (this.firstPersonRig && (overview || gun || crewed)) this.firstPersonRig.root.enabled = false;
    if (this.firstPersonRig && this.filmCamera && !overview) this.firstPersonRig.root.enabled = false;
    this.ctfMarkers.placeView(g, this.viewStaffFrame(), this.firstPersonRig?.flagBob);
    const film = overview ? null : this.filmCamera;
    if (film) {
      this.camera.camera!.projection = pc.PROJECTION_PERSPECTIVE;
      this.camera.setPosition(film.x, film.y, film.z);
      this.camera.lookAt(film.tx, film.ty, film.tz);
      this.camera.camera!.fov = film.fov;
      this.camera.camera!.nearClip = 0.08;
      if (this.firstPersonRig) this.firstPersonRig.root.enabled = false;
    }
    if (firstPerson) this.people[this.localPlayerId].setLocalScale(pc.Vec3.ZERO);
    this.drawProjectiles(g, alpha);
    this.drawGrenades(g, alpha);
    this.drawArtillery(g, alpha);
    this.drawSmoke(g, alpha);
    this.drawEnvironmentEffects(dt);
    if (this.relightDue.size || this.relightQueue.length) this.relightRooms(g.tick);
    if (this.map.destruction?.failing || this.kitCollapseView) {
      const collapseStart = battlePerformance.begin();
      this.kitCollapse.update(dt, g.tick, this.timeAlpha(alpha));
      battlePerformance.end("kitCollapse", collapseStart);
    }
    this.drawBackdrop(g, alpha);
    this.drawCampSmoke(g, alpha);
    this.drawSkyLife(g, alpha, dt, overview);
    this.drawAtmosphere(g, alpha);
    if (this.raining && this.rainView && !overview) {
      const rainStart = battlePerformance.begin(),
        seconds = (this.drawTick(g, alpha) + 1) / 30;
      this.rainView.draw(
        this.camera.getPosition(),
        this.camera.right,
        this.camera.up,
        seconds,
        floodAt(this.drawTick(g, alpha) + 1 - g.rainSince),
        rainIntensity(seconds),
        dt,
      );
      battlePerformance.end("rain", rainStart);
    }
    if (fortSiegeOn(this.map) && !overview && this.app.graphicsDevice) {
      const siegeStart = battlePerformance.begin();
      this.drawFortSiege(this.drawTick(g, alpha) + 1, g.standTo);
      battlePerformance.end("siege", siegeStart);
    }
    if (heatAndSeaOn(this.map) && !overview && this.app.graphicsDevice) {
      const heatStart = battlePerformance.begin();
      (this.heatView ??= new HeatSeaView(this.app, this.mapRoot, this.map, this.quality)).draw(
        this.camera.getPosition(),
        this.camera.right,
        this.camera.up,
        this.camera.forward,
        (this.drawTick(g, alpha) + 1) / 30,
        this.look.sky.glow,
      );
      battlePerformance.end("heat", heatStart);
    }
    this.drawGroundScatter(overview);
    if (g.gas.clouds.length || this.gasView)
      (this.gasView ??= this.createGasView()).draw(g, this.timeAlpha(alpha), this.camera.getPosition(), this.quality);
    if (this.map.night) this.drawNight(g, alpha);
    this.drawWeaponHeat(g, dt);
    for (const fx of this.effects) {
      fx.life -= dt;
      const size = fx.life * 0.7;
      fx.e.setLocalScale(size, size, size);
    }
    this.effects = this.effects.filter((fx) => {
      if (fx.life > 0) return true;
      fx.e.destroy();
      return false;
    });
    const effectStart = battlePerformance.begin();
    this.weaponFx?.draw(dt, this.camera.getPosition(), this.camera.right, this.camera.up);
    if (g.fires.list.length) {
      const wind = this.wind,
        pace = 0.4 + 2.2 * driftSpeed(wind.strength),
        sites = this.fireSites;
      sites.length = 0;
      for (const f of g.fires.list) sites.push({ id: f.id, x: f.x, y: f.y, z: f.z, ...fireLook(f, g.tick) });
      this.battle().core.timber(sites, dt, { x: wind.dir.x * pace, z: wind.dir.z * pace });
    }
    // The Zeppelin raid's opening: Archie bursting round the airship while
    // the match stands to (src/flak.ts).
    if (this.map.sky && g.standTo > 0) {
      const tick = this.drawTick(g, alpha) + 1;
      if (tick < this.flakSeen) this.flakSeen = -1;
      for (const b of flakBursts(this.flakSeen + 1e-6, tick, g.standTo)) this.battle().core.flak(b, b.seed);
      this.flakSeen = tick;
    }
    if (this.map.zeppelin && !overview) this.drawZeppelinRaid(g, alpha, dt);
    if (this.battleFxView) {
      const wind = this.wind,
        pace = 0.4 + 2.2 * driftSpeed(wind.strength);
      this.battleFxView.draw(dt, this.camera.getPosition(), this.camera.right, this.camera.up, {
        x: wind.dir.x * pace,
        z: wind.dir.z * pace,
      });
    }
    battlePerformance.end("weaponEffects", effectStart);
    if (!this.map.sky && this.blobsOn) this.drawContactBlobs(g);
  }
  private contactBlobs?: ContactBlobs;
  private readonly blobsOn = visualSwitch("blobs");
  private blobCasters: BlobCaster[] = [];
  // Soft discs under soldiers and tanks past the shadow distance (src/contact-blobs.ts).
  private drawContactBlobs(g: Game) {
    const casters = this.blobCasters,
      rules = contactBlobRules;
    casters.length = 0;
    for (const p of g.players) {
      if (p.hp <= 0 || p.tank !== undefined || p.mountedGun !== undefined) continue;
      const ground = groundHeight(p.x, p.z, this.map);
      if (p.y - ground > 0.6) continue;
      casters.push(
        p.prone
          ? { x: p.x, z: p.z, y: ground, yaw: p.yaw, radius: rules.prone[0], length: rules.prone[1] }
          : { x: p.x, z: p.z, y: ground, yaw: p.yaw, radius: rules.soldier },
      );
    }
    for (const t of g.tanks?.list ?? [])
      casters.push({ x: t.x, z: t.z, y: groundHeight(t.x, t.z, this.map), yaw: t.yaw, radius: rules.tank * 0.6, length: rules.tank });
    this.contactBlobs ??= new ContactBlobs(this.app, this.app.root);
    this.contactBlobs.draw(casters, this.camera.getPosition(), qualityProfiles[this.quality].shadowDistance);
  }
  // The overview is a flat picture for the map guide (tools/map-overheads.mjs).
  // From straight above, every water pixel's view ray tilts toward the one
  // camera point, so the sea catches a sun glint hundreds of metres wide;
  // bloom then smeared it into a white veil over the land. Matte water and no
  // bloom keep the picture clear. Mist banks seen from above only veil it too.
  private overviewLook() {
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
  private overviewSet = false;
  private drawGroundScatter(overview: boolean) {
    if (!this.app.graphicsDevice || !this.groundScatterOn) return;
    const start = battlePerformance.begin();
    let view = this.groundScatter;
    if (!view || view.map !== this.map || view.quality !== this.quality) {
      view?.destroy();
      view = this.groundScatter = new GroundScatterView(this.app, this.app.root, this.map, this.quality, this.scatterMaterial());
    }
    const eye = this.camera.getPosition();
    // A filmed camera high over the field (the match intro's flight) sees
    // none of it: building chunks under a fast camera only costs frames.
    const aloft = !!this.filmCamera && !this.map.sky && eye.y - groundHeight(eye.x, eye.z, this.map) > 7;
    view.root.enabled = !overview && !aloft;
    if (!overview && !aloft) view.update(eye.x, eye.y, eye.z, this.scatterBudget);
    battlePerformance.end("groundScatter", start);
    battlePerformance.gauge("groundScatter", view.drawn());
  }
  private scatterMaterial() {
    let m = this.materials.get("ground scatter");
    if (!m) {
      const material = new pc.StandardMaterial();
      material.diffuseVertexColor = true;
      material.gloss = 0.12;
      material.cull = pc.CULLFACE_NONE;
      material.update();
      this.materials.set("ground scatter", (m = material));
    }
    return m;
  }
  // Hot light machine guns in other soldiers' hands shimmer and smoke too.
  private drawWeaponHeat(g: Game, dt: number) {
    if (!this.weaponFx) return;
    const eye = this.camera.getPosition();
    for (const q of g.players) {
      if (
        q.hp <= 0 ||
        q.mountedGun !== undefined ||
        q.weapon === "pistol" ||
        q.barrel.heat < 0.3 ||
        (q.id === this.localPlayerId && firstPersonView(q, true))
      )
        continue;
      const rig = this.soldiers[q.id];
      if (!rig || rig.standIn || Math.hypot(q.x - eye.x, q.z - eye.z) > 60) continue;
      const m = rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, 0.025, barrelEnd(q.weapon, q.weaponId))),
        f = rig.rifle.forward;
      this.weaponFx.heat(
        {
          key: `soldier-${q.id}`,
          at: { x: m.x, y: m.y, z: m.z },
          dir: { x: f.x, y: f.y, z: f.z },
          length: 0.45,
          heat: q.barrel.heat,
          overheated: q.barrel.overheated,
          water: this.waterCooled(q.weaponId, false),
          near: false,
        },
        dt,
      );
    }
  }
  private drawGrenades(g: Game, alpha: number) {
    const active = new Set(g.grenades.map((p) => p.id));
    for (const [id, entity] of this.grenades)
      if (!active.has(id)) {
        entity.destroy();
        this.grenades.delete(id);
      }
    for (const grenade of g.grenades) {
      let entity = this.grenades.get(grenade.id);
      if (!entity) {
        entity = this.joint("grenade", this.app.root);
        // Smoke is the usual canister; a bomb takes its side's look.
        const look = grenade.kind === "smoke" ? { shape: "egg", body: "#b8b49e", fuse: "#ebc77a" } : grenadeLook(g.map, grenade.team);
        const shell = new pc.Entity("grenade shell");
        shell.addComponent("render", { type: look.shape === "tin" ? "cylinder" : "sphere", material: this.material(look.body) });
        if (look.shape === "tin") {
          // A jam tin, its lid bound down with wire, the fuse out of the top.
          shell.setLocalScale(0.17, 0.2, 0.17);
          this.cube("jam tin binding", 0, 0.02, 0, 0.18, 0.025, 0.18, "#6d5f47", false, entity);
          this.cube("jam tin fuse", 0.03, 0.14, 0, 0.025, 0.09, 0.025, look.fuse, false, entity);
        } else if (look.shape === "ball") {
          // A round iron bomb with a short brass fuse.
          shell.setLocalScale(0.25, 0.25, 0.25);
          this.cube("bomb fuse", 0, 0.14, 0, 0.05, 0.05, 0.05, look.fuse, false, entity);
        } else {
          shell.setLocalScale(0.24, 0.28, 0.24);
          this.cube("grenade fuse", 0, 0.15, 0, 0.07, 0.06, 0.07, look.fuse, false, entity);
        }
        entity.addChild(shell);
        this.grenades.set(grenade.id, entity);
      }
      const previous = this.previousGrenades.get(grenade.id) ?? grenade;
      entity.setPosition(
        previous.x + (grenade.x - previous.x) * alpha,
        previous.y + (grenade.y - previous.y) * alpha,
        previous.z + (grenade.z - previous.z) * alpha,
      );
      const spin = (g.tick - grenade.bornAt + alpha) * 14;
      entity.setEulerAngles(spin, spin * 0.6, 0);
    }
  }
  private drawSmoke(g: Game, alpha: number) {
    const wind = this.wind;
    const active = new Set(g.smokeClouds.map((s) => s.id));
    for (const [id, volume] of this.smokeVolumes)
      if (!active.has(id)) {
        volume.root.destroy();
        volume.material.destroy();
        this.smokeVolumes.delete(id);
      }
    for (const cloud of g.smokeClouds) {
      let volume = this.smokeVolumes.get(cloud.id);
      if (!volume) {
        const root = this.joint("concealing smoke cloud", this.app.root),
          material = this.dustMaterial("#c4c8c6");
        for (let i = 0; i < 15; i++) {
          const puff = this.joint("smoke volume", root);
          puff.addComponent("render", {
            type: "plane",
            material,
            castShadows: false,
            receiveShadows: false,
          });
        }
        volume = { root, material };
        this.smokeVolumes.set(cloud.id, volume);
      }
      const age = (g.tick - cloud.bornAt + alpha) / 30,
        density = smokeDensity(cloud, this.drawTick(g, alpha) + 1);
      const radius = smokeRules.radius * (0.3 + 0.7 * density),
        height = smokeRules.height * (0.5 + 0.5 * density);
      volume.root.setPosition(cloud.x, cloud.y, cloud.z);
      volume.material.opacity = density * 1.3;
      volume.material.update();
      for (let i = 0; i < volume.root.children.length; i++) {
        const puff = volume.root.children[i],
          angle = i * 2.4 + Math.sin(age * 0.25 + i) * 0.06;
        const ring = i < 3 ? 0 : 0.49;
        // Higher puffs lean a little downwind, kept inside the cloud the
        // rules use for sight, so the drift never shows false cover.
        const rise = Math.sin(i * 1.7),
          lean = radius * 0.06 * Math.min(1, windStrength(wind, age, cloud.x, cloud.z)) * (rise + 1) * 0.5;
        puff.setLocalPosition(
          Math.cos(angle) * radius * ring * (1 - 0.12 * ring) + wind.dir.x * lean,
          rise * height * 0.16,
          Math.sin(angle) * radius * ring * (1 - 0.12 * ring) + wind.dir.z * lean,
        );
        const swell = 1 + Math.sin(age * 0.8 + i) * 0.06;
        this.faceCamera(puff as pc.Entity, Math.sin(i * 2.4 + age * 0.15) * 9);
        // Keep the visible billows within the existing optical envelope.
        puff.setLocalScale(radius * 1.15 * swell, 1, height * 1.5 * swell);
      }
    }
  }
  private drawArtillery(g: Game, alpha: number) {
    const markers: {
      id: number;
      target: Vec;
      radius: number;
      color: string;
    }[] = [];
    if (this.artilleryPreview)
      markers.push({
        id: -1,
        target: this.artilleryPreview.target,
        radius: artilleryRules.scatterRadius,
        color: this.artilleryPreview.valid ? "#8cdaa4" : "#db875d",
      });
    const active = new Set(markers.map((m) => m.id));
    for (const [id, entity] of this.artilleryMarkers)
      if (!active.has(id)) {
        entity.destroy();
        this.artilleryMarkers.delete(id);
      }
    for (const marker of markers) {
      let root = this.artilleryMarkers.get(marker.id);
      if (!root) {
        root = this.joint("artillery ground marker", this.app.root);
        for (let i = 0; i < 40; i++) this.cube("warning dash", 0, 0, 0, 0.2, 0.06, 1.2, marker.color, false, root);
        this.cube("target beacon", 0, 0, 0, 0.16, 4, 0.16, marker.color, false, root);
        this.artilleryMarkers.set(marker.id, root);
      }
      root.enabled = marker.id === -1 || Math.sin(g.tick * 0.12) > -0.5;
      for (let i = 0; i < 40; i++) {
        const angle = (i / 40) * Math.PI * 2,
          x = marker.target.x + Math.sin(angle) * marker.radius,
          z = marker.target.z + Math.cos(angle) * marker.radius;
        const dash = root.children[i] as pc.Entity;
        dash.setPosition(x, groundHeight(x, z, this.map) + 0.1, z);
        dash.setEulerAngles(0, (angle * 180) / Math.PI, 0);
        dash.render!.material = this.material(marker.color);
      }
      const beacon = root.children[40] as pc.Entity;
      beacon.setPosition(marker.target.x, groundHeight(marker.target.x, marker.target.z, this.map) + 2, marker.target.z);
      beacon.render!.material = this.material(marker.color);
    }
    const shells = new Set(g.artillery.shells.map((s) => s.id));
    for (const [id, entity] of this.shells)
      if (!shells.has(id)) {
        entity.destroy();
        this.shells.delete(id);
      }
    // Shells in flight, drawn as the battery draws them on the way up.
    const eye = this.camera?.getPosition();
    for (const shell of g.artillery.shells) {
      if (this.batteryView?.owns(g, shell)) continue;
      const previous = this.previousShells.get(shell.id) ?? shell;
      const x = previous.x + (shell.x - previous.x) * alpha,
        y = previous.y + (shell.y - previous.y) * alpha,
        z = previous.z + (shell.z - previous.z) * alpha;
      this.battle().core.streaks.push(shellStreak({ x, y, z }, { x: shell.vx, y: shell.vy, z: shell.vz }, eye));
    }
  }
  // Every burst, from a grenade to a heavy shell, is drawn from the pooled
  // battle effects (src/battle-fx.ts): flash, fireball, earth column, ejecta,
  // ground surge, clods and hanging smoke. Nothing is created per blast.
  private blastEffect(at: V3, _radius: number, kind: BlastKind, seed: number) {
    this.blastSequence++;
    const eye = this.camera.getPosition();
    // Far bursts still show, but a little smaller than their full look.
    const d = Math.hypot(at.x - eye.x, at.z - eye.z);
    this.battle().core.blast(at, kind, seed + this.blastSequence * 0.137, d > 220 ? 0.8 : 1);
    if (d < blastMarkRules.view) this.blastMarks(at, kind, seed + this.blastSequence * 0.291);
  }
  // Polish E1 PR 2: earth splashed up the walls a blast faces, scorch on the
  // nearest, and scorch on hard ground that takes no crater. They last the
  // match in the battle effects' mark pool (256, 64 on Low).
  private blastMarks(at: V3, kind: BlastKind, seed: number) {
    const core = this.battle().core,
      reach = blastMarkRules.reach[kind],
      size = blastMarkRules.size[kind];
    const earth = core.options.earth;
    for (const [i, face] of blastFaces(this.map, at, reach).entries()) {
      const near = 1 - face.distance / reach;
      core.mark(face.on, face.normal, "splash", size * (0.55 + 0.45 * near), seed + i * 1.7, earth);
      if (near > 0.45) core.mark(face.on, face.normal, "scorch", size * 0.6 * near, seed + i * 2.3);
    }
    const ground = groundHeight(at.x, at.z, this.map);
    if (blastMarkRules.hardGround.has(groundMaterial(this.map)) && Math.abs(at.y - ground) < 0.6)
      core.mark({ x: at.x, y: ground + 0.02, z: at.z }, { x: 0, y: 1, z: 0 }, "scorch", size * 1.2, seed + 9.1);
  }
  // Period phosphorus tracers burn a warm red-orange for both sides; ball
  // rounds show only as a faint grey streak.
  private tracerMaterial(kind: "tracer" | "ball") {
    const key = `projectile-${kind}`;
    if (!this.materials.has(key)) {
      const material = new pc.StandardMaterial();
      material.diffuse = color(kind === "tracer" ? "#ff9a52" : "#b9b1a3");
      material.emissive = material.diffuse.clone();
      material.emissiveIntensity = kind === "tracer" ? 1.5 : this.map.night ? 0.18 : 0.55;
      material.useLighting = false;
      material.useFog = false;
      material.update();
      this.materials.set(key, material);
    }
    return this.materials.get(key)!;
  }
  // Rounds in flight, written as streaks into the pooled battle effects:
  // machine-gun tracers burn red-orange with a soft halo; every other round
  // is a pale streak with a glint at its head, kept visible at any range
  // (roundRules in battle-fx.ts), that snaps past the eye on a near miss.
  // Nothing is created per round.
  private drawProjectiles(g: Game, alpha: number) {
    if (!g.projectiles.length) return;
    const core = this.battle().core,
      eye = this.camera.getPosition();
    for (const p of g.projectiles) {
      const previous = this.previousProjectiles.get(p.id) ?? p;
      const x = previous.x + (p.x - previous.x) * alpha;
      const y = previous.y + (p.y - previous.y) * alpha;
      const z = previous.z + (p.z - previous.z) * alpha;
      const speed = Math.hypot(p.vx, p.vy, p.vz) || 1,
        dx = p.vx / speed,
        dy = p.vy / speed,
        dz = p.vz / speed;
      const travelled = projectileRange - p.remaining - (speed / 30) * (1 - alpha);
      const lit = tracerRound(p);
      // Closest approach of the last tick's path to the eye.
      const ex = eye.x - x,
        ey = eye.y - y,
        ez = eye.z - z,
        along = ex * dx + ey * dy + ez * dz;
      const back = Math.max(-speed / 30, Math.min(0, along));
      const miss = Math.hypot(ex - dx * back, ey - dy * back, ez - dz * back);
      const snap = !lit && p.actor !== this.localPlayerId && miss < 2.2 && along < 0;
      // A far ball round is drawn longer, up to one tick's flight, so its
      // motion reads at a distance as well as its streak.
      const far = Math.hypot(ex, ey, ez);
      const length = Math.max(0.12, Math.min(lit ? 5 : snap ? 3.5 : Math.min(speed / 30, 1.6 + far * 0.03), travelled));
      core.streaks.push({ x, y, z, dx, dy, dz, length, kind: lit ? "tracer" : snap ? "snap" : "ball" });
    }
  }
  effect(e: Event) {
    if (e.type === "flame") {
      const shooter = this.activeGame?.players[e.actor];
      this.fx().flame(e, !!shooter && firstPersonView(shooter, e.actor === this.localPlayerId));
      // Burnt ground or a charred wall where the jet struck, once per
      // metre; it lasts the match (E1 PR 2) instead of fading in 12 s.
      const key = `${Math.round(e.to.x)},${Math.round(e.to.y)},${Math.round(e.to.z)}`;
      if (e.impact && !this.charred.has(key)) {
        this.charred.add(key);
        const ground = groundHeight(e.to.x, e.to.z, this.map),
          seed = e.to.x * 3.1 + e.to.z * 7.7;
        const box = Math.abs(e.to.y - ground) < 0.5 ? null : struckBox(this.map, e.to);
        if (box) {
          const face = nearestFace(box, e.to, 0.3);
          if (face.distance < 0.4) this.battle().core.mark(face.on, face.normal, "char", 0.75 + (((seed % 1) + 1) % 1) * 0.4, seed);
        } else if (Math.abs(e.to.y - ground) < 0.5)
          this.battle().core.mark(
            { x: e.to.x, y: ground + 0.02, z: e.to.z },
            { x: 0, y: 1, z: 0 },
            "char",
            0.9 + (((seed % 1) + 1) % 1) * 0.5,
            seed,
          );
      }
    }
    if (e.type === "respawn") {
      this.deathHits.delete(e.actor);
      this.deathCauses?.delete(e.actor);
    }
    if (e.type === "damage" && this.activeGame) {
      const g = this.activeGame,
        victim = g.players[e.actor],
        shooter = g.players[e.source];
      const ticks = (this.deathCauses?.get(e.actor)?.ticks ?? []).filter((t) => g.tick - t <= deathStyleRules.burstTicks);
      if (e.kind === "bullet" || e.kind === undefined) ticks.push(g.tick);
      (this.deathCauses ??= new Map()).set(e.actor, {
        kind: e.kind,
        weapon: e.weapon,
        zone: e.zone,
        ticks,
        recentHits: ticks.length,
        automatic: e.kind === "bullet" && shooter?.weapon === "machineGun",
        amount: e.amount,
        hpBefore: (victim?.hp ?? 0) + (e.amount ?? 0),
      });
    }
    if (e.type === "damage" && this.activeGame) {
      const at = (id: number) =>
        this.soldiers[id]?.standIn
          ? new pc.Vec3(this.activeGame!.players[id].x, this.activeGame!.players[id].y, this.activeGame!.players[id].z)
          : this.people[id]?.getPosition();
      const target = at(e.actor),
        source = at(e.source);
      if (target && source) this.deathHits.set(e.actor, target.clone().sub(source).normalize().mulScalar(7));
    }
    if (e.type === "weaponDrop" && this.activeGame) {
      // Bake the weapon from its carrier's model now, while it is still held.
      const drop = [...this.activeGame.weaponDrops.list].reverse().find((d) => d.owner === e.actor);
      if (drop) this.weaponTemplate(drop);
    }
    if (e.type === "death" && this.activeGame) {
      const p = this.activeGame.players[e.actor],
        rig = this.soldiers[e.actor],
        actor = this.people[e.actor];
      if (p && rig && actor && !rig.remnantCreated) {
        showRifle(rig, !p.weaponDropped);
        rig.deathStyle = deathStyle(this.deathCauses?.get(e.actor));
        if (rig.standIn) {
          rig.standIn = false;
          rig.gait = undefined;
          rig.placed = undefined;
          actor.setPosition(p.x, p.y, p.z);
        }
        actor.setLocalScale(pc.Vec3.ONE);
        this.queueCasualty(p);
        rig.deathAt = e.tick;
        rig.alive = false;
        this.soldierStats.collapses++;
      }
    }
    if (e.type === "grenadeExplosion" || e.type === "artilleryImpact") this.blastCasualties(e);
    // Burst lights are built only on night maps.
    if (this.burstLights?.length && (e.type === "grenadeExplosion" || e.type === "artilleryImpact")) {
      // Light the flash from the slot that has been dark longest.
      const burst = this.burstLights.reduce((a, b) => (a.bornAt <= b.bornAt ? a : b));
      {
        burst.bornAt = e.tick;
        burst.radius = burstRadius(e.type === "artilleryImpact" ? e.radius : grenadeExplosionProfile.radius);
        burst.light.setPosition(e.at.x, e.at.y + 2.5, e.at.z);
        burst.light.light!.range = burst.radius * 1.25;
      }
    }
    if (e.type === "destruction") {
      // Holes go with the walls that held them.
      if (this.battleFxView && e.change.kind !== "settle") {
        this.battleFxView.core.clearHoles(e.change.at, e.change.kind === "rifle" ? 0.6 : 4);
        for (const id of e.change.collapses ?? []) {
          const b = this.map.destruction?.objects[id]?.original;
          if (b) this.battleFxView.core.clearHoles({ x: b.x, y: 0, z: b.z }, Math.max(b.w, b.d) / 2 + 0.5);
        }
      }
      for (const [i, id] of (e.change.collapses ?? []).slice(0, 4).entries()) {
        const b = this.map.destruction!.objects[id].original;
        this.spawnDebris(
          { x: b.x, y: (b.baseY ?? 0) + b.h * 0.55, z: b.z },
          impactDebris(boxMaterial(b, this.map)) ?? "stone",
          8,
          e.id + i * 41,
        );
      }
      // Dust and grit warn that unsupported kit pieces are about to give way.
      for (const [i, id] of (e.change.failing ?? []).slice(0, 4).entries()) {
        const b = this.map.destruction!.objects[id]?.original;
        if (b)
          this.spawnDebris(
            { x: b.x, y: (b.baseY ?? 0) + b.h * 0.2, z: b.z },
            impactDebris(boxMaterial(b, this.map)) ?? "stone",
            3,
            e.id + i * 53,
            true,
          );
      }
      if (e.change.kind === "rifle") {
        this.spawnDebris(e.change.at, "wood", 2, e.id, true);
      } else if (e.change.kind === "settle") {
        // A crater's slopes settling a tick after the blast: no new burst.
      } else if (e.change.kind === "collapse") {
        this.spawnDebris(
          e.change.at,
          impactDebris(boxMaterial({ kind: "masonry", x: 0, z: 0, w: 0, d: 0, h: 0 }, this.map)) ?? "stone",
          10,
          e.id,
        );
      } else {
        this.spawnDebris(e.change.at, this.groundDebris(), e.change.crater ? 18 : 6, e.id);
        const changed = e.change.objects.map((o) => this.map.destruction!.objects[o.id]);
        for (const [i, object] of changed
          .filter((o) => ["wood", "tree", "log", "stump"].includes(o.original.kind))
          .slice(0, 4)
          .entries()) {
          const b = object.original;
          this.spawnDebris(
            {
              x: b.x,
              y: Math.max(b.baseY ?? 0, Math.min((b.baseY ?? 0) + b.h, e.change.at.y)) + 0.1,
              z: b.z,
            },
            "wood",
            3,
            e.id + i,
          );
        }
        for (const [i, object] of changed
          .filter((o) => o.original.kind === "brush")
          .slice(0, 4)
          .entries()) {
          const b = object.original;
          this.spawnDebris({ x: b.x, y: (b.baseY ?? 0) + 0.4, z: b.z }, "leaf", 3, e.id + i);
        }
      }
      return;
    }
    if (e.type === "artilleryImpact") {
      // A fresh crater smoulders for a while; the oldest wisp is reused.
      const smoulder = this.atmosphere?.smoulders.reduce((a, b) => (a.bornAt <= b.bornAt ? a : b));
      if (smoulder) Object.assign(smoulder, { at: { ...e.at }, bornAt: e.tick });
      this.blastEffect(e.at, e.radius, blastKind(e), e.shell * 7.31 + e.at.x);
      return;
    }
    if (e.type === "grenadeExplosion") {
      this.blastEffect(e.at, e.radius, blastKind(e), e.grenade * 3.17 + e.at.z);
      return;
    }
    if (e.type === "fire") {
      this.muzzleEffect(e);
      return;
    }
    // A field gun's round: a big flash, the blast lifting dust round the gun.
    if (e.type === "fieldGun" && e.phase === "fire" && e.to) {
      const d = { x: e.to.x - e.at.x, y: e.to.y - e.at.y, z: e.to.z - e.at.z },
        n = Math.hypot(d.x, d.y, d.z) || 1;
      const dir = { x: d.x / n, y: d.y / n, z: d.z / n },
        flat = Math.hypot(dir.x, dir.z) || 1;
      this.fx().shot({
        at: e.at,
        dir,
        right: { x: -dir.z / flat, y: 0, z: dir.x / flat },
        weaponId: fieldGunMuzzle,
        mounted: true,
        heat: 0,
        seed: e.gun * 17.3 + e.at.x,
        near: false,
      });
      this.battle().core.groundBlast(e.at, dir, 1, e.gun * 17.3 + e.at.x);
      return;
    }
    if (e.type === "fieldGun" && e.phase === "knockedOut") {
      this.battle().core.smoulder(e.at, e.gun * 29.1 + e.at.z);
      return;
    }
    // A tank's main gun: flash and barrel smoke from the shared pools.
    if (e.type === "tank" && e.phase === "cannon" && e.to) {
      const d = { x: e.to.x - e.at.x, y: e.to.y - e.at.y, z: e.to.z - e.at.z },
        n = Math.hypot(d.x, d.y, d.z) || 1;
      const dir = { x: d.x / n, y: d.y / n, z: d.z / n },
        flat = Math.hypot(dir.x, dir.z) || 1;
      this.fx().shot({
        at: e.at,
        dir,
        right: { x: -dir.z / flat, y: 0, z: dir.x / flat },
        weaponId: tankGunMuzzle,
        mounted: true,
        heat: 0,
        seed: e.tank * 13.7 + e.at.x,
        near: false,
      });
      this.battle().core.groundBlast(e.at, dir, 1, e.tank * 13.7 + e.at.x);
      return;
    }
    // Plate pierced: a flash inside; knocked out: it blows and burns; crippled: it smokes.
    if (e.type === "tank" && (e.phase === "pierced" || e.phase === "knockedOut" || e.phase === "immobilized")) {
      const t = this.activeGame?.tanks.list.find((o) => o.id === e.tank),
        hull = t ? { x: t.x, y: t.y, z: t.z } : e.at;
      const seed = e.tank * 31.7 + (this.activeGame?.tick ?? 0);
      if (e.phase === "pierced") this.battle().core.pierce(e.at, hull, seed);
      else if (e.phase === "knockedOut") this.battle().core.wreck(hull, seed);
      else this.battle().core.smoulder(hull, seed);
      return;
    }
    if (e.type === "overheat") {
      const g = this.activeGame,
        gun = e.emplacement === undefined ? undefined : g?.emplacements.get(e.emplacement);
      const shooter = g?.players[e.actor];
      const dir = gun
        ? viewDirection(gun.yaw, gun.pitch)
        : shooter
          ? viewDirection(weaponAim(shooter).yaw, weaponAim(shooter).pitch)
          : { x: 0, y: 0, z: -1 };
      this.fx().overheat({
        at: e.at,
        dir,
        length: gun ? 0.75 : 0.5,
        water: this.waterCooled(gun?.weaponId ?? shooter?.weaponId, !!gun),
        near: e.actor === this.localPlayerId,
      });
      return;
    }
    if (e.type !== "impact") return;
    this.impactEffect(e);
  }
  // A round striking something: dust in that surface's colour thrown back
  // toward the shooter, a spark off metal, and a chip or two that stays.
  // Pooled throughout (WeaponFx particles, the debris field); nothing is
  // created per round. Strikes too far off to see are skipped.
  private impactEffect(e: Extract<Event, { type: "impact" }>) {
    const at = e.at,
      eye = this.camera.getPosition();
    const distance = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
    if (distance > impactRules.puffs) return;
    const material = impactSurface(this.map, at, { soldier: e.target !== null, tank: e.tank !== undefined });
    const shooter = this.activeGame?.players[e.actor];
    const toward = shooter
      ? { x: shooter.x - at.x, y: shooter.y + 1.4 - at.y, z: shooter.z - at.z }
      : { x: eye.x - at.x, y: eye.y - at.y, z: eye.z - at.z };
    const tracer = shooter?.weapon === "machineGun" && e.projectile % tracerEvery === 0;
    this.battle().core.strike(at, material, toward, e.projectile * 3.7 + e.actor, distance, { tracer, tank: e.tank !== undefined });
    // Walls, sandbags and timber keep a chipped hole.
    if (e.target === null && e.tank === undefined && distance < impactRules.chips) {
      const box = struckBox(this.map, at);
      if (box && box.kind !== "wire" && box.kind !== "brush") {
        const base = box.baseY ?? 0,
          faces = [
            { d: Math.abs(at.x - (box.x + box.w / 2)), n: { x: 1, y: 0, z: 0 } },
            { d: Math.abs(at.x - (box.x - box.w / 2)), n: { x: -1, y: 0, z: 0 } },
            { d: Math.abs(at.z - (box.z + box.d / 2)), n: { x: 0, y: 0, z: 1 } },
            { d: Math.abs(at.z - (box.z - box.d / 2)), n: { x: 0, y: 0, z: -1 } },
            { d: Math.abs(at.y - (base + box.h)), n: { x: 0, y: 1, z: 0 } },
          ];
        const face = faces.reduce((a, b) => (b.d < a.d ? b : a));
        // On the face itself, so the decal neither floats nor sinks.
        const inside = (v: number, mid: number, half: number) => Math.min(mid + half - 0.04, Math.max(mid - half + 0.04, v));
        const on = {
          x: face.n.x ? box.x + (face.n.x * box.w) / 2 : inside(at.x, box.x, box.w / 2),
          y: face.n.y ? base + box.h : inside(at.y, base + box.h / 2, box.h / 2),
          z: face.n.z ? box.z + (face.n.z * box.d) / 2 : inside(at.z, box.z, box.d / 2),
        };
        if (face.d < 0.2) this.battle().core.hole(on, face.n, material, e.projectile * 5.3 + e.actor);
      }
    }
    const chips = impactStyles[material].chips,
      kind = impactDebris(material);
    if (kind && chips && distance < impactRules.chips) {
      const n = Math.hypot(toward.x, toward.y, toward.z) || 1;
      this.debris.spawn(
        { x: at.x + (toward.x / n) * 0.05, y: at.y + (toward.y / n) * 0.05, z: at.z + (toward.z / n) * 0.05 },
        kind,
        chips,
        e.projectile * 13 + e.actor,
        { scale: kind === "wood" ? 0.35 : 0.25, speed: 0.55, toward, litter: debrisRules.chipLitter },
      );
    }
  }
  private fx() {
    const key = `${this.map.id}|${!!this.map.night}|${this.quality}`;
    if (!this.weaponFx || key !== this.weaponFxKey) {
      this.weaponFx?.destroy();
      this.weaponFx = new WeaponFx(this.app, (x, z) => groundHeight(x, z, this.map), { night: !!this.map.night, quality: this.quality });
      this.weaponFxKey = key;
    }
    return this.weaponFx;
  }
  private tankLag?: { id: number; x: number; y: number; z: number; time: number };
  // Where the commander's eye pivots: the hull's position, eased so the view
  // trails the tank a little, plus the hull's spring heave.
  private tankFollow(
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
    const key = `${this.map.id}|${!!this.map.night}|${this.quality}`;
    if (!this.battleFxView || key !== this.battleFxKey) {
      this.battleFxView?.destroy();
      this.battleFxView = new BattleFx(this.app, (x, z) => groundHeight(x, z, this.map), {
        night: !!this.map.night,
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
  private drawSkyLife(g: Game, alpha: number, dt: number, overview: boolean) {
    if (!this.app.graphicsDevice || !this.skyLifeOn) return;
    const start = battlePerformance.begin(),
      view = this.skyLife();
    view.root.enabled = !overview;
    if (!overview) {
      const soldiers = this.skyLifeSoldiers;
      soldiers.length = 0;
      for (const p of g.players) if (p.hp > 0) soldiers.push(p);
      const eye = this.camera.getPosition();
      view.draw(dt, this.skyLifeTime ?? (this.drawTick(g, alpha) + 1) / 30, { x: eye.x, y: eye.y, z: eye.z }, soldiers);
    }
    battlePerformance.end("skyLife", start);
    battlePerformance.gauge("skyLife", view.stats.boxes);
  }
  get weaponEffects() {
    return this.weaponFx?.stats;
  }
  get batteries() {
    return this.batteryView?.stats;
  }
  // Water-jacketed guns steam; the Hotchkiss, Chauchat and rifles are air-cooled.
  private waterCooled(weaponId: string | undefined, mounted: boolean) {
    return mounted ? weaponId !== "Hotchkiss M1914" : weaponId === "MG 08/15";
  }
  private muzzleEffect(e: Extract<Event, { type: "fire" }>) {
    const g = this.activeGame,
      shooter = g?.players[e.actor];
    // A tank's machine guns fire from their mounts, seen from outside.
    const crewed = shooter?.tank !== undefined;
    const mounted = e.emplacement !== undefined || crewed;
    let at = e.from,
      dir = { x: e.to.x - e.from.x, y: e.to.y - e.from.y, z: e.to.z - e.from.z };
    const near = e.actor === this.localPlayerId && !!shooter && !crewed && (mounted || firstPersonView(shooter, true));
    // In first person the flash belongs on the weapon the player can see.
    if (near && !mounted && this.fpMuzzle) ({ at, dir } = this.fpMuzzle);
    const n = Math.hypot(dir.x, dir.y, dir.z) || 1;
    dir = { x: dir.x / n, y: dir.y / n, z: dir.z / n };
    const flat = Math.hypot(dir.x, dir.z) || 1;
    this.fx().shot({
      at,
      dir,
      right: { x: -dir.z / flat, y: 0, z: dir.x / flat },
      weapon: e.weapon,
      weaponId: e.weaponId,
      mounted,
      heat: e.heat ?? 0,
      seed: e.projectile * 7.13 + e.actor * 0.37,
      near,
    });
    // Low muzzles scour the ground; every shot adds a little to the haze.
    if (!crewed) this.battle().core.muzzleDust(e.from, dir, e.projectile * 3.1 + e.actor, mounted || e.weapon === "machineGun" ? 1 : 0.5);
  }
  private heatGlow(parent: pc.Entity, z: number, diameter: number, length: number) {
    if (!this.heatGlowMaterial) {
      const m = (this.heatGlowMaterial = new pc.StandardMaterial());
      m.diffuse = color("#000000");
      m.emissive = color("#d23a10");
      m.emissiveIntensity = 1.3;
      m.useLighting = false;
      m.blendType = pc.BLEND_ADDITIVEALPHA;
      m.depthWrite = false;
      m.opacity = 0;
      m.update();
    }
    const glow = this.joint("barrel heat glow", parent, 0, 0, z);
    glow.addComponent("render", { type: "cylinder", material: this.heatGlowMaterial, castShadows: false, receiveShadows: false });
    glow.setLocalEulerAngles(90, 0, 0);
    glow.setLocalScale(diameter, length, diameter);
    glow.enabled = false;
    return glow;
  }
  private showHeat(glow: pc.Entity | undefined, heat: number, tick: number) {
    if (!glow) return;
    const level = Math.max(0, (heat - heatRules.glowFrom) / (1 - heatRules.glowFrom));
    glow.enabled = level > 0.01;
    if (glow.enabled)
      // Dull red first, so the metal still shows through; bright only when seized.
      glow.render!.meshInstances[0].setParameter(
        "material_opacity",
        Math.min(0.7, level ** 1.6 * 0.7 * (0.9 + 0.1 * Math.sin(tick * 0.9))),
      );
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
