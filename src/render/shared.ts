import type { Climb } from "../climb-view";
import type { OwnGun } from "./blender-gun";
import type { MountedParts } from "./mounted-gun";
import type { ReloadView } from "./view-reload";
import type { FoliageShape } from "../foliage";
import type { CarStep, CarStepFrame } from "../car-boarding";
import type { Renderer } from "../rendering";
import type { SpareWeapon } from "./soldier-build";
import type { ViewWeight } from "../view-weight";
import type { MovementWeight } from "../movement-weight";
import type { updateFootContact, FootContact, StandTurn } from "../foot-placement";
import type { Stance } from "../stance";
import type { HeadState } from "../head-turn";
import type { RecordedMotion } from "./recorded-motion";
import type { Carry } from "../locomotion-pose";
import type { ViewHand } from "./view-arms";
import { soldierLookFor } from "../soldier-kit";
import { classOf, type SoldierClass } from "../soldier-classes";
import type { DeathStyle } from "../death-style";
import type { LowPose } from "../downed-pose";
import type { GaitShape, GroundGait } from "../ground-gait";
import type { weaponDesign } from "../weapon-design";
import type { FlagState } from "../flag";
import { armLengths } from "../weapons";
import type { soldierStyle } from "../soldier-presentation";
import type { StandInGait } from "../soldier-standins";
import * as pc from "playcanvas";
import type { Together } from "../engine/render/drawn-together";
import type { ForestShape } from "../forest-geometry";
import { windStrength, type SwayKind, type Wind } from "../wind";
import type { Box } from "../map";
import type { Soldier } from "../sim-types";
import { personalKitSig } from "../personal-kit";

// How bright a fresh flare's light is; tuned on a real GPU.
export const flareLightIntensity = 9;
export const burstLightIntensity = 16;
// Turned along the Nimy quay, its far end swung downstream (south).
export const swingOpenAngle = 90;
// Metres from the camera within which a bullet strike puffs, and leaves chips.
// Fort Vaux lamps and daylight shafts, lifted 2026-12-06 because the fort read
// too dark; the look's ambient and exposure went up with them (map-look.ts).
export const fortLightLift = { intensity: 1.3, range: 1.2 };
export const impactRules = { puffs: 90, chips: 45 };

export const color = (hex: string) => new pc.Color().fromString(hex);
// Whether a shadow cascade is redrawn on a given frame: the first always, the
// second once in `every` frames, the third half as often, later ones half as
// often again.
export const shadowCascadeDue = (cascade: number, frame: number, every = 2) =>
  cascade === 0 || (cascade === 1 ? frame % every === 1 : cascade === 2 ? frame % (every * 2) === 0 : frame % (every * 4) === 2);
// `every` for a frame rate: a faster game redraws the far shadows about as many
// times a second as a slower one (24 to 30), not more. At 48 and 60 fps that is
// every other frame; at 72 every third, some 65 draws a frame fewer on Verdun.
// The small allowance keeps a 72 that wavers on one side.
export const shadowCascadeEvery = (frameSeconds: number) => Math.max(2, Math.floor(1 / (24 * frameSeconds) + 0.15));
// The engine fits each cascade to a sphere around the slice of the view it
// covers, so a cascade left over from an earlier frame covers where the
// camera looked then. Where the view's slice now pokes out of that sphere,
// walls and floors at the edge flicker between lit and shaded as the player
// turns (2026-12-13). So a far cascade is drawn on a sphere `margin` larger
// than its slice, and reused while the current slice still fits inside the
// sphere it was drawn on (less one snapping texel); otherwise it is drawn
// again this frame, whatever its turn in the rota. The old rule redrew on any
// turn past 0.75 degrees, which in play meant every cascade every frame.
export const shadowCascadeReuse = { margin: 1.12 };
export interface CascadeSphere {
  x: number;
  y: number;
  z: number;
  radius: number;
}
// Whether a cascade drawn on `drawn` still covers a slice now bounded by `now`.
export function shadowCascadeCovers(drawn: CascadeSphere | undefined, now: CascadeSphere, resolution: number) {
  if (!drawn) return false;
  const snap = (4 * drawn.radius) / Math.max(1, resolution);
  return Math.hypot(now.x - drawn.x, now.y - drawn.y, now.z - drawn.z) + now.radius + snap <= drawn.radius;
}
// The bounding sphere of eight world-space corners, as the engine fits it:
// centred on their mean, out to the farthest corner.
export function cornerSphere(points: ArrayLike<{ x: number; y: number; z: number }>, scale = 1): CascadeSphere {
  let x = 0,
    y = 0,
    z = 0;
  for (let i = 0; i < 8; i++) {
    x += points[i].x;
    y += points[i].y;
    z += points[i].z;
  }
  x /= 8;
  y /= 8;
  z /= 8;
  let radius = 0;
  for (let i = 0; i < 8; i++) radius = Math.max(radius, Math.hypot(points[i].x - x, points[i].y - y, points[i].z - z));
  return { x, y, z, radius: radius * scale };
}
// How often a soldier's limbs are posed, in frames, and whether it is in view.
// Phones and basic computers change over nearer (src/render/lean-passes.ts).
// Near soldiers are posed every frame. In view, one beyond 30 m is posed every
// other frame and one beyond 75 m every third: at those ranges a limb moves
// less than a pixel between frames. A soldier the camera cannot see is posed
// one frame in four. Through a scope everything in view is posed every frame.
// (dx, dy, dz) is the soldier relative to the eye; `look` is the view direction.
export const cadenceRules = { near: 12, second: 30, third: 75 };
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
  if (distance < cadenceRules.near) return { every: 1, inView: true };
  // Within about 72 degrees of the view direction: wider than the screen, so
  // nothing at its edge is ever caught mid-skip.
  if (dx * look.x + dy * look.y + dz * look.z < distance * 0.3) return { every: 4, inView: false };
  return { every: zoomed ? 1 : distance > cadenceRules.third ? 3 : distance > cadenceRules.second ? 2 : 1, inView: true };
}
// Objective beacons outside Domination keep their bright signal colours.
export const beaconColors: Record<FlagState, string> = { neutral: "#d4c699", blue: "#46a9d8", red: "#de6e5f", contested: "#edc76d" };
export const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
// A soldier's weapon is hidden by scale, never by `enabled`: switching a
// batched part off or on takes it out of or puts it into the soldiers' batch,
// and every such change rebuilds the whole batch (100+ ms at 64 a side).
export const rifleShown = (rig: { rifle: pc.Entity }) => rig.rifle.getLocalScale().x !== 0;
export function showRifle(rig: { rifle: pc.Entity }, shown: boolean) {
  if (rifleShown(rig) !== shown) rig.rifle.setLocalScale(shown ? pc.Vec3.ONE : pc.Vec3.ZERO);
}
// Scratch for leg IK, reused for every soldier each frame (no garbage per leg).
export const footResults: ReturnType<typeof updateFootContact>[] = [null, null];
export const carHandFrame = new pc.Mat4(),
  carHandLeft = new pc.Vec3(),
  carHandRight = new pc.Vec3(),
  carHandAcross = new pc.Vec3(),
  carHandGrip = new pc.Quat();
export const noRoll = { pitch: 0, raise: 0, back: 0 };
export const carryGrip = new pc.Vec3(),
  carryTrigger = new pc.Vec3(),
  carryPull = new pc.Vec3();
export const carryTurn = new pc.Quat(),
  carryStep = new pc.Quat(),
  carryAxis = new pc.Quat();
// The carry's turn in the rifle's own frame: yaw, then pitch, then roll.
export function carryRotation(held: { pitch: number; yaw: number; roll: number }, out: pc.Quat) {
  out.setFromAxisAngle(pc.Vec3.UP, held.yaw);
  out.mul(carryAxis.setFromAxisAngle(pc.Vec3.RIGHT, held.pitch));
  return out.mul(carryAxis.setFromAxisAngle(pc.Vec3.BACK, held.roll));
}
export const legInverse = new pc.Mat4(),
  legTarget = new pc.Vec3(),
  legDirection = new pc.Vec3(),
  legBend = new pc.Vec3(),
  legScratch = new pc.Vec3(),
  legKnee = new pc.Vec3();
export const legUpper = new pc.Quat(),
  legLower = new pc.Quat(),
  legInvert = new pc.Quat(),
  legFoot = new pc.Quat();
export const supportUpperLength = armLengths.upper;
// Rooms baked again after a breach: wait this long after the last hit on
// the building, then rebuild at most this many of its pieces per frame, and
// start no more once a frame has spent this long on them. Frames with other
// heavy work are left out, this many in a row at most.
export const relightRules = { settleTicks: 30, perFrame: 12, budgetMs: 3, mostWait: 6 };
// Where the free hand presses a wound, in the upper body's space (reused).
export const woundPress = new pc.Vec3();
export const supportForearmLength = armLengths.forearm;
// What a soldier's built model depends on, to match warm-up soldiers to a match's.
// ANZAC soldiers differ by hat and by shorts, which follow their face.
export const actorBatchGroups = 1,
  weaponBatchGroups = 4,
  takenBatchGroups = 8;
// Faction and class lead (the class decides the worn kit, src/class-kit-look.ts); the weapon follows.
// A player's earned kit (src/personal-kit.ts) is part of his model too.
export const actorKit = (p: Soldier, worn = classOf(p)) =>
  `${p.faction}-${worn}-${p.weapon}-${p.weaponId}${p.fitting ? `+${p.fitting}` : ""}${!p.coat && personalKitSig(p) ? `~${personalKitSig(p)}` : ""}${p.unarmed ? "-unarmed" : ""}`;
/** The class whose kit he wears. Taking up a fallen man's weapon changes his
 * class (src/weapon-drops.ts) but not what he has on: dressing him again made
 * every soldier's batch again, 0.15 to 0.25 s in one frame. */
export const wornClass = (p: Soldier, builtKit: string | undefined) =>
  // A spy in an enemy's coat is one of their riflemen to look at (src/spy.ts), and himself again when it is off.
  p.coat ? "rifleman" : p.loadout === "spy" ? "spy" : wearsStill(p, builtKit);
const wearsStill = (p: Soldier, builtKit: string | undefined) =>
  (p.scavenged && (builtKit?.split("-", 2)[1] as SoldierClass | undefined)) || classOf(p);
/** The colour of his armband and of the patch on his cloak. A man in the enemy's coat shows none to them: he can't be told by a false one, only by what is missing. */
export const badgeOf = (self: Pick<Renderer, "shownTeam">, p: Pick<Soldier, "team" | "coat">) => {
  const shown = self.shownTeam(p);
  return p.coat && shown === "red" ? undefined : shown;
};
/** The part of an actorKit that a weapon swap leaves as it is. */
export const actorBody = (kit: string) => `${kit.split("-", 2).join("-")}${kit.match(/~[^~]*?(?=-unarmed$|$)/)?.[0] ?? ""}`;
export const standInKit = (p: Soldier) =>
  `${p.team}|${p.faction}|${classOf(p)}|${p.weapon}|${p.weaponId}${p.faction === "anzac" ? `|${soldierLookFor(p.id)}` : ""}${p.unarmed ? "|unarmed" : ""}|${personalKitSig(p)}`;
// A soldier's joints at one moment (jointPose, casualties.ts).
export type JointPose = {
  at: pc.Vec3;
  rifleAt: pc.Vec3;
  // body, hips, upper, rifle, then the legs and the arms from the top down.
  turns: pc.Quat[];
};
export type SoldierRig = {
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
  // The torso's shadow is drawn with the other torsos' (castTorsos, soldier-build.ts).
  castsTorso?: boolean;
  gait?: StandInGait;
  shoulderReady?: number;
  feetActive?: boolean;
  weight?: MovementWeight;
  // The stride taken from a recording of a person, when that is switched on (src/render/recorded-motion.ts).
  recorded?: RecordedMotion;
  feet?: (FootContact | undefined)[];
  // Game yaw the lower body and boots face, standing-turn state, hip sink for
  // the stride, and the eased lean into a sprinting turn (src/foot-placement.ts).
  facing?: number;
  standTurn?: StandTurn;
  strideDip?: number;
  /** The tick his parachute was first seen open (src/render/jumper-pose.ts). */
  canopyAt?: number;
  heading?: number;
  turnLean?: number;
  still?: boolean;
  // Rifle carried at the low ready or the port while moving (src/locomotion-pose.ts).
  carry?: Carry;
  // Braced, kneeling or at ease (src/stance.ts).
  stance?: Stance;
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
  // Steel plate, while an iron trooper wears it (src/render/iron-plate.ts).
  ironPlate?: pc.Entity[];
  maskShown?: number;
  // The mask has been turned with the head since it was put on.
  maskTurned?: boolean;
  // Where the head is turned on the neck (src/render/head.ts).
  head?: HeadState;
  body: pc.Entity;
  hips: pc.Entity;
  upper: pc.Entity;
  legs: { hip: pc.Entity; knee: pc.Entity; ankle: pc.Entity }[];
  arms: { shoulder: pc.Entity; elbow: pc.Entity }[];
  rifle: pc.Entity;
  supportHand: pc.Entity;
  // The trench club, made the first time he carries one (src/render/club.ts).
  club?: pc.Entity;
  knife?: pc.Entity;
  // Where the left hand sits on the weapon while it is borrowed (a flag staff).
  supportRest?: { at: pc.Vec3; rotation: pc.Quat };
  // Tick the weapon has been held still since (src/grip-shift.ts).
  gripSince?: number;
  bolt: pc.Entity;
  magazine: pc.Entity;
  reloadMagazine: pc.Entity;
  magazineScale: pc.Vec3;
  /** Where the pan or drum sits on its gun, once a reload has moved it (src/render/reload-body.ts). */
  magazineSeat?: { at: pc.Vec3; turn: pc.Quat; off: boolean };
  /** Where his left hand is while it changes the magazine, from his chest. */
  leftReload?: pc.Vec3;
  reloadMagazineScale: pc.Vec3;
  // Which weapon is in the hands (undefined: one that is never set aside),
  // its moving parts as built, and weapons set aside for a swap back
  // (swapWeapon in src/render/soldier-build.ts).
  weaponKey?: string;
  heldFresh?: SpareWeapon["fresh"];
  spareWeapons?: Map<string, SpareWeapon>;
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
  // The joints as they were when he was put down or killed: a fall starts
  // from the shape he was in, not from standing to attention.
  downedFrom?: JointPose & { since: number; prone: boolean };
  deathFrom?: JointPose;
  /** Metres a man killed at a run may still go on (src/render/casualties.ts). */
  runRoom?: number;
  /** When his feet met the ground after the last wall he vaulted. */
  vaultedAt?: number;
  // How he lay when last drawn alive, if he was on the ground.
  lowPose?: LowPose;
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
export type HiddenPart = { render: pc.RenderComponent; batch: number };
export type FallingTree = {
  pivot: pc.Entity;
  root: pc.Entity;
  source: Box;
  height: number;
  crown: boolean;
  log?: Box;
  pieces: string[];
  // The final log and stump, out of sight and out of their static batches.
  hidden?: { log: HiddenPart[]; stump: HiddenPart[] };
  axis: pc.Vec3;
  age: number;
  landed: boolean;
};
export type FirstPersonRig = Pick<SoldierRig, "arms" | "rifle" | "supportHand" | "bolt" | "magazine" | "reloadMagazine"> & {
  /** A gun modelled in Blender, and where it differs (src/render/blender-gun.ts). */
  own?: OwnGun;
  root: pc.Entity;
  grenade: pc.Entity;
  explosive: pc.Entity;
  smoke: pc.Entity;
  pullback: number;
  ads?: number;
  heatGlow: pc.Entity;
  // The close-up hands, left then right (src/render/view-arms.ts).
  hands?: [ViewHand, ViewHand];
  carriedClip?: ClipParts;
  seatedClip?: ClipParts & { root: pc.Entity; at: pc.Vec3 };
  weight?: ViewWeight;
  supportRest?: { at: pc.Vec3; rotation: pc.Quat };
  /** The last climb, for bringing his gun up again after it (src/climb-view.ts). */
  climb?: Climb;
  // Holding a flag staff this frame, and its sway (src/flag-carry.ts).
  flagStaff?: boolean;
  flagBob?: [number, number];
  // Tick the weapon has been held still since (src/grip-shift.ts).
  gripSince?: number;
  // The player's own boot, once he has kicked (src/render/boot.ts).
  boot?: pc.Entity;
  club?: pc.Entity;
  knife?: pc.Entity;
  // The visible reload of everything but clip-fed rifles (src/render/view-reload.ts).
  reload?: ReloadView;
  // 0..1 toward the presented bayonet (src/blade-view.ts).
  blade?: number;
};
// Where a clip reload holds the rifle in the first-person view, as offsets
// from the hip position (metres) and angles (degrees) while the hands work.
// Degrees the planted hands tip up from the line of sight, so the backs of
// both hands show over the cuffs.
export const mantleHandTilt = 12;
export const viewClipPose = { x: -0.01, y: 0.03, z: 0, pitch: 6, yaw: -3, roll: 10 };
// A clip's pieces in the first-person view, with the scales they were built at.
export type ClipParts = { bridge: pc.Entity; brass: pc.Entity[]; bridgeScale: pc.Vec3; brassScale: pc.Vec3[]; brassAt: pc.Vec3[] };
export const clipParts = (root: pc.Entity): ClipParts | undefined => {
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
export const seatedClipRotation = new pc.Quat().setFromMat4(new pc.Mat4().set([0, -1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 0, 0, 0, 0, 1]));

export type EmplacementMesh = {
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
  // A field gun's parts, drawn as one mesh a material.
  together?: Together;
  // The one made in Blender, burst (blender-field-gun.ts).
  burst?: pc.Entity;
  // How far up its tube a mortar's mouth is, and the spare bomb its man picks up.
  bomb?: { mouth: number; spare?: pc.Entity };
  // A machine gun's belt or strip, cover, crank and grips.
  mounted?: MountedParts;
  // A field gun's breech door and the round going in; `mouth` is the chamber's z.
  loading?: {
    door: pc.Entity;
    round: pc.Entity;
    shell: pc.Entity;
    shellScale: pc.Vec3;
    mouth: number;
    working?: boolean;
    /** 0..1 through the loading under way. */
    progress?: number;
  };
};
// The vertex stream that carries each vertex's wind sway (src/wind.ts).
export const windSemantic = pc.SEMANTIC_ATTR12;
// How far rising smoke leans downwind, per metre of rise, where it rises.
export const smokeLean = (wind: Wind, seconds: number, x: number, z: number) => 0.35 + 1.3 * windStrength(wind, seconds, x, z);
export const forestSway: Partial<Record<ForestShape | FoliageShape, SwayKind>> = {
  trunk: "tree",
  snag: "tree",
  spar: "tree",
  limbs: "tree",
  deadLimbs: "tree",
  crown: "crown",
  sparseCrown: "crown",
  tornCrown: "crown",
  poplar: "crown",
  pine: "crown",
  bush: "scrub",
  scrub: "scrub",
  fern: "scrub",
  grass: "grass",
};

// How far the Webley's barrel tips down on its hinge when broken open (degrees).
export const webleyBreak = -55;

/** A soldier part's model for afar (organic kit, hands, rifle parts), if it has one. */
export function farModel(self: Renderer, part: pc.GraphNode) {
  const tag = (part as pc.Entity).tags.list().find((t) => t.startsWith("model-far:"));
  return tag ? self.kitMeshes.get(tag.slice("model-far:".length)) : undefined;
}
