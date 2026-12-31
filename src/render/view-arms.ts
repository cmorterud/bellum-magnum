// The player's own arms in first person: the close-up hands and sleeves
// (src/view-hand.ts, src/view-sleeve.ts) put on the cloned rig, and the arm
// posed so the wrist sits behind the grip instead of inside it.
import * as pc from "playcanvas";
import type { ModelSurface } from "../model-surfaces";
import { modelUV } from "../model-surfaces";
import { armLengths } from "../weapons";
import {
  viewGripFrame,
  viewHandGeometry,
  type HandSide,
  type PackedMesh,
  type ViewGripFrame,
  type ViewHandPose,
  type ViewMesh,
} from "../view-hand";
import { sleeveGeometry, sleevePicture, wristGeometry, type SleeveCut } from "../view-sleeve";
import { bendHand } from "../blender-hand";
import { skinPixels } from "../view-skin";
import { gunHold } from "../gun-holds";
import { blenderGun } from "./blender-guns";
import { handsInTime, handsModel } from "./held-models";
import type { Renderer } from "../rendering";
import type { SurfaceBaker } from "../surface-bake";
import type { FirstPersonRig } from "./shared";

export interface ViewHand {
  side: HandSide;
  /** What the hand holds: the weapon's own frame at the grip. The skin is its child. */
  frame: pc.Entity;
  skin: pc.Entity;
  pose: ViewHandPose | OwnHold;
  /** How it lies on the gun in it, if that gun has a hold of its own. */
  own?: OwnHold;
  /** And round his army's bomb and the smoke canister. */
  bomb?: OwnHold;
  smoke?: OwnHold;
  /** The wrist in the grip's frame, and the hand's turn there, easing between poses. */
  wrist: pc.Vec3;
  turn: pc.Quat;
}

/** A hand closed round one gun (src/gun-holds.ts), its wrist about that gun's grip point. */
export interface OwnHold {
  mesh: pc.Mesh;
  wrist: pc.Vec3;
  turn: pc.Quat;
}

/** Every pose either hand takes, so none is first built in a battle. One that both take comes in a pair: it is worked out once. */
export const viewHandMeshes: readonly (readonly [HandSide, ViewHandPose])[] = [
  ...(["grip", "fist", "plant"] as const).flatMap((pose) => [["left", pose] as const, ["right", pose] as const]),
  ["left", "cradle"],
  ...(["trigger", "pinch", "press", "grenade", "beckon"] as const).map((pose) => ["right", pose] as const),
];
// Skin reads as one material in shade and sun; the atlas only adds pores.
function onSurface(mesh: ViewMesh | PackedMesh, surface: ModelSurface) {
  const uvs = new Float32Array(mesh.uvs.length);
  for (let i = 0; i < uvs.length; i += 2) uvs.set(modelUV(mesh.uvs[i], mesh.uvs[i + 1], surface), i);
  return { ...mesh, uvs };
}
// Hands a worker worked out while the battlefield was built, until they are made up.
const handsMade = new Map<string, PackedMesh>();
export function viewHandMesh(self: Renderer, side: HandSide, pose: ViewHandPose) {
  const made = handsModel();
  if (made) return self.modelMesh(`blender-hand-${side}-${pose}`, () => bendHand(made, side, pose));
  return self.modelMesh(`view-hand-${side}-${pose}`, () => onSurface(handsMade.get(side + pose) ?? viewHandGeometry(side, pose), "skin"));
}
type Poses = typeof viewHandMeshes;
const askFor = (baker: SurfaceBaker, poses: Poses) =>
  baker.make<PackedMesh[]>({ type: "hands", poses }).then((made) => made?.forEach((mesh, j) => handsMade.set(poses[j].join(""), mesh)));
// On a weak computer, those that come once the battle is on. A hand keeps its pose until then.
const late = new Set<string>();
export const handIsLate = (side: HandSide, pose: ViewHandPose) => late.has(side + pose);
/** Starts them there: each is some 80 ms of the page's time. Done when they have come, or, `sparing`, the two that hold a rifle. */
export async function askForHands(baker: SurfaceBaker, sparing = false) {
  // The hand made in Blender only has to be bent, some 5 ms a pose: nothing for a worker.
  if (await handsInTime()) return;
  const asked: Promise<void>[] = [],
    poses = sparing ? viewHandMeshes.filter(([, pose]) => pose === "cradle" || pose === "trigger") : viewHandMeshes;
  if (sparing) for (const hand of viewHandMeshes) if (!poses.includes(hand)) late.add(hand.join(""));
  for (let i = 0; i < poses.length; i += 4) asked.push(askFor(baker, poses.slice(i, i + 4)));
  await Promise.all(asked);
}
/** The rest, a job each. */
export const lateHands = (self: Renderer, baker: SurfaceBaker) =>
  viewHandMeshes
    .filter(([side, pose]) => handIsLate(side, pose))
    .map(([side, pose]) => async () => {
      await askFor(baker, [[side, pose]]);
      // Without a worker it stays away: made on the page, it would hold the battle up.
      if (!handsMade.has(side + pose)) return;
      viewHandMesh(self, side, pose);
      late.delete(side + pose);
    });

const turnOf = ({ x, y, z }: Pick<ViewGripFrame, "x" | "y" | "z">) => {
  const turn = new pc.Mat4();
  turn.data.set([...x, 0, ...y, 0, ...z, 0, 0, 0, 0, 1]);
  return new pc.Quat().setFromMat4(turn);
};
/** `name`: a gun's file, or a bomb's shape. */
function ownHold(self: Renderer, side: HandSide, name: string, at?: pc.Vec3): OwnHold | undefined {
  const made = handsModel(),
    hold = made && gunHold(name, side);
  if (!hold) return undefined;
  const like = side === "left" ? "cradle" : "trigger",
    mesh = self.modelMesh(`blender-hand-${side}-${name}`, () => bendHand(made, side, like, hold.bend)),
    wrist = new pc.Vec3(...hold.wrist);
  return { mesh, wrist: at ? wrist.sub(at) : wrist, turn: turnOf(hold) };
}
/** Bends the hands to what a player carries before the battle: some 7 ms a hand, a stop after each. */
export function* closeHands(self: Renderer, weapons: readonly (string | undefined)[], bomb: string) {
  for (const file of new Set(weapons.map((weapon) => blenderGun(weapon)?.file)))
    for (const side of ["left", "right"] as const) if (file && ownHold(self, side, file)) yield "soldiers";
  for (const shape of [bomb, "canister"]) if (ownHold(self, "right", shape)) yield "soldiers";
}
/** The hands made in Blender close round this gun: `at` is where the game has each of them hold it, in the gun's frame. */
export function closeOnGun(self: Renderer, hands: readonly [ViewHand, ViewHand], file: string, at: readonly [pc.Vec3, pc.Vec3]) {
  hands.forEach((hand, i) => {
    hand.own = ownHold(self, hand.side, file, at[i]);
  });
}
/** And round the bombs, where they are those made in Blender. */
export function closeOnBombs(self: Renderer, hand: ViewHand, bomb: string) {
  hand.bomb = ownHold(self, hand.side, bomb);
  hand.smoke = ownHold(self, hand.side, "canister");
}

const grips = new Map<string, { wrist: pc.Vec3; turn: pc.Quat }>();
function gripOf(side: HandSide, pose: ViewHandPose) {
  const key = side + pose;
  let grip = grips.get(key);
  if (!grip) {
    const frame = viewGripFrame(side, pose);
    grips.set(key, (grip = { wrist: new pc.Vec3(...frame.wrist), turn: turnOf(frame) }));
  }
  return grip;
}

function skinMaterial(self: Renderer, skin: string) {
  const key = `view-skin-${skin}`;
  let m = self.materials.get(key) as pc.StandardMaterial | undefined;
  if (!m) {
    m = self.modelMaterial(skin, false, true).clone() as pc.StandardMaterial;
    let made: ReturnType<typeof skinPixels> | undefined;
    const draw = (channel: "diffuse" | "normal") => () => (made ??= skinPixels())[channel];
    m.diffuseMap = self.texture("view-skin-diffuse", 512, 512, draw("diffuse"));
    m.normalMap = self.texture("view-skin-normal", 512, 512, draw("normal"));
    m.glossMap = m.normalMap;
    m.glossMapChannel = "a";
    m.bumpiness = 1;
    m.gloss = 1;
    m.update();
    self.materials.set(key, m);
  }
  return m;
}

/** His own cloth, close to: src/view-cloth.ts draws it. */
function sleeveMaterial(self: Renderer, cut: Exclude<SleeveCut, "anzac">, shirt: string) {
  const key = `view-sleeve-${cut}-${shirt}`;
  let m = self.materials.get(key) as pc.StandardMaterial | undefined;
  if (!m) {
    m = self.modelMaterial(shirt, false, true).clone() as pc.StandardMaterial;
    let made: ReturnType<typeof sleevePicture> | undefined;
    const size = 1024,
      draw = (channel: "diffuse" | "normal") => () => (made ??= sleevePicture(cut, armLengths.forearm, size))[channel];
    m.diffuseMap = self.texture(`view-sleeve-${cut}-diffuse`, size, size, draw("diffuse"));
    m.normalMap = self.texture(`view-sleeve-${cut}-normal`, size, size, draw("normal"));
    m.glossMap = m.normalMap;
    m.glossMapChannel = "a";
    m.bumpiness = 0.9;
    // Wool has no shine of its own.
    m.specular = new pc.Color(0.05, 0.05, 0.05);
    m.update();
    self.materials.set(key, m);
  }
  return m;
}

/** Dresses the cloned arms; undefined for plain figures without modelled hands. */
export function fitViewArms(
  self: Renderer,
  arms: FirstPersonRig["arms"],
  supportHand: pc.Entity,
  cut: SleeveCut,
  shirt: string,
  skin: string,
): [ViewHand, ViewHand] | undefined {
  const right = arms[1].elbow.findByName("hand") as pc.Entity | null,
    left = supportHand.findByName("left hand") as pc.Entity | null;
  if (!right?.tags.has("hand-side:right") || !left?.tags.has("hand-side:left")) return undefined;
  const flesh = handsModel() ? skinMaterial(self, skin) : self.modelMaterial(skin, false, true);
  for (const { shoulder, elbow } of arms) {
    const sleeve = elbow.findByName("forearm") as pc.Entity;
    sleeve.tags.clear();
    sleeve.setLocalPosition(0, 0, 0);
    sleeve.setLocalScale(1, 1, 1);
    sleeve.render!.meshInstances = [
      new pc.MeshInstance(
        self.modelMesh(`view-sleeve-${cut}`, () =>
          cut === "anzac" ? onSurface(sleeveGeometry(cut, armLengths.forearm), "skin") : sleeveGeometry(cut, armLengths.forearm),
        ),
        cut === "anzac" ? flesh : sleeveMaterial(self, cut, shirt),
        sleeve,
      ),
    ];
    // Out of a cuff comes a bare wrist; an ANZAC's whole forearm is bare. Either
    // turns with the hand (turnWrist).
    if (cut !== "anzac") {
      const wrist = new pc.Entity("wrist");
      wrist.addComponent("render", {
        meshInstances: [
          new pc.MeshInstance(
            self.modelMesh("view-wrist", () => {
              const tube = wristGeometry(armLengths.forearm);
              return handsModel() ? { ...tube, uvs: tube.uvs.map((w, i) => w * (i % 2 ? 2 : 3)) } : onSurface(tube, "skin");
            }),
            flesh,
            wrist,
          ),
        ],
      });
      elbow.addChild(wrist);
    } else sleeve.tags.add("bare wrist");
    // The figure's own cuff is sized to be read across a field.
    elbow.findByName("sleeve cuff")?.destroy();
    void shoulder;
  }
  const hand = (side: HandSide, old: pc.Entity, frame: pc.Entity, pose: ViewHandPose): ViewHand => {
    old.removeComponent("render");
    const e = new pc.Entity(`${side} hand skin`);
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(viewHandMesh(self, side, pose), flesh, e)] });
    frame.addChild(e);
    const grip = gripOf(side, pose);
    return { side, frame, skin: e, pose, wrist: grip.wrist.clone(), turn: grip.turn.clone() };
  };
  const hands: [ViewHand, ViewHand] = [hand("left", left, supportHand, "cradle"), hand("right", right, right, "trigger")];
  return hands;
}

/**
 * Moves a hand to a pose: the fingers at once, the wrist gliding over a few
 * frames. `unroll` turns the hand back (degrees about the bore) against a grip
 * frame that rolls: a lifted bolt turns in the fingers, not the whole arm.
 */
export function setViewHand(self: Renderer, hand: ViewHand, pose: ViewHandPose | OwnHold, dt: number, unroll = 0) {
  if (typeof pose === "string" && handIsLate(hand.side, pose)) pose = hand.pose;
  if (pose !== hand.pose) {
    hand.pose = pose;
    hand.skin.render!.meshInstances[0].mesh = typeof pose === "string" ? viewHandMesh(self, hand.side, pose) : pose.mesh;
  }
  const grip = typeof pose === "string" ? { ...gripOf(hand.side, pose) } : { wrist: pose.wrist, turn: pose.turn },
    k = 1 - Math.exp(-26 * dt);
  if (unroll) {
    const back = new pc.Quat().setFromEulerAngles(0, 0, -unroll);
    grip.wrist = back.transformVector(grip.wrist);
    grip.turn = back.mul(grip.turn);
  }
  if (hand.wrist.distance(grip.wrist) < 5e-4) {
    hand.wrist.copy(grip.wrist);
    hand.turn.copy(grip.turn);
  } else {
    hand.wrist.lerp(hand.wrist, grip.wrist, k);
    hand.turn.slerp(hand.turn, grip.turn, k);
  }
  hand.skin.setLocalPosition(hand.wrist);
  hand.skin.setLocalRotation(hand.turn);
}

/** Brings a shoulder (out of sight) near enough for its hand to get to `target`: the body leans after it. */
export function leanToReach(rig: FirstPersonRig, index: 0 | 1, target: pc.Vec3) {
  const { shoulder } = rig.arms[index],
    from = shoulder.getLocalPosition(),
    far = target.distance(from),
    // The wrist is up to a hand's length nearer or farther than the grip.
    reach = armLengths.upper + armLengths.forearm - 0.09;
  if (far > reach) shoulder.setLocalPosition(new pc.Vec3().lerp(from, target, 1 - reach / far));
}

const across = new pc.Vec3();
/** The broad of the wrist follows the hand's, as a forearm twists. */
function turnWrist(elbow: pc.Entity, hand: ViewHand) {
  const wrist = elbow.findByName("wrist") ?? elbow.findByTag("bare wrist")[0];
  if (!wrist) return;
  elbow.getWorldTransform().clone().invert().transformVector(hand.skin.right, across);
  if (Math.hypot(across.x, across.z) > 0.2) wrist.setLocalEulerAngles(0, (-Math.atan2(across.z, across.x) * 180) / Math.PI, 0);
}

const turned = new pc.Quat(),
  behind = new pc.Vec3(),
  wristEnd = new pc.Vec3(0, -armLengths.forearm, 0);
/**
 * Reaches an arm so the hand's grip is on `target` (in the rig root's frame).
 * `orient` turns the hand's grip frame; it runs after each solve because a
 * gesture turns the hand with the forearm.
 */
export function reachViewArm(self: Renderer, rig: FirstPersonRig, index: 0 | 1, target: pc.Vec3, orient?: () => void) {
  const hand = rig.hands?.[index];
  self.poseArm(rig, index, target, armLengths.upper, armLengths.forearm);
  orient?.();
  if (!hand) return;
  turned.copy(rig.root.getRotation()).invert().mul(hand.frame.getRotation());
  turned.transformVector(hand.wrist, behind);
  self.poseArm(rig, index, behind.add(target), armLengths.upper, armLengths.forearm);
  orient?.();
  // The right hand hangs from the forearm: slide its grip back off the wrist.
  // (The left is built on the weapon and stays where it holds.)
  if (index === 1) {
    const wrist = rig.arms[1].elbow.getWorldTransform().transformPoint(wristEnd);
    hand.frame.setPosition(wrist.sub(hand.frame.getRotation().transformVector(hand.wrist)));
  }
  turnWrist(rig.arms[index].elbow, hand);
}
