// Shader warm-up: everything a battle draws, drawn once before it begins.
import * as pc from "playcanvas";
import { behind, type Work } from "../engine/sliced-work";
import { foundWeapon } from "../close-quarters";
import { rehearseFall } from "../ragdoll";
import type { Renderer } from "../rendering";
import { prepareStandIns, type buildCasualty } from "./casualties";
import { debrisView, warmBreakage } from "./destruction";
import { DroppedWeapons, droppedShape, type WeaponCarried } from "./dropped-weapons";
import { warmGuns } from "./emplacements";
import { airshipKit } from "./map-models";
import type { RenderScene } from "./scene";
import { batteries } from "./frame";
import { standInSky } from "../engine/render/light-bake";
import { warmGunnerPlane } from "./gunner-plane";
import { allDrawn, type PendingShader } from "../engine/render/quiet-moment";
import { ShaderShare } from "../engine/render/shader-share";
import { groundToFallOn } from "./shaped-ground";
import { standInKit } from "./shared";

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
  if (self.gathersShaders) yield* askForMapShaders(self);
  yield* self.resetSteps(g);
  self.patientShaders = patient;
  // Weapon and battle effects: build their sprite sheets now rather than on
  // the first shot, and let their materials compile in the draw below.
  self.fx();
  yield "weapon effects";
  self.battle();
  yield "battle effects";
  if (g.tanks?.list.length) {
    const tracks = self.tanks().warmTracks(g.tanks.list.map((t) => t.model));
    if (self.afterwards) self.afterwards.set("tank tracks", tracks);
    else yield* tracks;
  }
  // Broken kit buildings show surfaces (brick, plaster, floorboards…) the
  // intact village may not: bake them now, not on the first shell to land.
  yield* self.prepareBreakageSurfaces();
  const falls = g.players.find(({ id }) => id !== self.localPlayerId && self.soldiers[id]);
  if (falls) {
    groundToFallOn(self, falls);
    yield* rehearseFall(self.terrainPhysics.world, self.map, self.ragdollPose(falls).parts, falls);
  }
  // What a man carried in his hands, and what some have slung or find on the ground besides.
  const found = (["shotgun", "smg", "club"] as const).map((kind): WeaponCarried => ({ owner: -1, weapon: foundWeapon(kind) }));
  const lying: WeaponCarried[] = [...(g.weaponDrops?.list ?? []), ...found];
  for (const drop of lying) {
    droppedShape(self, drop);
    yield "weapons on the ground";
  }
  self.skyLife();
  yield* batteries(self).ready(g);
  yield "field guns";
  self.drawEmplacements(g);
  yield "first drawing";
  self.draw(g, 1, 0, false);
  yield "first drawing";
  if (self.sidecarView) yield* self.sidecarView.warmWrecks(g.sidecars.list);
  if (self.afterwards) self.afterwards.set("stand-ins", prepareStandIns(self, g));
  else yield* prepareStandIns(self, g);
  // The plants around the camera, a few at a time.
  self.scatterBudget = 15;
  try {
    for (let i = 0; i < 4; i++) {
      self.drawGroundScatter(false);
      yield "ground scatter";
    }
  } finally {
    self.scatterBudget = 1.5;
  }
  debrisView(self)?.warm();
  const ahead = self.camera.getPosition().clone().add(self.camera.forward.clone().mulScalar(warmAhead));
  const clearBreakage = warmBreakage(self, ahead);
  const clearGuns = warmGuns(self, g, self.camera.getPosition());
  const clearPaint = warmGunnerPlane(self, ahead);
  const held = g.players.find((p) => p.weaponId && self.soldiers[p.id]);
  const clearWeapons = (self.droppedWeapons ??= new DroppedWeapons(self)).warm(
    [...(held ? [{ owner: held.id, weapon: { kind: held.weapon, id: held.weaponId! } }] : []), ...lying],
    ahead,
  );
  // On a small map every stand-in soldier is near enough to be drawn in full.
  if (falls && self.distantSoldiers && !self.distantSoldiers.drawn()) {
    const kit = `${falls.team}|${self.actorKits.get(falls.id)}`,
      at = new pc.Mat4().setTranslate(ahead.x, ahead.y, ahead.z);
    if (!self.distantSoldiers.has(kit)) self.bakeStandIn(falls, kit);
    self.distantSoldiers.addPosed(kit, at, at, at);
  }
  self.hordeView?.warm(ahead);
  self.warming = true;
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
  const { warm, drop } = warmCamera(self);
  warm.setPosition(self.camera.getPosition());
  warm.setRotation(self.camera.getRotation());
  self.app.root.addChild(warm);
  self.camera.setPosition(position);
  self.camera.setRotation(rotation);
  Object.assign(main, { projection, orthoHeight, nearClip, fov });
  if (corpse) corpse.entity.translate(ahead.clone().sub(corpse.bones[0].getPosition()));
  // The first distant flare or burst asked for its shader in the battle.
  const lights = [...(self.backdrop?.flashes ?? []).flatMap((f) => [f.glow, f.plume]), ...(self.backdrop?.flares ?? []).map((f) => f.glow)];
  for (const light of lights) light.enabled = true;
  // Only the stand-ins: Begin may already have deployed the real match.
  const people = [...self.people],
    others = [...self.rings, ...(self.firstPersonRig ? [self.firstPersonRig.root] : [])];
  const clear = () => {
    self.warming = false;
    drop();
    clearBreakage();
    clearGuns();
    clearPaint();
    clearWeapons();
    clearScatter?.();
    if (clearMission) clearMission();
    if (corpse && self.casualties.includes(corpse)) {
      self.casualties.splice(self.casualties.indexOf(corpse), 1);
      self.releaseCasualty(corpse);
    }
    for (const light of lights) light.enabled = false;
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
    self.hordeView?.clear();
    self.standIns = { game: g, map: self.map.id, kits: g.players.map(standInKit), hidden };
  };
  // Behind the loading cover the first frame only sets the driver to work: its
  // draws are skipped, and the programs are taken up one a step as they come,
  // where drawing would have waited for each in turn (3 s in one frame on the T4).
  let asked = !self.gathersShaders;
  try {
    if (!asked) {
      yield* gatherShaders(self);
      yield* drawInParts(self);
      yield* self.quiet!.settle();
      asked = true;
      self.app.renderNextFrame = true;
    }
  } finally {
    // Stopped half way.
    if (!asked) clear();
  }
  self.app.once("frameend", clear);
}

/** Programs drawn with for the first time in one frame, behind a page somebody reads. */
const newAFrame = 4;
/**
 * A driver finishes a program at its first draw, whatever it said before. All of them in one frame held the website
 * up for 1.5 s on a computer's very first visit (T4, 2026-12-30), so a few join in with each until Play is pressed.
 */
function* drawInParts(self: Renderer): Work {
  while (behind.on && self.quiet!.programs && !document.hidden) {
    yield* self.quiet!.settle(newAFrame);
    self.app.renderNextFrame = true;
    yield new Promise<void>((done) => {
      self.app.once("frameend", () => done());
      // None comes while the tab is hidden, or the browser has taken the graphics card away.
      setTimeout(done, 1000);
    });
    // Asked about the next programs before it is through with these, the card would hold the page up.
    yield allDrawn(self.app.graphicsDevice, () => behind.on);
  }
}

// A second camera that draws everything on the map, wherever it stands, as the battle will, onto a scrap of a picture.
function warmCamera(self: Renderer) {
  const main = self.camera.camera!;
  const device = self.app.graphicsDevice;
  // In the format the battle draws to, or the driver builds every pipeline the
  // menu's view leaves out a second time on the battle's first frame (up to
  // 190 ms on a Mac).
  const { format, samples } = self.frame?.sceneTarget || { format: pc.PIXELFORMAT_RGBA8, samples: 1 };
  const color = new pc.Texture(device, { width: 4, height: 4, format, mipmaps: false });
  const target = new pc.RenderTarget({ colorBuffer: color, depth: true, samples });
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
  return {
    warm,
    drop() {
      warm.destroy();
      target.destroy();
      color.destroy();
    },
  };
}

// The driver takes a second over the battlefield's shaders, and the page as long
// over the soldiers. So the shaders are asked for first, and taken up at the end.
function* askForMapShaders(self: Renderer): Work {
  const { warm, drop } = warmCamera(self),
    clearSky = standInSky(self.app);
  warm.setPosition(self.camera.getPosition());
  self.app.root.addChild(warm);
  try {
    yield* gatherShaders(self);
  } finally {
    clearSky();
    drop();
  }
}

// Frames that draw nothing: each writes some of the shaders its draws ask for, and hands them to the driver.
function* gatherShaders(self: Renderer): Work {
  const shaders = new ShaderShare((shader) => self.quiet!.watch(shader as unknown as PendingShader));
  shaders.start();
  try {
    do {
      shaders.nextFrame();
      self.app.renderNextFrame = true;
      yield new Promise<void>((done) => self.app.once("frameend", () => done()));
    } while (shaders.more);
  } finally {
    shaders.stop();
  }
}
