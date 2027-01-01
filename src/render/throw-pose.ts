// A grenade thrown, as the others see it: the rifle down in his left hand, his body wound up and brought through.
import * as pc from "playcanvas";
import type { Soldier } from "../sim-types";
import { throwBody } from "../soldier-presentation";
import type { SoldierRig } from "./shared";

const thrown = new pc.Quat(),
  eased = new pc.Quat();
export function poseThrow(rig: SoldierRig, p: Soldier, tick: number) {
  const throwing = !p.mantle ? throwBody(p, tick) : null;
  if (throwing) {
    const { weight } = throwing,
      // Eased from his grip on the rifle and back to it.
      ease = (joint: pc.GraphNode, x: number, z: number) =>
        joint.setLocalRotation(eased.slerp(joint.getLocalRotation(), thrown.setFromEulerAngles(x, 0, z), weight));
    rig.body.rotateLocal(throwing.lean * weight, 0, 0);
    rig.upper.rotateLocal(0, throwing.twist * weight, 0);
    ease(rig.rifle, -30, 15);
    ease(rig.arms[1].shoulder, throwing.shoulder, -15);
    ease(rig.arms[1].elbow, throwing.elbow, 0);
  }
  rig.heldGrenade?.setLocalScale(throwing?.held ? pc.Vec3.ONE : pc.Vec3.ZERO);
}
