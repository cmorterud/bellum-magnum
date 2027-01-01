// The fallen: ragdoll poses, settled bodies, baked stand-ins, stretcher bearers
// and blast-thrown casualties.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import type { Work } from "../engine/sliced-work";
import type { RenderScene } from "./scene";
import { modelDetailRules, nearCascades, standInKeeps, viewDistanceScale } from "../detail-budget";
import { setModelDetail } from "./materials";
import { groundToFallOn } from "./shaped-ground";
import { backdropBoxMesh } from "../backdrop";
import { modelUV } from "../model-surfaces";
import { battlePerformance } from "../engine/battle-performance";
import { VisualWorkQueue } from "../engine/render/visual-work";
import { carryOn, fallWay } from "./run-fall";
import { droppedKitBoxes, droppedKitFor, settledPieces, settledRules, type DroppedKit } from "../settled-casualties";
import { buckle, deathImpulse, deathStyleTicks } from "../death-style";
import { bearerPose, downedFallRules, downedPose, limpPose, limpWeights, rescuerPose, stretcherHeight, type RigPose } from "../downed-pose";
import { partyOf, stretcherPlacement, stretcherRules } from "../stretcher";
import { weaponDesign } from "../weapon-design";
import { factions, pistolOnly } from "../loadouts";
import { RagdollPhysics, type RagdollPart } from "../ragdoll";
import { armLengths, weaponMount } from "../weapons";
import { deathFall, casualtyRules } from "../soldier-presentation";
import type { BakeJoints, BakePart } from "../soldier-standins";
import { pronePose } from "../prone-pose";
import { dashPose } from "../dash-pose";
import * as pc from "playcanvas";
import { groundHeight } from "../map";
import type { Event, Soldier } from "../sim-types";
import type { Renderer } from "../rendering";
import { dropsHeldWeapon } from "../weapon-drops";
import { castingSkin, castThrough } from "../engine/render/skinned-caster";
import { droppedShape } from "./dropped-weapons";
import { isSpareWeapon } from "./soldier-build";
import { actorBody, farModel, rifleShown, supportUpperLength, supportForearmLength, type JointPose, type SoldierRig } from "./shared";
import { finiteTangents } from "../engine/render/mesh-math";
import { packMesh } from "../engine/render/packed-corners";

export function ragdollPose(self: Renderer, p: Soldier) {
  const rig = self.soldiers[p.id],
    root = self.people[p.id];
  const parts: RagdollPart[] = [];
  const bindings = new Map<pc.Entity, string>([
    [rig.body, "pelvis"],
    [rig.hips, "pelvis"],
    [rig.upper, "torso"],
    [rig.rifle, "weapon"],
    [rig.supportHand, "left forearm"],
  ]);
  const right = rig.upper.getWorldTransform().transformVector(pc.Vec3.RIGHT).normalize();
  const up = rig.upper.getWorldTransform().transformVector(pc.Vec3.UP).normalize();
  const hipCenter = rig.hips.getPosition().clone();
  parts.push({
    name: "pelvis",
    position: hipCenter,
    rotation: rig.hips.getRotation().clone(),
    mass: 11,
    shape: "box",
    size: new pc.Vec3(0.2, 0.12, 0.14),
  });
  parts.push({
    name: "torso",
    position: rig.upper.getWorldTransform().transformPoint(new pc.Vec3(0, 0.22, 0.045)),
    rotation: rig.upper.getRotation().clone(),
    mass: 24,
    shape: "box",
    size: new pc.Vec3(0.24, 0.25, 0.245),
    parent: "pelvis",
    anchor: hipCenter.clone().add(up.clone().mulScalar(0.13)),
    axis: up,
    swing: 25,
    twist: 20,
  });
  const head = root.findByName("head") as pc.Entity;
  parts.push({
    name: "head",
    position: head.getPosition().clone().add(up.clone().mulScalar(0.06)),
    rotation: head.getRotation().clone(),
    mass: 5,
    shape: "capsule",
    size: new pc.Vec3(0.18, 0.42, 0),
    parent: "torso",
    anchor: head.getPosition().clone().sub(up.clone().mulScalar(0.17)),
    axis: up,
    swing: 45,
    twist: 50,
  });
  // A limb's body turns with its joint (whose -y runs down the limb), so the
  // skin built from one pose isn't twisted round the bone in another.
  const segment = (
    name: string,
    limb: pc.Entity,
    a: pc.Vec3,
    b: pc.Vec3,
    radius: number,
    mass: number,
    parent: string,
    hinge?: [number, number],
  ) => {
    const direction = b.clone().sub(a),
      length = direction.length();
    direction.normalize();
    parts.push({
      name,
      position: a.clone().lerp(a, b, 0.5),
      rotation: limb.getRotation().clone(),
      mass,
      shape: "capsule",
      size: new pc.Vec3(radius, length, 0),
      parent,
      anchor: a.clone(),
      axis: hinge ? right : direction,
      hinge,
      swing: parent === "torso" ? 80 : 50,
      twist: 30,
    });
  };
  for (let i = 0; i < 2; i++) {
    const side = i ? "right" : "left",
      arm = rig.arms[i],
      leg = rig.legs[i];
    const shoulder = arm.shoulder.getPosition().clone(),
      elbow = arm.elbow.getPosition().clone();
    const wrist = arm.elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
    segment(`${side} upper arm`, arm.shoulder, shoulder, elbow, 0.075, 2.5, "torso");
    segment(`${side} forearm`, arm.elbow, elbow, wrist, 0.065, 1.5, `${side} upper arm`, [-5, 125]);
    bindings.set(arm.shoulder, `${side} upper arm`);
    bindings.set(arm.elbow, `${side} forearm`);
    const hip = leg.hip.getPosition().clone(),
      knee = leg.knee.getPosition().clone(),
      ankle = leg.ankle.getPosition().clone();
    segment(`${side} thigh`, leg.hip, hip, knee, 0.1, 8, "pelvis");
    segment(`${side} calf`, leg.knee, knee, ankle, 0.08, 5, `${side} thigh`, [-125, 5]);
    parts.push({
      name: `${side} foot`,
      position: leg.ankle.getWorldTransform().transformPoint(new pc.Vec3(0, -0.04, -0.065)),
      rotation: leg.ankle.getRotation().clone(),
      mass: 1,
      shape: "box",
      size: new pc.Vec3(0.09, 0.065, 0.13),
      parent: `${side} calf`,
      anchor: ankle,
      axis: right,
      swing: 25,
      twist: 15,
    });
    bindings.set(leg.hip, `${side} thigh`);
    bindings.set(leg.knee, `${side} calf`);
    bindings.set(leg.ankle, `${side} foot`);
  }
  const wrist = rig.arms[1].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
  if (rifleShown(rig))
    parts.push({
      name: "weapon",
      position: rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, -0.03, -0.2)),
      rotation: rig.rifle.getRotation().clone(),
      mass: 4,
      shape: "box",
      size: new pc.Vec3(0.045, 0.07, 0.7),
      parent: "right forearm",
      anchor: wrist,
      axis: rig.rifle.getWorldTransform().transformVector(pc.Vec3.FORWARD).normalize(),
      swing: 65,
      twist: 55,
    });
  return { parts, bindings, head: head.getPosition().clone(), up };
}

// A body whose ragdoll time is up stays where it lies as a settled body,
// if its kit has a stand-in; otherwise it leaves a helmet or rifle there.
export function settleCasualty(self: Renderer, c: (typeof self.casualties)[number]) {
  const s = c.settle;
  if (!s || s.pelvis < 0 || s.torso < 0) return;
  c.ragdoll.read();
  const bone = (i: number) => ({ position: c.ragdoll.positions[i].clone(), rotation: c.ragdoll.rotations[i].clone() });
  const pelvis = bone(s.pelvis);
  const at = { x: pelvis.position.x, y: pelvis.position.y, z: pelvis.position.z };
  if (self.distantSoldiers?.has(s.key)) {
    const pieces = settledPieces(pelvis, bone(s.torso), groundHeight(at.x, at.z, self.map), 0.08 + (s.seed % 7) * 0.03);
    (self.settled ??= []).push({ key: s.key, ...pieces });
    if (c.cloak) self.cloaks?.lay(c.cloak, pieces.torso, settledRules.max);
    if (self.settled.length > settledRules.max) self.settled.shift();
    self.soldierStats.settled++;
    const kit = droppedKitFor(s.seed, at, s.helmet);
    if (kit) self.dropKit(kit);
  } else {
    const kit = droppedKitFor(s.seed, at, s.helmet, true);
    if (kit) self.dropKit(kit);
  }
}

export function dropKit(self: Renderer, kit: DroppedKit) {
  (self.droppedKit ??= []).push(kit);
  if (self.droppedKit.length > settledRules.kit) self.droppedKit.shift();
  self.droppedKitDirty = true;
}

// Settled bodies join this frame's stand-in instances; dropped kit is
// rebuilt only when it changes.
export function drawSettled(self: Renderer) {
  if (self.distantSoldiers)
    for (const body of self.settled ?? []) self.distantSoldiers.addPosed(body.key, body.torso, body.left, body.right);
  if (!self.droppedKitDirty || !self.app.graphicsDevice) return;
  self.droppedKitDirty = false;
  self.droppedKitEntity?.destroy();
  self.droppedKitEntity = undefined;
  if (!self.droppedKit?.length) return;
  const data = backdropBoxMesh(droppedKitBoxes(self.droppedKit, (x, z) => groundHeight(x, z, self.map)));
  const mesh = new pc.Mesh(self.app.graphicsDevice);
  mesh.setPositions(data.positions);
  mesh.setNormals(data.normals);
  mesh.setColors(data.colors);
  mesh.setIndices(data.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const entity = self.joint("dropped kit", self.app.root);
  const instance = new pc.MeshInstance(mesh, self.paintedMaterial(), entity);
  instance.castShadow = false;
  entity.addComponent("render", { meshInstances: [instance], castShadows: false });
  self.droppedKitEntity = entity;
}

export function releaseCasualty(self: Renderer, c: (typeof self.casualties)[number]) {
  c.ragdoll.destroy();
  c.entity.destroy();
  // The engine lets go of bones it did not hand out itself without freeing them: a picture of them
  // stayed on the graphics card for every man who fell near the player.
  for (const skin of c.skins) skin.destroy();
}

const joints = (rig: SoldierRig) => [
  rig.body,
  rig.hips,
  rig.upper,
  rig.rifle,
  ...rig.legs.flatMap((leg) => [leg.hip, leg.knee, leg.ankle]),
  ...rig.arms.flatMap((arm) => [arm.shoulder, arm.elbow]),
];
export const jointPose = (rig: SoldierRig): JointPose => ({
  at: rig.body.getLocalPosition().clone(),
  rifleAt: rig.rifle.getLocalPosition().clone(),
  turns: joints(rig).map((joint) => joint.getLocalRotation().clone()),
});
const turned = new pc.Quat(),
  moved = new pc.Vec3();
// Carries the rig's present shape part of the way from an earlier one: each
// weight is 0 (as he was) to 1 (as now posed).
function easeFrom(rig: SoldierRig, from: JointPose, weight: { body: number; legs: number; arms: number }) {
  joints(rig).forEach((joint, i) => {
    const w = i < 3 ? weight.body : i < 4 || i > 9 ? weight.arms : weight.legs;
    if (w < 1) joint.setLocalRotation(turned.slerp(from.turns[i], joint.getLocalRotation(), w));
  });
  if (weight.body < 1) rig.body.setLocalPosition(moved.lerp(from.at, rig.body.getLocalPosition(), weight.body));
  if (weight.arms < 1) rig.rifle.setLocalPosition(moved.lerp(from.rifleAt, rig.rifle.getLocalPosition(), weight.arms));
}

// The left hand's model is part of the weapon it grips: off the weapon, it is
// put back on the end of the arm (and given back at the next frame).
export function freeLeftHand(rig: SoldierRig) {
  if (!rifleShown(rig)) return;
  rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
  const elbow = rig.arms[0].elbow;
  rig.supportHand.setPosition(elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0)));
  rig.supportHand.setRotation(elbow.getRotation());
}

// Killed where he lay: everything lets go and he sinks flat, from the shape
// he was in. He never gets up to fall.
function poseGoLimp(self: Renderer, p: Soldier, rig: SoldierRig, age: number, lieDown: boolean) {
  const pose = limpPose(rig.lowPose!, p.id % 2 ? 1 : -1),
    weights = limpWeights(age);
  layPose(rig, pose);
  poseHands(self, rig, pose);
  // What he still holds sinks to the ground in his open right hand.
  const right = pose.hands[1]!;
  rig.rifle.setLocalEulerAngles(-82, 0, -70);
  const grip = rig.rifle.getLocalRotation().transformVector(new pc.Vec3(...(rig.design?.trigger ?? [0, -0.03, 0.14])));
  rig.rifle.setLocalPosition(right.x - grip.x, right.y - grip.y, right.z - grip.z);
  easeFrom(rig, rig.deathFrom!, weights);
  freeLeftHand(rig);
  if (weights.breath) rig.upper.rotateLocal(5 * weights.breath, 0, 0);
  // A shell takes him as he is.
  if (weights.fallen || rig.deathStyle === "thrown") rig.fallReady = true;
  if (lieDown ? weights.lying : weights.fallen) rig.settled = true;
}

function layPose(rig: SoldierRig, pose: RigPose, legs = true) {
  rig.body.setLocalPosition(0, pose.bodyY, pose.bodyZ ?? 0);
  rig.body.setLocalEulerAngles(pose.bodyPitch, 0, pose.bodyRoll);
  rig.hips.setLocalEulerAngles(pose.hipsPitch, 0, 0);
  rig.upper.setLocalEulerAngles(pose.upperPitch, pose.upperTwist, 0);
  if (!legs) return;
  rig.legs.forEach((leg, i) => {
    const l = pose.legs[i];
    leg.hip.setLocalEulerAngles(l.hip, 0, 0);
    leg.knee.setLocalEulerAngles(l.knee, 0, 0);
    leg.ankle.setLocalEulerAngles(l.ankle, 0, 0);
  });
}

function poseHands(self: Renderer, rig: SoldierRig, pose: RigPose) {
  pose.hands.forEach((hand, i) => {
    if (hand)
      self.poseArm(
        rig,
        i,
        new pc.Vec3(hand.x, hand.y, hand.z),
        i ? armLengths.upper : supportUpperLength,
        i ? armLengths.forearm : supportForearmLength,
      );
  });
}

// Knees give and the body drops and twists away from the hit. The ragdoll
// starts from this pose once the fall has played (`fallReady`).
export function poseDeathFall(self: Renderer, p: Soldier, rig: SoldierRig, age: number, lieDown: boolean) {
  if (rig.settled) return;
  const from = (rig.deathFrom ??= jointPose(rig));
  if (rig.lowPose) return poseGoLimp(self, p, rig, age, lieDown);
  const local = fallWay(self, p, rig),
    style = rig.deathStyle ?? "fall";
  const at = (tick: number) => deathFall(lieDown ? tick : Math.min(tick, deathStyleTicks[style].fall), local, style),
    fall = at(age),
    weak = p.id % 2;
  rig.body.setLocalPosition(0, 0.94 - fall.drop, fall.back);
  rig.body.setLocalEulerAngles(fall.pitch, fall.yaw, fall.roll);
  rig.hips.setLocalEulerAngles(0, 0, 0);
  rig.upper.setLocalEulerAngles(fall.slump, fall.twist, 0);
  rig.legs.forEach((leg, i) => {
    const bend = at(age + (i === weak ? buckle.weak : buckle.strong));
    leg.hip.setLocalEulerAngles(bend.hip, 0, 0);
    leg.knee.setLocalEulerAngles(bend.knee, 0, 0);
    leg.ankle.setLocalEulerAngles(bend.ankle, 0, 0);
  });
  // The rifle sags out of the aim, still in the left hand.
  rig.rifle.setLocalEulerAngles(-35 * fall.arm, 0, 20 * fall.arm);
  rig.arms[1].shoulder.setLocalEulerAngles(65 - 45 * fall.arm, 0, -8);
  rig.arms[1].elbow.setLocalEulerAngles(25 - 15 * fall.arm, 0, 0);
  self.attachSupportArm(rig);
  // Out of the shape he was killed in, and never higher than he was: a man
  // hit crouching or on his way down doesn't straighten up first.
  const eased = Math.min(1, age / 5);
  easeFrom(rig, from, { body: eased, legs: eased, arms: eased });
  const hips = rig.body.getLocalPosition();
  if (style !== "thrown" && hips.y > from.at.y) rig.body.setLocalPosition(hips.x, from.at.y, hips.z);
  if (style === "pitched") carryOn(self, p, rig, age, local);
  if (fall.fallen) rig.fallReady = true;
  if (lieDown ? fall.lying : fall.fallen) rig.settled = true;
}

// How the body is moving, in the world, at the moment the ragdoll takes it
// over: without this it would stop dead in the air and start its fall again.
export function fallMotion(self: Renderer, p: Soldier, rig: SoldierRig) {
  const velocity = new pc.Vec3(p.vx, 0, p.vz),
    spin = new pc.Vec3();
  if (rig.lowPose) return { velocity, spin };
  const facing = self.people[p.id].getRotation(),
    local = fallWay(self, p, rig),
    style = rig.deathStyle ?? "fall",
    end = deathStyleTicks[style].fall,
    [a, b] = [end - 1, end].map((age) => deathFall(age, local, style)),
    turn = new pc.Quat().setFromEulerAngles(b.pitch, b.yaw, b.roll).mul(new pc.Quat().setFromEulerAngles(a.pitch, a.yaw, a.roll).invert());
  velocity.add(facing.transformVector(new pc.Vec3(0, a.drop - b.drop, b.back - a.back)).mulScalar(30));
  // A small turn: twice its vector part is the angle about each axis.
  spin.copy(facing.transformVector(new pc.Vec3(turn.x, turn.y, turn.z).mulScalar(turn.w < 0 ? -60 : 60)));
  return { velocity, spin };
}

// Hit on his belly, he rolls over his shoulder onto his back, staying low:
// by way of his side, since the short way round would sit him upright.
function rollOver(rig: SoldierRig, from: JointPose, t: number, side: number) {
  const w = t * t * (3 - 2 * t);
  const onSide = new pc.Quat().setFromEulerAngles(0, 0, -side * 80);
  const down = rig.body.getLocalRotation().clone();
  easeFrom(rig, from, { body: w, legs: w, arms: w });
  rig.body.setLocalRotation(w < 0.5 ? turned.slerp(from.turns[0], onSide, w * 2) : turned.slerp(onSide, down, w * 2 - 1));
}

// Down and bleeding, dragging a comrade, or kneeling to bandage one
// (src/downed-pose.ts): laid over the ordinary pose.
// Says whether the soldier's weapon lies on the ground.
export function poseCasualtyCare(self: Renderer, g: RenderScene, p: Soldier, rig: SoldierRig, tick: number, dt: number): boolean {
  const rescuer = p.downed?.rescuer !== undefined ? g.players[p.downed.rescuer] : undefined;
  const dragged = !!rescuer?.tending?.dragging && rescuer.tending.target === p.id;
  rig.crawl = ((rig.crawl ?? 0) + Math.hypot(p.vx, p.vz) * dt * 6) % (Math.PI * 2);
  const party = g.stretchers?.parties.length ? partyOf(g, p) : undefined;
  const lifted = party?.liftedAt !== undefined;
  const from = p.downed && rig.downedFrom?.since === p.downed.since ? rig.downedFrom : undefined,
    since = p.downed ? tick - p.downed.since : 0,
    turning = !!from?.prone;
  let back = 0;
  if (p.downed && since < downedFallRules.ticks) {
    const hit = self.deathHits.get(p.id);
    if (hit) back = (hit.z * Math.cos(p.yaw) - hit.x * Math.sin(p.yaw)) / (Math.hypot(hit.x, hit.z) || 1);
  }
  const pose = p.downed
    ? downedPose(p, tick, rig.crawl, dragged, lifted ? stretcherHeight : undefined, back, turning)
    : party && lifted
      ? bearerPose(party.front === p.id)
      : p.tending
        ? rescuerPose(p, tick)
        : (dashPose(p, tick) ?? pronePose(p, tick, rig.crawl));
  if (!pose) return false;
  rig.feetActive = false;
  rig.feet = undefined;
  // Backing away with a casualty or carrying a stretcher, the legs keep their walk.
  layPose(rig, pose, !p.tending?.dragging && !(party && lifted && !p.downed));
  const grounded = pose.weapon === "ground";
  if (pose.weapon === "aim") {
    if (pose.weaponAt) rig.rifle.setLocalPosition(pose.weaponAt.x, pose.weaponAt.y, pose.weaponAt.z);
    else rig.rifle.setLocalPosition(weaponMount.x - 0.02, weaponMount.y - 0.08, weaponMount.z + 0.06);
    rig.rifle.setLocalEulerAngles(pose.weaponPitch, 0, 0);
    const trigger = weaponDesign(p)?.trigger ?? [0, -0.03, 0.14];
    self.poseArm(
      rig,
      1,
      rig.rifle.getLocalTransform().transformPoint(new pc.Vec3(...(trigger as [number, number, number]))),
      armLengths.upper,
      armLengths.forearm,
    );
  } else if (pose.weapon === "slung") {
    rig.rifle.setLocalPosition(0.04, 0.3, 0.3);
    rig.rifle.setLocalEulerAngles(70, 0, 25);
  }
  poseHands(self, rig, pose);
  if (pose.support) self.attachSupportArm(rig);
  if (from && since < downedFallRules.ticks) {
    const t = Math.max(0, since / downedFallRules.ticks);
    if (turning) rollOver(rig, from, t, p.id % 2 ? 1 : -1);
    else {
      const eased = Math.min(1, t / 0.35);
      easeFrom(rig, from, { body: eased, legs: eased, arms: eased });
      const at = rig.body.getLocalPosition();
      if (at.y > from.at.y) rig.body.setLocalPosition(at.x, from.at.y, at.z);
    }
  }
  if (p.downed && pose.hands[0]) freeLeftHand(rig);
  return grounded;
}

export function drawStretchers(self: Renderer, g: RenderScene) {
  const live = new Set<number>();
  for (const party of g.stretchers?.parties ?? []) {
    const place = stretcherPlacement(g, party);
    if (!place) continue;
    live.add(party.id);
    let e = self.stretcherMeshes.get(party.id);
    if (!e) {
      e = new pc.Entity("stretcher");
      const L = stretcherRules.length + 0.3;
      for (const side of [-1, 1]) self.cube("stretcher pole", side * 0.27, 0, 0, 0.045, 0.045, L, "#6b5434", false, e);
      self.cube("stretcher canvas", 0, -0.01, 0, 0.5, 0.02, 1.85, "#8d8466", false, e);
      for (const end of [-1, 1]) self.cube("stretcher spreader", 0, -0.03, end * 0.95, 0.56, 0.03, 0.04, "#5a4a30", false, e);
      self.app.root.addChild(e);
      self.stretcherMeshes.set(party.id, e);
    }
    // Waiting, it lies on the ground beside the casualty.
    const side = place.lifted ? 0 : 0.75;
    e.setPosition(
      place.at.x + Math.cos(place.yaw) * side,
      place.at.y + (place.lifted ? stretcherHeight : 0.05),
      place.at.z + Math.sin(place.yaw) * side,
    );
    e.setEulerAngles(0, (-place.yaw * 180) / Math.PI, 0);
  }
  for (const [id, e] of self.stretcherMeshes)
    if (!live.has(id)) {
      e.destroy();
      self.stretcherMeshes.delete(id);
    }
}

export function queueCasualty(self: Renderer, p: Soldier) {
  self.visualWork ??= new VisualWorkQueue();
  self.pendingCasualties ??= new Map();
  const rig = self.soldiers[p.id],
    actor = self.people[p.id];
  if (rig.remnantCreated) return;
  rig.remnantCreated = true;
  rig.fallReady = false;
  rig.settled = false;
  if (Math.hypot(p.x - self.camera.getPosition().x, p.z - self.camera.getPosition().z) > casualtyRules.range) {
    // Too far for a ragdoll: the rig falls and stays down instead of vanishing.
    rig.downAtRange = true;
    return;
  }
  const pending = { rig, blasts: [] as { at: pc.Vec3; radius: number; power: number }[] };
  self.pendingCasualties.set(p.id, pending);
  const hit = self.deathHits.get(p.id);
  // A man already on the ground has nothing to be knocked off.
  const style = rig.lowPose && rig.deathStyle !== "thrown" ? "sag" : (rig.deathStyle ?? "fall");
  const shove = hit ? deathImpulse(style, hit, p.yaw) : undefined;
  const impulse = shove ? new pc.Vec3(shove.x, shove.y, shove.z) : undefined;
  const game = self.activeGame;
  self.visualWork.set(`casualty:${p.id}`, {
    kind: "casualty",
    ready: () => rig.fallReady !== false,
    run: () => {
      self.pendingCasualties.delete(p.id);
      // A respawn, kit replacement or map reset invalidates the old death.
      if (self.activeGame !== game || self.soldiers[p.id] !== rig || p.hp > 0) return;
      actor.setLocalScale(pc.Vec3.ONE);
      try {
        const corpse = self.retainCasualty(p, impulse);
        if (corpse) for (const blast of pending.blasts) corpse.ragdoll.blast(blast.at, blast.radius, blast.power);
      } finally {
        actor.setLocalScale(pc.Vec3.ZERO);
      }
    },
  });
}

export function retainCasualty(self: Renderer, p: Soldier, impulse = new pc.Vec3(0.5, 0, 1.5)) {
  const start = battlePerformance.begin();
  try {
    return self.buildCasualty(p, impulse);
  } finally {
    battlePerformance.end("ragdollCreate", start);
  }
}

/** Runs `take` on a man's model as he stands. A man who isn't drawn, or is drawn as a stand-in,
 * has his at no size (frame.ts), and a body made from that would be a single point. */
function atFullSize<T>(self: Renderer, p: Soldier, take: () => T): T {
  const root = self.people[p.id],
    away = self.soldiers[p.id]?.standIn;
  if (!root || (!away && root.getLocalScale().x !== 0)) return take();
  const at = root.getPosition().clone(),
    size = root.getLocalScale().x;
  root.setLocalScale(1, 1, 1);
  // A stand-in's is put away under the field too.
  if (away) root.setPosition(p.x, p.y, p.z);
  try {
    return take();
  } finally {
    root.setLocalScale(size, size, size);
    root.setPosition(at);
  }
}

export function buildCasualty(self: Renderer, p: Soldier, impulse: pc.Vec3) {
  if (Math.hypot(p.x - self.camera.getPosition().x, p.z - self.camera.getPosition().z) > casualtyRules.range) return;
  if (self.casualties.length >= casualtyRules.max) {
    const old = self.casualties.shift()!;
    self.settleCasualty(old);
    self.releaseCasualty(old);
    self.soldierStats.evicted++;
  }
  const { pose, mesh, held } = atFullSize(self, p, () => {
    const pose = self.ragdollPose(p);
    // A limb that is nowhere would break the physics, and the shape every later man in his kit falls with.
    if (!pose.parts.every(({ position: v, rotation: q }) => Number.isFinite(v.x + v.y + v.z + q.x + q.y + q.z + q.w))) return { pose };
    return { pose, mesh: self.casualtyMesh(p, pose), held: heldMesh(self, p, pose) };
  });
  if (!mesh) return;
  groundToFallOn(self, p);
  self.ragdollPhysics ??= new RagdollPhysics(self.terrainPhysics.world, self.map);
  const { velocity, spin } = fallMotion(self, p, self.soldiers[p.id]);
  const ragdoll = self.ragdollPhysics.create(pose.parts, velocity, spin);
  ragdoll.hit(impulse, pose.parts[1].position.clone().add(new pc.Vec3(0.08, 0.08, 0)));
  const entity = self.joint("fallen soldier", self.app.root);
  let material = self.materials.get("casualty");
  if (!material) {
    material = self.modelMaterial("#ffffff", true).clone();
    material.blendType = pc.BLEND_NORMAL;
    // One mesh is the whole man: without depth his pack showed through his chest.
    material.depthWrite = true;
    material.update();
    self.materials.set("casualty", material);
  }
  const bones = pose.parts.map((part) => {
    const bone = self.joint(part.name, entity);
    bone.setPosition(part.position);
    bone.setRotation(part.rotation);
    return bone;
  });
  const [instance, ...holding] = [mesh, held].flatMap((made) => {
    if (!made) return [];
    const drawn = new pc.MeshInstance(made, material, entity),
      skin = new pc.SkinInstance(made.skin!);
    // The weapon's bone is the last one, and a body is made without it.
    skin.bones = bones.slice(0, made.skin!.boneNames.length);
    skin.rootBone = entity;
    drawn.skinInstance = skin;
    return [drawn];
  });
  const skins = [instance, ...holding].map((drawn) => drawn.skinInstance!);
  // The render component's own castShadows (default on) decides, so the
  // instance's flag alone never kept the body out of the shadow passes. Like
  // the living rigs, a body casts into the near two cascades only
  // (src/detail-budget.ts): ~600 k shadow triangles a frame on Spring went
  // into the far cascade, whose texels are wider than a fallen arm.
  entity.addComponent("render", { meshInstances: [instance, ...holding], castShadows: true });
  for (const drawn of [instance, ...holding]) drawn.shadowCascadeMask = nearCascades;
  const part = (name: string) => pose.parts.findIndex((q) => q.name === name);
  const settle = {
    key: `${p.team}|${self.actorKits?.get(p.id) ?? ""}`,
    seed: p.id * 7919 + (self.activeGame?.tick ?? 0),
    helmet: factions[p.faction ?? (p.team === "blue" ? "trainingBlue" : "trainingRed")].helmet,
    pelvis: part("pelvis"),
    torso: part("torso"),
    // His cloak lies over them.
    legs: [part("left thigh"), part("left calf"), part("right thigh"), part("right calf")],
  };
  const corpse = { entity, mesh, skins, bones, ragdoll, x: p.x, z: p.z, age: 0, id: p.id, settle, cloak: self.cloaks?.take(p.id) };
  self.casualties.push(corpse);
  if (self.app.graphicsDevice) {
    const worn = bodyWorn(self, p),
      cast = () => castThrough(self.app, entity, instance, bodyShape(self, worn, mesh));
    if (self.droppedShapes.has(bodyShapeKey(worn))) cast();
    // A kit first worn in this battle: his shape is made in a later frame, and until then he casts whole.
    else
      self.visualWork.set(`body shape:${p.id}`, {
        kind: "shadow",
        run: () => {
          if (self.casualties.includes(corpse)) cast();
        },
      });
  }
  if (p.id === self.localPlayerId) self.localCorpse = corpse;
  self.soldierStats.remnants++;
  self.soldierStats.peakRemnants = Math.max(self.soldierStats.peakRemnants, self.casualties.length);
  return corpse;
}

// Bake a kit's stand-in from this soldier, standing: its far-detail
// parts split into the body above the hips and each leg.
export function bakeStandIn(self: Renderer, p: Soldier, key: string) {
  const from = standInFrom(self, p);
  if (from) self.distantSoldiers?.bake(key, ...from);
}
/** The same for a kit first seen from afar in a battle, a short step a frame: whole, it took 5 to 15 ms of
 * one. Until it is done he is drawn in full, so it never says that there is one. One kit at a time. */
export function bakeStandInSoon(self: Renderer, p: Soldier, key: string): false {
  const from = self.standInWork ? undefined : standInFrom(self, p);
  if (from) self.standInWork = self.distantSoldiers?.bakeSteps(key, ...from);
  return false;
}
export function stepStandIn(self: Renderer) {
  if (self.standInWork?.next().done) self.standInWork = undefined;
}
function standInFrom(self: Renderer, p: Soldier): [BakeJoints, BakePart[], number] | undefined {
  const rig = self.soldiers[p.id],
    root = self.people[p.id];
  if (!rig || !root || !self.distantSoldiers) return;
  // One not yet seen up close still stands as he was built, arms hanging beside
  // a weapon in the air; one on the run is mid-stride. A second of standing
  // still has him hold it, legs straight.
  for (let i = 0; i < 4; i++) self.animateSoldier(p, p.x, p.z, 0.25, self.activeGame?.tick ?? 0);
  const atlas = self.textures?.get("model-atlas-diffuse");
  const walnut = self.materials.get("rifle-material-walnut"),
    steel = self.materials.get("rifle-material-steel");
  const parts: BakePart[] = [];
  for (const component of root.findComponents("render") as pc.RenderComponent[]) {
    const entity = component.entity;
    if (!entity.enabled || !component.enabled || entity.tags.has("far-omit") || !standInKeeps(entity.name)) continue;
    let piece: BakePart["piece"] = "torso",
      skip = false;
    for (let node: pc.GraphNode | null = entity; node && node !== root; node = node.parent) {
      if (
        node === rig.reloadMagazine ||
        node === rig.gasMask ||
        node === rig.heldGrenade ||
        (node === rig.rifle && !rifleShown(rig)) ||
        isSpareWeapon(node)
      ) {
        skip = true;
        break;
      }
      if (node === rig.legs[0].hip) piece = "left";
      else if (node === rig.legs[1].hip) piece = "right";
    }
    if (skip) continue;
    const far = farModel(self, entity);
    for (const instance of component.meshInstances) {
      const material = instance.material as pc.StandardMaterial;
      const mesh = far ?? instance.mesh;
      if (!mesh || !material) continue;
      const tile = material === walnut ? "walnut" : material === steel ? "steel" : "solid";
      const tint = self.weaponTints.get(material) ?? material.diffuse ?? new pc.Color(0.4, 0.4, 0.35);
      parts.push({
        mesh,
        world: entity.getWorldTransform().clone(),
        tint,
        atlased: !!atlas && material.diffuseMap === atlas,
        tile: (u, v) => modelUV(u, v, tile),
        piece,
      });
    }
  }
  const inverseRoot = root.getWorldTransform().clone().invert();
  const hip = inverseRoot.transformPoint(rig.legs[0].hip.getPosition(), new pc.Vec3());
  const at = (node: pc.GraphNode) => node.getWorldTransform().clone();
  return [{ root: at(root), body: at(rig.body), left: at(rig.legs[0].hip), right: at(rig.legs[1].hip) }, parts, hip.y];
}

/** Every kit's stand-in, a kit a step. Left to the battle, its first half
 * second baked one a frame, each some 15 ms. */
export function* prepareStandIns(self: Renderer, g: RenderScene): Work {
  for (const p of g.players) {
    const key = `${p.team}|${self.actorKits.get(p.id)}`;
    if (p.id === self.localPlayerId || p.hp <= 0 || p.unarmed || !self.distantSoldiers || self.distantSoldiers.has(key)) continue;
    self.bakeStandIn(p, key);
    yield "distant soldiers";
  }
}

/** Whether his weapon will fall from his hands. The battle's worker, like an online room, tells
 * the page what others hold but not what they carry, so of them it goes by what is in their hands. */
const willDrop = (p: Soldier) =>
  p.inventory
    ? dropsHeldWeapon(p)
    : !p.unarmed &&
      p.tank === undefined &&
      p.equippedSlot !== "sidearm" &&
      !pistolOnly(p) &&
      p.weapon !== "pistol" &&
      p.weapon !== "flamethrower";

/** Build what this soldier's death will draw, as it will look then: his body,
 * and the weapon that falls from his hands. Left to the battle, the first man
 * of each kit to die held a frame up for 9 to 19 ms on a laptop. */
export function* prepareFall(self: Renderer, p: Soldier): Work {
  const rig = self.soldiers[p.id];
  if (!rig) return;
  const drops = !!p.weaponId && willDrop(p);
  if (drops && self.app.graphicsDevice) droppedShape(self, { owner: p.id, weapon: { kind: p.weapon, id: p.weaponId! } });
  const plain = !!rig.farDetail,
    worn = bodyWorn(self, p);
  // Fine and plain, as for the living: from one stance, so that a body can
  // change from one to the other as the player comes near.
  const { fine, coarse } = atFullSize(self, p, () => {
    const pose = self.ragdollPose(p);
    if (!drops) heldMesh(self, p, pose);
    setModelDetail(self, rig, false);
    const fine = bodyParts(self, p, pose),
      trunk = rig.upper.render?.meshInstances[0].mesh;
    setModelDetail(self, rig, true);
    return { fine, coarse: rig.upper.render?.meshInstances[0].mesh !== trunk ? bodyParts(self, p, pose) : undefined };
  });
  setModelDetail(self, rig, plain);
  // The stance is taken: the rest can wait, each a step of 10 to 25 ms on a slow machine.
  yield;
  // He was made anew in the meantime, and will be prepared with the rest.
  const gone = (body?: BodyParts) => !!body?.parts.some(({ mesh }) => !mesh.vertexBuffer);
  if (gone(fine)) return;
  const near = bodyMesh(self, fine);
  yield;
  if (near && coarse && !gone(coarse)) {
    const far = bodyMesh(self, coarse);
    if (far) for (const mesh of [near, far]) bodyDetail.set(mesh, { near, far });
    yield;
  }
  if (near && self.app.graphicsDevice) bodyShape(self, worn, near);
}
const bodyDetail = new WeakMap<pc.Mesh, { near: pc.Mesh; far: pc.Mesh }>();

// What a body casts: alike for every face of a kit.
const bodyShapeKey = (worn: string) => `body|${worn}`;
function bodyShape(self: Renderer, worn: string, mesh: pc.Mesh) {
  const key = bodyShapeKey(worn);
  let shape = self.droppedShapes.get(key);
  if (!shape) {
    shape = castingSkin(self.app.graphicsDevice, bodyDetail.get(mesh)?.far ?? mesh, 0.025);
    self.droppedShapes.set(key, shape);
  }
  return shape;
}

/** What he has on, whatever he holds: a man who has drawn his pistol leaves the same body as before. */
function bodyWorn(self: Renderer, p: Soldier) {
  const kit = self.actorKits?.get(p.id);
  return `${p.team}-${kit ? `${actorBody(kit)}${p.unarmed ? "-unarmed" : ""}` : p.faction}`;
}
export function casualtyMesh(self: Renderer, p: Soldier, pose = self.ragdollPose(p)) {
  return bodyMesh(self, bodyParts(self, p, pose));
}
/** What stays in his hands as he falls, on the same bones as his body. Apart from it, because making a
 * whole body again for every weapon a man may hold took 8 to 24 ms of one frame (2026-12-28). */
function heldMesh(self: Renderer, p: Soldier, pose: ReturnType<Renderer["ragdollPose"]>) {
  return rifleShown(self.soldiers[p.id]) ? bodyMesh(self, bodyParts(self, p, pose, true)) : undefined;
}
type BodyParts = {
  key: string;
  pose: ReturnType<Renderer["ragdollPose"]>;
  held: boolean;
  parts: {
    mesh: pc.Mesh;
    world: pc.Mat4;
    tint: pc.Color;
    tile: "walnut" | "steel" | "solid";
    atlased: boolean;
    torso: boolean;
    bone: number;
  }[];
};
/** What a soldier's body is put together from, or what he holds, where each piece is now. No pieces for one made before. */
function bodyParts(self: Renderer, p: Soldier, pose: ReturnType<Renderer["ragdollPose"]>, held = false): BodyParts {
  self.casualtyTemplates ??= new Map();
  const rig = self.soldiers[p.id],
    look = rig.look,
    // The weapon he is drawn with, which the kit names after his class.
    weapon = self.actorKits?.get(p.id)?.split("-").slice(2).join("-") ?? `${p.weapon}-${p.weaponId}`,
    of = held ? `${p.team}-${p.faction}-held-${weapon}` : bodyWorn(self, p);
  const key = `${of}${!held && rig.farDetail ? "-far" : ""}${look === undefined ? "" : `-look${look}`}`;
  const parts: BodyParts["parts"] = [];
  if (self.casualtyTemplates.has(key)) return { key, pose, held, parts };
  for (const component of self.people[p.id].findComponents("render") as pc.RenderComponent[]) {
    if (!component.entity.enabled || component.entity.tags.has("wound-patch")) continue;
    let carried: pc.GraphNode | null = component.entity;
    while (carried && carried !== rig.reloadMagazine && carried !== rig.rifle && !isSpareWeapon(carried)) carried = carried.parent;
    if (held ? carried !== rig.rifle : carried) continue;
    const world = component.entity.getWorldTransform().clone();
    let ancestor: pc.GraphNode | null = component.entity,
      bone = "torso";
    while (ancestor) {
      const mapped = pose.bindings.get(ancestor as pc.Entity);
      if (mapped) {
        bone = mapped;
        break;
      }
      ancestor = ancestor.parent;
    }
    for (const instance of component.meshInstances) {
      if (!instance.mesh) continue;
      const material = instance.material as pc.StandardMaterial,
        atlas = self.textures?.get("model-atlas-diffuse");
      parts.push({
        mesh: instance.mesh,
        world,
        tint: self.weaponTints.get(material) ?? material.diffuse ?? new pc.Color(0.4, 0.4, 0.35),
        tile:
          material === self.materials.get("rifle-material-walnut")
            ? "walnut"
            : material === self.materials.get("rifle-material-steel")
              ? "steel"
              : "solid",
        atlased: !!atlas && material.diffuseMap === atlas,
        torso: component.entity === rig.upper,
        bone: pose.parts.findIndex((part) => part.name === bone),
      });
    }
  }
  return { key, pose, held, parts };
}
function bodyMesh(self: Renderer, { key, pose, held, parts }: BodyParts) {
  const existing = self.casualtyTemplates.get(key);
  if (existing) return existing;
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    uvs: number[] = [],
    weights: number[] = [],
    blendIndices: number[] = [];
  const scratch = new pc.Vec3(),
    headIndex = pose.parts.findIndex((part) => part.name === "head");
  for (const { mesh, world, tint, tile, atlased, torso, bone } of parts) {
    const points: number[] = [],
      ns: number[] = [],
      is: number[] = [],
      sourceColors: number[] = [],
      sourceUV: number[] = [];
    mesh.getColors(sourceColors);
    mesh.getUvs(0, sourceUV);
    mesh.getPositions(points);
    mesh.getNormals(ns);
    mesh.getIndices(is);
    const base = positions.length / 3,
      normalMatrix = world.clone().invert().transpose();
    // Per-vertex work only: one army's kit is merged several times at
    // deployment (once per face), so nothing here allocates or searches.
    const r = tint.r ** 2.2,
      g = tint.g ** 2.2,
      b = tint.b ** 2.2;
    for (let i = 0; i < points.length; i += 3) {
      const v = world.transformPoint(scratch.set(points[i], points[i + 1], points[i + 2]), scratch);
      positions.push(v.x, v.y, v.z);
      const head = torso && (v.x - pose.head.x) * pose.up.x + (v.y - pose.head.y) * pose.up.y + (v.z - pose.head.z) * pose.up.z > -0.17;
      blendIndices.push(head ? headIndex : bone, 0, 0, 0);
      weights.push(1, 0, 0, 0);
      const n = normalMatrix.transformVector(scratch.set(ns[i], ns[i + 1], ns[i + 2]), scratch).normalize();
      normals.push(n.x, n.y, n.z);
      const sourceU = sourceUV[(i / 3) * 2] ?? 0.5,
        sourceV = sourceUV[(i / 3) * 2 + 1] ?? 0.5;
      if (atlased) uvs.push(sourceU, sourceV);
      else {
        const [u, w] = modelUV(sourceU, sourceV, tile);
        uvs.push(u, w);
      }
      const ci = (i / 3) * 4;
      colors.push(r * (sourceColors[ci] ?? 1), g * (sourceColors[ci + 1] ?? 1), b * (sourceColors[ci + 2] ?? 1), 1);
    }
    for (const index of is) indices.push(index + base);
  }
  if (!indices.length) return;
  const mesh = new pc.Mesh(self.app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setNormals(normals);
  mesh.setColors(colors);
  mesh.setUvs(0, uvs);
  mesh.setVertexStream(pc.SEMANTIC_TANGENT, finiteTangents(positions, normals, uvs, indices), 4);
  mesh.setIndices(indices);
  mesh.setVertexStream(pc.SEMANTIC_BLENDINDICES, blendIndices, 4, undefined, pc.TYPE_UINT8);
  mesh.setVertexStream(pc.SEMANTIC_BLENDWEIGHT, weights, 4);
  const bones = held ? pose.parts : pose.parts.filter((part) => part.name !== "weapon");
  mesh.skin = new pc.Skin(
    self.app.graphicsDevice,
    bones.map((part) => new pc.Mat4().setTRS(part.position, part.rotation, pc.Vec3.ONE).invert()),
    bones.map((part) => part.name),
  );
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  // Ypres keeps 60 of these after a few minutes, on the page and on the card.
  packMesh(mesh);
  // Retain a template reference so evicting its last corpse keeps buffers warm.
  mesh.incRefCount();
  self.casualtyTemplates.set(key, mesh);
  return mesh;
}

export function blastCasualties(self: Renderer, e: Extract<Event, { type: "grenadeExplosion" | "artilleryImpact" }>) {
  const at = new pc.Vec3(e.at.x, e.at.y, e.at.z);
  // Death events precede the impact effect. Preserve that killing impulse
  // for bodies whose physical setup is deferred to a later frame.
  for (const [id, pending] of self.pendingCasualties ?? []) {
    const p = self.activeGame!.players[id];
    if (Math.hypot(p.x - e.at.x, p.y + 1 - e.at.y, p.z - e.at.z) > e.radius * 1.25) continue;
    const cover = self.ray(e.at, { x: p.x, y: p.y + 1, z: p.z }) < 0.98 ? 0.25 : 1;
    if (pending.blasts.length < 4)
      pending.blasts.push({ at, radius: e.radius * 1.25, power: (e.type === "artilleryImpact" ? 140 : 90) * cover });
  }
  for (const c of self.casualties) {
    c.ragdoll.read();
    const p = c.ragdoll.positions[0];
    const cover = self.ray(e.at, p) < 0.98 ? 0.25 : 1;
    c.ragdoll.blast(at, e.radius * 1.25, (e.type === "artilleryImpact" ? 140 : 90) * cover);
  }
}

// On a raid a body can be taken hold of at any time and dragged off (src/missions/raider.ts): it never
// hardens into a stand-in, and while someone has it the chest is drawn along to where it is.
const hold = new pc.Vec3();
function haulBodies(self: Renderer) {
  if (!self.map.mission?.raid || !self.activeGame) return;
  for (const c of self.casualties) c.age = Math.min(c.age, casualtyRules.lifetime - 3);
  for (const p of self.activeGame.players) {
    if (!p.tending?.body) continue;
    const body = self.activeGame.players[p.tending.target],
      c = self.casualties.find((o) => o.id === body?.id);
    if (c) c.ragdoll.haul(hold.set(body.x, body.y + 0.32, body.z));
  }
}

export function drawCasualties(self: Renderer, dt: number) {
  haulBodies(self);
  self.ragdollPhysics?.step(dt, self.spare?.busy);
  const eye = self.camera.getPosition(),
    zoom = viewDistanceScale(self.camera.camera?.fov ?? 70);
  self.casualties = self.casualties.filter((c) => {
    c.age += dt;
    if (c.age >= casualtyRules.lifetime) {
      self.settleCasualty(c);
      self.releaseCasualty(c);
      self.soldierStats.expired++;
      return false;
    }
    c.ragdoll.read();
    if (c.poseVersion !== c.ragdoll.poseVersion) {
      for (let i = 0; i < c.bones.length; i++) {
        c.bones[i].setPosition(c.ragdoll.positions[i]);
        c.bones[i].setRotation(c.ragdoll.rotations[i]);
      }
      c.poseVersion = c.ragdoll.poseVersion;
    }
    const drawn = c.entity.render!.meshInstances,
      body = drawn[0],
      detail = bodyDetail.get(body.mesh!);
    if (detail) {
      const distance = c.ragdoll.positions[0].distance(eye) * zoom;
      if (body.mesh === detail.near && distance > modelDetailRules.enter) body.mesh = detail.far;
      else if (body.mesh === detail.far && distance < modelDetailRules.leave) body.mesh = detail.near;
    }
    for (const instance of drawn) instance.setParameter("material_opacity", Math.min(1, (casualtyRules.lifetime - c.age) / 2));
    return true;
  });
}
