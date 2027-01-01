// The men at a gun that stands on its own, as others see them: both hands on
// its grips and, as it is loaded, on the belt, the strip, the pan or the shell
// that goes in, with their backs in the work. The gun's own parts move by
// src/view-reload.ts; here the gunner's hands follow them. Presentation only.
import * as pc from "playcanvas";
import { coverAt, fieldGunLoading, mountedReloads } from "../view-reload";
import { armLengths } from "../weapons";
import type { Emplacement } from "../emplacements";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { RenderScene } from "./scene";
import type { EmplacementMesh, SoldierRig } from "./shared";
import { handOnGun, type MountedParts } from "./mounted-gun";

const into = new pc.Mat4(),
  across = new pc.Vec3(),
  fist = new pc.Quat();

/** Both hands to two places in the world, closed round the line between them or round `bar`. */
function grip(self: Renderer, rig: SoldierRig, left: pc.Vec3, right: pc.Vec3, bar?: pc.Vec3) {
  across.copy(bar ?? across.sub2(right, left));
  into.copy(rig.upper.getWorldTransform()).invert();
  for (const [i, at] of [left, right].entries())
    self.poseArm(rig, i, into.transformPoint(at, new pc.Vec3()), armLengths.upper, armLengths.forearm);
  if (across.lengthSq() > 1e-6) self.gripStaff(rig, fist.setFromDirections(pc.Vec3.UP, across.normalize()));
}

/** A machine gun on its mount: his thumbs on the trigger, or one hand at the feed and then at the crank. */
function workGun(self: Renderer, rig: SoldierRig, gun: MountedParts) {
  const t = gun.progress;
  if (t !== undefined) {
    const plan = mountedReloads[gun.style],
      side = plan.left.some((k) => k.on === "magazine") ? -1 : 1,
      work = coverAt([0.01, 0.12, 0.9, 1], t),
      away = coverAt([0.2, 0.36, 0.42, 0.56], t),
      // His shoulder goes back with the crank.
      pull = Math.max(0, ...plan.crank.map(([a, b]) => (t > a && t < b ? Math.sin((Math.PI * (t - a)) / (b - a)) : 0)));
    rig.upper.rotateLocal(-7 * work - 12 * away + 4 * pull, side * -24 * away - 12 * pull, side * -8 * away);
  }
  const frame = gun.frame.getWorldTransform(),
    hands = ([0, 1] as const).map((i) => frame.transformPoint(handOnGun(gun, i).at));
  // Spade grips stand up; a gun without them is held along its length.
  grip(self, rig, hands[0], hands[1], gun.upright ? gun.frame.up.clone() : gun.frame.forward.clone());
}

/** The layer of a field gun: at his handwheel and the breech, and between rounds his own loader. */
function serveFieldGun(self: Renderer, rig: SoldierRig, mesh: EmplacementMesh) {
  const parts = mesh.loading;
  if (!parts) return;
  const t = parts.progress ?? 0,
    { lean, round } = fieldGunLoading(t),
    working = parts.progress === undefined ? 0 : lean,
    door = coverAt([0.01, 0.05, 0.12, 0.18], t) + coverAt([0.75, 0.79, 0.86, 0.93], t),
    // Down to the stack for the round, up with it, and his palm behind it as it goes in.
    carry = coverAt([0.28, 0.38, 0.72, 0.78], t),
    stoop = coverAt([0.26, 0.37, 0.42, 0.58], t),
    ram = coverAt([0.6, 0.7, 0.74, 0.8], t);
  rig.upper.rotateLocal(-5 * working - 34 * stoop - 16 * ram, -16 * working + 30 * stoop - 20 * ram - 8 * door, -4 * working + 10 * stoop);
  const slide = mesh.slide.getWorldTransform(),
    barrel = mesh.barrel.getWorldTransform(),
    left = barrel.transformPoint(new pc.Vec3(-0.25, -0.08, 0.37)),
    right = slide.transformPoint(new pc.Vec3(-0.07, -0.05, parts.mouth + 0.08));
  const lever = parts.door.getWorldTransform().transformPoint(new pc.Vec3(0.13, -0.05, 0.08));
  right.lerp(right, lever, Math.min(1, door));
  if (carry > 0) {
    // One hand behind the case and the other under it; only the palm goes as far as the breech.
    const turn = new pc.Quat().setFromEulerAngles(...round.turn),
      at = new pc.Vec3(round.at[0], round.at[1], round.at[2] + parts.mouth),
      base = turn.transformVector(new pc.Vec3(0.01, -0.02, 0.17)).add(at),
      under = turn.transformVector(new pc.Vec3(-0.05, -0.05, -0.04)).add(at);
    under.z = Math.max(under.z, parts.mouth + 0.05);
    right.lerp(right, slide.transformPoint(base), carry);
    left.lerp(left, slide.transformPoint(under), carry * (1 - ram));
  }
  grip(self, rig, left, right, mesh.slide.forward.clone());
}

/** Seconds after a bomb: heads down till `duck`, another picked up from beside the plate, held over the mouth, and laid back if none is wanted. */
const mortarWork = {
  duck: 0.95,
  fetch: [0.9, 1.2, 1.28, 1.6],
  over: [1.25, 1.75, 4, 4.6],
  back: [4, 4.6, 4.7, 5.3],
} as const;
/** The man at a trench mortar: a hand on the tube, the bomb let go at its mouth, then down with his hands over his ears. */
function serveMortar(self: Renderer, rig: SoldierRig, mesh: EmplacementMesh, gun: Emplacement, tick: number) {
  const age = (tick - gun.lastShotAt) / 30,
    duck = age < 0 || age > mortarWork.duck ? 0 : coverAt([0, 0.14, 0.62, 1], age / mortarWork.duck),
    fetch = Math.max(coverAt(mortarWork.fetch, age), coverAt(mortarWork.back, age)),
    over = coverAt(mortarWork.over, age);
  rig.upper.rotateLocal(-8 - 20 * duck - 16 * fetch - 15 * over, -6 * (1 - duck) - 26 * fetch, -8 * fetch);
  const tube = mesh.slide.getWorldTransform(),
    upper = rig.upper.getWorldTransform(),
    left = tube.transformPoint(new pc.Vec3(-0.07, 0.34, 0.05)),
    right = tube.transformPoint(new pc.Vec3(0.07, 0.5, 0.06));
  right.lerp(right, mesh.root.getWorldTransform().transformPoint(new pc.Vec3(0.42, 0.13, 0.03)), fetch);
  const mouth = mesh.bomb?.mouth ?? 1;
  right.lerp(right, tube.transformPoint(new pc.Vec3(0.03, mouth + 0.09, 0.08)), over * (1 - fetch));
  left.lerp(left, upper.transformPoint(new pc.Vec3(-0.17, 0.66, -0.03)), duck);
  right.lerp(right, upper.transformPoint(new pc.Vec3(0.17, 0.66, -0.03)), duck);
  grip(self, rig, left, right, mesh.slide.up.clone());
  const spare = mesh.bomb?.spare;
  if (!spare || age < mortarWork.fetch[1] || age > mortarWork.back[2]) return;
  // In his palm, from lying on the ground to standing over the mouth.
  const stand = over * (1 - fetch),
    lying = mesh.root.getRotation().clone(),
    upright = mesh.slide
      .getRotation()
      .clone()
      .mul(new pc.Quat().setFromEulerAngles(90, 0, 0)),
    palm = rig.arms[1].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -0.36, 0));
  const below = new pc.Vec3(0, -0.07, 0),
    beside = mesh.slide.getRotation().transformVector(new pc.Vec3(-0.03, 0.06, -0.12));
  palm.add(below.lerp(below, beside, stand));
  spare.setPosition(palm.lerp(palm, spare.getPosition(), fetch));
  spare.setRotation(lying.slerp(lying, upright, stand));
}

/** A soldier at a gun that stands on the ground. */
export function poseCrew(self: Renderer, g: RenderScene, p: Soldier, rig: SoldierRig, tick: number) {
  const gun = g.emplacements.get(p.mountedGun!),
    mesh = gun && self.emplacementMeshes.get(gun.owner);
  if (!gun || !mesh) return;
  if (gun.field) serveFieldGun(self, rig, mesh);
  else if (gun.mortar) serveMortar(self, rig, mesh, gun, tick);
  else if (mesh.mounted) workGun(self, rig, mesh.mounted);
}

/** A rider: his hands where the car has them, and the gunner's at work on its gun. */
export function poseRider(self: Renderer, g: RenderScene, p: Soldier, rig: SoldierRig) {
  self.poseCarHands(g, p, rig);
  const ride = g.drawRules.rideOf(p),
    gun = ride?.seat === "gunner" ? self.sidecarView?.gunOf(ride.bike.id) : undefined;
  if (gun?.progress !== undefined) workGun(self, rig, gun);
}
