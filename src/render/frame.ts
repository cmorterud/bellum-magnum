// The per-frame draw: the Renderer's draw() and shader warm-up.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { drawAidPosts } from "./aid-posts";
import { floodSurface } from "../standing-water";
import { shownFlags } from "../flag-reports";
import { applyDusk } from "./sky-light";
import { armoured } from "../iron-rules";
import { poseIronPlate } from "./iron-plate";
import { canopySince, drawParachute } from "./parachute";
import type { RenderScene } from "./scene";
import { drawScopeGlints } from "./effects";
import { nearTerrainChange, terrainChangesSince } from "../terrain-changes";
import { blendLook } from "../soldier-look";
import { weaponProfile } from "../weapons";
import { drawGunnerHands, gunnersEye, gunnersGun } from "./mounted-gun";
import { foliageMaterial, vehicleMaterial } from "./materials";
import { tankCamera } from "../tanks";
import { mantleGlance } from "../view-weight";
import { sceneNow } from "../phase-scenes";
import { coopGesture } from "../coop/salute";
import { drawFigureTarget, hidePracticeTargets } from "./practice-figures";
import type { Snapshot } from "../coop/protocol";
import { fireLook } from "../timber-fire";
import { inFortRect } from "../fort-plan";
import { maskProgress } from "../gas";
import { battlePerformance } from "../engine/battle-performance";
import { drawTogether } from "../engine/render/drawn-together";
import { deathStyle } from "../death-style";
import { visualWeapon, aimBlend } from "../weapon-handling";
import { flagColor, flagRingColor, lockedRingColor, type FlagState } from "../flag";
import { hue } from "../team-colors";
import { scoped } from "../loadouts";
import { periscopeLift, periscopeRaised, periscopeRules } from "../periscope";
import type { Work } from "../engine/sliced-work";
import { casualtyRules } from "../soldier-presentation";
import { groundMaterial } from "../impact-surface";
import { flakBursts } from "../flak";
import { fortSiegeOn, thumpShake } from "../fort-siege";
import { HeatSeaView } from "../heat-sea-view";
import { heatAndSeaOn } from "../heat-and-sea";
import { standInDue, standInRules, advanceGait } from "../soldier-standins";
import { floodAt, rainIntensity } from "../weather";
import { slideLean } from "../dash-pose";
import { downedFallDrop, downedFallRules } from "../downed-pose";
import { downedDrop, crouchRules, proneAmount, proneRules } from "../crouch";
import { weaponAim, recoilFeel, feelFor, recoilBuzz } from "../recoil";
import { battleFxSettings } from "../battle-fx";
import { BatteryView } from "../battery-render";
import { drawRollingStock } from "./rolling-stock";
import { poseSlung } from "./club";
import { airshipKit, fortKit, rideKit, raidKit } from "./map-models";
import { drawSetPieces } from "./set-pieces";
import { firstPersonView, sighted, scopeFov } from "../player-view";
import { angleDelta } from "../awareness";
import { glassesFov } from "../field-glasses";
import { flagStatus } from "../offensive";
import { dominationRules } from "../domination";
import * as pc from "playcanvas";
import { GroundScatterView } from "../scatter-render";
import { driftSpeed } from "../wind";
import { groundHeight, supportHeight, terrainResolution } from "../map";
import { rehearseFall } from "../ragdoll";
import { mantleBodyYaw } from "../movement";
import type { Soldier } from "../sim-types";
import { mapTraits } from "../map-traits";
import type { Renderer } from "../rendering";
import { poseHead } from "./head";
import { jointPose, type buildCasualty } from "./casualties";
import { debrisView, warmBreakage } from "./destruction";
import { droppedShape, warmGuns } from "./emplacements";
import { soldierCadence, beaconColors, relightRules, showRifle, standInKit } from "./shared";
import { refitSoldier } from "./soldier-build";
import { jolt } from "./soldier-pose";
import { struckMen } from "../struck-men";

// Where the comrade on screen looks, following his turns smoothly.
function watchedLook(self: Renderer, q: Soldier, dt: number) {
  const to = weaponAim(q),
    was = self.watchedLook;
  if (was?.id !== q.id) return (self.watchedLook = { id: q.id, yaw: to.yaw, pitch: to.pitch });
  const k = 1 - Math.exp(-7 * dt);
  was.yaw += angleDelta(was.yaw, to.yaw) * k;
  was.pitch += (to.pitch - was.pitch) * k;
  return was;
}

// Where the warm-up lays what casts into the near cascades only (a body, a
// falling tree), in metres ahead of the camera. Where they are on the map, few
// maps have them near enough, and the first of the battle built its shadow shader.
const warmAhead = 4;

// warmShaders as a job: the stand-in soldiers are built a few at a time.
// Stop it (generator return) before deploying a real match.
export function* warmShadersWork(self: Renderer, g: RenderScene): Work {
  const main = self.camera.camera!;
  const position = self.camera.getPosition().clone(),
    rotation = self.camera.getRotation().clone();
  const projection = main.projection,
    orthoHeight = main.orthoHeight,
    nearClip = main.nearClip,
    fov = main.fov;
  // The stand-in deployment is not a match: its shaders may still compile patiently.
  const patient = self.patientShaders;
  yield* self.resetSteps(g);
  self.patientShaders = patient;
  // Weapon and battle effects: build their sprite sheets now rather than on
  // the first shot, and let their materials compile in the draw below.
  self.fx();
  yield "weapon effects";
  self.battle();
  yield "battle effects";
  if (g.tanks?.list.length) yield* self.tanks().warmTracks(g.tanks.list.map((t) => t.model));
  // Broken kit buildings show surfaces (brick, plaster, floorboards…) the
  // intact village may not: bake them now, not on the first shell to land.
  yield* self.prepareBreakageSurfaces();
  const falls = g.players.find(({ id }) => id !== self.localPlayerId && self.soldiers[id]);
  if (falls) yield* rehearseFall(self.terrainPhysics.world, self.map, self.ragdollPose(falls).parts, falls);
  for (const drop of g.weaponDrops?.list ?? []) {
    droppedShape(self, drop);
    yield "weapons on the ground";
  }
  self.skyLife();
  self.scatterBudget = 60;
  try {
    self.draw(g, 1, 0, false);
  } finally {
    self.scatterBudget = 1.5;
  }
  debrisView(self)?.warm();
  const ahead = self.camera.getPosition().clone().add(self.camera.forward.clone().mulScalar(warmAhead));
  const clearBreakage = warmBreakage(self, ahead);
  const clearGuns = warmGuns(self, self.camera.getPosition());
  const clearScatter = self.groundScatter?.warm(ahead);
  const clearMission = self.map.zeppelin && airshipKit().warmMission(self, ahead);
  // One of the stand-ins as a body on the ground, taken to be near the camera:
  // on Beersheba they deploy 800 m from the ridge, too far off to be given one.
  const eye = self.camera.getPosition();
  let corpse: ReturnType<typeof buildCasualty>;
  for (const p of g.players) if (p.id !== self.localPlayerId && (corpse = self.retainCasualty({ ...p, x: eye.x, z: eye.z }))) break;
  // Let it fall a moment: a body's first steps run physics code nothing else
  // has, and cost 25 ms where later ones take 4.
  for (let i = 0; i < 4; i++) self.ragdollPhysics?.step(1 / 60);
  const device = self.app.graphicsDevice;
  const color = new pc.Texture(device, { width: 4, height: 4, format: pc.PIXELFORMAT_RGBA8, mipmaps: false });
  const target = new pc.RenderTarget({ colorBuffer: color, depth: true });
  const warm = new pc.Entity("shader warm-up");
  warm.addComponent("camera", {
    clearColor: main.clearColor,
    fov: main.fov,
    nearClip: main.nearClip,
    farClip: main.farClip,
    layers: main.layers,
    toneMapping: main.toneMapping,
    gammaCorrection: main.gammaCorrection,
    frustumCulling: false,
    renderTarget: target,
    priority: main.priority - 1,
  });
  // Under post-processing the battle is drawn linear and untoned (the compose
  // pass does both), which is part of a shader's key. Without the same here,
  // everything the backdrop view leaves out of sight (guns behind the lines,
  // balloons) compiled programs no battle uses.
  if (self.frame) {
    warm.camera!.gammaCorrection = pc.GAMMA_NONE;
    warm.camera!.toneMapping = pc.TONEMAP_NONE;
  }
  warm.setPosition(self.camera.getPosition());
  warm.setRotation(self.camera.getRotation());
  self.app.root.addChild(warm);
  self.camera.setPosition(position);
  self.camera.setRotation(rotation);
  Object.assign(main, { projection, orthoHeight, nearClip, fov });
  if (corpse) corpse.entity.translate(ahead.clone().sub(corpse.bones[0].getPosition()));
  // Only the stand-ins: Begin may already have deployed the real match.
  const people = [...self.people],
    others = [...self.rings, ...(self.firstPersonRig ? [self.firstPersonRig.root] : [])];
  self.app.once("frameend", () => {
    warm.destroy();
    target.destroy();
    color.destroy();
    clearBreakage();
    clearGuns();
    clearScatter?.();
    if (clearMission) clearMission();
    if (corpse && self.casualties.includes(corpse)) {
      self.casualties.splice(self.casualties.indexOf(corpse), 1);
      self.releaseCasualty(corpse);
    }
    if (self.activeGame !== g) return;
    self.tankView?.reset();
    self.debrisView?.draw(self.debris);
    for (const entity of others) entity.enabled = false;
    // Soldiers are hidden rather than disabled: disabling would mark the
    // actor batch dirty, and Begin would pay to rebuild it.
    const hidden: pc.MeshInstance[] = [];
    for (const root of people)
      for (const render of root.findComponents("render") as pc.RenderComponent[]) hidden.push(...render.meshInstances);
    for (const batch of (self.app.batcher as unknown as { _batchList: { batchGroupId: number; meshInstance: pc.MeshInstance | null }[] })
      ._batchList)
      if (self.isActorBatch(batch.batchGroupId) && batch.meshInstance) hidden.push(batch.meshInstance);
    for (const instance of hidden) instance.visible = false;
    self.cloaks?.hide();
    self.standIns = { game: g, map: self.map.id, kits: g.players.map(standInKit), hidden };
  });
}

export function draw(
  self: Renderer,
  g: RenderScene,
  alpha: number,
  dt: number,
  overview = false,
  predicted?: Soldier,
  salutes?: Snapshot["salutes"],
  rallies?: Snapshot["rallies"],
) {
  // Spread terrain rebuilds and presentation work over frames instead of
  // doing every shell's work in the frame it lands.
  // One heavy job a frame. The frame a shell lands already carries the
  // crater's simulation, so it does neither; after that, terrain rebuilds and
  // visual work (mesh uploads, casualty setup) take turns.
  self.setWindUniforms((self.drawTick(g, alpha) + 1) / 30);
  self.simSeconds = (self.drawTick(g, alpha) + 1) / 30;
  self.drawClouds();
  self.drawFreshCraters();
  const impact = self.worldChanged;
  self.worldChanged = false;
  const terrainStart = battlePerformance.begin();
  const rebuilt = impact || (self.visualTurn && self.visualWork.size) ? 0 : self.flushTerrainWork();
  battlePerformance.end("terrainWork", terrainStart);
  const visualStart = battlePerformance.begin();
  const jobs = impact || rebuilt ? 0 : self.visualWork.flush();
  battlePerformance.count("visualJobs", jobs);
  battlePerformance.end("visualWork", visualStart);
  const blockStart = battlePerformance.begin();
  if (self.terrainBlocks?.flush()) battlePerformance.end("terrainBlocks", blockStart);
  self.visualTurn = rebuilt > 0;
  self.relightWaited = impact || rebuilt || jobs || self.dirtyWorldBatches?.size ? self.relightWaited + 1 : 0;
  self.flushWorldBatches();
  self.frameDt = dt;
  self.drawEmplacements(g, alpha);
  const batteryStart = battlePerformance.begin();
  (self.batteryView ??= new BatteryView(
    self.app,
    () => self.fx(),
    () => self.battle(),
  )).draw(g, self.timeAlpha(alpha), dt, self.camera?.getPosition());
  drawSetPieces(self, g, alpha);
  drawRollingStock(self, g, alpha, dt);
  if (self.map.slides) rideKit().drawTimberSlides(self, g, alpha);
  if (self.map.power) raidKit().drawRaid(self, g);
  battlePerformance.end("batteries", batteryStart);
  if (g.tanks?.list.length || self.tankView) self.tanks().draw(g, alpha, self.timeAlpha(alpha));
  if (g.sidecars?.list.length || self.sidecarView)
    (self.sidecarView ??= new (rideKit().SidecarView)(
      self.app,
      (...a) => self.cube(...a),
      (c) => self.material(c),
      {
        meshMaterial: () => vehicleMaterial(self),
        fx: () => self.battle().core,
        ground: (x, z) => groundHeight(x, z, self.map),
        wet: () => groundMaterial(self.map) === "mud",
      },
    )).draw(g, alpha, overview || !g.localPlayer ? undefined : { id: g.localPlayerId, ...weaponAim(predicted ?? g.localPlayer) });
  self.drawDroppedWeapons(g, alpha);
  for (const kit of g.flames?.kits ?? []) {
    let marker = self.flamePickups.get(kit.id);
    if (!marker) {
      marker = self.joint("flame supply kit", self.app.root);
      self.cube("supply crate", 0, 0.25, 0, 0.7, 0.5, 0.6, "#535d42", false, marker);
      self.cube("fuel label", 0, 0.52, 0, 0.4, 0.02, 0.3, "#c4a86a", false, marker);
      const parts = marker.findComponents("render") as pc.RenderComponent[];
      if (self.tintFolding?.fold(parts.flatMap((r) => r.meshInstances))) drawTogether(self.app, marker, parts);
      self.flamePickups.set(kit.id, marker);
    }
    marker.enabled = !!kit.at;
    if (kit.at) marker.setPosition(kit.at.x, groundHeight(kit.at.x, kit.at.z, g.map), kit.at.z);
  }
  self.drawCount++;
  const eye = self.camera.getPosition(),
    look = self.camera.forward,
    zoomed = self.camera.camera!.fov < 45;
  // A section man's hand goes up to his leader's order as a player's salute does.
  const answers = new Map(Object.values(g.sections).flatMap((s) => (s.answer ? [[s.answer.id, s.answer.tick] as const] : [])));
  // So do the hands of the men a scene shows, one after another.
  const scene = sceneNow(g);
  scene?.cast.forEach((id, i) => answers.set(id, scene.at + 22 + i * 5));
  const gestureFor = (p: Soldier, tick: number) => coopGesture(p, tick, answers.get(p.id) ?? salutes?.[p.id], rallies?.[p.id]);
  self.distantSoldiers?.begin();
  struckMen.begin(self.drawTick(g, alpha));
  // Flag carriers (src/flag-carry.ts): always drawn in full, holding the staff.
  const carriers = self.flagCarriers;
  carriers.clear();
  for (const f of g.ctf?.flags ?? []) if (f.state === "carried" && f.carrier !== null) carriers.add(f.carrier);
  self.gaitFlood = g.rain ? floodAt(self.drawTick(g, alpha) + 1 - g.rainSince) : undefined;
  for (const soldier of g.players) {
    let p = soldier.id === g.localPlayerId ? (predicted ?? soldier) : soldier;
    // A predicted soldier is drawn where it will be, climbing too.
    const blend = p === predicted ? 1 : alpha;
    // Co-op snapshots further apart or closer than a tick: other soldiers turn
    // and look between them too, instead of stepping round in jerks.
    if (self.tickSpan !== 1 && p.id !== g.localPlayerId && p.hp > 0 && blend < 1) p = blendLook(self.previous[p.id], p, blend);
    if (self.strawDummies.size || self.figureTargets.size) hidePracticeTargets(self, p);
    // A pop-up figure is drawn up or down: its stand-in is dead while it lies flat.
    if (p.figureTarget) {
      self.people[p.id].setLocalScale(pc.Vec3.ZERO);
      drawFigureTarget(self, p, self.drawTick(g, alpha));
      continue;
    }
    // Training reserves inactive actors for other stations, and a wave's men wait to come up (src/hold-line.ts).
    if (
      p.away ||
      g.mission?.asleep?.includes(p.id) ||
      (mapTraits(g.map).practice && p.id !== self.localPlayerId && p.hp <= 0 && p.deaths === 0)
    ) {
      self.people[p.id].setLocalScale(pc.Vec3.ZERO);
      continue;
    }
    // A straw sack on its frame stands where the bayonet lane's stand-in is.
    if (p.strawDummy) {
      self.people[p.id].setLocalScale(pc.Vec3.ZERO);
      self.drawStrawDummy(p, self.drawTick(g, alpha));
      continue;
    }
    const visible = visualWeapon(p, self.drawTick(g, alpha));
    refitSoldier(self, p, visible);
    // A tank's crew are out of sight inside it.
    if (p.tank !== undefined && p.hp > 0) {
      self.people[p.id].setLocalScale(pc.Vec3.ZERO);
      continue;
    }
    // The predicted soldier runs a round trip ahead of the last snapshot, more
    // than 2 m at a sprint on a slow link; measured from the last snapshot
    // that read as a teleport every frame and threw away the hand-over
    // easing, so the landing after a drop snapped instead of gliding. It
    // is measured from where the soldier was last drawn instead.
    const handover = self.localHandover,
      fromDrawn = p === predicted && !!handover.source,
      e = self.people[p.id],
      previous = self.previous[p.id] ?? p,
      teleported = fromDrawn
        ? Math.hypot(handover.last.x - p.x, handover.last.z - p.z) > 2
        : Math.hypot(previous.x - p.x, previous.z - p.z) > 2;
    let x = teleported ? p.x : previous.x + (p.x - previous.x) * blend,
      y = teleported ? p.y : previous.y + (p.y - previous.y) * blend,
      z = teleported ? p.z : previous.z + (p.z - previous.z) * blend;
    // Co-op, next snapshot late: other soldiers carry on along their last
    // move for up to one snapshot gap instead of standing still
    // (CoopClient.lead); the late snapshot picks them up from there.
    if (self.soldierLead > 0 && p.id !== g.localPlayerId && p.hp > 0 && !teleported) {
      x += (p.x - previous.x) * self.soldierLead;
      z += (p.z - previous.z) * self.soldierLead;
      if (!p.fall && !p.hop) y += (p.y - previous.y) * self.soldierLead;
    }
    if (p.id === g.localPlayerId)
      ({ x, y, z } = self.easeLocalHandover(predicted ? "predicted" : "server", { x, y, z }, teleported || p.hp <= 0, dt));
    const rig = self.soldiers[p.id],
      tick = self.drawTick(g, alpha);
    if (p.chute !== undefined || self.parachutes.has(p.id))
      drawParachute(
        self,
        p.id,
        p.chute !== undefined && p.hp > 0 ? { x, y, z } : undefined,
        canopySince(tick, p.chute ?? 0, g.mission?.tally[`cord${p.id}`]),
      );
    let gameYaw = p.mantle ? mantleBodyYaw(p.mantle, p.yaw, tick) : p.yaw;
    // Into or out of a patrol car: a short step instead of a jump cut.
    const carFrame = self.carStep(g, p, rig, { x, y, z, yaw: gameYaw }, tick);
    if (carFrame) ({ x, y, z, yaw: gameYaw } = carFrame);
    const yaw = (-gameYaw * 180) / Math.PI;
    const gesture = gestureFor(p, tick);
    rig.bounds?.center.set(x, y + 1, z);
    // Far enough away, a living soldier is drawn as a stand-in and its
    // jointed model is hidden and left alone (src/soldier-standins.ts).
    const standKey = `${p.team}|${self.actorKits.get(p.id)}`;
    if (
      !gesture &&
      self.distantSoldiers &&
      p.id !== self.localPlayerId &&
      p.hp > 0 &&
      rig.alive &&
      !p.unarmed &&
      p.mountedGun === undefined &&
      p.sidecar === undefined &&
      !p.slide &&
      !p.downed &&
      !p.tending &&
      !p.carrying &&
      !p.horse &&
      !p.prone &&
      !carriers.has(p.id) &&
      // A man just hit is drawn in full, so he is seen to flinch from any range.
      !struckMen.has(p.id) &&
      standInDue(Math.hypot(x - eye.x, y + 1 - eye.y, z - eye.z), !!rig.standIn, zoomed, self.standInDistance) &&
      // One kit's stand-in is baked a frame (each takes some 5 ms); soldiers
      // of the other kits stay fully modelled until their turn.
      (self.distantSoldiers.has(standKey) || self.standInBaked !== self.drawCount)
    ) {
      if (!self.distantSoldiers.has(standKey)) {
        self.standInBaked = self.drawCount;
        self.bakeStandIn(p, standKey);
      }
      if (!rig.standIn) {
        rig.standIn = true;
        rig.gait = { phase: rig.phase, x, z, crouch: rig.crouch, amplitude: Math.min(1, rig.motion) };
        // The hidden model is also put far below the field: collapsed in
        // place, its thousands of triangles would all land on one spot of
        // the screen, while out of view the GPU drops them before drawing.
        e.setLocalScale(0, 0, 0);
        e.setPosition(x, -10000, z);
      }
      const swing = advanceGait(rig.gait!, x, z, p.crouched, dt);
      self.distantSoldiers.add(standKey, x, y, z, yaw, swing, rig.gait!.crouch, crouchRules.drop);
      self.cloaks?.standIn(
        p.id,
        standKey,
        x,
        y,
        z,
        yaw,
        rig.gait!.amplitude * standInRules.runSpeed,
        swing,
        crouchRules.drop * rig.gait!.crouch,
      );
      continue;
    }
    let woke = false;
    if (rig.standIn) {
      rig.standIn = false;
      rig.gait = undefined;
      rig.placed = undefined;
      rig.owedSeconds = 0;
      if (p.hp > 0) e.setLocalScale(1, 1, 1);
      woke = true;
    }
    // Posing a soldier re-derives every one of its parts' transforms, which is
    // the largest per-frame cost of a big battle. Soldiers the camera cannot
    // see are posed one frame in four, and distant ones every other frame;
    // the time skipped is owed to the next pose, so nothing runs slow.
    const { every, inView } = soldierCadence(
      p.id === self.localPlayerId || p.hp <= 0 || !rig.alive,
      x - eye.x,
      y + 1 - eye.y,
      z - eye.z,
      look,
      zoomed,
    );
    rig.owedSeconds = (rig.owedSeconds ?? 0) + dt;
    const pose = gesture || woke || struckMen.has(p.id) || every === 1 || (self.drawCount + p.id) % every === 0;
    // A soldier in view moves every frame, so a runner never judders. One
    // standing still keeps its transforms: moving the root would mark every
    // part for recalculation.
    if (pose || inView) {
      const placed = (rig.placed ??= { x: NaN, y: NaN, z: NaN, yaw: NaN });
      if (placed.x !== x || placed.y !== y || placed.z !== z) {
        e.setPosition(x, y, z);
        placed.x = x;
        placed.y = y;
        placed.z = z;
      }
      if (placed.yaw !== yaw) {
        e.setEulerAngles(0, yaw, 0);
        placed.yaw = yaw;
      }
    }
    if (!pose) continue;
    if (rig.supportRest) {
      rig.supportHand.setLocalPosition(rig.supportRest.at);
      rig.supportHand.setLocalRotation(rig.supportRest.rotation);
      rig.supportRest = undefined;
    }
    const owed = rig.owedSeconds;
    rig.owedSeconds = 0;
    if (p.hp > 0) {
      if (e.getLocalScale().x !== 1) e.setLocalScale(1, 1, 1);
      rig.deathAt = null;
      rig.remnantCreated = false;
      rig.fallReady = undefined;
      rig.downAtRange = false;
      rig.settled = false;
      rig.deathStyle = undefined;
      rig.deathFrom = undefined;
      // Just put down: he falls from the shape he was last drawn in.
      const downed = visible.downed;
      if (!downed) rig.downedFrom = undefined;
      else if (!rig.downedFrom && tick - downed.since < downedFallRules.ticks / 2)
        rig.downedFrom = { ...jointPose(rig), since: downed.since, prone: rig.lowPose === "front" };
      rig.lowPose = downed
        ? tick - downed.since >= downedFallRules.ticks / 2
          ? "back"
          : rig.downedFrom?.prone
            ? "front"
            : undefined
        : proneAmount(visible, tick) > 0.5
          ? "front"
          : undefined;
      self.visualWork.delete(`casualty:${p.id}`);
      self.pendingCasualties.delete(p.id);
      self.animateSoldier(visible, x, z, owed, tick, gesture);
      const grounded =
        visible.downed || visible.tending || visible.carrying || visible.dash || proneAmount(visible, tick) > 0
          ? self.poseCasualtyCare(g, visible, rig, tick, owed)
          : false;
      if (visible.downed) jolt(rig, struckMen.jolt(p.id, tick));
      showRifle(rig, p.mountedGun === undefined && !grounded);
      if (carriers.has(p.id) && !visible.downed) self.poseFlagCarry(rig);
      else if (p.sidecar !== undefined) self.poseCarHands(g, p, rig);
      else if (visible.slung && !grounded && !visible.tending && !visible.mantle && proneAmount(visible, tick) === 0)
        poseSlung(self, rig, visible, tick);
      if (rig.carFrame) self.poseCarStep(rig, rig.carFrame);
      self.applyModelDetail(p, rig);
      self.poseGasMask(rig, maskProgress(p, tick));
      poseIronPlate(self, rig, armoured(p));
      poseHead(visible, rig, tick, owed, (gameYaw * 180) / Math.PI, visible.tending ? g.players[visible.tending.target] : undefined);
    } else {
      if (rig.deathAt === null) {
        rig.deathAt = tick;
        rig.deathStyle ??= deathStyle(self.deathCauses?.get(p.id));
        self.soldierStats.collapses++;
      }
      rig.alive = false;
      // The weapon in hand fell on its own (src/weapon-drops.ts).
      showRifle(rig, !p.weaponDropped);
      if (!rig.remnantCreated) {
        e.setLocalScale(pc.Vec3.ONE);
        self.queueCasualty(p);
      }
      const pending = self.pendingCasualties.has(p.id);
      // A distant body lies where it fell for as long as a ragdoll would last.
      const down = !!rig.downAtRange && tick - rig.deathAt < casualtyRules.lifetime * 30;
      e.setLocalScale(pending || down ? pc.Vec3.ONE : pc.Vec3.ZERO);
      if (pending || down) {
        self.poseDeathFall(p, rig, tick - rig.deathAt, down);
        jolt(rig, struckMen.jolt(p.id, tick));
      }
    }
  }
  self.drawRearFigures(g, eye);
  self.drawStretchers(g);
  self.drawCasualties(dt);
  self.drawSettled();
  self.distantSoldiers?.end();
  const objectiveRevision = g.map.destruction?.terrainRevision ?? 0;
  const changedSince = self.objectiveTerrainRevision !== objectiveRevision;
  // Only rings a terrain change reaches are laid again (src/terrain-changes.ts).
  const terrainChanges = changedSince ? terrainChangesSince(g.map.destruction, self.objectiveTerrainRevision) : undefined;
  const shown = shownFlags(g);
  for (let i = 0; i < self.rings.length; i++) {
    const s = shown[i],
      positionObjectives =
        changedSince && (!terrainChanges || nearTerrainChange(terrainChanges, s.x, s.z, dominationRules.radius, terrainResolution + 1)),
      // Coloured from the player's side: their own flags blue, the enemy's red.
      state: FlagState = s.contested ? "contested" : s.owner ? hue(g, s.owner) : "neutral",
      // Domination flags are dyed cloth over a worn painted ring; other modes keep a bright beacon.
      flags = g.scoring === "domination",
      c = flags ? flagColor(state, self.map) : beaconColors[state],
      // Attack and defend: a ring that cannot change hands now fades to grey.
      ringColor = flagStatus(g, i) !== "open" ? lockedRingColor : flags ? flagRingColor(state, self.map) : c;
    const root = self.rings[i];
    if (g.scoring === "domination" && positionObjectives) {
      const water = self.map.fort && s.y === 0 && inFortRect(s, self.map.fort.water) ? self.map.fort.waterHeight : 0;
      root.setPosition(s.x, (s.y ?? groundHeight(s.x, s.z, self.map)) + water + 0.04, s.z);
    }
    for (const child of root.children) {
      const e = child as pc.Entity;
      // A render component built from its own mesh instances ignores `material`,
      // so the cloth's instance is dyed directly.
      if (e.name === "flag cloth") e.render!.meshInstances[0].material = self.flagMaterial(c);
      else if (e.name === "boundary ring") e.render!.meshInstances[0].material = self.material(ringColor);
      else if (e.name !== "flagpole" && e.name !== "boundary") e.render!.material = self.material(c);
      if (g.scoring === "domination" && positionObjectives && e.name === "boundary") {
        const local = e.getLocalPosition();
        const point = {
          x: s.x + local.x,
          z: s.z + local.z,
          // A deck flag's ring lies on the deck around it, and gaps over open drops.
          y:
            s.y !== undefined
              ? supportHeight(s.x + local.x, s.z + local.z, g.map, s.y + 0.23, 0.45)
              : // A ring in a flooded crater lies on the water.
                Math.max(groundHeight(s.x + local.x, s.z + local.z, g.map), floodSurface(s.x + local.x, s.z + local.z, g.map) ?? -Infinity),
        };
        const surface =
          self.map.fort && s.y === 0 && inFortRect(point, self.map.fort.water) ? Math.max(point.y, self.map.fort.waterHeight) : point.y;
        e.setLocalPosition(local.x, surface - root.getPosition().y + 0.04, local.z);
        // Strips over open drops are left out of the ring's mesh.
        if (g.drawRules.flagContains(point, s)) e.tags.remove("gap");
        else e.tags.add("gap");
      }
    }
    if (g.scoring === "domination" && positionObjectives) self.drawRing(root);
  }
  self.objectiveTerrainRevision = objectiveRevision;
  self.ctfMarkers.draw(g, overview);
  drawAidPosts(self, g);
  const p = predicted ?? g.localPlayer,
    watched =
      p.hp <= 0 && !overview && self.spectating !== null && g.players[self.spectating]?.hp > 0 ? g.players[self.spectating] : undefined,
    gun = g.drawRules.mountedGun(p),
    crewed = p.hp > 0 && !overview ? g.drawRules.crewTank(p) : undefined,
    firstPerson = (firstPersonView(p, true) || !!gun) && !overview && !watched && !crewed,
    deathView = p.hp <= 0 && !overview && !watched ? self.deathView : null,
    baseView = deathView ?? gun ?? (watched ? watchedLook(self, watched, dt) : weaponAim(p)),
    view = {
      yaw: baseView.yaw + (overview || firstPerson || deathView ? 0 : self.cameraReaction.yaw),
      pitch: baseView.pitch + (overview || firstPerson || deathView ? 0 : self.cameraReaction.pitch),
    },
    d = p.hp <= 0 ? 3.5 : p.command.aim ? 2.5 : 4,
    dir = {
      x: Math.sin(view.yaw) * Math.cos(view.pitch),
      y: Math.sin(view.pitch),
      z: -Math.cos(view.yaw) * Math.cos(view.pitch),
    };
  const visual = self.people[watched?.id ?? g.localPlayerId].getPosition();
  // Down and bleeding (src/downed.ts), the eye is near the ground.
  const lying = (watched ?? p).downed;
  const flat = proneAmount(watched ?? p, self.drawTick(g, alpha) + 1);
  // It goes down with the body, from wherever it was when he was hit.
  const eyeTick = self.drawTick(g, alpha),
    living = !watched && self.livingEye;
  if (!lying) self.downedEye = undefined;
  else if (self.downedEye?.since !== lying.since)
    self.downedEye = {
      since: lying.since,
      drop: living ? Math.max(0, Math.min(proneRules.drop, 1.65 - (living.y - living.ground))) : 0,
    };
  const downed = lying ? downedFallDrop(eyeTick - lying.since) : 0;
  const cameraDrop = lying
    ? self.downedEye!.drop + (downedDrop - self.downedEye!.drop) * downed
    : flat > 0
      ? crouchRules.drop + (proneRules.drop - crouchRules.drop) * flat
      : crouchRules.drop *
        (firstPerson
          ? (self.soldiers[g.localPlayerId].carFrame?.seated ??
            // Going down into a slide, the eye sinks rather than drops.
            Number(p.crouched) * (p.dash ? Math.min(1, (self.drawTick(g, alpha) + 1 - p.dash.startTick) / 5) : 1))
          : self.soldiers[watched?.id ?? g.localPlayerId].crouch);
  // A tank commander looks on from behind and above the hull.
  // The eye rides with the hull: it trails a moment behind as the tank
  // moves, bobs with its springs and shudders with the engine.
  const ride = crewed ? self.tankView?.rideOf(crewed.id) : undefined;
  const tankEye = crewed ? tankCamera(self.tankFollow(crewed, alpha, ride?.heave ?? 0), view.yaw, view.pitch) : undefined;
  if (!crewed) self.tankLag = undefined;
  // A raised periscope rifle lifts the eye to its top mirror.
  const raised = firstPerson && !gun ? periscopeLift(p) : 0;
  const pivot =
      tankEye?.pivot ??
      (gun ? gunnersEye(gun, self.drawTick(g, alpha)) : { x: visual.x, y: visual.y + 1.65 - cameraDrop + raised, z: visual.z }),
    desired = tankEye?.desired ?? {
      x: visual.x - dir.x * d + Math.cos(view.yaw) * 0.65,
      y: visual.y + 2.5 - cameraDrop - dir.y * d,
      z: visual.z - dir.z * d + Math.sin(view.yaw) * 0.65,
    },
    f = firstPerson ? 0 : self.ray(pivot, desired) * 0.95;
  const pos = new pc.Vec3(pivot.x + (desired.x - pivot.x) * f, pivot.y + (desired.y - pivot.y) * f, pivot.z + (desired.z - pivot.z) * f);
  self.camera.setPosition(pos);
  self.camera.lookAt(pos.x + dir.x * 20, pos.y + dir.y * 20, pos.z + dir.z * 20);
  // In an aeroplane: from his seat in her, wherever she has carried it by now.
  const flight = overview ? undefined : self.flightView,
    // Both guns are the machine's own: their kick never moves the sights (src/missions/dawn-patrol.ts).
    gaze = flight?.mouse ?? view,
    seated = !!flight?.look(self.camera, g.mission, p.id, gaze, self.drawTick(g, alpha), battleFxSettings.shake),
    // At the gun of the two-seater over the field.
    aloft = !!p.aloft && !overview && self.eyePlane,
    // On a horse: from the saddle, or from behind him.
    charge = self.chargeView,
    riding =
      !!charge &&
      !overview &&
      charge.look(
        {
          mission: g.mission,
          tick: self.drawTick(g, alpha),
          camera: self.camera,
          own: p,
          first: firstPerson,
          shake: battleFxSettings.shake,
          dt,
        },
        visual,
        view,
      );
  if (aloft) aloft.look(self.camera, g.mission, view, self.drawTick(g, alpha), battleFxSettings.shake);
  // Lying wounded, the view lists to one side; going down, it nods to the
  // ground as the knees give and tips back as he lands.
  const list = lying && firstPerson && !watched ? -7 * downed : 0;
  if (list) self.camera.rotateLocal(battleFxSettings.shake ? -9 * Math.sin(downed * Math.PI * 2) * (1 - downed * 0.4) : 0, 0, list);
  // The player's own death, from the eye (src/death-sequence.ts).
  const dying = !overview && !watched && !self.reviewCamera && !self.filmCamera ? self.deathCamera(g, p, visual, alpha) : false;
  if (!dying) {
    self.deathFrame = null;
    if (self.localCorpse && self.casualties.includes(self.localCorpse)) self.localCorpse.entity.enabled = true;
  }
  if (!watched) self.watchedLook = undefined;
  if (p.hp > 0 && !overview)
    self.livingEye = { x: pivot.x, y: pivot.y, z: pivot.z, yaw: view.yaw, pitch: view.pitch, roll: list, ground: visual.y };
  // Render review only: a fixed camera anywhere, for overviews of the map.
  if (self.reviewCamera) {
    const { eye, target } = self.reviewCamera;
    self.camera.setPosition(eye.x, eye.y, eye.z);
    self.camera.lookAt(target.x, target.y, target.z);
  }
  // Climbing out, the eye glances down at the ledge the hands go to, then
  // comes back up as the body goes over (no aim is possible mid-climb).
  if (firstPerson && p.mantle && p.hp > 0 && !self.reviewCamera)
    self.camera.rotateLocal(-mantleGlance(p.mantle, self.drawTick(g, alpha)), 0, 0);
  // Sliding, the view leans back onto the hip (a roll about the aim, so shots are true).
  if (firstPerson && p.hp > 0 && p.dash && !self.reviewCamera && battleFxSettings.shake)
    self.camera.rotateLocal(0, 0, 6 * slideLean(p, self.drawTick(g, alpha) + 1));
  // Recoil is authoritative in weaponAim. Cosmetic blast angles cannot move
  // the first-person sight away from the direction used by the simulation.
  if (!overview && !firstPerson && !deathView && !dying) self.camera.rotateLocal(0, 0, self.cameraReaction.roll);
  // Inside a tank: the hull's roll comes through, the main gun kicks the
  // view, and the engine shakes it a little, harder under load.
  if (ride && !self.reviewCamera) {
    const time = (self.drawTick(g, alpha) + 1) / 30,
      shake = battleFxSettings.shake ? 1 : 0.3;
    self.camera.rotateLocal(-ride.recoil * 1.6 * shake, 0, ride.roll * 25 + Math.sin(time * 41) * ride.shudder * 6 * shake);
    self.camera.translateLocal(
      Math.sin(time * 53) * ride.shudder * 0.4 * shake,
      Math.sin(time * 67 + 1) * ride.shudder * 0.6 * shake,
      ride.recoil * 0.35 * shake,
    );
  }
  // A shot jolts the eye back and rolls the view about its own axis; the
  // centre of the sight stays on the line the round takes.
  if (firstPerson && p.hp > 0) {
    const feel = gun ? recoilFeel.emplaced : (feelFor(p) ?? recoilFeel.rifle);
    const last = gun ? gun.lastShotAt : p.lastShotAt,
      age = (self.drawTick(g, alpha) - last) / 30;
    const kick = age >= 0 ? Math.exp(-20 * age) : 0;
    if (kick > 0.002) {
      const buzz = feel.buzz ? recoilBuzz(gun ? gun.lastShotAt : p.recoilShots, p.id) : 1;
      self.camera.translateLocal(0, kick * feel.jolt * 0.15 * buzz, kick * feel.jolt);
      self.camera.rotateLocal(0, 0, kick * feel.roll * buzz);
    }
  }
  // A near blast shakes the eye: a jolt of position and roll only, so the
  // centre of a first-person sight stays on the simulation's aim line.
  const tremor =
    overview || self.reviewCamera || !battleFxSettings.shake
      ? 0
      : Math.max(
          self.battleFxView?.core.tremor(pos) ?? 0,
          self.map.fort ? thumpShake(self.drawTick(g, alpha) + 1, pos, g.standTo) * 0.3 : 0,
        );
  if (tremor > 0.01) {
    const t = (self.drawTick(g, alpha) + 1) / 30,
      n = (k: number) => Math.sin(t * 61 + k) * 0.6 + Math.sin(t * 37.3 + k * 2.1) * 0.4;
    self.camera.translateLocal(n(1) * tremor * 0.09, n(2) * tremor * 0.12, n(3) * tremor * 0.05);
    self.camera.rotateLocal(0, 0, n(4) * tremor * 1.6);
  }
  // Knocked down by a blast: the eye drops and rolls, then comes back up.
  if (firstPerson && self.knock > 0.01 && !overview) {
    self.camera.translateLocal(0, -0.45 * self.knock, 0);
    self.camera.rotateLocal(-4 * self.knock, 0, 9 * self.knock);
  }
  self.camera.camera!.projection = pc.PROJECTION_PERSPECTIVE;
  const bareFov = crewed
    ? 65 + (ride?.recoil ?? 0) * 6
    : p.hp <= 0
      ? 70 - 15 * (deathView?.zoom ?? 0)
      : 70 +
        ((!gun && scoped(p) ? scopeFov : !gun && periscopeRaised(p) ? periscopeRules.fov : 50) - 70) *
          (gun ? Number(p.command.aim) : aimBlend(p, self.drawTick(g, alpha)));
  // Field glasses follow their own raise, so the zoom arrives with the lenses.
  if (self.glasses > 0 && firstPerson) self.camera.camera!.fov = bareFov + (glassesFov - bareFov) * self.glasses;
  else self.camera.camera!.fov += (bareFov - self.camera.camera!.fov) * (1 - Math.exp(-16 * dt));
  self.camera.camera!.nearClip = firstPerson || (dying && (self.deathFrame?.lift ?? 1) < 0.5) ? 0.04 : 0.08;
  self.applyMatchLight(g, alpha);
  applyDusk(self, g, alpha, dt);
  if (overview) {
    // Opt-in observer view for reviewing whole-map layouts and bot routes.
    self.camera.camera!.projection = pc.PROJECTION_ORTHOGRAPHIC;
    self.camera.camera!.orthoHeight = self.map.depth / 2 + 5;
    self.camera.setPosition(0, 100, 0);
    self.camera.setEulerAngles(-90, 0, 0);
    self.app.scene.fog.type = "none";
    self.overviewLook();
  }
  self.drawFirstPerson(visualWeapon(p, self.drawTick(g, alpha)), self.drawTick(g, alpha), dt, gestureFor(p, self.drawTick(g, alpha)));
  if (self.firstPersonRig && ((scoped(p) && sighted(p, g.tick, true)) || periscopeRaised(p))) self.firstPersonRig.root.enabled = false;
  if (self.firstPersonRig && (overview || gun || crewed)) self.firstPersonRig.root.enabled = false;
  // At a mounted machine gun the gunner sees his own hands on it.
  const mounted = firstPerson && p.hp > 0 && self.firstPersonRig && gunnersGun(self, g, p, gun);
  if (mounted) drawGunnerHands(self, self.firstPersonRig!, mounted, dt);
  if (self.firstPersonRig && (self.glasses > 0.5 || seated || riding)) self.firstPersonRig.root.enabled = false;
  if (self.firstPersonRig && self.filmCamera && !overview) self.firstPersonRig.root.enabled = false;
  self.ctfMarkers.placeView(g, self.viewStaffFrame(), self.firstPersonRig?.flagBob);
  const film = overview ? null : self.filmCamera;
  if (film) {
    self.camera.camera!.projection = pc.PROJECTION_PERSPECTIVE;
    self.camera.setPosition(film.x, film.y, film.z);
    self.camera.lookAt(film.tx, film.ty, film.tz);
    self.camera.camera!.fov = film.fov;
    self.camera.camera!.nearClip = 0.08;
    if (self.firstPersonRig) self.firstPersonRig.root.enabled = false;
  }
  // His own body is there to see when the picture is of him.
  if (firstPerson && !(film && scene)) self.people[self.localPlayerId].setLocalScale(pc.Vec3.ZERO);
  if (flight) {
    for (const q of g.players) if (q.aloft) self.people[q.id].setLocalScale(pc.Vec3.ZERO);
    const drawn = self.drawTick(g, alpha);
    flight.draw({
      now: g.tick,
      gunner(id) {
        const man = g.players[id];
        if (!man) return undefined;
        const { yaw, pitch } = id === p.id ? gaze : man;
        return {
          yaw,
          pitch,
          drum: man.reloadAt ? Math.max(0, Math.min(1, 1 - (man.reloadAt - drawn) / weaponProfile(man).reloadTicks)) : undefined,
        };
      },
      mission: g.mission,
      projectiles: g.projectiles,
      camera: self.camera,
      core: self.battle().core,
      tick: drawn,
      dt,
      // From outside, both of them are in their seats.
      local: self.reviewCamera || self.filmCamera ? -1 : p.id,
      look: gaze,
      shake: battleFxSettings.shake,
    });
    self.camera.camera!.nearClip = 0.08;
    // The observer's own hands on his gun, now that she has carried it to where it is.
    const gunnery = p.hp > 0 && flight.rearGun;
    if (gunnery && self.firstPersonRig) drawGunnerHands(self, self.firstPersonRig, gunnery, dt);
  } else self.drawProjectiles(g, alpha);
  if (self.eyePlane) drawEyePlane(self, g, view, alpha, dt);
  if (charge) {
    for (const q of g.players)
      if (q.hp > 0 && (q.horse || q.behind !== undefined || q.thrown !== undefined)) self.people[q.id].setLocalScale(pc.Vec3.ZERO);
    charge.draw({
      mission: g.mission,
      players: g.players,
      at: (id) => self.people[id].getPosition(),
      own: p,
      local: p.id,
      eyes: firstPerson && !self.reviewCamera && !self.filmCamera,
      first: riding && firstPerson && !!p.horse && !self.reviewCamera && !self.filmCamera,
      camera: self.camera,
      core: self.battle().core,
      tick: self.drawTick(g, alpha),
      dt,
    });
  }
  drawScopeGlints(self, g, alpha);
  self.drawGrenades(g, alpha);
  self.drawArtillery(g, alpha);
  self.drawSmoke(g, alpha);
  self.drawEnvironmentEffects(dt);
  // Rooms wait for a frame without other heavy work, but not for ever.
  if ((self.relightDue.size || self.relightQueue.length) && (!self.relightWaited || self.relightWaited > relightRules.mostWait)) {
    self.relightWaited = 0;
    self.relightRooms(g.tick);
  }
  if (self.map.destruction?.failing || self.kitCollapseView) {
    const collapseStart = battlePerformance.begin();
    self.kitCollapse.update(dt, g.tick, self.timeAlpha(alpha));
    battlePerformance.end("kitCollapse", collapseStart);
  }
  self.drawBackdrop(g, alpha);
  self.drawCampSmoke(g, alpha);
  if (!flight) self.drawSkyLife(g, alpha, dt, overview);
  self.drawAtmosphere(g, alpha);
  if (self.raining && self.rainView && !overview) {
    const rainStart = battlePerformance.begin(),
      seconds = (self.drawTick(g, alpha) + 1) / 30;
    self.rainView.draw(
      self.camera.getPosition(),
      self.camera.right,
      self.camera.up,
      seconds,
      floodAt(self.drawTick(g, alpha) + 1 - g.rainSince),
      rainIntensity(seconds),
      dt,
    );
    battlePerformance.end("rain", rainStart);
  }
  if (self.map.fort && self.app.graphicsDevice) fortKit().drawFortGloom(self, self.drawTick(g, alpha) + 1, overview);
  if (fortSiegeOn(self.map) && !overview && self.app.graphicsDevice) {
    const siegeStart = battlePerformance.begin();
    self.drawFortSiege(self.drawTick(g, alpha) + 1, g.standTo, g.lampsOut);
    battlePerformance.end("siege", siegeStart);
  }
  if (heatAndSeaOn(self.map) && !overview && self.app.graphicsDevice) {
    const heatStart = battlePerformance.begin();
    (self.heatView ??= new HeatSeaView(self.app, self.mapRoot, self.map, self.quality)).draw(
      self.camera.getPosition(),
      self.camera.right,
      self.camera.up,
      self.camera.forward,
      (self.drawTick(g, alpha) + 1) / 30,
      self.look.sky.glow,
    );
    battlePerformance.end("heat", heatStart);
  }
  self.drawGroundScatter(overview);
  if (g.gas.clouds.length || self.gasView)
    (self.gasView ??= self.createGasView()).draw(g, self.timeAlpha(alpha), self.camera.getPosition(), self.quality);
  if (self.map.night || self.dusk) self.drawNight(g, alpha);
  self.drawWeaponHeat(g, dt);
  for (const fx of self.effects) {
    fx.life -= dt;
    const size = fx.life * 0.7;
    fx.e.setLocalScale(size, size, size);
  }
  self.effects = self.effects.filter((fx) => {
    if (fx.life > 0) return true;
    fx.e.destroy();
    return false;
  });
  const effectStart = battlePerformance.begin();
  self.weaponFx?.draw(dt, self.camera.getPosition(), self.camera.right, self.camera.up);
  if (g.fires.list.length) {
    const wind = self.wind,
      pace = 0.4 + 2.2 * driftSpeed(wind.strength),
      sites = self.fireSites;
    sites.length = 0;
    for (const f of g.fires.list) sites.push({ id: f.id, x: f.x, y: f.y, z: f.z, ...fireLook(f, g.tick) });
    self.battle().core.timber(sites, dt, { x: wind.dir.x * pace, z: wind.dir.z * pace });
  }
  // The Zeppelin raid's opening: Archie bursting round the airship while
  // the match stands to (src/flak.ts).
  if (self.map.sky && g.standTo > 0) {
    const tick = self.drawTick(g, alpha) + 1;
    if (tick < self.flakSeen) self.flakSeen = -1;
    for (const b of flakBursts(self.flakSeen + 1e-6, tick, g.standTo)) self.battle().core.flak(b, b.seed);
    self.flakSeen = tick;
  }
  if (self.map.zeppelin && !overview) self.drawZeppelinRaid(g, alpha, dt);
  if (self.battleFxView) {
    const wind = self.wind,
      pace = 0.4 + 2.2 * driftSpeed(wind.strength);
    // What the camera sees at one metre, a tenth wider in case the window has just changed shape.
    const { fov, aspectRatio } = self.camera.camera!,
      y = Math.tan((fov * Math.PI) / 360) * 1.1;
    self.battleFxView.draw(
      dt,
      self.camera.getPosition(),
      self.camera.right,
      self.camera.up,
      { x: wind.dir.x * pace, z: wind.dir.z * pace },
      overview ? undefined : { x: y * aspectRatio, y },
    );
  }
  battlePerformance.end("weaponEffects", effectStart);
  if (!self.map.sky && self.blobsOn) self.drawContactBlobs(g);
  const cloakStart = battlePerformance.begin();
  self.cloaks?.frame(dt);
  battlePerformance.end("cloaks", cloakStart);
}

export function drawGroundScatter(self: Renderer, overview: boolean) {
  if (!self.app.graphicsDevice || !self.groundScatterOn) return;
  const start = battlePerformance.begin();
  let view = self.groundScatter;
  if (!view || view.map !== self.map || view.quality !== self.quality) {
    view?.destroy();
    view = self.groundScatter = new GroundScatterView(
      self.app,
      self.app.root,
      self.map,
      self.quality,
      self.scatterMaterial(),
      foliageMaterial(self),
    );
  }
  const eye = self.camera.getPosition();
  // A filmed camera high over the field (the match intro's flight) sees
  // none of it: building chunks under a fast camera only costs frames.
  const aloft = !!self.filmCamera && !self.map.sky && eye.y - groundHeight(eye.x, eye.z, self.map) > 7;
  view.root.enabled = !overview && !aloft;
  if (!overview && !aloft) view.update(eye.x, eye.y, eye.z, self.scatterBudget);
  battlePerformance.end("groundScatter", start);
  battlePerformance.gauge("groundScatter", view.drawn());
}

// The two-seater over the field, her gunner's own hands on his gun when he is at this screen.
function drawEyePlane(self: Renderer, g: RenderScene, view: { yaw: number; pitch: number }, alpha: number, dt: number) {
  const man = g.players.find((q) => q.aloft && q.hp > 0),
    tick = self.drawTick(g, alpha),
    own = man?.id === self.localPlayerId && !self.reviewCamera && !self.filmCamera;
  if (man) self.people[man.id].setLocalScale(pc.Vec3.ZERO);
  self.eyePlane!.draw({
    mission: g.mission,
    core: self.battle().core,
    tick,
    dt,
    look: own ? view : { yaw: man?.yaw ?? 0, pitch: man?.pitch ?? 0 },
    drum: man?.reloadAt ? Math.max(0, Math.min(1, 1 - (man.reloadAt - tick) / weaponProfile(man).reloadTicks)) : undefined,
    eye: own ? self.camera : undefined,
  });
  const hands = own && self.eyePlane!.rearGun;
  if (hands && self.firstPersonRig) drawGunnerHands(self, self.firstPersonRig, hands, dt);
}
