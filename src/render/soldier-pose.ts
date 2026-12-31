// Posing soldiers each frame: gait, feet planted on the ground, arms and grips,
// mantles, idle life and the rear figures.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { clubSwing } from "../club-swing";
import { poseKickingLeg } from "./boot";
import { inTheAir, poseJumper } from "./jumper-pose";
import { poseClub, workPump } from "./club";
import { swingCover } from "./view-reload";
import { coverAt, viewReloadPlan } from "../view-reload";
import { bladeChest, standingFeet, standingSink, takeStance } from "./stance-pose";
import type { RenderScene } from "./scene";
import { handlingPath, handlingWrist } from "../handling-pose";
import { clipBolt } from "../rifle-reload";
import type { CloseGesture } from "../battle-close";
import { raiseHands, raiseRifle } from "./close-pose";
import type { CoopGesture } from "../coop/salute";
import { movementWeight, advanceMovementWeight } from "../movement-weight";
import { footRules, footCycle, gaitFrequency, updateFootContact, strideDip, advanceStandTurn } from "../foot-placement";
import { advanceRecorded, flatRoll, layBoot, layBody, overStandingLeg, pullingUp, settleBoot } from "./recorded-motion";
import { gaitBody, gaitLean, footRoll, strideDrop, advanceCarry, carryOffset, holdFor } from "../locomotion-pose";
import { combatReactionPose } from "../combat-reaction";
import { rearFigures, rearPose, rearVisible } from "../rear-figures";
import { idleFidget, idleRules, wallBeside } from "../idle-life";
import { gripShift, type GripShift } from "../grip-shift";
import { mantleKind, mantlePose } from "../mantle-pose";
import { type Flinch, woundedPosture } from "../hit-reaction";
import { struckMen } from "../struck-men";
import { easeShape, flatShape, gaitShape, groundGait, groundGaitRules } from "../ground-gait";
import { switchPose } from "../weapon-handling";
import { weaponDesign } from "../weapon-design";
import { periscopeLift } from "../periscope";
import { meleePose } from "../melee";
import { meleeBody, parryFlinch } from "../melee-pose";
import { boltGrip } from "../rifle-geometry";
import { armLengths, weaponMount, boltMotion } from "../weapons";
import { reloadMotion, chargePresentation, throwBody } from "../soldier-presentation";
import { standInRules } from "../soldier-standins";
import { crouchRules } from "../crouch";
import { weaponAim, recoilPulse, feelFor } from "../recoil";
import { boltStroke } from "../view-kick";
import * as pc from "playcanvas";
import { groundHeight, supportHeight } from "../map";
import { rifleHeight } from "../combat-rules";
import { mantleProgress, hopSpeed, hopGravity } from "../movement";
import type { Mantle, Soldier } from "../sim-types";
import { smooth } from "../engine/vec";
import type { Renderer } from "../rendering";
import {
  clamp01,
  rifleShown,
  footResults,
  noRoll,
  carryGrip,
  carryTrigger,
  carryPull,
  carryTurn,
  carryStep,
  carryRotation,
  legInverse,
  legTarget,
  legDirection,
  legBend,
  legScratch,
  legKnee,
  legUpper,
  legLower,
  legInvert,
  legFoot,
  supportUpperLength,
  woundPress,
  webleyBreak,
  supportForearmLength,
  type SoldierRig,
} from "./shared";

export function poseArm(
  self: Renderer,
  rig: Pick<SoldierRig, "arms">,
  index: number,
  target: pc.Vec3,
  upperLength: number,
  forearmLength: number,
  weight = 1,
) {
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

export function alignGripHand(self: Renderer, rig: Pick<SoldierRig, "arms" | "rifle" | "bolt">, p: Soldier, tick: number) {
  const hand = rig.arms[1].elbow.findByName("hand") as pc.Entity;
  if (!hand?.tags.has("hand-side:right")) return;
  const pose = handlingWrist(p, tick),
    rotation = new pc.Quat().slerp(rig.rifle.getRotation(), rig.bolt.getRotation(), pose.bolt);
  rotation.mul(new pc.Quat().setFromEulerAngles(pose.pitch, 0, pose.roll));
  hand.setLocalRotation(rig.arms[1].elbow.getRotation().clone().invert().mul(rotation));
}

export function poseGestureWrist(self: Renderer, rig: Pick<SoldierRig, "arms">, gesture: CoopGesture | CloseGesture) {
  const hand = rig.arms[1].elbow.findByName("hand");
  if (!hand?.tags.has("hand-side:right")) return;
  const wrist = new pc.Quat();
  if (gesture.kind === "beckon") wrist.setFromEulerAngles(-18 - 58 * gesture.sweep, -20, -38);
  else wrist.setFromEulerAngles(-8, 0, -18);
  hand.setLocalRotation(new pc.Quat().slerp(hand.getLocalRotation(), wrist, gesture.lift));
}

export function drawRearFigures(self: Renderer, g: RenderScene, eye: { x: number; z: number }) {
  if (!self.distantSoldiers) return;
  if (self.rearPlan?.map !== self.map.id) self.rearPlan = { map: self.map.id, figures: rearFigures(self.map) };
  if (!self.rearPlan.figures.length) return;
  const seconds = g.tick / 30;
  for (const team of ["blue", "red"] as const) {
    let key = self.distantSoldiers.anyKey(`${team}|`, "-rifleman-");
    // The depot's figures are drawn near the course, where every soldier
    // may still be close enough to be fully modelled: bake one to borrow.
    if (!key && self.rearPlan.figures.some((f) => f.team === team && f.near !== undefined)) {
      const q = g.players.find(
        (o) =>
          o.team === team && o.id !== self.localPlayerId && o.hp > 0 && self.actorKits.has(o.id) && !o.downed && o.mountedGun === undefined,
      );
      if (q) {
        const kit = `${team}|${self.actorKits.get(q.id)}`;
        self.bakeStandIn(q, kit);
        if (self.distantSoldiers.has(kit)) key = kit;
      }
    }
    if (!key) continue;
    const enemies = g.players.filter((q) => q.team !== team && q.hp > 0);
    for (const f of self.rearPlan.figures) {
      if (f.team !== team) continue;
      const pose = rearPose(f, seconds);
      if (!rearVisible(pose, eye, enemies, f.near)) continue;
      const swing = Math.sin(pose.phase) * standInRules.swing * 0.55 * pose.walking;
      const ground = groundHeight(pose.x, pose.z, self.map);
      self.cloaks?.standIn(undefined, key, pose.x, ground, pose.z, (-pose.yaw * 180) / Math.PI, pose.walking * 1.4, swing, 0);
      self.distantSoldiers.add(key, pose.x, ground, pose.z, (-pose.yaw * 180) / Math.PI, swing, 0, crouchRules.drop);
    }
  }
}

// Apply a grip shift (src/grip-shift.ts) to a rig, first person or third:
// the weapon hefted and rolled about its bore, the support hand lifted off
// the wood, slid along it and turned round it. The hand's rest is kept in
// supportRest and put back at the start of the next frame.
export function shiftGrip(self: Renderer, rig: Pick<SoldierRig, "rifle" | "supportHand" | "supportRest">, grip: GripShift) {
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
export function poseGripShift(self: Renderer, p: Soldier, rig: SoldierRig, tick: number, free: boolean, aiming: boolean) {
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
  self.shiftGrip(rig, grip);
  if (grip.drop) {
    const trigger = rig.rifle
      .getLocalTransform()
      .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
    trigger.add(rig.rifle.getLocalRotation().transformVector(new pc.Vec3(0, -grip.drop, grip.drop * 0.6)));
    self.poseArm(rig, 1, trigger, armLengths.upper, armLengths.forearm);
  }
}

// A soldier at ease fidgets now and then, and a bot waiting beside a
// trench wall leans on it (src/idle-life.ts). Runs before the feet are
// planted, so the legs bend to suit the shifted body.
export function poseIdleLife(self: Renderer, p: Soldier, rig: SoldierRig, tick: number, dt: number, atEase: boolean) {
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
  if (still && idle > 1.5 && p.id !== self.localPlayerId && !p.crouched && self.map.terrain) {
    if (rig.wallCheckedAt === undefined || tick - rig.wallCheckedAt > idleRules.wallEvery * 30) {
      rig.wallCheckedAt = tick;
      rig.wall = wallBeside(p.x, p.z, p.y, p.yaw, (x, z) => groundHeight(x, z, self.map));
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
      self.poseArm(rig, 1, from.lerp(from, brim, w), armLengths.upper, armLengths.forearm);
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
      self.poseArm(rig, 1, from.lerp(from, bolt, w), armLengths.upper, armLengths.forearm);
      break;
    }
  }
}

// Over a parapet, sill or wall (src/mantle-pose.ts): both hands plant on
// the edge, the rifle laid across it under the left, and the body rolls
// over a raised knee. The sim's mantlePosition still moves the root.
export function poseMantle(self: Renderer, rig: SoldierRig, m: Mantle, tick: number) {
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
    self.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm, pose.right);
  }
}

// A carried rifle is drawn in toward the shoulders until both hands reach
// their grips, whatever its length and wherever its forend grip sits.
export function keepCarryInReach(self: Renderer, rig: SoldierRig, trigger?: readonly number[]) {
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

export function attachSupportArm(self: Renderer, rig: SoldierRig) {
  const hand = rig.rifle.getLocalTransform().transformPoint(rig.supportHand.getLocalPosition());
  self.poseArm(rig, 0, hand, supportUpperLength, supportForearmLength);
}

// Samples the ground every few tens of centimetres of travel and eases the
// gait toward what it asks for. Stand-ins and soldiers out of view never get
// here, so the cost is a handful of height samples per posed soldier.
export function groundShape(
  self: Renderer,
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
  if (!rig.alive || p.mantle || p.hop || p.fall || p.mountedGun !== undefined || p.sidecar !== undefined || p.slide)
    return easeShape(shape, flatShape(), dt * 4);
  let ground = rig.ground;
  if (!ground || Math.hypot(x - ground.x, z - ground.z) > groundGaitRules.resample || distance >= 2) {
    const y = self.people[p.id].getPosition().y;
    ground = rig.ground = { ...groundGait(self.map, { x, y, z }, self.gaitFlood), x, z };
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

export function plantFeet(self: Renderer, p: Soldier, rig: SoldierRig, dt: number, tick: number, teleported: boolean) {
  const root = self.people[p.id],
    at = root.getPosition(),
    distance = at.distance(self.camera.getPosition());
  // A rider's boots go with the car: nothing to plant on the ground.
  if (p.hp <= 0 || p.mantle || p.hop || p.fall || inTheAir(p) || teleported || p.sidecar !== undefined || p.slide) {
    rig.feetActive = false;
    rig.feet = undefined;
    return;
  }
  // Near soldiers fit each boot to the terrain; past that range the same
  // planted-foot gait runs on flat ground at the root, which costs no terrain
  // samples but still keeps every visible boot from skating.
  const near =
    (p.id === self.localPlayerId || distance < (rig.feetActive ? footRules.far : footRules.near)) &&
    Math.abs(supportHeight(at.x, at.z, self.map, at.y + 0.23) - at.y) <= 0.34;
  if (near !== rig.feetActive) rig.feet = undefined;
  rig.feetActive = near;
  rig.feet ??= [];
  const rootY = at.y,
    revision = self.map.destruction?.revision ?? 0,
    facing = rig.facing ?? p.yaw,
    shape = rig.groundShape ?? flatShape(),
    homes = standingFeet(p, rig, tick);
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
        home: homes[i],
        mayStep: !other || (other.stance && other.step === undefined),
        stride: rig.recorded?.boots[i],
        steps: self.recordedMoves?.steps,
      },
      near ? self.map : null,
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
    // A recorded stride brings its own rise and fall.
    dip =
      (rig.motion < 0.06
        ? standingSink(rig, homes, hip)
        : (strideDip(gait.stride, hip) - strideDip(0, hip)) * (1 - (rig.recorded?.weight ?? 0))) + sink;
  rig.strideDip = (rig.strideDip ?? dip) + (dip - (rig.strideDip ?? dip)) * (1 - Math.exp(-10 * dt));
  let low = 0;
  for (const r of footResults) if (r) low = Math.min(low, r.contact.y - footRules.sole - rootY);
  rig.body.setLocalPosition(
    position.x + overStandingLeg(self.recordedMoves, rig),
    position.y -
      rig.strideDip * strideDrop(rig.phase, rig.motion, rig.sprint, rig.crouch, rig.style.cadence * shape.cadence) -
      0.02 * rig.sprint * rig.motion +
      Math.max(-0.08, low * 0.35),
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
    // A stride wholly from a recording has no use for the drawn boot.
    const taken = (rig.recorded?.weight ?? 0) > 0.999;
    let roll =
      rolling && !taken
        ? footRoll(rig.phase + i * Math.PI, rig.motion, rig.sprint, rig.crouch, rig.style.cadence * shape.cadence, shape.wade, shape.mud)
        : taken
          ? flatRoll()
          : noRoll;
    if (rig.recorded) {
      if (rolling) layBoot(roll, rig.recorded, i, result.contact.stance);
      else roll = settleBoot(rig.recorded, i, result.contact, dt);
    }
    // Down on one knee, the boot under him stands on its toes.
    const heel = rolling ? 0 : homes[i].heel * (rig.stance?.kneel ?? 0),
      heelUp = rolling ? 0 : homes[i].raise * (rig.stance?.kneel ?? 0);
    const target = inverse.transformPoint(
      legTarget.set(result.contact.x - travelX * roll.back, result.contact.y + roll.raise + heelUp, result.contact.z - travelZ * roll.back),
      legTarget,
    );
    const direction = legDirection.copy(target).sub(hip),
      distance = Math.max(0.06, Math.min(direction.length(), footRules.thigh + footRules.calf - 0.0005));
    direction.normalize();
    // The knee points where the toes do, near enough.
    const toe = Math.atan2(Math.sin(result.contact.yaw - facing), Math.cos(result.contact.yaw - facing)) * 0.6,
      bend = legBend.set(Math.sin(toe), 0, -Math.cos(toe));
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
      (result.pitch * 180) / Math.PI + roll.pitch - heel,
      (-result.contact.yaw * 180) / Math.PI,
      (result.roll * 180) / Math.PI,
    );
    leg.ankle.setLocalRotation(legInvert.copy(leg.knee.getRotation()).invert().mul(foot));
  }
}

export function animateSoldier(
  self: Renderer,
  p: Soldier,
  x: number,
  z: number,
  dt: number,
  tick: number,
  gesture?: CoopGesture | CloseGesture,
) {
  const rig = self.soldiers[p.id],
    design = weaponDesign(p);
  rig.arms[0].shoulder.setLocalPosition(-0.27, 0.41, -0.12);
  const shoulderTarget =
    (p.weapon === "serviceRifle" || p.weapon === "rifle" || p.weapon === "machineGun" || p.weapon === "shotgun" || p.weapon === "smg") &&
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
  const moved =
    p.hp > 0 && rig.alive && !p.mantle && !p.hop && !p.fall && !inTheAir(p) && distance < 2 && p.sidecar === undefined && !p.slide
      ? distance
      : 0;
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
  const shape = self.groundShape(p, rig, x, z, dx, dz, distance, speed, dt);
  const cadence = rig.style.cadence * shape.cadence;
  if (wasStill && speed > 0.2 && distance < 2)
    rig.phase =
      Math.PI * footCycle(0, rig.motion, rig.sprint, rig.crouch, cadence, shape.wade, shape.mud).duty + (rig.style.side < 0 ? Math.PI : 0);
  const recorded = advanceRecorded(self.recordedMoves?.strides, rig, speed, shape, dt);
  rig.phase =
    (rig.phase +
      (recorded
        ? Math.max((moved * Math.PI * 2) / recorded.length, pullingUp(recorded, speed, dt))
        : moved * gaitFrequency(rig.motion, rig.sprint, rig.crouch) * cadence)) %
    (Math.PI * 2);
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
  const gb = gaitBody(rig.phase, rig.motion, rig.sprint, rig.crouch, cadence),
    stand = takeStance(p, rig, tick, dt);
  if (recorded) layBody(self.recordedMoves!.strides, gb, rig);
  rig.body.setLocalPosition(
    -weight.side.value * 0.003 + gb.sway + stand.shift,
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
  // Drawn twice at one instant, he is still in the same stride.
  if (dt > 0) rig.still = speed < 0.3;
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
    gaitLean(forward, rig.motion, rig.sprint, rig.crouch, weight.forward.value / 0.35, recorded) -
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
    -Math.atan2(sideways, Math.abs(forward) + 0.001) * 40 * rig.motion +
    weight.turn.value * 1.5 -
    (standTwist * 180) / Math.PI -
    stand.hips;
  rig.facing = p.yaw - (hipsYaw * Math.PI) / 180;
  rig.hips.setLocalEulerAngles(0, hipsYaw + gb.hipYaw, gb.roll + stand.roll);
  // The torso takes part of the aim pitch, so a soldier firing uphill leans
  // back and one firing down into a trench bends over it. The rifle keeps the
  // exact aim; the lean eases out for reloads, throws, melee and climbing.
  const reloading = reloadMotion(p, tick);
  const leanTarget =
    p.mantle || p.hop || p.melee || p.throwUntil > tick
      ? 0
      : Math.max(-16, Math.min(18, ((weaponAim(p).pitch * 180) / Math.PI) * 0.4)) * (ready ? 1 : 0.5) * (1 - (reloading?.lower ?? 0));
  rig.aimLean = rig.alive ? (rig.aimLean ?? leanTarget) + (leanTarget - (rig.aimLean ?? leanTarget)) * (1 - Math.exp(-10 * dt)) : 0;
  const lean = rig.aimLean - stand.lean;
  const breath = Math.sin((tick / 30) * 1.7 + rig.style.phase);
  const idleTurn = Math.sin((tick / 30) * 0.65 + rig.style.phase) * rig.style.sway * (ready ? 0.25 : 1.6) * (1 - rig.motion);
  rig.upper.setLocalPosition(0, 0.08 + breath * 0.003 * (1 - rig.motion), 0);
  // The chest turns against the pelvis and stays level over the hip drop;
  // with the rifle up it holds steadier on the aim.
  rig.upper.setLocalEulerAngles(
    lean - kick * 2 * (feelFor(p)?.shoulder ?? 1) + breath * 0.35 * (1 - rig.motion) + gb.chestPitch,
    gb.chestYaw * (ready ? 0.3 : 1) * rig.style.sway + idleTurn + weight.turn.value * 0.3,
    gb.chestRoll * rig.style.sway - stand.roll * 0.8,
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
  const longGun = p.weapon === "serviceRifle" || p.weapon === "rifle" || p.weapon === "shotgun" || p.weapon === "smg";
  const carry = advanceCarry(
    (rig.carry ??= { low: 0, port: 0 }),
    ready || tick - p.lastShotAt < 45 || !!p.melee || p.mountedGun !== undefined || !rig.alive,
    rig.motion,
    rig.sprint,
    longGun,
    dt,
    p.weapon === "machineGun" ? 1 : undefined,
  );
  const held = carryOffset(carry, rig.phase, rig.motion, rig.crouch, holdFor(p.id, longGun, p.weapon === "machineGun")),
    sprintDrop = longGun ? 0 : rig.sprint;
  rig.rifle.setLocalPosition(
    // Shouldered, the stock comes in under the cheek.
    weaponMount.x + held.x - 0.045 * rig.shoulderReady,
    weaponMount.y -
      sprintDrop * 0.08 +
      (rifleHeight(self.map) - 1.45) * (1 - carry.low - carry.port) +
      0.1 * carryHigh +
      held.y +
      stand.rifleUp,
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
  if (p.mantle) self.poseMantle(rig, p.mantle, tick);
  if (carry.low + carry.port > 0.01) self.keepCarryInReach(rig, design?.trigger);
  if ((self.map.terrain || carry.low + carry.port > 0.01) && !p.mantle) {
    const trigger = rig.rifle
      .getLocalTransform()
      .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
    self.poseArm(rig, 1, trigger, armLengths.upper, armLengths.forearm);
  }
  const loading = reloadMotion(p, tick);
  if (loading && !p.mantle && p.throwUntil <= tick) {
    const { progress: t, lower } = loading;
    rig.rifle.setLocalPosition(
      weaponMount.x - 0.05 * lower,
      0.36 - 0.14 * lower + rifleHeight(self.map) - 1.45,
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
      new pc.Quat().setFromEulerAngles(webleyBreak * loading.lower, 0, 0).transformVector(feed, feed);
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
      : design?.reload === "shells"
        ? [
            { t: 0, p: belt },
            { t: 0.52, p: well, contact: true },
            { t: 0.7, p: well.clone().add(new pc.Vec3(0, 0.03, -0.05)), contact: true },
            { t: 1, p: belt },
          ]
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
    if (design?.reload === "tube" && t > 0.2 && t < 0.78) {
      const stroke = (((t - 0.2) / 0.58) * 5) % 1;
      hand.lerp(belt, well, smooth(Math.min(1, stroke * 2)) * (1 - smooth(Math.max(0, (stroke - 0.8) * 5))));
    }
    self.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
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
  if (cycling?.pump) workPump(rig, cycling.pull * (design?.travel ?? 0));
  if (design?.kind === "pistol") {
    const kick = recoilPulse(p, tick),
      // The C96's bolt stays back until its magazine is full.
      rack = !loading
        ? 0
        : design.reload === "strip"
          ? ease((loading.progress - 0.08) / 0.06) * (1 - ease((loading.progress - 0.86) / 0.04))
          : Math.sin(Math.PI * clamp01((loading.progress - 0.73) / 0.2));
    if (design.family === "webley") {
      rig.bolt.setLocalEulerAngles(webleyBreak * (loading?.lower ?? 0), 0, 0);
      rig.magazine.setLocalEulerAngles(90, 0, 0);
      rig.magazine.rotateLocal(0, (8 - p.ammo) * 60, 0);
    } else {
      rig.bolt.setLocalPosition(origin[0], origin[1], origin[2] + design.travel * Math.max(kick, rack));
      rig.bolt.setLocalEulerAngles(design.family === "luger" ? 40 * Math.max(kick, rack) : 0, 0, 0);
      if (design.family === "luger")
        (rig.bolt.findByName("Luger toggle front link") as pc.Entity).setLocalEulerAngles(-80 * Math.max(kick, rack), 0, 0);
    }
  } else if ((design?.kind === "machineGun" || design?.kind === "smg" || design?.kind === "rifle") && loading) {
    const rack = Math.sin(Math.PI * clamp01((loading.progress - 0.74) / 0.2));
    rig.bolt.setLocalPosition(origin[0], origin[1], origin[2] + rack * design.travel);
  } else if (design) {
    // The handle runs back and forth with the bolt at every round.
    const stroke = boltStroke(p, tick);
    if (stroke) rig.bolt.setLocalPosition(origin[0], origin[1], origin[2] + stroke * design.travel * 0.8);
  }
  if (design?.cover) swingCover(rig.rifle, design.cover, coverAt(viewReloadPlan(design)?.cover, loading?.progress ?? 0));
  if (cycling && !cycling.pump && !p.mantle && p.throwUntil <= tick) {
    rig.rifle.rotateLocal(-5 * cycling.reach, 0, -6 * cycling.reach);
    const hand = rig.rifle
      .getLocalTransform()
      .transformPoint(
        rig.bolt
          .getLocalTransform()
          .transformPoint(new pc.Vec3(...((design?.boltGrip ?? [boltGrip.x, boltGrip.y, boltGrip.z]) as [number, number, number]))),
      );
    self.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm, cycling.reach);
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
        rifleHeight(self.map) -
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
    self.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
    carryingMagazine = false;
    // The gun hangs in the left hand while the right swings the club.
    const swing = clubSwing(p.melee, tick, "figure");
    if (swing) {
      const gun = rig.rifle.getLocalPosition();
      rig.rifle.setLocalPosition(gun.x - 0.16 * swing.ready, gun.y - 0.18 * swing.ready, gun.z + 0.04 * swing.ready);
      rig.rifle.rotateLocal(-28 * swing.ready, 0, 18 * swing.ready);
      const fist = new pc.Vec3(swing.hand.x, swing.hand.y, swing.hand.z);
      self.poseArm(rig, 1, hand.lerp(hand, fist, swing.ready), armLengths.upper, armLengths.forearm);
    }
  }
  poseClub(self, rig, p, tick);
  poseKickingLeg(rig, p, tick);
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
    self.poseArm(rig, 1, trigger, armLengths.upper, armLengths.forearm);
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
    jolt(rig, struckMen.flinch(p.id, p.lastHit, tick));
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
  self.showWounds(p, rig);
  self.showMud(p, rig, dt, shape.wade);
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
    self.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
  }
  if (rig.shoulderReady && self.map.terrain && !loading && !cycling && !p.mantle && !p.melee && p.throwUntil <= tick) {
    const position = rig.rifle.getLocalPosition().clone(),
      shift = 0.018 * rig.shoulderReady;
    const grip = rig.rifle.getLocalTransform().transformPoint(rig.supportHand.getLocalPosition());
    grip.x += shift;
    if (grip.distance(rig.arms[0].shoulder.getLocalPosition()) < supportUpperLength + supportForearmLength - 0.005) {
      rig.rifle.setLocalPosition(position.x + shift, position.y, position.z);
      self.poseArm(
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
    self.poseArm(rig, 1, rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(0, -1.0, 0.14)), armLengths.upper, armLengths.forearm);
  }
  if (gesture?.kind === "aloft") {
    raiseRifle(self, rig, gesture, design?.trigger);
  } else if (gesture && gesture.kind !== "surrender") {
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
    self.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
  }
  self.poseIdleLife(
    p,
    rig,
    tick,
    dt,
    !ready && !reloading && !loading && !cycling && !gesture && !raisedBy && !change.active && !wounded?.weight,
  );
  if (distance < 40)
    self.poseGripShift(
      p,
      rig,
      tick,
      !reloading && !loading && !cycling && !gesture && !raisedBy && !change.active && !wounded?.weight,
      !!ready,
    );
  self.plantFeet(p, rig, dt, tick, distance >= 2);
  bladeChest(self, rig, stand.chest);
  self.attachSupportArm(rig);
  if (raisedBy > 0.01)
    self.poseArm(
      rig,
      0,
      rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(0, -0.62, -0.02)),
      supportUpperLength,
      supportForearmLength,
    );
  else self.alignGripHand(rig, p, tick);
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
    self.poseArm(rig, 0, press, supportUpperLength, supportForearmLength, rig.woundHand);
  }
  if (gesture?.kind === "surrender") raiseHands(self, rig, p.id, gesture.lift);
  else if (gesture && gesture.kind !== "aloft") self.poseGestureWrist(rig, gesture);
  if (inTheAir(p)) poseJumper(self, rig, p, tick);
}

/** Lays a hit's flinch over whatever shape he is in. */
export function jolt(rig: Pick<SoldierRig, "body" | "upper">, flinch: Flinch | undefined) {
  if (!flinch || !(flinch.drop || flinch.twist || flinch.pitch)) return;
  const at = rig.body.getLocalPosition();
  rig.body.setLocalPosition(at.x, at.y - flinch.drop, at.z);
  rig.body.rotateLocal(flinch.pitch, 0, -flinch.roll);
  rig.upper.rotateLocal(flinch.upper, flinch.twist, 0);
}
