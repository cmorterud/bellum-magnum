// The Zeppelin's bombs going and her leap (src/zeppelin-hatch.ts), drawn. Until
// then the bombs hang over two shut hatches; then the hatches fall open, the
// bombs go through them and through the doors, and the loading stairs swing
// down. She stands still in the game, so what shows that she leaps is the sky:
// her nose comes up and the clouds, the other ships and the fires of her own
// bombs drop away under her (src/render/airship-voyage.ts turns it all). She
// stays up there. Everything is built with the ship, and where it is follows
// from the tick alone.
import * as pc from "playcanvas";
import { bombScale, fitWay, single } from "../airship-models";
import type { V3 } from "../engine/vec";
import type { Box } from "../map";
import type { MomentState } from "../moment-plan";
import { Builder, type CampMesh } from "../painted-builder";
import { joined } from "../painted-parts";
import type { Renderer } from "../rendering";
import { hatchSkin } from "../zeppelin-geometry";
import { bombHatch, hatchPieces, loadingStair } from "../zeppelin-hatch";
import { bomb, bombPlaces, type ColouredMesh } from "../zeppelin-interior";
import { zeppelinLevels } from "../zeppelin-map";
import { airshipParts } from "./airship-fittings";
import { uploadPainted } from "./painted-show";
import type { RenderScene } from "./scene";

const { keel } = zeppelinLevels;
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
export const leapLook = {
  // Metres she goes up, degrees her nose comes up on the way, and seconds it takes.
  rises: 95,
  rears: 9,
  seconds: 9,
  // Seconds for a hatch to fall open, between one bomb over it and the next, and
  // between those of the racks along the walls, which run to the doors first.
  hatch: 0.35,
  apart: 0.07,
  wall: 0.1,
  runs: 0.45,
  // When the stair starts to swing down, and is down.
  stair: [1, 1.55],
  // A bomb is out of sight so long after it was let go; the first of them strikes the ground.
  gone: 7,
  strikes: 7.5,
};

const since = (m: MomentState | undefined, tick: number) =>
  m && (m.stage === "falling" || m.stage === "down") ? (tick - m.at) / 30 : undefined;
/** How far her nose is up, degrees, and how far she has risen, metres, `t` seconds after the bombs went. */
export function leap(t: number | undefined) {
  if (t === undefined || t <= 0) return { pitch: 0, lift: 0 };
  return { pitch: -leapLook.rears * Math.sin(Math.PI * smooth(t / leapLook.seconds)), lift: leapLook.rises * smooth(t / leapLook.seconds) };
}
export const leapTrim = (m: MomentState | undefined, tick: number) => ({ roll: 0, ...leap(since(m, tick)) });

interface Hung extends V3 {
  heavy: boolean;
  /** Seconds after the lever is through until it is let go, and where over the doors it runs to first, if it does. */
  drops: number;
  via?: { x: number; z: number };
}
/** The bow side's bombs: three tiers over its hatch, the lowest first, and the rack along the other wall. */
const ours: Hung[] = [
  ...[0, 1, 2].flatMap((tier) =>
    [0, 1, 2, 3].map(
      (k): Hung => ({
        x: k % 2 ? 4.05 : 2.35,
        y: keel + 3.25 + tier * 0.55,
        z: k < 2 ? 2.2 : 3.1,
        heavy: true,
        drops: leapLook.hatch * 0.6 + (tier * 4 + k) * leapLook.apart,
      }),
    ),
  ),
  // The one nearest the doors goes first.
  ...bombPlaces.map((at, i): Hung => ({ ...at, drops: (bombPlaces.length - 1 - i) * leapLook.wall, via: { x: -0.7, z: -2.55 } })),
];
export const hungBombs: (Hung & { bow: boolean })[] = [
  ...ours.map((b) => ({ ...b, bow: true })),
  ...ours.map((b) => ({ ...b, x: -b.x, z: -b.z, via: b.via && { x: -b.via.x, z: -b.via.z }, bow: false })),
];
/** Where one is `t` seconds after the lever was through; nowhere once it is out of sight. She leaves it behind as she climbs. */
export function bombAt(b: Hung, t: number): (V3 & { nose: number }) | undefined {
  const s = t - b.drops;
  if (s <= 0) return { x: b.x, y: b.y, z: b.z, nose: 0 };
  const run = b.via ? Math.min(1, s / leapLook.runs) : 1,
    fall = b.via ? Math.max(0, s - leapLook.runs) : s;
  if (fall > leapLook.gone) return undefined;
  const k = smooth(run),
    to = b.via ?? b;
  return {
    x: b.x + (to.x - b.x) * k - 1.2 * Math.max(0, fall - 1) ** 2,
    y: b.y - 4.9 * fall ** 2,
    z: b.z + (to.z - b.z) * k,
    nose: Math.min(1.35, fall * 0.55),
  };
}

interface LeapView {
  /** Stands until the bombs go, and comes with the stairs. */
  whole: pc.Entity[];
  broken: pc.Entity[];
  hatches: pc.Entity[];
  stairs: pc.Entity[];
  levers: pc.Entity[];
  bombs: { entity: pc.Entity; mesh: pc.Mesh; models: CampMesh[]; still: boolean };
  seconds: number;
  at: number;
  open?: boolean;
}
const views = new WeakMap<Renderer, LeapView>();

const colours = {
  board: "#8b7350",
  boardDark: "#6f5b3f",
  stripe: "#c2952f",
  black: "#22211e",
  iron: "#454a47",
  tread: "#7b6a4d",
  red: "#9c2f22",
};
const turnBoxes = (boxes: Box[]) => boxes.map((b) => ({ ...b, x: -b.x, z: -b.z }));

/** A hatch as it lies shut, about the edge that it hangs from: boards, with a striped edge that says what it is. */
function hatchMesh() {
  const b = new Builder(),
    { x0, x1, z0, z1 } = bombHatch,
    wide = z1 - z0,
    long = x1 - x0,
    boards = 6;
  for (let i = 0; i < boards; i++) {
    const d = wide / boards;
    b.box((x0 + x1) / 2, -0.14, -(i + 0.5) * d, long - 0.02, 0.12, d - 0.015, i % 2 ? colours.board : colours.boardDark);
  }
  const stripes = 18,
    w = long / stripes;
  for (let i = 0; i < stripes; i++)
    for (const z of [-0.1, -wide + 0.1]) b.box(x0 + (i + 0.5) * w, -0.02, z, w, 0.025, 0.18, i % 2 ? colours.stripe : colours.black);
  for (let i = 0; i < 9; i++)
    for (const x of [x0 + 0.1, x1 - 0.1])
      b.box(x, -0.02, -0.19 - ((i + 0.5) * (wide - 0.38)) / 9, 0.18, 0.025, (wide - 0.38) / 9, i % 2 ? colours.black : colours.stripe);
  // Its iron straps underneath.
  for (const x of [x0 + 0.6, x1 - 0.6]) b.box(x, -0.19, -wide / 2, 0.12, 0.05, wide - 0.05, colours.iron);
  return b.mesh;
}
/** A hatch's mesh where it lies shut in the floor. */
function shutHatch(side: 1 | -1): CampMesh {
  const m = hatchMesh(),
    turned = (values: number[], dy: number, dz: number) =>
      values.map((v, i) => (i % 3 === 1 ? v + dy : (v + (i % 3 === 2 ? dz : 0)) * side));
  return { ...m, positions: turned(m.positions, keel, bombHatch.z1), normals: turned(m.normals, 0, 0) };
}
/** What the bombs over a hatch hang from: three beams between two frames, and the hangers up to the roof of the bay. */
function rackMesh(out: Builder, side: 1 | -1) {
  for (const z of [2.2, 3.1]) {
    for (const x of [1.55, 3.2, 4.85]) out.box(x * side, keel + 3.05, z * side, 0.07, 6.5, 0.07, colours.iron);
    for (const y of [3.5, 4.05, 4.6]) out.box(3.2 * side, keel + y, z * side, 3.4, 0.06, 0.1, colours.iron);
  }
  for (const x of [1.55, 4.85]) out.box(x * side, keel + 4.9, 2.65 * side, 0.07, 0.08, 1, colours.iron);
}
/** A lever's stand against the wall: a plate with a slot, striped like the hatches. */
function standMesh(out: Builder, side: 1 | -1) {
  const x = -9.72 * side,
    z = -3.3 * side;
  out.box(x, keel, z, 0.34, 0.1, 0.5, colours.iron);
  out.box(x, keel + 0.1, z, 0.16, 0.85, 0.3, colours.iron);
  for (let i = 0; i < 5; i++) out.box(x - 0.1 * side, keel + 1.15 + i * 0.13, z, 0.04, 0.13, 0.75, i % 2 ? colours.black : colours.stripe);
}
function leverMesh() {
  const b = new Builder();
  b.box(0, 0, 0, 0.06, 0.95, 0.06, colours.iron);
  b.box(0, 0.78, 0, 0.1, 0.3, 0.1, colours.red);
  return b.mesh;
}
/** Rails and a stair in the ship's own fittings, or plain bars without them. */
function wayMesh(rails: Box[], slopes: Box[][], treads: Box[], floors: Box[]) {
  const b = new Builder(),
    parts = airshipParts();
  for (const t of treads) b.box(t.x, t.baseY!, t.z, t.w - 0.03, t.h * 0.5, t.d - 0.05, colours.tread);
  for (const f of floors) {
    const boards = Math.max(1, Math.round(f.d / 0.3));
    for (let i = 0; i < boards; i++)
      b.box(
        f.x,
        f.baseY! + f.h - 0.07,
        f.z - f.d / 2 + ((i + 0.5) * f.d) / boards,
        f.w,
        0.07,
        f.d / boards - 0.02,
        i % 2 ? colours.board : colours.tread,
      );
    b.box(f.x, f.baseY!, f.z, f.w, 0.12, 0.12, colours.iron);
  }
  if (!parts) {
    for (const r of [...rails, ...slopes.flat()]) b.box(r.x, r.baseY!, r.z, r.w, r.h, r.d, colours.iron);
    return b.mesh;
  }
  const { solid, fine } = fitWay(parts, rails, slopes, treads.length ? [treads] : []);
  return joined(b.mesh, joined(solid, fine));
}

/** Called as she is built, where she is fought over and not boarded (src/missions/airship.ts). */
export function readyLeap(self: Renderer) {
  const plan = self.map.moment;
  if (plan?.fall.kind !== "bombs" || !self.app.graphicsDevice) return;
  const batched = self.batchGroup;
  self.batchGroup = -1;
  const material = self.paintedMaterial();
  const show = (name: string, parent: pc.Entity, data: CampMesh) => {
    const e = self.joint(name, parent);
    e.addComponent("render", {
      meshInstances: [new pc.MeshInstance(uploadPainted(self, data), material, e)],
      castShadows: false,
      receiveShadows: true,
    });
    return e;
  };
  const pieces = self.map.boxes.filter((b) => b.id?.startsWith(hatchPieces)),
    whole = self.joint("bomb hatches shut", self.mapRoot),
    broken = self.joint("bomb hatches open", self.mapRoot);
  // What the bombs hang from and the levers' stands are the same before and after, and go with the rails to save a draw.
  const fixed = new Builder();
  for (const side of [1, -1] as const) {
    rackMesh(fixed, side);
    standMesh(fixed, side);
  }
  const rails = (boxes: Box[]) => joined(fixed.mesh, wayMesh(boxes, [], [], []));
  show(
    "hatches shut, rails and racks",
    whole,
    [shutHatch(1), shutHatch(-1)].reduce(joined, rails(pieces.filter((b) => b.id!.includes("rail-")))),
  );
  // Her skin under them.
  const skin = self.joint("airship skin under the hatches", whole);
  skin.addComponent("render", {
    meshInstances: [
      new pc.MeshInstance(
        self.modelMesh("zeppelin:hatch-skin", () => hatchSkin(self.map.zeppelin!)),
        self.surfaceMaterial("fabric", "#232425"),
        skin,
      ),
    ],
    castShadows: false,
    receiveShadows: true,
  });
  const leaf = (kind: RegExp, side: number) => {
    const of = plan.leaves.filter((b) => b.id!.startsWith(`zep-loading-${side}-`) && kind.test(b.id!));
    return side ? turnBoxes(of) : of;
  };
  const stairs = [0, 1].map((side) => {
    const pivot = self.joint("loading stair", broken, side ? -loadingStair.head : loadingStair.head, keel, 0);
    if (side) pivot.setLocalEulerAngles(0, 180, 0);
    const about = (boxes: Box[]) => boxes.map((b) => ({ ...b, x: b.x - loadingStair.head })),
      hand = (k: number) => about(leaf(new RegExp(`-hand-${k}-`), side));
    show(
      "loading stair",
      pivot,
      wayMesh(about(leaf(/-edge-/, side)), [hand(0), hand(1)], about(leaf(/-tread-/, side)), about(leaf(/-landing$/, side))),
    );
    return pivot;
  });
  show(
    "rails round the hatches, and racks",
    broken,
    rails([0, 1].flatMap((side) => plan.leaves.filter((b) => b.id!.startsWith(`zep-loading-${side}-hatch-`)))),
  );
  const hatches = [1, -1].map((side) => {
    const turn = self.joint("bomb hatch", broken, 0, keel, bombHatch.z1 * side);
    if (side < 0) turn.setLocalEulerAngles(0, 180, 0);
    const e = self.joint("bomb hatch leaf", turn);
    show("bomb hatch boards", e, hatchMesh());
    return e;
  });
  const levers = [1, -1].map((side) => {
    const e = self.joint("bomb lever", self.mapRoot, -9.55 * side, keel + 0.85, -3.3 * side);
    show("bomb lever handle", e, leverMesh());
    return e;
  });
  // One mesh for all of them, laid out anew while they fall.
  const parts = airshipParts(),
    models = hungBombs.map((at): CampMesh => {
      if (parts) {
        const { solid, fine } = single(parts, "bomb", { scale: bombScale(at) });
        return joined(solid, fine);
      }
      const m: ColouredMesh = { positions: [], normals: [], colors: [], indices: [] };
      bomb(m, { heavy: at.heavy, x: 0, y: 0, z: 0 });
      return m;
    }),
    all = models.reduce(joined);
  const mesh = uploadPainted(self, all),
    hung = self.joint("airship bombs", self.mapRoot);
  hung.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, material, hung)], castShadows: false, receiveShadows: true });
  // What fallen men and rifles lie on.
  for (const [parent, boxes] of [
    [whole, pieces],
    [broken, plan.leaves],
  ] as const)
    for (const b of boxes) {
      const body = self.joint(b.id!, parent, b.x, (b.baseY ?? 0) + b.h / 2, b.z);
      body.addComponent("collision", { type: "box", halfExtents: new pc.Vec3(b.w / 2, b.h / 2, b.d / 2) });
      body.addComponent("rigidbody", { type: "static", friction: 0.6 });
    }
  self.batchGroup = batched;
  const view: LeapView = {
    whole: [whole],
    broken: [broken],
    hatches,
    stairs,
    levers,
    bombs: { entity: hung, mesh, models, still: false },
    seconds: -Infinity,
    at: -1,
  };
  views.set(self, view);
  pose(view, -1);
  broken.enabled = false;
}

/** Tilted about z, and then turned half round if it is the other side's: the engine does it the other way about. */
const facing = (e: pc.Entity, other: boolean, tilt: number) => e.setLocalEulerAngles(0, other ? 180 : 0, other ? -tilt : tilt);
const at = new pc.Vec3(),
  normal = new pc.Vec3(),
  turn = new pc.Quat();
function poseBombs({ bombs }: LeapView, t: number) {
  const falling = t > 0,
    left = t < leapLook.gone + 2;
  bombs.entity.enabled = left;
  if (!left || (!falling && bombs.still)) return;
  bombs.still = !falling;
  const positions: number[] = [],
    normals: number[] = [];
  for (const [i, b] of hungBombs.entries()) {
    const { positions: p, normals: n } = bombs.models[i],
      place = bombAt(b, t);
    turn.setFromEulerAngles(0, b.bow ? 0 : 180, ((place?.nose ?? 0) * (b.bow ? -180 : 180)) / Math.PI);
    for (let k = 0; k < p.length; k += 3) {
      turn.transformVector(at.set(p[k], p[k + 1], p[k + 2]), at);
      turn.transformVector(normal.set(n[k], n[k + 1], n[k + 2]), normal);
      // One that is out of sight is a point.
      if (place) positions.push(place.x + at.x, place.y + at.y, place.z + at.z);
      else positions.push(0, keel - 1, 0);
      normals.push(normal.x, normal.y, normal.z);
    }
  }
  bombs.mesh.setPositions(positions);
  bombs.mesh.setNormals(normals);
  bombs.mesh.update(pc.PRIMITIVE_TRIANGLES);
  for (const instance of bombs.entity.render!.meshInstances) instance.setCustomAabb(null);
}
function pose(view: LeapView, t: number) {
  // It falls, and swings back a little once.
  const k = Math.max(0, Math.min(1, t / leapLook.hatch)),
    back = t > leapLook.hatch ? 14 * Math.exp(-(t - leapLook.hatch) * 4) * Math.abs(Math.sin((t - leapLook.hatch) * 7)) : 0;
  for (const h of view.hatches) h.setLocalEulerAngles(-(90 * k * k - back), 0, 0);
  const [from, to] = leapLook.stair,
    s = Math.max(0, Math.min(1, (t - from) / (to - from))),
    rock = t > to ? 2.5 * Math.exp(-(t - to) * 5) * Math.abs(Math.sin((t - to) * 11)) : 0,
    slope = (Math.atan2(loadingStair.rise, loadingStair.run) * 180) / Math.PI;
  for (const [i, stair] of view.stairs.entries()) {
    facing(stair, i === 1, -(slope - 4) * (1 - s * s) - rock);
    stair.enabled = t > from;
  }
  poseBombs(view, t);
}

// Where the bombs strike, far down through the cloud, and how long after the first.
const strikes = Array.from({ length: 9 }, (_, i) => ({ x: -70 - i * 30, y: -150, z: (i % 3) * 30 - 34 + (i % 2) * 22, after: i * 0.24 }));

export function drawLeap(self: Renderer, g: Pick<RenderScene, "moment">, tick: number, aboutShip: (at: V3) => V3) {
  const view = views.get(self),
    m = g.moment;
  if (!view || !m) return;
  const t = since(m, tick),
    pulled = m.stage !== "ready";
  // The blue side's stands in the stern.
  for (const [i, lever] of view.levers.entries()) {
    const his = m.team === "red" ? 1 : 0;
    facing(lever, i === 1, pulled && his === i ? -62 : 24);
  }
  const open = t !== undefined;
  if (view.open !== open) {
    view.open = open;
    for (const e of view.whole) e.enabled = !open;
    for (const e of view.broken) e.enabled = open;
    if (!open) pose(view, -1);
    // Marks on the world, not on the hatch: they go rather than hang in the air.
    else for (const s of [1, -1]) for (const x of [2.2, 4]) self.battle().core.clearHoles({ x: x * s, y: keel, z: 2.65 * s }, 1.6);
  }
  if (t === undefined) {
    view.seconds = -Infinity;
    return;
  }
  // Somebody who has only just joined finds it over.
  if (view.at !== m.at || view.seconds === -Infinity) Object.assign(view, { at: m.at, seconds: t > 2 ? t : -1e3 });
  const from = view.seconds;
  if (from > 40) return;
  view.seconds = t;
  pose(view, t);
  const passes = (when: number) => from < when && t >= when,
    core = self.battle().core,
    eye = self.camera.getPosition(),
    here = { x: eye.x, y: eye.y, z: eye.z };
  if (passes(0.01)) for (const s of [1, -1]) core.shellDust({ x: 3.1 * s, y: keel - 0.4, z: 2.6 * s }, 0.7, 31 + s);
  // All of her shakes, so it is felt wherever he stands.
  if (passes(0.1)) core.shake(here, 0.7, 2.2);
  for (const [i, when] of [0.9, 1.9, 3.1, 4.5].entries()) if (passes(when)) core.shake(here, 0.5 - i * 0.09, 1.1);
  for (const [i, s] of strikes.entries()) if (passes(leapLook.strikes + s.after)) core.skyBurst(aboutShip(s), 510 + i);
}
