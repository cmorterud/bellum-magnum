// Drawing the killcam (src/killcam.ts): the men it is about stand where they stood, on the field as it is
// now, and the camera looks past the killer's shoulder at the man he is about to hit.
//
// The soldiers' own models play both parts, so nothing new is made for it. What a model remembers of its
// man's death is put by while he is shown alive again, and given back when it is over.
import * as pc from "playcanvas";
import { angleDelta } from "../ai/senses";
import { blastKind } from "../battle-fx";
import { eyeHeightOf } from "../crouch";
import type { V3 } from "../engine/vec";
import type { KillcamShow } from "../killcam";
import { phoneFov, phoneVisit } from "../phone-visit";
import { weaponAim } from "../recoil";
import type { Renderer } from "../rendering";
import { wakeId } from "../round-wakes";
import type { Soldier } from "../sim-types";
import type { RenderScene } from "./scene";

const degrees = Math.PI / 180;
export const killcamView = {
  // The camera stands to his left, so that he is clear of the death card, and a little over his head.
  side: 0.5,
  up: 0.22,
  // Close behind him at first, and seen wide.
  wide: 58,
  back: 2.3,
  // Hand to hand, further round and further off, or the one would hide the other.
  close: { within: 6, side: 0.6, back: 0.7, pitch: 0.28 },
  // Then it closes in until the man he hits is this much of the picture's height (1.7 m tall).
  share: 0.13,
  narrowest: 11,
  furthest: 8,
  // Half the height of the picture at the killer, at the least: his head and shoulders are in it.
  shoulders: 0.7,
  // Once he has fired he may stand up or throw himself down in front of the camera: it steps aside and up, and sees the other man fall.
  after: { ticks: 10, side: 0.75, up: 0.4 },
  // On a phone held sideways the death card takes the left half, so the picture's middle moves over by this much of its half width.
  aside: 0.26,
  // Ticks before the blow in which it turns from where he looks to whom he hits, and closes in.
  turn: [52, 20],
  zoom: [40, 6],
};
/** 1 at arm's length, 0 from a few metres on. */
const nearness = (far: number) => Math.max(0, Math.min(1, 1 - (far - 1) / (killcamView.close.within - 1)));
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
/** How wide the camera looks, and how far behind him it stands, with `left` ticks to go and the other man `far` metres off. */
export function killcamLens(far: number, left: number) {
  const v = killcamView,
    want = Math.max(v.narrowest, Math.min(v.wide, (2 * Math.atan(1.7 / v.share / 2 / Math.max(far, 1))) / degrees)),
    k = smooth((v.zoom[0] - left) / (v.zoom[0] - v.zoom[1])),
    fov = v.wide * (want / v.wide) ** k;
  return { fov, back: Math.max(v.back + v.close.back * nearness(far), Math.min(v.furthest, v.shoulders / Math.tan((fov * degrees) / 2))) };
}
/** With less room behind him it has to look wider, or his shoulder would fill the picture. */
export const killcamFov = (fov: number, back: number) =>
  Math.max(fov, Math.min(killcamView.wide, (2 * Math.atan(killcamView.shoulders / Math.max(back, 0.1))) / degrees));

// A model's memory of its man's death.
const remembered = [
  "alive",
  "deathAt",
  "deathStyle",
  "deathFrom",
  "remnantCreated",
  "downAtRange",
  "fallReady",
  "lowPose",
  "runRoom",
  "downedFrom",
] as const;
interface Stage {
  show?: KillcamShow;
  kept: Map<number, { [key: string]: unknown }>;
  hidden: pc.Entity[];
  yaw: number;
  pitch: number;
  room: number;
  eye?: V3;
  shot?: V3 & { tx: number; ty: number; tz: number; fov: number };
}
const stages = new WeakMap<Renderer, Stage>();

/** What plays now on this renderer. */
export const killcamOn = (self: Renderer) => stages.get(self)?.show;
/** Before a picture is drawn: what to play on it, or nothing. */
export function stageKillcam(self: Renderer, show: KillcamShow | undefined) {
  let stage = stages.get(self);
  if (!stage) {
    if (!show) return;
    stages.set(self, (stage = { kept: new Map(), hidden: [], yaw: NaN, pitch: 0, room: NaN }));
  }
  if (stage.show === show) return;
  if (stage.show) end(self, stage);
  if (show) begin(self, stage, show);
}
function begin(self: Renderer, stage: Stage, show: KillcamShow) {
  stage.show = show;
  stage.yaw = stage.room = NaN;
  stage.shot = stage.eye = undefined;
  for (const id of show.men.keys()) {
    const rig = self.soldiers[id] as unknown as { [key: string]: unknown } | undefined;
    if (!rig?.remnantCreated || self.pendingCasualties?.has(id)) continue;
    stage.kept.set(id, Object.fromEntries(remembered.map((key) => [key, rig[key]])));
    // He can't lie there and stand there.
    const body = rig.downAtRange ? undefined : self.casualties.filter((c) => c.id === id && c.entity.enabled).at(-1);
    if (body) {
      body.entity.enabled = false;
      stage.hidden.push(body.entity);
    }
  }
}
function end(self: Renderer, stage: Stage) {
  for (const [id, was] of stage.kept) {
    const rig = self.soldiers[id];
    if (!rig) continue;
    Object.assign(rig, was);
    rig.settled = false;
    rig.placed = undefined;
    self.people[id]?.setLocalScale(pc.Vec3.ZERO);
  }
  const standing = new Set(self.casualties.map((c) => c.entity));
  for (const entity of stage.hidden) if (standing.has(entity)) entity.enabled = true;
  stage.kept.clear();
  stage.hidden.length = 0;
  stage.show = stage.shot = undefined;
  const { camera } = self.camera;
  if (camera) camera.fov = phoneFov(70, camera.aspectRatio);
}

/** The match with these men as they were, for whatever only reads who stands where. */
export function asShown(g: RenderScene, show: KillcamShow): RenderScene {
  return Object.create(g, { players: { value: g.players.map((p) => show.men.get(p.id) ?? p) } });
}
/** The guns on the ground that they worked, laid as they were. */
export function layShownGuns(self: Renderer, g: RenderScene, show: KillcamShow) {
  for (const man of show.men.values()) {
    const gun = man.mountedGun === undefined ? undefined : g.emplacements.get(man.mountedGun),
      mesh = gun && self.emplacementMeshes.get(gun.owner);
    if (!gun || !mesh || gun.field || gun.mortar) continue;
    mesh.yaw.setLocalEulerAngles(0, (gun.baseYaw - man.yaw) / degrees, 0);
    mesh.barrel.setLocalEulerAngles(man.pitch / degrees, 0, 0);
  }
}

const chest = (p: Soldier): V3 => ({ x: p.x, y: p.y + eyeHeightOf(p) * 0.78, z: p.z });
/** Where the camera stands on this picture. */
export function killcamShot(self: Renderer, dt: number) {
  const stage = stages.get(self),
    show = stage?.show,
    killer = show?.men.get(show.killer),
    victim = show?.men.get(show.victim);
  if (!stage || !show || !killer || !victim) return undefined;
  const v = killcamView,
    left = show.blow - show.tick,
    now = { x: killer.x, y: killer.y + eyeHeightOf(killer) + v.up, z: killer.z };
  // He throws himself down and the camera sinks after him. Once he has fired it stays and looks: he may go where he likes.
  stage.eye ??= now;
  if (left > 0) stage.eye = { ...now, y: stage.eye.y + (now.y - stage.eye.y) * (1 - Math.exp(-7 * dt)) };
  const clearing = smooth(-left / v.after.ticks),
    eye = { ...stage.eye, y: stage.eye.y + v.after.up * clearing },
    to = chest(victim),
    dx = to.x - eye.x,
    dz = to.z - eye.z,
    far = Math.hypot(dx, dz),
    aim = weaponAim(killer),
    k = smooth((v.turn[0] - left) / (v.turn[0] - v.turn[1])),
    // Chest to chest, or one over the other, there is no bearing to speak of.
    bearing = far > 0.5 ? Math.atan2(dx, -dz) : aim.yaw,
    near = nearness(far),
    side = v.side + v.close.side * near + v.after.side * clearing,
    yaw = aim.yaw + angleDelta(aim.yaw, bearing) * k,
    pitch =
      aim.pitch + (Math.max(-1 + (1 - v.close.pitch) * near, Math.min(0.8, Math.atan2(to.y - eye.y, Math.max(far, 0.5)))) - aim.pitch) * k;
  if (Number.isNaN(stage.yaw)) {
    stage.yaw = yaw;
    stage.pitch = pitch;
  }
  const follow = 1 - Math.exp(-11 * dt);
  stage.yaw += angleDelta(stage.yaw, yaw) * follow;
  stage.pitch += (pitch - stage.pitch) * follow;
  const lens = killcamLens(far, left),
    sin = Math.sin(stage.yaw),
    cos = Math.cos(stage.yaw),
    level = Math.cos(stage.pitch),
    look = { x: sin * level, y: Math.sin(stage.pitch), z: -cos * level },
    // To his left, unless a wall is there.
    beside = { x: eye.x - cos * side, y: eye.y, z: eye.z - sin * side },
    aside = self.ray(eye, beside) < 1 ? 0.3 : 1,
    from = { x: eye.x - cos * side * aside, y: eye.y, z: eye.z - sin * side * aside },
    behind = { x: from.x - look.x * lens.back, y: from.y - look.y * lens.back, z: from.z - look.z * lens.back },
    clear = Math.max(0, self.ray(from, behind) * lens.back - 0.25);
  // In at once where something is in the way, and out again slowly.
  stage.room = Number.isNaN(stage.room) || clear < stage.room ? clear : stage.room + (clear - stage.room) * (1 - Math.exp(-4 * dt));
  const back = Math.min(lens.back, stage.room);
  const at = { x: from.x - look.x * back, y: from.y - look.y * back, z: from.z - look.z * back },
    { aspectRatio } = self.camera.camera!,
    fov = phoneFov(killcamFov(lens.fov, back), aspectRatio),
    over = phoneVisit.on && aspectRatio > 1 ? Math.atan(v.aside * aspectRatio * Math.tan((fov * degrees) / 2)) : 0,
    // From beside the killer the other man is a little round to the right: he ends up in the middle all the same.
    gap = Math.hypot(to.x - at.x, to.z - at.z),
    exact = gap > 1 ? k : 0,
    middle = stage.yaw + angleDelta(stage.yaw, Math.atan2(to.x - at.x, at.z - to.z)) * exact - over,
    tilt = stage.pitch + (Math.atan2(to.y - at.y, Math.max(gap, 1)) - stage.pitch) * exact;
  stage.shot = {
    ...at,
    tx: at.x + Math.sin(middle) * Math.cos(tilt) * 20,
    ty: at.y + Math.sin(tilt) * 20,
    tz: at.z - Math.cos(middle) * Math.cos(tilt) * 20,
    fov,
  };
  return stage.shot;
}

/** The shots of those seconds, and the round that hit. */
export function killcamFire(self: Renderer, show: KillcamShow) {
  for (const e of show.told)
    if (e.type === "fire") self.muzzleEffect(e, true);
    else self.blastEffect(e.at, e.radius, blastKind(e), e.grenade * 3.17 + e.at.z);
  const { shot, blow, tick } = show,
    victim = show.men.get(show.victim);
  if (!shot || !victim || tick < shot.tick || tick >= blow) return;
  const to = chest(victim),
    d = { x: to.x - shot.from.x, y: to.y - shot.from.y, z: to.z - shot.from.z },
    far = Math.hypot(d.x, d.y, d.z) || 1,
    // Fired and landed within one tick, it is still seen to cross.
    k = Math.min(1, (tick - Math.min(shot.tick, blow - 1)) / Math.max(1, blow - shot.tick)),
    flown = far * k;
  self.battle().core.streaks.push({
    x: shot.from.x + d.x * k,
    y: shot.from.y + d.y * k,
    z: shot.from.z + d.z * k,
    dx: d.x / far,
    dy: d.y / far,
    dz: d.z / far,
    length: Math.max(0.12, Math.min(12, flown)),
    kind: "own",
    id: wakeId.round(-1 - shot.seed),
    speed: 600 * show.rate,
    flown,
  });
}
