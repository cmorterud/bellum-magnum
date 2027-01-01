// A mounted gun's moving parts (belt, strip or pan, feed cover, crank) and
// the gunner's own hands on it in first person: on the grips while he fires,
// on whatever he is working while he reloads (src/view-reload.ts).
import * as pc from "playcanvas";
import type { ViewHandPose } from "../view-hand";
import { coverAt, crankAt, fieldGunLoading, holdAt, mountedReloads, poseAt, type HoldKey, type MountedFeed } from "../view-reload";
import { emplacementView, type Emplacement } from "../emplacements";
import { fieldGunReloadTicks } from "../field-gun-stats";
import { viewDirection } from "../player-view";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { RenderScene } from "./scene";
import type { FirstPersonRig } from "./shared";
import { leanToReach, setViewHand, reachViewArm } from "./view-arms";

type V = readonly [number, number, number];
export interface MountedParts {
  style: MountedFeed;
  /** What the gun's own frame is: x right, y up, -z to the muzzle. */
  frame: pc.Entity;
  feed: pc.Entity;
  feedAt: pc.Vec3;
  /** Hinged at its front edge; `length` back to the edge a hand lifts. */
  cover?: { hinge: pc.Entity; length: number; open: number };
  /** Turned (degrees) or drawn back (metres); `knob` in its own frame. */
  crank?: { joint: pc.Entity; at: pc.Vec3; knob: V; turn: number; draw: number };
  /** Left and right grips, and whether they stand upright (spade grips). */
  grips: readonly [V, V];
  upright: boolean;
  /** 0..1 through a reload under way. */
  progress?: number;
}

const scratch = new pc.Vec3(),
  turned = new pc.Quat();

/** Places the feed, cover and crank for this frame. */
export function poseMounted(gun: MountedParts, progress: number | undefined) {
  if (progress === undefined && gun.progress === undefined) return;
  gun.progress = progress;
  const plan = mountedReloads[gun.style],
    t = progress ?? 0;
  const { at, turn } = poseAt(plan.magazine, t);
  gun.feed.setLocalPosition(scratch.set(...at).add(gun.feedAt));
  gun.feed.setLocalEulerAngles(...turn);
  gun.cover?.hinge.setLocalEulerAngles(-gun.cover.open * coverAt(plan.cover, t), 0, 0);
  if (gun.crank) {
    const pull = crankAt(plan, t);
    gun.crank.joint.setLocalPosition(gun.crank.at.x, gun.crank.at.y, gun.crank.at.z + gun.crank.draw * pull);
    gun.crank.joint.setLocalEulerAngles(gun.crank.turn * pull, 0, 0);
  }
}

/** Where a hand (0 left, 1 right) is on the gun, in the gun's own frame, `t` through its reload; on its grip when there is none under way. */
export function handOnGun(gun: MountedParts, index: 0 | 1) {
  const plan = mountedReloads[gun.style],
    hold = holdAt(index ? plan.right : plan.left, gun.progress ?? 0);
  const place = (key: HoldKey) => {
    const offset = new pc.Vec3(...(key.at ?? ([0, 0, 0] as const)));
    if (key.on === "home") return offset.set(...gun.grips[index]);
    if (key.on === "magazine") {
      turned.copy(gun.feed.getLocalRotation()).transformVector(offset, offset);
      return offset.add(gun.feed.getLocalPosition());
    }
    if (key.on === "cover" && gun.cover)
      return gun.cover.hinge.getLocalTransform().transformPoint(offset.add(new pc.Vec3(0.02, 0.02, gun.cover.length)));
    if (key.on === "bolt" && gun.crank)
      return gun.crank.joint.getLocalTransform().transformPoint(offset.add(new pc.Vec3(...gun.crank.knob)));
    return offset;
  };
  const from = place(hold.from);
  return { hold, at: from.lerp(from, place(hold.to), hold.u) };
}

const shoulders: readonly [V, V] = [
  [-0.23, -0.34, -0.02],
  [0.24, -0.34, -0.02],
];
/** The gunner's hands in his own view. Leaves the carried weapon out of sight. */
export function drawGunnerHands(self: Renderer, rig: FirstPersonRig, gun: MountedParts, dt: number) {
  rig.root.enabled = true;
  rig.grenade.enabled = false;
  rig.pullback = 0;
  rig.rifle.setLocalPosition(0, -4, 0);
  rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
  const toRoot = rig.root.getWorldTransform().clone().invert().mul(gun.frame.getWorldTransform()),
    along = gun.frame.getRotation();
  // Fists closed round a grip that stands up, or the gun's own line.
  const grip = gun.upright ? along.clone().mul(new pc.Quat().setFromEulerAngles(90, 0, 0)) : along;
  for (const i of [0, 1] as const) {
    const { hold, at: onGun } = handOnGun(gun, i),
      at = toRoot.transformPoint(onGun);
    const own = (key: HoldKey) => (key.on === "home" ? grip : along);
    const facing = new pc.Quat().slerp(own(hold.from), own(hold.to), hold.u);
    const pose: ViewHandPose = hold.pose ?? (gun.upright ? "fist" : i ? "trigger" : "cradle");
    rig.arms[i].shoulder.setLocalPosition(...shoulders[i]);
    leanToReach(rig, i, at);
    const hand = rig.hands?.[i];
    if (hand) setViewHand(self, hand, pose, dt);
    if (i === 0) rig.supportHand.setPosition(rig.root.getWorldTransform().transformPoint(at));
    reachViewArm(self, rig, i, at, () => hand?.frame.setRotation(facing));
  }
}

/** The gunner's eye. A field gun's layer leans back while it is loaded, his aim unchanged. */
export function gunnersEye(gun: Emplacement, tick: number) {
  const { eye } = emplacementView(gun);
  if (!gun.field || !gun.reloadAt) return eye;
  const { lean } = fieldGunLoading(Math.max(0, 1 - (gun.reloadAt - tick) / fieldGunReloadTicks(gun.field.model, !!gun.field.assisted)));
  const back = viewDirection(gun.yaw, gun.pitch),
    by = 0.95 * lean,
    aside = 0.06 * lean;
  return {
    x: eye.x - back.x * by - Math.cos(gun.yaw) * aside,
    y: eye.y - back.y * by + 0.1 * lean,
    z: eye.z - back.z * by - Math.sin(gun.yaw) * aside,
  };
}

/** The machine gun the local soldier is working: one he crews, or the patrol car's. */
export function gunnersGun(self: Renderer, g: RenderScene, p: Soldier, crewed: Emplacement | undefined): MountedParts | undefined {
  if (crewed) return self.emplacementMeshes.get(crewed.owner)?.mounted;
  const ride = g.drawRules.rideOf(p);
  return ride?.seat === "gunner" ? self.sidecarView?.gunOf(ride.bike.id) : undefined;
}
