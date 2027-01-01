// A machine gun reloaded as the others see it: the steps its gunner sees in
// his own hands (src/view-reload.ts), with his back and shoulders in the work.
// The pan or drum goes with his hand, down to his hip and up again, and the
// gun is rolled over so that its working side can be seen.
import * as pc from "playcanvas";
import type { WeaponDesign } from "../weapon-design";
import { coverAt, holdAt, knockAt, poseAt, viewReloadPlan, type ViewReloadPlan } from "../view-reload";
import { armLengths, weaponProfile } from "../weapons";
import type { Soldier } from "../sim-types";
import type { Renderer } from "../rendering";
import type { SoldierRig } from "./shared";
import { partHeld } from "./view-reload";

/** The plan a machine gunner is seen to follow; undefined for any other weapon. */
export const gunnersPlan = (design: WeaponDesign | undefined) =>
  design?.kind === "machineGun" ? ((plan) => (plan?.magazine ? plan : undefined))(viewReloadPlan(design)) : undefined;

const turn = new pc.Quat(),
  spot = new pc.Vec3();

/** Puts the pan or drum back on its gun. */
export function seatMagazine(rig: Pick<SoldierRig, "magazine" | "magazineSeat">) {
  const seat = rig.magazineSeat;
  if (!seat?.off) return;
  rig.magazine.setLocalPosition(seat.at);
  rig.magazine.setLocalRotation(seat.turn);
  seat.off = false;
}

/** The moment of it at `t` (0..1). The gun's own place in his arms is set already, and is moved on from there. */
export function poseGunReload(self: Renderer, rig: SoldierRig, design: WeaponDesign, plan: ViewReloadPlan, t: number, p: Soldier) {
  const seat = (rig.magazineSeat ??= {
      at: rig.magazine.getLocalPosition().clone(),
      turn: rig.magazine.getLocalRotation().clone(),
      off: false,
    }),
    work = coverAt([0.01, 0.13, 0.9, 1], t),
    // Down to the bag at his hip for the full one.
    away = coverAt([0.22, 0.36, 0.44, 0.58], t),
    cock = coverAt([0.8, 0.87, 0.9, 0.97], t),
    knock = knockAt(plan, t, weaponProfile(p).reloadTicks / 30);
  // Bowed over the gun, turned after his hand as it goes to the bag, and his shoulder put into the cocking.
  rig.body.rotateLocal(-5 * work, 0, 0);
  rig.upper.rotateLocal(-9 * work - 9 * away - 3 * knock, -20 * away - 14 * cock + 6 * work, -7 * away);
  const at = rig.rifle.getLocalPosition();
  rig.rifle.setLocalPosition(at.x - 0.03 * work, at.y + 0.05 * work - 0.018 * knock, at.z - 0.06 * work + 0.05 * cock);
  // Rolled over towards his right hand.
  rig.rifle.rotateLocal(12 * work - 3 * knock, 0, 42 * work - 14 * away);
  const pose = poseAt(plan.magazine!, t);
  rig.magazine.setLocalPosition(spot.set(...pose.at).add(seat.at));
  rig.magazine.setLocalRotation(turn.setFromEulerAngles(...pose.turn).mul(seat.turn));
  seat.off = true;
  const home = new pc.Vec3(...(design.trigger ?? ([0, -0.03, 0.14] as const))),
    hold = holdAt(plan.right, t),
    parts = { design, plan, t, bolt: rig.bolt, magazineAt: seat.at },
    from = partHeld(hold.from, home, parts),
    wanted = from.lerp(from, partHeld(hold.to, home, parts), hold.u),
    frame = rig.rifle.getLocalTransform(),
    hand = frame.transformPoint(wanted),
    shoulder = rig.arms[1].shoulder.getLocalPosition(),
    reach = armLengths.upper + armLengths.forearm - 0.01,
    far = hand.distance(shoulder);
  if (far > reach) {
    // What he carries stays in his hand where his arm ends.
    hand
      .sub(shoulder)
      .mulScalar(reach / far)
      .add(shoulder);
    if (hold.from.on === "magazine" && hold.to.on === "magazine") {
      const held = frame.clone().invert().transformPoint(hand).sub(wanted);
      rig.magazine.setLocalPosition(held.add(rig.magazine.getLocalPosition()));
    }
  }
  self.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
}
