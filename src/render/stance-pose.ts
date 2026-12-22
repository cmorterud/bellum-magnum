// Lays the standing stances (src/stance.ts) over a posed soldier.
import * as pc from "playcanvas";
import { advanceStance, stanceBody, stanceFeet, stanceSink } from "../stance";
import { armLengths } from "../weapons";
import type { Soldier } from "../sim-types";
import type { Renderer } from "../rendering";
import type { SoldierRig } from "./shared";

/** Whether he is behind his weapon, or about to be: aiming, firing, loading or just fired. */
export const bracedToFire = (p: Soldier, tick: number) =>
  (p.command.aim || p.command.fire || p.reloadAt > 0 || tick - p.lastShotAt < 45) &&
  !p.melee &&
  p.throwUntil <= tick &&
  p.mountedGun === undefined;

/** Eases him into the stance he should be in and returns what it does to the body. */
export function takeStance(p: Soldier, rig: SoldierRig, tick: number, dt: number) {
  const still = rig.alive && rig.motion < 0.06 && !p.mantle && !p.hop && !p.fall && !p.unarmed && p.sidecar === undefined && !p.melee;
  rig.stance = advanceStance(rig.stance, p.id, tick / 30, still, bracedToFire(p, tick), !!p.crouched, dt);
  return stanceBody(rig.stance);
}

export const standingFeet = (p: Soldier, rig: SoldierRig, tick: number) =>
  stanceFeet(bracedToFire(p, tick), !!p.crouched, (rig.stance?.weight ?? 0) < 0 ? -1 : 1);
export const standingSink = (rig: SoldierRig, home: ReturnType<typeof stanceFeet>, hipHeight: number) =>
  rig.stance ? stanceSink(rig.stance, home, hipHeight) : 0;

const turn = new pc.Quat(),
  back = new pc.Quat(),
  at = new pc.Vec3(),
  hand = new pc.Vec3(),
  bone = new pc.Vec3(),
  bent = new pc.Quat();
/**
 * Turns the chest `degrees` to the right under the weapon: the leading shoulder
 * comes round toward the target and the other goes back behind the butt, while
 * the rifle and the hand on its grip stay where they are.
 */
export function bladeChest(self: Renderer, rig: SoldierRig, degrees: number) {
  if (degrees < 0.5) return;
  const right = rig.arms[1];
  // Where the right hand is now.
  hand.copy(right.shoulder.getLocalPosition());
  hand.add(right.shoulder.getLocalRotation().transformVector(bone.set(0, -armLengths.upper, 0), at));
  bent.mul2(right.shoulder.getLocalRotation(), right.elbow.getLocalRotation());
  hand.add(bent.transformVector(bone.set(0, -armLengths.forearm, 0), at));
  turn.setFromAxisAngle(pc.Vec3.UP, -degrees);
  back.setFromAxisAngle(pc.Vec3.UP, degrees);
  rig.upper.setLocalRotation(bent.mul2(rig.upper.getLocalRotation(), turn));
  rig.rifle.setLocalPosition(back.transformVector(rig.rifle.getLocalPosition(), at));
  rig.rifle.setLocalRotation(bent.mul2(back, rig.rifle.getLocalRotation()));
  self.poseArm(rig, 1, back.transformVector(hand, hand), armLengths.upper, armLengths.forearm);
}
