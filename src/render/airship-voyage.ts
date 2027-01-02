// The airship's course, her listing and the cloud round her, drawn
// (src/airship-voyage.ts). She stands still in the game, so the world turns
// about her: the sky, the sun, the clouds and the other ships of the raid.
import * as pc from "playcanvas";
import { courseOf, galleryFire, listAt, outsideShip, voyageRules } from "../airship-voyage";
import { dominationScoreLimit } from "../domination";
import type { V3 } from "../engine/vec";
import { rollingAt, type RollingTrack } from "../rolling-stock";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";
import { fitOne } from "./airship-fittings";
import { burningPitch } from "./airship-burning";
import { jobTrim, ramOf } from "./airship-jobs";
import { leapTrim } from "./airship-leap";
import { skyTurn } from "./sky-turn";

interface VoyageView {
  wheel: pc.Entity;
  // The cloud she is in: a ball about the eye, beyond everything on her.
  veil: pc.Entity;
  veilMaterial: pc.StandardMaterial;
  /** Where she is steering, -1 to 1, following the score. */
  course: number;
  /** How far the cloud has closed in on the eye. */
  shut: number;
  /** Seconds since the match was decided. */
  over: number;
  /** When she was last drawn, ms. */
  drawn: number;
  world: pc.Quat;
  /** The same turn as the engine wants it for the sky: it turns the eye's line, not the sky (src/render/sky-turn.ts). */
  sky: pc.Quat;
  base: pc.Quat;
  chests: { root: pc.Entity; track: RollingTrack; offset: number; z: number }[];
}
const views = new WeakMap<Renderer, VoyageView>();
// How she goes at the end: France brings her down through the cloud.
const down = { pitch: 7, seconds: 7 };
const fogIn = { start: 2, end: 14.5 };

const turnOf = (yaw: number, roll: number, pitch: number, to: pc.Quat) => to.setFromEulerAngles(-roll, yaw, -pitch);

/** Called as she is built. */
export function readyVoyage(self: Renderer, wheel: pc.Entity) {
  const m = new pc.StandardMaterial();
  m.useLighting = false;
  m.useSkybox = false;
  m.useFog = false;
  m.diffuse = new pc.Color(0, 0, 0);
  m.emissive = new pc.Color().fromString(self.look.sky.horizon);
  m.opacity = 0;
  m.blendType = pc.BLEND_NORMAL;
  m.depthWrite = false;
  m.cull = pc.CULLFACE_NONE;
  m.update();
  const veil = new pc.Entity("cloud round the airship");
  veil.addComponent("render", { type: "sphere", castShadows: false, receiveShadows: false, material: m });
  veil.setLocalScale(300, 300, 300);
  self.mapRoot.addChild(veil);
  const view: VoyageView = {
    wheel,
    veil,
    veilMaterial: m,
    course: 0,
    shut: 0,
    over: 0,
    drawn: 0,
    world: new pc.Quat(),
    sky: new pc.Quat(),
    base: new pc.Quat().setFromEulerAngles(90 - self.look.sun.elevation, self.look.sun.azimuth, 0),
    chests: buildChests(self),
  };
  views.set(self, view);
  // The sky's turn is part of every shader that shows it, so it is asked for
  // before any is compiled rather than when she first steers.
  self.app.scene.skyboxRotation = skyTurn(turnOf(0.01, 0, 0, view.world), view.sky);
}

/** Where a point of the raid's sky is, with the world turned about her. */
export function aboutShip(root: pc.Entity, at: V3): V3 {
  const p = root.getRotation().transformVector(new pc.Vec3(at.x, at.y, at.z));
  return { x: p.x, y: p.y, z: p.z };
}

export function applyVoyage(self: Renderer, g: RenderScene, tick: number, dt: number, raid: pc.Entity) {
  const view = views.get(self);
  if (!view) return;
  const ended = g.phase !== "playing",
    bound = courseOf(g, g.scoreLimit ?? dominationScoreLimit(g.sectors.length)),
    { roll, cloud } = listAt(self.map, tick);
  // The page stops its clock under the end screen, and she goes on behind it.
  const now = performance.now();
  if (g.phase === "ended") dt = Math.min(0.1, (now - view.drawn) / 1000);
  view.drawn = now;
  view.over = ended ? view.over + dt : 0;
  // A quarter of a minute to come right round.
  const step = (ended ? 0.3 : 0.13) * dt,
    turning = Math.max(-step, Math.min(step, bound - view.course));
  // In the mission the wheel has her, and she comes round with it.
  const trim = g.mission ? jobTrim(g.mission, tick) : leapTrim(g.moment, tick);
  view.course = g.mission ? ramOf(self) : tick < 30 ? bound : view.course + turning;
  view.wheel.setLocalEulerAngles(view.course * 200, 0, 0);
  const falling = ended && bound > 0 && !g.mission ? Math.min(1, view.over / down.seconds) : 0,
    pitch = g.mission ? burningPitch(self, g, dt) + trim.pitch : falling * falling * down.pitch + trim.pitch;
  turnOf(view.course * voyageRules.turn + 0.01, roll + trim.roll, pitch, view.world);
  self.app.scene.skyboxRotation = skyTurn(view.world, view.sky);
  self.sun.setRotation(new pc.Quat().mul2(view.world, view.base));
  raid.setRotation(view.world);
  raid.setLocalPosition(0, -trim.lift, 0);
  // In the cloud only a man outside loses sight of her; from inside it is white at every opening.
  const eye = self.camera.getPosition(),
    thick = Math.max(cloud, falling * 0.9),
    shut = thick * (outsideShip(self.map, { y: eye.y - 1.6 }) ? 1 : 0);
  view.shut += (shut - view.shut) * (1 - Math.exp(-5 * dt));
  if (dt <= 0) view.shut = shut;
  const fog = self.app.scene.fog,
    look = self.look.fog;
  fog.start = look.start + (fogIn.start - look.start) * view.shut ** 0.35;
  fog.end = look.end + (fogIn.end - look.end) * view.shut ** 0.35;
  view.veil.enabled = thick > 0.01;
  if (view.veil.enabled) {
    view.veil.setPosition(eye);
    view.veilMaterial.opacity = thick;
    view.veilMaterial.update();
  }
  slideChests(view, tick);
  burnGallery(self, g, tick, dt);
}

// The gallery alight from end to end, or smoking before it catches.
function burnGallery(self: Renderer, g: RenderScene, tick: number, dt: number) {
  const fire = galleryFire({ map: self.map, tick, mission: g.mission });
  if (!fire || g.phase !== "playing") return;
  const { zone, alight, into } = fire,
    heat = alight ? Math.min(1, 0.35 + into / 4, 0.2 + (zone.seconds - into) / 5) : 0.02,
    points = 6;
  for (let i = 0; i < points; i++) {
    const x = zone.x0 + ((i + 0.5) / points) * (zone.x1 - zone.x0);
    self.battle().core.skyFire(4500 + i, { x, y: zone.y0 + 0.7, z: (i % 2 ? 1 : -1) * 0.7 }, heat, dt, 0.17);
  }
}

// The loose chests (MapDefinition.rollingStock): iron-bound, standing where the last list slid them.
function buildChests(self: Renderer) {
  const batched = self.batchGroup;
  self.batchGroup = -1;
  const chests = (self.map.rollingStock ?? []).flatMap((track) => {
    const b = self.map.boxes.find((q) => q.id === track.id);
    if (!b) return [];
    const root = self.joint(track.id, self.mapRoot, b.x, (b.baseY ?? 0) + b.h / 2, b.z);
    const body = self.cube("loose chest", 0, 0, 0, b.w, b.h, b.d, "#6d5136", true, root);
    if (fitOne(self, root, "chest", { y: -b.h / 2, scale: [b.w / 1.5, b.h / 1.05, b.d] })) {
      body.render!.enabled = false;
      return [{ root, track, offset: 0, z: b.z }];
    }
    for (const x of [-0.32, 0.32]) self.cube("chest band", x * b.w, 0, 0, 0.09, b.h + 0.03, b.d + 0.03, "#33363a", false, root);
    self.cube("chest lid", 0, b.h * 0.3, 0, b.w + 0.03, 0.05, b.d + 0.03, "#33363a", false, root);
    return [{ root, track, offset: 0, z: b.z }];
  });
  self.batchGroup = batched;
  return chests;
}
function slideChests(view: VoyageView, tick: number) {
  for (const chest of view.chests) {
    const { offset } = rollingAt(chest.track, tick);
    if (offset === chest.offset) continue;
    chest.offset = offset;
    const at = chest.root.getLocalPosition();
    chest.root.setLocalPosition(at.x, at.y, chest.z + offset);
    for (const body of chest.root.findComponents("rigidbody") as pc.RigidBodyComponent[])
      body.teleport(body.entity.getPosition(), body.entity.getRotation());
  }
}
