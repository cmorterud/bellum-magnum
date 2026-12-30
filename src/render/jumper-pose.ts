// A man coming down by parachute (Soldier.chute): a leap, the fall with his legs trailing, the jerk of
// the canopy and then hanging from its lines. He used to run on in the air (Cody, 2026-12-29).
import * as pc from "playcanvas";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import { armLengths } from "../weapons";
import { freeLeftHand } from "./casualties";
import type { SoldierRig } from "./shared";

export const inTheAir = (p: Pick<Soldier, "chute" | "hp">) => p.chute !== undefined && p.hp > 0;

/** Degrees: the body's lean (forwards is below nothing), the chest's against it, then thigh and shin of each leg. */
type Shape = readonly [lean: number, chest: number, thigh0: number, shin0: number, thigh1: number, shin1: number];
const leaping: Shape = [-14, 4, 62, -58, -30, -34],
  falling: Shape = [-24, 12, 8, -46, -10, -62],
  jerked: Shape = [9, -5, 46, -30, 36, -46],
  hanging: Shape = [-2, 0, 13, -20, 5, -33];

const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
const between = (a: Shape, b: Shape, k: number) => a.map((v, i) => v + (b[i] - v) * k) as unknown as Shape;

/** His shape `fallen` seconds after he leapt and `open` seconds after his canopy cracked open, if it has. */
export function jumperShape(fallen: number, open?: number): Shape {
  const loose = between(leaping, falling, smooth((fallen - 0.3) / 0.55)),
    shape = open === undefined ? loose : between(between(loose, jerked, smooth(open / 0.22)), hanging, smooth((open - 0.3) / 0.9));
  // The air tugs at his legs as he falls; under the canopy they only swing.
  const hung = open === undefined ? 0 : smooth(open / 1.2),
    tug = Math.sin(fallen * 9) * 5 * smooth(fallen / 0.6) * (1 - hung),
    swing = Math.sin(fallen * 1.7) * 5 * hung;
  return [shape[0] + swing * 0.4, shape[1], shape[2] + swing + tug, shape[3] - tug, shape[4] + swing * 0.8 - tug, shape[5] + tug];
}

const hand = new pc.Vec3();
/** Over whatever his legs were last doing. The canopy's own entity shows when it has opened. */
export function poseJumper(self: Renderer, rig: SoldierRig, p: Soldier, tick: number) {
  const fallen = (tick - p.chute!) / 30;
  if (!self.parachutes.get(p.id)?.enabled) rig.canopyAt = undefined;
  else rig.canopyAt ??= tick;
  const open = rig.canopyAt === undefined ? undefined : (tick - rig.canopyAt) / 30,
    into = smooth(fallen / 0.16),
    [lean, chest, ...legs] = jumperShape(fallen, open);
  rig.body.setLocalPosition(0, 0.94, 0);
  rig.body.setLocalEulerAngles(lean * into, 0, 0);
  rig.hips.setLocalEulerAngles(0, 0, 0);
  rig.upper.setLocalEulerAngles(chest * into, 0, 0);
  for (const [i, leg] of rig.legs.entries()) {
    const thigh = legs[i * 2] * into,
      shin = legs[i * 2 + 1] * into;
    leg.hip.setLocalEulerAngles(thigh, 0, 0);
    leg.knee.setLocalEulerAngles(shin, 0, 0);
    // Nothing under them: the toes drop.
    leg.ankle.setLocalEulerAngles(-(thigh + shin) * 0.35 - 22 * into, 0, 0);
  }
  if (open === undefined) return;
  // Up to the lines, the rifle left to hang on its sling across him.
  const reach = smooth((open - 0.1) / 0.45),
    gun = rig.rifle.getLocalPosition();
  rig.rifle.setLocalPosition(gun.x + (0.12 - gun.x) * reach, gun.y + (0.02 - gun.y) * reach, gun.z + (-0.26 - gun.z) * reach);
  rig.rifle.setLocalRotation(hung.slerp(rig.rifle.getLocalRotation(), slung, reach));
  for (const side of [0, 1]) self.poseArm(rig, side, hand.set(side ? 0.2 : -0.2, 0.98, -0.04), armLengths.upper, armLengths.forearm, reach);
  freeLeftHand(rig);
}
const slung = new pc.Quat().setFromEulerAngles(-72, 0, 16),
  hung = new pc.Quat();
