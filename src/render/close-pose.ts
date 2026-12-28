// What a man's arms do as the battle ends (src/battle-close.ts): his rifle over
// his head, or both hands up.
import * as pc from "playcanvas";
import type { CloseGesture } from "../battle-close";
import type { Renderer } from "../rendering";
import { armLengths } from "../weapons";
import { supportForearmLength, supportUpperLength, type SoldierRig } from "./shared";

/** The rifle over his head in both hands, pumped up and down. */
export function raiseRifle(
  self: Renderer,
  rig: SoldierRig,
  { lift, punch }: Extract<CloseGesture, { kind: "aloft" }>,
  trigger: readonly number[] = [0, -0.03, 0.14],
) {
  const at = rig.rifle.getLocalPosition().clone();
  rig.rifle.setLocalPosition(at.lerp(at, new pc.Vec3(0.02, 0.88 + 0.1 * punch, -0.16), lift));
  rig.rifle.setLocalRotation(new pc.Quat().slerp(rig.rifle.getLocalRotation(), new pc.Quat().setFromEulerAngles(4, 68, 0), lift));
  const grip = rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(trigger[0], trigger[1], trigger[2]));
  self.poseArm(rig, 1, grip, armLengths.upper, armLengths.forearm);
}

/** Both hands up, open, a little behind the face. */
export function raiseHands(self: Renderer, rig: SoldierRig, id: number, lift: number) {
  for (const side of [0, 1] as const)
    self.poseArm(
      rig,
      side,
      new pc.Vec3(side ? 0.44 : -0.44, 0.86 + 0.05 * Math.sin(id * 2.3), -0.1),
      side ? armLengths.upper : supportUpperLength,
      side ? armLengths.forearm : supportForearmLength,
      lift,
    );
  rig.upper.rotateLocal(5 * lift, 0, 0);
}
