// The first-person view: the arms and weapon rig, flag and car hands, mantle
// hands, view clips, wounds, mud on the view, and the death camera.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { clubCarried, clubSwing } from "../club-swing";
import { poseViewBoot } from "./boot";
import { clubTurn, poseViewClub, workPump } from "./club";
import { drawReload, reloadFrame, reloadLoader, reloadView } from "./view-reload";
import type { RenderScene } from "./scene";
import { cuffRankParts, insigniaParts, viewInsignia } from "../career-insignia";
import { personalKit } from "../personal-kit";
import { carStepFrame, startCarStep, type CarStepFrame } from "../car-boarding";
import { stepViewWeight, viewWeight } from "../view-weight";
import type { CoopGesture } from "../coop/salute";
import { viewReloadPlan } from "../view-reload";
import { gatherMud, mudCover } from "../uniform-mud";
import type { ViewHandPose } from "../view-hand";
import { viewCopy } from "./view-copy";
import { fitViewArms, leanToReach, reachViewArm, setViewHand } from "./view-arms";
import { isKitFaction, looksFor } from "../soldier-kit";
import { modelUV, modelSurfaceFor, type ModelSurface } from "../model-surfaces";
import { angleDelta } from "../awareness";
import { deathFrame, deathLandings, deathSide, type EyeStyle } from "../death-sequence";
import { gripShift } from "../grip-shift";
import { markPlacement, woundedPosture, type WoundMark } from "../hit-reaction";
import { switchPose, aimBlend } from "../weapon-handling";
import { bayonetMount, weaponDesign } from "../weapon-design";
import { holdsLoad, loadGrip } from "../flag-load-view";
import { bodyGrip, gripPoint, staffRotation, viewGrip } from "../flag-carry";
import { factions, type FactionId } from "../loadouts";
import { factionGrenade } from "../grenade-look";
import { bombModel } from "../bomb-geometry";
import { addBomb } from "./thrown-bombs";
import { meleePose } from "../melee";
import { bladeView, heldTick, presentToward } from "../blade-view";
import { characterGeometry, type CharacterShape } from "../character-geometry";
import { rifleGeometry, type RifleShape } from "../rifle-geometry";
import { armLengths, boltMotion } from "../weapons";
import { reloadMotion, chargePresentation, throwPresentation } from "../soldier-presentation";
import { handlingWrist } from "../handling-pose";
import { recoilFeel, feelFor, recoilBuzz } from "../recoil";
import { actionRock, viewKick } from "../view-kick";
import { firstPersonView, sighted, viewWeaponPosition, weaponPullback, barrelEnd } from "../player-view";
import * as pc from "playcanvas";
import { rehang } from "../engine/render/batched-part";
import { supportHeight } from "../map";
import { mantleProgress } from "../movement";
import type { Soldier } from "../sim-types";
import { smooth } from "../engine/vec";
import type { Renderer } from "../rendering";
import {
  carHandFrame,
  carHandLeft,
  carHandRight,
  carHandAcross,
  carHandGrip,
  supportUpperLength,
  supportForearmLength,
  type SoldierRig,
  type FirstPersonRig,
  mantleHandTilt,
  viewClipPose,
  clipParts,
  seatedClipRotation,
} from "./shared";

// The player's own death seen from the eye: down with the body, on the
// ground looking towards the killer, then up out of it to look down on
// where he lies. Returns false when the old over-the-shoulder view applies
// (a voluntary redeploy, `?deathcam=0`, or no record of the fall).
export function deathCamera(self: Renderer, g: RenderScene, p: Soldier, visual: pc.Vec3, alpha: number) {
  const rig = self.soldiers[g.localPlayerId],
    living = self.livingEye,
    report = p.lastDeath;
  const hideOwn = (hide: boolean) => {
    const corpse = self.localCorpse;
    if (corpse && self.casualties.includes(corpse)) corpse.entity.enabled = !hide;
    else self.localCorpse = undefined;
    if (hide) self.people[g.localPlayerId].setLocalScale(pc.Vec3.ZERO);
  };
  if (
    p.hp > 0 ||
    !self.deathSequenceOn ||
    !rig ||
    rig.deathAt === null ||
    rig.deathAt === undefined ||
    !living ||
    (report && report.life === p.deaths && report.kind === "redeploy")
  ) {
    hideOwn(false);
    return false;
  }
  // Killed lying wounded, he goes limp where he is.
  const style: EyeStyle = rig.lowPose === "back" ? "limp" : (rig.deathStyle ?? "fall"),
    land = deathLandings[style];
  const age = self.drawTick(g, alpha) - rig.deathAt,
    low = !!rig.lowPose || living.y - living.ground < 0.8;
  const frame = deathFrame(style, age, deathSide(p.id, p.deaths), low, self.deathAgeSeen <= age ? self.deathAgeSeen : age);
  self.deathAgeSeen = age;
  self.deathFrame = frame;
  // The body goes away from the killing fire, or forward with no record of it.
  const from = report && report.life === p.deaths ? report.from : undefined;
  const away =
    from && Math.hypot(visual.x - from.x, visual.z - from.z) > 0.6 ? Math.atan2(visual.x - from.x, -(visual.z - from.z)) : living.yaw;
  const reach = low ? 0.3 : land.reach;
  const out = { x: Math.sin(away), z: -Math.cos(away) };
  const body = { x: visual.x, y: visual.y + 0.55, z: visual.z };
  let rest = { x: visual.x + out.x * reach, z: visual.z + out.z * reach, y: 0 };
  rest.y = supportHeight(rest.x, rest.z, self.map, visual.y + 0.6, 0.1) + 0.2;
  // Not through a wall or a parapet: the head stops short of it.
  const block = self.ray(body, rest) * 0.9;
  rest = {
    x: body.x + (rest.x - body.x) * block,
    y: Math.max(rest.y, body.y + (rest.y - body.y) * block),
    z: body.z + (rest.z - body.z) * block,
  };
  const f = Math.max(-0.2, frame.fall);
  const eye = {
    x: living.x + (rest.x - living.x) * Math.max(0, f),
    y: living.y + (rest.y - living.y) * f + frame.knock,
    z: living.z + (rest.z - living.z) * Math.max(0, f),
  };
  // Looking: the fall's turn and pitch, then round towards the killer.
  let yaw = living.yaw + frame.turn,
    pitch = frame.pitch + living.pitch * (1 - Math.min(1, Math.max(0, f)));
  if (from) {
    const dx = from.x - rest.x,
      dz = from.z - rest.z;
    const bearing = Math.atan2(dx, -dz),
      up = Math.max(-0.4, Math.min(0.4, Math.atan2((from.y ?? 0) + 1.2 - rest.y, Math.hypot(dx, dz))));
    yaw += angleDelta(yaw, bearing) * frame.towardKiller;
    if (!land.back) pitch += (up - pitch) * frame.towardKiller;
  }
  let roll = frame.roll + (living.roll ?? 0) * (1 - Math.min(1, Math.max(0, f))),
    pos = eye;
  if (frame.lift > 0) {
    // Up out of the body: over and a little behind where it lies.
    const target = { x: (visual.x + rest.x) / 2, y: visual.y + 0.25, z: (visual.z + rest.z) / 2 };
    const orbit = living.yaw + Math.PI + 0.5 + Math.max(0, age - 120) * 0.004;
    const high = { x: target.x - Math.sin(orbit) * 2.1, y: target.y + 3.2, z: target.z + Math.cos(orbit) * 2.1 };
    const clear = self.ray(target, high) * 0.92;
    const over = {
      x: target.x + (high.x - target.x) * clear,
      y: target.y + (high.y - target.y) * clear,
      z: target.z + (high.z - target.z) * clear,
    };
    const l = frame.lift;
    pos = { x: eye.x + (over.x - eye.x) * l, y: eye.y + (over.y - eye.y) * l, z: eye.z + (over.z - eye.z) * l };
    const dx = target.x - pos.x,
      dy = target.y - pos.y,
      dz = target.z - pos.z;
    // Tipped a little past the body, so it shows above the death card.
    const lookYaw = Math.atan2(dx, -dz),
      lookPitch = Math.max(-1.45, Math.atan2(dy, Math.hypot(dx, dz) || 1e-3) - 0.24);
    yaw += angleDelta(yaw, lookYaw) * l;
    pitch += (lookPitch - pitch) * l;
    roll *= 1 - l;
  }
  self.camera.setPosition(pos.x, pos.y, pos.z);
  self.camera.lookAt(
    pos.x + Math.sin(yaw) * Math.cos(pitch) * 20,
    pos.y + Math.sin(pitch) * 20,
    pos.z - Math.cos(yaw) * Math.cos(pitch) * 20,
  );
  if (Math.abs(roll) > 0.01) self.camera.rotateLocal(0, 0, roll);
  // The body shows again once the eye has left it.
  hideOwn(frame.lift < 0.35);
  return true;
}

export function createFirstPersonRig(self: Renderer, faction?: FactionId) {
  self.firstPersonRig?.root.destroy();
  const source = self.soldiers[self.localPlayerId];
  const root = self.joint("first-person weapon and arms", self.camera);
  const rifle = viewCopy(source.rifle);
  rifle.setLocalScale(pc.Vec3.ONE); // The body's own may be hidden.
  root.addChild(rifle);
  // Charger and stripper clips stand in the guides while the thumb strips
  // them, then the bolt flicks them out: a copy of the carried clip.
  const clipStyle = source.design?.clip;
  let seated: pc.Entity | undefined;
  if (clipStyle === "charger" || clipStyle === "stripper") {
    seated = viewCopy(source.reloadMagazine);
    seated.name = "seated clip";
    rifle.addChild(seated);
    seated.setLocalRotation(seatedClipRotation);
    seated.setLocalScale(0, 0, 0);
  }
  const reloading = viewReloadPlan(source.design, self.activeGame?.localPlayer?.weapon),
    loader = reloadLoader(source, rifle, reloading);
  const arms = source.arms.map((arm) => {
    const shoulder = viewCopy(arm.shoulder);
    root.addChild(shoulder);
    return { shoulder, elbow: shoulder.findByName("elbow") as pc.Entity };
  });
  const grenade = self.joint("held throwable", root);
  const explosive = self.joint("held explosive", grenade),
    smoke = self.joint("held smoke", grenade);
  const bomb = factionGrenade(faction);
  if (bomb.shape === "tin") {
    // A jam tin bound with wire, its fuse standing out of the lid.
    self.cube("held jam tin", 0, 0.015, 0, 0.09, 0.12, 0.09, bomb.body, false, explosive);
    for (const y of [-0.02, 0.05]) self.cube("held jam tin wire", 0, y, 0, 0.096, 0.012, 0.096, "#6d5f47", false, explosive);
    self.cube("held jam tin fuse", 0.015, 0.11, 0, 0.012, 0.07, 0.012, bomb.fuse, false, explosive, 12);
  } else if (bomb.shape === "ball") {
    const ball = new pc.Entity("held cricket-ball bomb");
    ball.addComponent("render", { type: "sphere", material: self.material(bomb.body) });
    ball.setLocalPosition(0, 0.015, 0);
    ball.setLocalScale(0.11, 0.11, 0.11);
    explosive.addChild(ball);
    self.cube("held bomb fuse", 0, 0.075, 0, 0.025, 0.03, 0.025, bomb.fuse, false, explosive);
  } else if (bomb.shape === "stick") {
    // Held by the handle, the can over the fist and leaning away.
    const stick = self.joint("held stick grenade", explosive, 0, 0.055, -0.01);
    addBomb(self, stick, "stick", bombModel("stick", bomb.body, bomb.fuse), 1, true);
    stick.setLocalEulerAngles(-18, 0, -14);
  } else {
    // A cast-iron segmented bomb: the body cut into a grid of squares, a
    // base plug, the striker lever down its side and the ring of the pin.
    self.riflePart("held grenade shell", 0, 0.015, 0, 0.1, 0.13, 0.1, "dark", explosive, "knob");
    for (const y of [-0.025, 0.015, 0.055])
      self.riflePart(
        "held grenade groove",
        0,
        y,
        0,
        0.1 * Math.sqrt(1 - (y - 0.015) ** 2 / 0.0042),
        0.006,
        0.1 * Math.sqrt(1 - (y - 0.015) ** 2 / 0.0042),
        "steel",
        explosive,
        "shroud",
      );
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      self
        .riflePart("held grenade rib", 0, 0.015, 0, 0.103, 0.125, 0.006, "steel", explosive, "knob")
        .setLocalEulerAngles(0, (a * 180) / Math.PI, 0);
    }
    self.riflePart("held grenade base plug", 0, -0.052, 0, 0.04, 0.014, 0.04, "edge", explosive, "shroud");
    self.riflePart("held grenade striker top", 0, 0.08, 0, 0.032, 0.02, 0.032, "steel", explosive, "shroud");
    self.riflePart("held grenade lever", 0.042, 0.04, 0, 0.012, 0.09, 0.022, "steel", explosive, "slot").setLocalEulerAngles(0, 0, 12);
    self.riflePart("held grenade pin", -0.012, 0.085, 0, 0.032, 0.032, 0.008, "edge", explosive, "hood");
  }
  self.riflePart("held smoke canister", 0, 0.025, 0, 0.085, 0.16, 0.085, "edge", smoke, "shroud");
  self.cube("held smoke cap", 0, 0.115, 0, 0.05, 0.025, 0.05, "#414d29", false, smoke);
  grenade.enabled = false;
  // Your own hands and sleeves fill the bottom of the screen, so they are
  // models of their own (src/render/view-arms.ts).
  const player = self.activeGame?.localPlayer,
    supportHand = rifle.findByName("left hand grip") as pc.Entity;
  const cut = isKitFaction(player?.faction) ? player.faction : "british",
    skin = looksFor(cut)[source.look ?? 0].skin;
  const hands = fitViewArms(self, arms, supportHand, cut, player?.faction ? factions[player.faction].shirt : factions.british.shirt, skin);
  // Service insignia the career has earned (src/career-insignia.ts).
  // Only the left (support) forearm is in view. On the Training Grounds
  // main sets only the crossed rifles, the course's own gold award.
  // Rank worn on the cuff (French galons, British officers' cuff rank).
  if (player)
    for (const mark of [...insigniaParts(viewInsignia, cut), ...cuffRankParts(player.faction ?? "", personalKit(player)?.rank ?? 0)]) {
      const e = self.organic(
        mark.name,
        mark.at[0],
        -armLengths.forearm + mark.at[1],
        mark.at[2],
        ...mark.size,
        mark.tint,
        arms[0].elbow,
        mark.shape,
        modelSurfaceFor(mark.name),
      );
      if (mark.rotation) e.setLocalEulerAngles(...mark.rotation);
    }
  // These moving meshes are independent of the world actor batches.
  for (const component of root.findComponents("render") as pc.RenderComponent[]) {
    component.batchGroupId = -1;
    component.enabled = true;
    component.castShadows = false;
    for (const mesh of component.meshInstances) mesh.visible = true;
  }
  for (const component of root.findComponents("render") as pc.RenderComponent[]) {
    const tags = component.entity.tags.list(),
      shape = tags.find((t) => t.startsWith("rifle-shape:"))?.slice(12) as RifleShape | undefined;
    if (shape) component.meshInstances[0].mesh = self.modelMesh(`rifle-${shape}-view`, () => rifleGeometry(shape, "view"));
    // Sleeves and cloth at close range: the same profiles with many more sides.
    const organic = tags.find((t) => t.startsWith("model-near:organic-"))?.slice(11, -5);
    if (organic) {
      const [, shape, surface] = organic.split("-") as [string, CharacterShape, ModelSurface | "coarse" | undefined];
      component.meshInstances[0].mesh = self.modelMesh(`${organic}-view`, () => {
        const data = characterGeometry(shape, 28);
        if (surface && surface !== "coarse") data.uvs = data.uvs.flatMap((_, i, a) => (i % 2 ? [] : modelUV(a[i], a[i + 1], surface)));
        return data;
      });
    }
  }
  for (const spec of source.design?.viewParts ?? []) {
    const e = self.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, rifle, spec.shape);
    if (spec.rotation) e.setLocalEulerAngles(...spec.rotation);
    if (e.render) {
      e.render.meshInstances[0].mesh = self.modelMesh(`rifle-${spec.shape}-view`, () => rifleGeometry(spec.shape, "view"));
      e.render.batchGroupId = -1;
      e.render.castShadows = false;
    }
  }
  // One mesh per material for everything that never moves on the weapon.
  const keepView = new Set<pc.GraphNode>(
    [rifle.findByName("left hand grip"), rifle.findByName("bolt"), rifle.findByName("weapon magazine"), seated, loader].filter(
      (n): n is pc.GraphNode => !!n,
    ),
  );
  self.mergeRigidParts(rifle, keepView, true);
  // The last hand's breadth of barrel, which glows when it gets hot.
  const heatGlow = self.heatGlow(rifle, (source.design?.muzzle ?? -0.7) + 0.07, 0.042, 0.14);
  self.firstPersonRig = {
    root,
    rifle,
    arms,
    grenade,
    explosive,
    smoke,
    pullback: 0,
    heatGlow,
    supportHand,
    bolt: rifle.findByName("bolt") as pc.Entity,
    magazine: rifle.findByName("weapon magazine") as pc.Entity,
    reloadMagazine: arms[1].shoulder.findByName(source.reloadMagazine.name) as pc.Entity,
    ...(hands && { hands }),
  };
  self.firstPersonRig.reload = reloadView(self.firstPersonRig, source, loader, reloading);
  const carriedClip = clipParts(self.firstPersonRig.reloadMagazine),
    seatedParts = seated && clipParts(seated);
  if (carriedClip) self.firstPersonRig.carriedClip = carriedClip;
  if (seated && seatedParts) {
    const feed = source.design!.feed;
    self.firstPersonRig.seatedClip = { ...seatedParts, root: seated, at: new pc.Vec3(0, 0.1, feed[2] + 0.04) };
  }
  root.enabled = false;
}

export function handsOnMachine(self: Renderer, p: Soldier) {
  if (p.sidecar === undefined || !self.activeGame) return false;
  const seat = self.activeGame?.drawRules.rideOf(p)?.seat;
  return seat === "driver" || seat === "gunner";
}

export function drawFirstPerson(self: Renderer, p: Soldier, tick: number, dt = 1 / 60, gesture?: CoopGesture) {
  const rig = self.firstPersonRig;
  if (!rig) return;
  // On a motorcycle's handlebars or its sidecar gun the hands are on the machine.
  rig.root.enabled = firstPersonView(p, true) && !self.handsOnMachine(p);
  if (!rig.root.enabled) {
    rig.pullback = 0;
    rig.grenade.enabled = false;
    return;
  }
  rig.flagStaff = false;
  if (self.flagCarriers.has(p.id) && p.hp > 0 && !p.downed) {
    if (rig.supportRest) {
      rig.supportHand.setLocalPosition(rig.supportRest.at);
      rig.supportHand.setLocalRotation(rig.supportRest.rotation);
      rig.supportRest = undefined;
    }
    self.drawFlagHands(rig, p, tick);
    return;
  }
  if (p.mantle) {
    self.drawMantleHands(rig, p, tick);
    return;
  }
  // On an aeroplane's wing he holds on, his gun away until he wants it (src/render/wing-hands.ts).
  const wing = self.wingHands?.(rig, p, tick, holdFree);
  if (wing?.on) return;
  if (rig.supportRest) {
    rig.supportHand.setLocalPosition(rig.supportRest.at);
    rig.supportHand.setLocalRotation(rig.supportRest.rotation);
    rig.supportRest = undefined;
  }
  const source = self.soldiers[self.localPlayerId];
  const ads = sighted(p, tick, true);
  const lift = gesture?.lift ?? 0;
  rig.ads = aimBlend(p, tick) * (1 - lift);
  const change = switchPose(p, tick);
  if (wing) change.lower = Math.max(change.lower, wing.lower);
  const charge = chargePresentation(p, tick, source.phase, source.motion);
  const throwing = throwPresentation(p, tick);
  const loading = reloadMotion(p, tick);
  const sprint = source.sprint * (1 - charge.ready) * (throwing || loading ? 0 : 1);
  const hip = viewWeaponPosition(false, p.weapon),
    aimed = viewWeaponPosition(true, p.weapon, p.weaponId);
  const target = {
    x: hip.x + (aimed.x - hip.x) * rig.ads,
    y: hip.y + (aimed.y - hip.y) * rig.ads,
    z: hip.z + (aimed.z - hip.z) * rig.ads,
  };
  // The existing travel-driven sprint blend also shoulders the rifle smoothly
  // when aim interrupts a run; settled ADS keeps exact camera-ray alignment.
  const position = {
    x: target.x + (hip.x - target.x) * sprint,
    y: target.y + (hip.y - target.y) * sprint,
    z: target.z + (hip.z - target.z) * sprint,
  };
  if (wing) position.y += wing.over;
  // A clip reload keeps the rifle at the hip, lifted a little and canted so
  // the open bolt and the guides face the eye, instead of dropping it below
  // the frame where the clip work can't be seen.
  const reload = reloadFrame(rig, p, tick, dt);
  const present = loading?.plan ? loading.lower : 0;
  const lower = loading?.plan || reload ? 0 : (loading?.lower ?? 0);
  const slung = !!p.slung && p.hp > 0 && !p.downed;
  const club = slung
    ? clubCarried(p.melee, p.melee ? heldTick(p.melee, tick) : tick, "view")
    : p.melee
      ? clubSwing(p.melee, heldTick(p.melee, tick), "view")
      : null;
  const melee = p.melee && !club ? meleePose(p.melee, heldTick(p.melee, tick)) : null;
  // The bayonet comes into view when a lunge would find a man, or a thrust starts.
  const game = self.activeGame;
  const bladeWanted =
    p.weapon === "serviceRifle" &&
    p.hp > 0 &&
    ((!!p.melee && !club && p.melee.kind !== "charge") ||
      (!p.melee &&
        !p.command.aim &&
        !p.reloadAt &&
        !throwing &&
        !p.club &&
        !!game &&
        game.humanPlayerIds.includes(p.id) &&
        game.drawRules.lunges(p)));
  rig.blade = presentToward(rig.blade ?? 0, bladeWanted ? 1 : 0, dt);
  const blade = bladeView(club ? null : p.melee, tick, (rig.blade ?? 0) * (1 - rig.ads), melee?.thrust ?? 0);
  const throwLower = throwing?.lower ?? 0;
  const sway = (1 - rig.ads) * Math.sin(source.phase) * source.motion * 0.008;
  // The weapon's own kick: driven back, muzzle up, rolled, and for automatic
  // weapons a buzz that jumps side to side with each round.
  const feel = feelFor(p) ?? recoilFeel.rifle,
    kick = viewKick(p, tick, rig.ads);
  const buzz = feel.buzz ? recoilBuzz(p.recoilShots, p.id) : 1;
  // Working the bolt or the slide rocks the weapon, less with the cheek on the stock.
  const rock = !loading && !throwing && !p.melee ? actionRock(p, tick) : undefined,
    rocked = 1 - 0.72 * rig.ads;
  const hipBob =
    !p.command.sprint && !p.melee && !loading && !throwing ? (1 - rig.ads) * (Math.cos(source.phase * 2) - 1) * source.motion * 0.004 : 0;
  // Badly wounded, the rifle heaves with slow, heavy breaths (never in the sights).
  const heave = (1 - rig.ads) * woundedPosture(p).weight * Math.sin((tick / 30) * Math.PI * 2 * 0.42) * 0.011;
  rig.rifle.setLocalPosition(
    position.x +
      sway +
      lower * 0.06 +
      present * viewClipPose.x +
      sprint * (0.07 + Math.sin(source.phase) * 0.012) -
      charge.ready * 0.045 +
      charge.side * 0.016 -
      lift * 0.12,
    position.y +
      hipBob +
      heave -
      change.lower * 0.55 -
      lower * 0.12 +
      present * viewClipPose.y -
      throwLower * 0.15 -
      sprint * 0.09 +
      charge.ready * 0.11 +
      charge.bob * 0.006 +
      kick.back * feel.push * 0.12 -
      lift * 0.15,
    position.z +
      change.lower * 0.22 +
      present * viewClipPose.z +
      sprint * 0.05 +
      kick.back * feel.push -
      (melee?.thrust ?? 0) * 0.18 -
      charge.ready * 0.04 +
      charge.bob * 0.008,
  );
  rig.rifle.setLocalEulerAngles(
    -30 * change.lower +
      heave * 160 -
      24 * lower +
      present * viewClipPose.pitch -
      throwLower * 18 -
      sprint * 22 +
      charge.ready * 4 +
      charge.bob * 0.8 +
      kick.rise * feel.rise -
      lift * 22,
    10 * lower + present * viewClipPose.yaw + charge.side + kick.back * feel.buzz * buzz * 0.9 + kick.side * feel.rise * 0.16,
    20 * change.lower -
      28 * lower +
      present * viewClipPose.roll -
      sprint * 18 -
      charge.ready * 5 +
      charge.side * 1.2 +
      kick.roll * feel.roll * (feel.buzz ? buzz : 1.6),
  );
  if (rock) {
    const at = rig.rifle.getLocalPosition();
    rig.rifle.setLocalPosition(at.x + rock.x * rocked, at.y + rock.y * rocked, at.z + rock.z * rocked);
    rig.rifle.rotateLocal(rock.pitch * rocked, rock.yaw * rocked, rock.roll * rocked);
  }
  if (reload) {
    // Up and canted, its working side to the eye (src/view-reload.ts).
    const at = rig.rifle.getLocalPosition();
    rig.rifle.setLocalPosition(at.x + reload.at[0], at.y + reload.at[1], at.z + reload.at[2]);
    rig.rifle.rotateLocal(...reload.turn);
  }
  if (blade.x || blade.y || blade.z || blade.pitch || blade.roll) {
    const at = rig.rifle.getLocalPosition();
    rig.rifle.setLocalPosition(at.x + blade.x, at.y + blade.y, at.z + blade.z);
    rig.rifle.rotateLocal(blade.pitch, blade.yaw, blade.roll);
  }
  if (club) {
    // The gun drops away in the left hand and the eye turns with the blow.
    const at = rig.rifle.getLocalPosition();
    rig.rifle.setLocalPosition(at.x - 0.17 * club.ready, at.y - 0.13 * club.ready, at.z + 0.05 * club.ready);
    rig.rifle.rotateLocal(-14 * club.ready, 16 * club.ready, 24 * club.ready);
    self.camera.translateLocal(0, 0, -0.1 * club.sweep);
    self.camera.rotateLocal(-1.5 * club.sweep - 2 * club.jolt, 2.5 * club.sweep, 2.2 * club.sweep + 3 * club.jolt);
  }
  if (blade.eyePush) self.camera.translateLocal(0, 0, -blade.eyePush);
  if (blade.eyePitch || blade.eyeRoll) self.camera.rotateLocal(blade.eyePitch, 0, blade.eyeRoll);
  // A charge: the eye pounds with each stride and rolls with the run.
  if (charge.ready) {
    self.camera.translateLocal(0, charge.bob * 0.028, 0);
    self.camera.rotateLocal(0, 0, charge.side * 0.9);
  }
  // Weight: the weapon trails fast turns, carries on when a run stops, and
  // the eye and weapon dip on landing (presentation only; gone in the sights).
  const weight = stepViewWeight(
    (rig.weight ??= viewWeight()),
    {
      yaw: p.yaw,
      pitch: p.pitch,
      vx: p.vx,
      vz: p.vz,
      airborne: !!(p.hop || p.fall),
      landedAt: p.landedAt,
      tick,
      ads: rig.ads,
    },
    dt,
  );
  const held = rig.rifle.getLocalPosition();
  rig.rifle.setLocalPosition(held.x + weight.x, held.y + weight.y, held.z + weight.z);
  rig.rifle.rotateLocal(weight.pitch, weight.yaw, weight.roll);
  if (weight.eye) self.camera.translateLocal(0, weight.eye, 0);
  const eye = self.camera.getPosition();
  const muzzle = rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, 0.025, barrelEnd(p.weapon, p.weaponId)));
  const along = rig.rifle.forward;
  self.fpMuzzle = { at: { x: muzzle.x, y: muzzle.y, z: muzzle.z }, dir: { x: along.x, y: along.y, z: along.z } };
  const hot = p.weapon === "pistol" ? 0 : p.barrel.heat;
  self.showHeat(rig.heatGlow, hot, tick);
  if (hot > 0.18)
    self.fx().heat(
      {
        key: "first-person",
        at: self.fpMuzzle.at,
        dir: self.fpMuzzle.dir,
        length: 0.45,
        heat: hot,
        overheated: p.barrel.overheated,
        water: self.waterCooled(p.weaponId, false),
        near: true,
      },
      dt,
    );
  let needed = weaponPullback(eye, muzzle, self.camera.forward, (a, b) => self.ray(a, b), rig.ads);
  if (p.weapon === "serviceRifle") {
    // The real point of this rifle's bayonet, wherever its muzzle puts it.
    const { blade } = bayonetMount(weaponDesign(p)?.muzzle ?? -0.7);
    const tip = rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, blade.at[1], blade.at[2] - blade.size[1] / 2));
    needed = Math.max(
      needed,
      weaponPullback(eye, tip, self.camera.forward, (a, b) => self.ray(a, b), rig.ads),
    );
  }
  // Respond immediately toward cover, settle smoothly away; no clipping lag.
  rig.pullback = Math.max(needed, rig.pullback * Math.exp(-14 * dt));
  const weapon = rig.rifle.getLocalPosition();
  rig.rifle.setLocalPosition(weapon.x, weapon.y, weapon.z + rig.pullback);
  // Along the eye's own line the gun drew back, so the flash comes with it.
  const back = self.camera.forward;
  self.weaponFx?.hold(
    { x: muzzle.x - back.x * rig.pullback, y: muzzle.y - back.y * rig.pullback, z: muzzle.z - back.z * rig.pullback },
    self.fpMuzzle.dir,
    rig.ads,
  );
  rig.bolt.setLocalPosition(source.bolt.getLocalPosition());
  rig.bolt.setLocalRotation(source.bolt.getLocalRotation());
  const pumped = boltMotion(p, tick);
  if (pumped?.pump) workPump(rig, pumped.pull * (weaponDesign(p)?.travel ?? 0));
  rig.magazine.setLocalScale(source.magazine.getLocalScale());
  rig.magazine.setLocalRotation(source.magazine.getLocalRotation());
  const toggle = rig.bolt.findByName("Luger toggle front link") as pc.Entity;
  if (toggle) toggle.setLocalRotation((source.bolt.findByName("Luger toggle front link") as pc.Entity).getLocalRotation());
  rig.reloadMagazine.setLocalScale(source.reloadMagazine.getLocalScale());
  self.showViewClips(rig, source, loading);
  const working = drawReload(rig, source, reload, p, tick);
  if (working?.left.away) {
    rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
    rig.supportHand.setLocalPosition(working.left.at);
  }
  // A thrust drives the shoulders forward with the rifle (the body lunges),
  // so both hands stay on it at full stretch.
  const lunge = blade.shoulders;
  rig.arms[0].shoulder.setLocalPosition(-0.22, -0.3, -0.12 + rig.pullback - lunge);
  // A throw or a raised fist leaves the rifle: that arm stays out of a wall's pull-back.
  rig.arms[1].shoulder.setLocalPosition(0.24, -0.3, -0.1 + (throwing ? 0 : rig.pullback * (1 - lift)) - lunge);
  // Now and then a hand loosens and settles again (src/grip-shift.ts).
  const gripStill =
    source.motion < 0.05 &&
    !loading &&
    !throwing &&
    !p.melee &&
    !charge.ready &&
    !change.active &&
    !lift &&
    tick - p.lastShotAt > 30 &&
    !boltMotion(p, tick) &&
    p.weapon !== "flamethrower";
  if (!gripStill || rig.gripSince === undefined) rig.gripSince = tick;
  const grip = gripShift(p.id, (tick - rig.gripSince) / 30, rig.ads > 0.5);
  if (grip) self.shiftGrip(rig, grip);
  // On his back: out of view, not scaled away (keeps the meshes in their batches).
  if (slung) rig.rifle.setLocalPosition(0, -4, 0);
  const left = slung ? new pc.Vec3(-0.3, -0.62, -0.14) : rig.rifle.getLocalTransform().transformPoint(rig.supportHand.getLocalPosition());
  if (rig.hands) setViewHand(self, rig.hands[0], working?.left.pose ?? (p.weapon === "flamethrower" ? "grip" : "cradle"), dt);
  if (working) leanToReach(rig, 0, left);
  reachViewArm(self, rig, 0, left);
  let right = rig.rifle
    .getLocalTransform()
    .transformPoint(new pc.Vec3(...((weaponDesign(p)?.trigger ?? [0, -0.03, 0.14]) as [number, number, number])));
  if (grip) right.add(rig.rifle.getLocalRotation().transformVector(new pc.Vec3(0, -grip.drop, grip.drop * 0.6)));
  const trigger = right.clone();
  if (working) right = rig.rifle.getLocalTransform().transformPoint(working.right.at);
  else if (loading || (pumped && !pumped.pump)) {
    // Reuse the actual clip/bolt hand path in the new weapon's coordinate space.
    const hand = source.arms[1].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
    const local = source.rifle.getWorldTransform().clone().invert().transformPoint(hand);
    right = rig.rifle.getLocalTransform().transformPoint(local);
    // On the bolt, the fingers stay on this view's own knob: the figure's
    // arm is still on its way there, or short of it.
    const knob = weaponDesign(p)?.boltGrip;
    if (rig.hands && knob && p.weapon === "serviceRifle") {
      const at = rig.rifle.getLocalTransform().transformPoint(rig.bolt.getLocalTransform().transformPoint(new pc.Vec3(...knob)));
      if (loading) right.lerp(right, at, handlingWrist(p, tick).bolt);
      else right.lerp(trigger, at, boltMotion(p, tick)!.reach);
    }
  }
  if (throwing) right.lerp(right, new pc.Vec3(throwing.hand.x, throwing.hand.y, throwing.hand.z), throwing.weight);
  if (gesture?.kind === "beckon") {
    const { sweep } = gesture;
    right.lerp(right, new pc.Vec3(0.36 - 0.19 * sweep, 0.015 + 0.04 * sweep, -0.49 + 0.15 * sweep), lift);
  } else if (gesture) {
    right.lerp(right, new pc.Vec3(0.24, 0.07 + 0.04 * gesture.punch, -0.45 - 0.08 * gesture.punch), lift);
  }
  if (club) {
    const walk = slung && !p.melee ? source.motion : 0;
    // It swings a little with his step, and is out of the way while he has both hands full.
    const fist = new pc.Vec3(
      club.hand.x + Math.sin(source.phase) * walk * 0.012,
      club.hand.y + (Math.cos(source.phase * 2) - 1) * walk * 0.008 - (p.tending ? 0.4 : 0),
      club.hand.z,
    );
    if (!throwing) right.lerp(right, fist, club.ready);
  }
  rig.grenade.enabled = !!throwing?.held;
  rig.explosive.enabled = !p.throwAction?.smoke;
  rig.smoke.enabled = !!p.throwAction?.smoke;
  if (throwing?.held) rig.grenade.setLocalPosition(right.x, right.y + 0.035, right.z - 0.025);
  // The right hand's fingers follow the action: index on the trigger,
  // thumb and finger on the bolt knob, thumb down on a clip, round a grenade.
  if (rig.hands) {
    const cycling = boltMotion(p, tick),
      service = p.weapon === "serviceRifle";
    const wanted: ViewHandPose = throwing?.held
      ? "grenade"
      : loading?.clip
        ? loading.clip.pressing
          ? "press"
          : "pinch"
        : working?.right.away
          ? (working.right.pose ?? "grip")
          : loading && !working
            ? service && loading.progress > 0.46 && loading.progress < 0.68
              ? "press"
              : service
                ? "pinch"
                : "grip"
            : gesture && lift > 0.35
              ? gesture.kind === "beckon"
                ? "beckon"
                : "fist"
              : cycling && !cycling.pump && !gesture
                ? "pinch"
                : gesture || sprint > 0.5 || change.active || p.melee
                  ? "grip"
                  : "trigger";
    setViewHand(
      self,
      rig.hands[1],
      wanted,
      dt,
      wanted === "pinch" ? rig.bolt.getLocalEulerAngles().z * handlingWrist(p, tick).bolt * 0.8 : 0,
    );
  }
  if (working) leanToReach(rig, 1, right);
  reachViewArm(self, rig, 1, right, () => {
    self.alignGripHand(rig, p, tick);
    if (gesture) self.poseGestureWrist(rig, gesture);
    if (club) rig.hands?.[1].frame.setRotation(rig.root.getRotation().clone().mul(clubTurn(club)));
  });
  poseViewClub(self, rig, throwing ? null : club, right);
  poseViewBoot(self, rig, p, tick);
}

// Mud climbs a living soldier's legs; a fresh life starts clean.
export function showMud(self: Renderer, p: Soldier, rig: SoldierRig, dt: number, wade: number) {
  const patches = rig.mudPatches;
  if (!patches?.length) return;
  if (p.hp <= 0) {
    rig.mudLevel = -1;
    return;
  }
  const level = (rig.mudLevel = gatherMud(Math.max(0, rig.mudLevel ?? 0), dt, self.map, rig.motion, wade, self.raining));
  // Redrawn in steps, so most frames touch no transform.
  const step = Math.floor(level * 40) / 40;
  if (rig.mudShown === step) return;
  rig.mudShown = step;
  const cover = mudCover(step);
  for (const patch of patches) {
    const c = patch.thigh ? cover.thigh : cover.shin;
    if (c <= 0) {
      patch.part.setLocalScale(0, 0, 0);
      continue;
    }
    patch.part.setLocalPosition(0, patch.bottom + (patch.height * c) / 2, 0);
    patch.part.setLocalScale(patch.scale.x, patch.scale.y * c, patch.scale.z);
  }
}

// Climbing out or vaulting in first person: the rifle swings down out of
// view and both hands come up to plant on the ledge either side of the eye,
// take the weight, and let go as the body goes over.
// Capture the flag: both hands on the staff (src/flag-carry.ts), the
// carrier's own weapon slung across his back. The left hand is the one
// built on the weapon: it is borrowed for the staff and given back at the
// next pose.
export function poseFlagCarry(self: Renderer, rig: SoldierRig, id: number) {
  rig.rifle.setLocalPosition(0.05, 0.28, 0.24);
  rig.rifle.setLocalEulerAngles(72, 0, 28);
  const hands = holdsLoad(self.activeGame, id) ? loadGrip.body : bodyGrip.hands.map((up) => new pc.Vec3(...gripPoint(bodyGrip, up)));
  self.poseArm(rig, 0, hands[0], supportUpperLength, supportForearmLength);
  self.poseArm(rig, 1, hands[1], armLengths.upper, armLengths.forearm);
  self.gripStaff(rig, rig.upper.getRotation().clone().mul(staffRotation(bodyGrip.along)));
}

// Driving the patrol car or working its gun (src/sidecar-render.ts
// handHolds): the rifle slung as a flag carrier's is, both hands on the
// wheel's rim or the gun's grips. The passenger keeps his rifle.
export function poseCarHands(self: Renderer, g: RenderScene, p: Soldier, rig: SoldierRig) {
  const ride = g.drawRules.rideOf(p),
    holds = ride && self.sidecarView?.handHolds(ride.bike.id, ride.seat);
  if (!holds) return;
  rig.rifle.setLocalPosition(0.05, 0.28, 0.24);
  rig.rifle.setLocalEulerAngles(72, 0, 28);
  const into = carHandFrame.copy(rig.upper.getWorldTransform()).invert();
  self.poseArm(rig, 0, into.transformPoint(holds[0], carHandLeft), supportUpperLength, supportForearmLength);
  self.poseArm(rig, 1, into.transformPoint(holds[1], carHandRight), armLengths.upper, armLengths.forearm);
  // Fists closed round a bar across the hands.
  const across = carHandAcross.sub2(holds[1], holds[0]).normalize();
  self.gripStaff(rig, carHandGrip.setFromDirections(pc.Vec3.UP, across));
}

// A soldier whose place in a patrol car changed is drawn stepping from
// where he was last drawn to the new place (src/car-boarding.ts).
export function carStep(
  self: Renderer,
  g: RenderScene,
  p: Soldier,
  rig: SoldierRig,
  at: { x: number; y: number; z: number; yaw: number },
  tick: number,
) {
  const ride = p.hp > 0 ? g.drawRules.rideOf(p) : undefined,
    place = ride ? `${ride.bike.id}:${ride.seat}` : "";
  const seated = !!ride && ride.seat !== "gunner";
  if (p.hp <= 0) rig.carStep = undefined;
  else if (place !== rig.carPlace) {
    const placed = rig.placed,
      wasSeated = rig.carFrame ? rig.carFrame.seated > 0.5 : !!rig.carPlace && !rig.carPlace.endsWith(":gunner");
    const from =
      placed && Number.isFinite(placed.x) ? { x: placed.x, y: placed.y, z: placed.z, yaw: (-placed.yaw * Math.PI) / 180 } : undefined;
    rig.carStep = startCarStep(rig.carPlace, place, from, at, tick, wasSeated, seated);
  }
  rig.carPlace = place;
  rig.carFrame = rig.carStep ? carStepFrame(rig.carStep, at, tick) : undefined;
  if (!rig.carFrame) rig.carStep = undefined;
  return rig.carFrame;
}

// The leading leg comes up over the car's side, and the body bends a
// little into the climb.
export function poseCarStep(self: Renderer, rig: SoldierRig, frame: CarStepFrame) {
  const leg = rig.legs[1],
    lift = frame.leg;
  leg.hip.rotateLocal(62 * lift, 0, 0);
  leg.knee.rotateLocal(-85 * lift, 0, 0);
  rig.legs[0].knee.rotateLocal(-18 * lift, 0, 0);
  rig.body.rotateLocal(-10 * lift, 0, 0);
}

export function gripStaff(self: Renderer, rig: Pick<SoldierRig, "arms" | "supportHand" | "supportRest">, staff: pc.Quat) {
  rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
  rig.supportHand.setPosition(rig.arms[0].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0)));
  // The hand meshes are built in the weapon's frame, fingers round its
  // length (-z): turn that length onto the staff.
  const fist = staff.clone().mul(new pc.Quat().setFromEulerAngles(90, 0, 0));
  rig.supportHand.setRotation(fist);
  const right = rig.arms[1].elbow.findByName("hand") as pc.Entity | null;
  if (right?.tags.has("hand-side:right")) right.setRotation(fist);
}

/** A flag carrier's upper-body frame, while his full model is drawn (src/ctf-render.ts). */
export function flagStaffFrame(self: Renderer, id: number): pc.Mat4 | undefined {
  const rig = self.soldiers[id];
  if (!rig || rig.standIn || !rig.alive || !self.flagCarriers.has(id)) return undefined;
  return rig.upper.getWorldTransform();
}

/** The first-person frame, while the local carrier sees his own staff. */
export function viewStaffFrame(self: Renderer): pc.Mat4 | undefined {
  const rig = self.firstPersonRig;
  return rig?.root.enabled && rig.flagStaff ? rig.root.getWorldTransform() : undefined;
}

// A hand off the weapon, its grip on a point of the view and turned to
// `rotation`. The left hand lives on the rifle's fore-end: it is borrowed,
// and given back at the next pose of the weapon.
function holdFree(self: Renderer, rig: FirstPersonRig, index: 0 | 1, pose: ViewHandPose, at: pc.Vec3, rotation: pc.Quat) {
  const hand = rig.hands?.[index];
  if (hand) setViewHand(self, hand, pose, 1);
  if (hand && index === 0) {
    rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
    rig.supportHand.setPosition(rig.root.getWorldTransform().transformPoint(at));
  }
  reachViewArm(self, rig, index, at, () => hand?.frame.setRotation(rotation));
}

export function drawFlagHands(self: Renderer, rig: FirstPersonRig, p: Soldier, tick: number) {
  rig.grenade.enabled = false;
  rig.pullback = 0;
  // Out of view, not scaled away (keeps the meshes in their batches).
  rig.rifle.setLocalPosition(0, -4, 0);
  const source = self.soldiers[self.localPlayerId];
  // The staff sways with the walk.
  const bob = Math.sin(source.phase) * source.motion * 0.012,
    dip = (Math.cos(source.phase * 2) - 1) * source.motion * 0.006;
  rig.flagStaff = true;
  rig.flagBob = [bob, dip];
  const staff = rig.root.getRotation().clone().mul(staffRotation(viewGrip.along)),
    fist = staff.clone().mul(new pc.Quat().setFromEulerAngles(90, 0, 0));
  const load = holdsLoad(self.activeGame, p.id);
  for (const i of [0, 1] as const) {
    if (load) {
      const at = loadGrip.view[i];
      rig.arms[i].shoulder.setLocalPosition(loadGrip.shoulders[i]);
      holdFree(self, rig, i, "fist", new pc.Vec3(at.x + bob, at.y + dip, at.z), rig.root.getRotation().clone());
      continue;
    }
    rig.arms[i].shoulder.setLocalPosition(...viewGrip.shoulders![i]);
    const [x, y, z] = gripPoint(viewGrip, viewGrip.hands[i]);
    holdFree(self, rig, i, "fist", new pc.Vec3(x + bob, y + dip, z), fist);
  }
  if (!rig.hands) self.gripStaff(rig, staff);
  void tick;
}

export function drawMantleHands(self: Renderer, rig: FirstPersonRig, p: Soldier, tick: number) {
  const m = p.mantle!,
    t = mantleProgress(m, tick),
    up = m.to.y > m.from.y;
  rig.grenade.enabled = false;
  rig.pullback = 0;
  // Out of view, not scaled away (keeps the meshes in their batches).
  rig.rifle.setLocalPosition(0, -4, 0);
  const reach = up ? smooth(t / 0.16) : smooth((t - 0.3) / 0.14);
  const release = up ? smooth((t - 0.62) / 0.16) : smooth((t - 0.74) / 0.14);
  const plant = reach * (1 - release);
  const toRoot = rig.root.getWorldTransform().clone().invert();
  const shoulders = [new pc.Vec3(-0.25, -0.58, 0.02), new pc.Vec3(0.27, -0.58, 0.02)];
  // The grip frames are the rifle's: hold the hands as if it pointed where
  // the eye does, tipped up a little from the ledge.
  const flat = rig.root
    .getRotation()
    .clone()
    .mul(new pc.Quat().setFromEulerAngles(mantleHandTilt * plant, 0, 0));
  for (const i of [0, 1] as const) {
    rig.arms[i].shoulder.setLocalPosition(shoulders[i]);
    const side = i === 0 ? -1 : 1;
    // Palms a shoulder's width apart on the lip, just short of the edge.
    const edge = toRoot.transformPoint(
      new pc.Vec3(
        m.edge.x + Math.cos(m.yaw) * 0.27 * side - Math.sin(m.yaw) * 0.05,
        m.edge.y + 0.03,
        m.edge.z + Math.sin(m.yaw) * 0.27 * side + Math.cos(m.yaw) * 0.05,
      ),
    );
    // Keep the planted palms where the eye can see them, below the shoulders so
    // the forearms are seen from above: a body's lift can carry the eye well
    // above the ledge, and the view cuffs hide a hand seen down its forearm.
    edge.y = Math.max(-0.17, Math.min(-0.12, edge.y));
    edge.z = Math.max(-0.58, Math.min(-0.46, edge.z));
    edge.x = side * Math.min(Math.abs(edge.x), 0.13);
    // Hands come up from low beside the body, and drop back there after.
    const rest = new pc.Vec3(shoulders[i].x + side * 0.04, -0.48, -0.3);
    const hand = rest.clone().lerp(rest, edge, plant);
    // Pushing down, the arms lock out and the hands sink a little.
    hand.y -= 0.025 * plant * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.2) / 0.45)));
    holdFree(self, rig, i, "plant", hand, flat);
  }
}

// The first-person clips: how many rounds are on the one in the hand, and the
// one standing in the guides as the thumb strips it and the bolt throws it out.
export function showViewClips(self: Renderer, rig: FirstPersonRig, source: SoldierRig, loading: ReturnType<typeof reloadMotion>) {
  const clip = loading?.clip,
    carried = rig.carriedClip,
    seated = rig.seatedClip;
  if (carried) {
    const plan = loading?.plan;
    rig.reloadMagazine.setLocalScale(
      clip?.carrying ? source.reloadMagazineScale : clip ? pc.Vec3.ZERO : source.reloadMagazine.getLocalScale(),
    );
    const rounds = clip ? clip.rounds : 5,
      single = plan?.loading === "single",
      packet = plan?.loading === "enbloc";
    // The Berthier's packet wraps the cartridge heads; one Tankgewehr round has no clip at all.
    carried.bridge.setLocalScale(
      single
        ? pc.Vec3.ZERO
        : packet
          ? new pc.Vec3(carried.bridgeScale.x, carried.bridgeScale.y * 3.2, carried.bridgeScale.z * 1.25)
          : carried.bridgeScale,
    );
    carried.brass.forEach((b, i) => {
      b.setLocalScale(i < rounds ? carried.brassScale[i] : pc.Vec3.ZERO);
      const at = carried.brassAt[i];
      b.setLocalPosition(single ? 0 : at.x, at.y, at.z);
    });
  }
  if (!seated) return;
  const showing = !!clip && (!!clip.seated || clip.flick !== null);
  if (!showing) {
    seated.root.setLocalScale(0, 0, 0);
    return;
  }
  seated.root.setLocalScale(source.reloadMagazineScale);
  const strip = clip!.seated?.strip ?? 1,
    f = clip!.flick ?? 0;
  // Thrown up and out to the right, tumbling, by the bolt going forward.
  seated.root.setLocalPosition(seated.at.x + 0.16 * f, seated.at.y + 0.2 * f - 0.16 * f * f, seated.at.z - 0.03 * f);
  seated.root.setLocalRotation(seatedClipRotation);
  if (f) seated.root.rotateLocal(0, 0, -400 * f);
  seated.bridge.setLocalScale(seated.bridgeScale);
  // Stripped rounds slide down into the magazine (the clip's local +x) and are gone.
  seated.brass.forEach((b, i) => {
    const at = seated.brassAt[i];
    b.setLocalPosition(at.x + 0.06 * strip, at.y, at.z);
    b.setLocalScale(strip < 0.97 ? seated.brassScale[i] : pc.Vec3.ZERO);
  });
}

// Moves the dark patches onto the soldier's wounds when they change.
export function showWounds(self: Renderer, p: Soldier, rig: SoldierRig) {
  const marks = p.woundMarks ?? [],
    patches = rig.woundPatches;
  if (!patches) return;
  let key = marks.length;
  for (const m of marks)
    key = key * 31 + (["chest", "stomach", "arms", "head", "legs"].indexOf(m.zone) * 4 + (m.side > 0 ? 2 : 0) + (m.front ? 1 : 0));
  if (rig.woundsShown === key) return;
  rig.woundsShown = key;
  patches.forEach((patch, i) => {
    const mark: WoundMark | undefined = marks[i];
    if (!mark) {
      patch.part.setLocalScale(0, 0, 0);
      return;
    }
    const place = markPlacement(mark);
    const parent = place.joint === "leg" ? rig.legs[mark.side < 0 ? 0 : 1].hip : rig.upper;
    rehang(patch.part, parent);
    patch.part.setLocalPosition(place.x, place.y, place.z);
    patch.part.setLocalEulerAngles(0, 0, place.roll);
    patch.part.setLocalScale(patch.scale);
  });
}
