// The great moment of a battlefield (src/moments.ts), drawn: its pieces are
// lifted out of the scenery a few a frame while the fuse burns, and what it will
// leave is built out of sight, so the fall itself costs a frame nothing. A tower
// breaks at the belfry and topples; a bridge breaks in the middle, its halves
// drop from the quays into the water and its girders roll after them. Where
// everything is follows from the tick alone, so every page sees the same fall.
// A bridge's wreck stays: whoever joins later has it put up from the plan.
import * as pc from "playcanvas";
import { fallsAlone, laidPiece, type DestructionChange } from "../destruction";
import type { V3 } from "../engine/vec";
import { groundHeight, type Box, type MapDefinition } from "../map";
import type { MomentPlan } from "../moment-plan";
import type { Renderer } from "../rendering";
import { fortKit } from "./map-models";
import { drawVanBurst } from "./van-burst";
import { virginStance } from "../set-piece-shapes";
import { statueFall } from "../statue-fall";
import type { RenderScene } from "./scene";

type Topple = Extract<MomentPlan["fall"], { kind: "topple" }>;
type Ground<K> = Extract<NonNullable<MomentPlan["ground"]>, { kind: K }>;
type Row = "deck" | "n" | "s";
type Kind = "figure" | "top" | "foot" | `${"w" | "e"}-${Row}`;
interface Part {
  pivot: pc.Entity;
  kind: Kind;
  /** The point it turns about. */
  hinge: V3;
}
export interface MomentFall {
  plan: MomentPlan;
  parts: Map<Kind, Part>;
  /** Pieces still to lift. */
  waiting: string[];
  lifted: string[];
  /** What it will leave, built out of sight before it is wanted. */
  ready: string[];
  /** Seconds into the fall at the last frame. */
  drawn: number;
  /** Its pieces no longer stop anything. */
  loose: boolean;
  /** How what stood on a tower falls from it. */
  figure?: ReturnType<typeof statueFall>;
  settled: boolean;
}

// Pieces standing this far off the ground break away as the top.
const belfry = 4,
  // Pieces lifted, and pieces built, in one frame.
  liftsAFrame = 2;

// How the halves of a bridge come to rest, in degrees: down from the quay, over
// away from the line, and how far the girders sink.
const rests: Record<`${"w" | "e"}-${Row}`, { roll: number; sink: number; yaw: number }> = {
  "w-deck": { roll: 0, sink: 0, yaw: 0 },
  "e-deck": { roll: 0, sink: 0, yaw: 0 },
  "w-n": { roll: 13, sink: 0.1, yaw: -2 },
  "e-n": { roll: 41, sink: 0.5, yaw: 4 },
  "w-s": { roll: 78, sink: 1, yaw: 3 },
  "e-s": { roll: 58, sink: 0.8, yaw: -7 },
};
const breaks = 0.45,
  hits = 1.3;

const restOf = (plan: MomentPlan, fall: Topple) => plan.leaves.find((b) => b.id === fall.lies);
/** Where the figure's feet are in the world and how she leans, standing in or lying at this box. */
function stanceOf(b: Box, base: number, lying: boolean) {
  const { y, z, lean } = virginStance(b.h, b.d, lying);
  return { foot: { x: b.x, y: base + y, z: b.z + z }, lean };
}
function figureFall(self: Renderer, fall: MomentFall, topple: Topple) {
  if (fall.figure) return fall.figure;
  const stood = self.map.destruction!.objects[topple.figure ?? ""]?.original,
    rest = restOf(fall.plan, topple);
  if (!stood || !rest) return undefined;
  return (fall.figure = statueFall(stanceOf(stood, stood.baseY ?? 0, false), stanceOf(rest, groundHeight(rest.x, rest.z, self.map), true)));
}

function begin(self: Renderer, plan: MomentPlan): MomentFall {
  const waiting = Object.values(self.map.destruction!.objects)
    .filter((o) => o.id.startsWith(plan.pieces!))
    .map((o) => o.id);
  return { plan, parts: new Map(), waiting, lifted: [], ready: [], drawn: -Infinity, loose: false, settled: false };
}

function partFor(self: Renderer, fall: MomentFall, id: string): Part {
  const { plan } = fall,
    b = self.map.destruction!.objects[id].original;
  let kind: Kind, hinge: V3;
  if (plan.fall.kind === "bridge") {
    const g = plan.ground as Ground<"sag">,
      west = b.x < g.x,
      // What ties the girders across overhead stays with the north one.
      row: Row = b.z > g.z + 1 ? "s" : b.d > 2 && b.baseY! < plan.middle.y + 1 ? "deck" : "n";
    kind = `${west ? "w" : "e"}-${row}`;
    hinge = {
      x: g.x + (west ? -g.half : g.half),
      y: plan.middle.y,
      z: row === "deck" ? g.z : g.z + (row === "n" ? -1 : 1) * (g.path + 0.45),
    };
  } else {
    const { foot, figure } = plan.fall as Topple,
      ground = groundHeight(foot.x, foot.z, self.map),
      base = b.baseY ?? ground;
    kind = id === figure ? "figure" : base > ground + belfry ? "top" : "foot";
    hinge = kind === "figure" ? stanceOf(b, base, false).foot : { ...foot, y: kind === "top" ? ground + belfry * 1.5 : ground };
  }
  let part = fall.parts.get(kind);
  if (!part) {
    const pivot = new pc.Entity(`moment ${kind}`);
    self.app.root.addChild(pivot);
    pivot.setPosition(hinge.x, hinge.y, hinge.z);
    fall.parts.set(kind, (part = { pivot, kind, hinge }));
  }
  return part;
}
function liftNext(self: Renderer, fall: MomentFall) {
  const id = fall.waiting.pop();
  if (id === undefined) return;
  const object = self.map.destruction!.objects[id];
  // Gone before this page came: put up again as it stood.
  if (object.stage === 2) self.buildDestructible({ ...object, hp: object.maxHp, stage: 0 }, -1);
  const visual = self.liftDestructible(id);
  // Built anew if the battle starts again with it in the air.
  self.objectStates.delete(id);
  if (!visual) return;
  const { pivot, hinge } = partFor(self, fall, id);
  visual.reparent(pivot);
  visual.setLocalPosition(-hinge.x, -hinge.y, -hinge.z);
  visual.setLocalEulerAngles(0, 0, 0);
  fall.lifted.push(id);
}
// While it stands it still stops whatever hits it.
function loosen(fall: MomentFall) {
  fall.loose = true;
  for (const { pivot } of fall.parts.values())
    for (const kind of ["rigidbody", "collision"]) for (const body of pivot.findComponents(kind)) body.entity.destroy();
}
// A piece of what it leaves is built each frame, and only shown when it is down.
function readyNext(self: Renderer, fall: MomentFall) {
  const leaf = fall.plan.leaves[fall.ready.length];
  if (!leaf) return;
  fall.ready.push(leaf.id!);
  if (self.map.destruction!.objects[leaf.id!]) return;
  const hp = leaf.maxHp ?? 180;
  self.buildDestructible({ id: leaf.id!, original: laidPiece(self.map, leaf), hp, maxHp: hp, stage: 0, lining: false }, -1);
  const visual = self.objectVisuals.get(leaf.id!);
  if (visual) visual.enabled = false;
}

const clamp = (t: number) => Math.max(0, Math.min(1, t)),
  turned = new pc.Quat(),
  rolled = new pc.Quat(),
  axis = new pc.Vec3();

function poseTower(self: Renderer, fall: MomentFall, topple: Topple, seconds: number) {
  const { toward } = topple,
    whole = fall.plan.drop;
  axis.set(toward.z, 0, -toward.x);
  for (const { pivot, kind, hinge } of fall.parts.values()) {
    if (kind === "figure") {
      const flight = figureFall(self, fall, topple);
      if (!flight) continue;
      const { foot, lean } = flight.at(seconds);
      pivot.setPosition(foot.x, foot.y, foot.z);
      pivot.setEulerAngles(((lean - flight.at(0).lean) * 180) / Math.PI, 0, 0);
      continue;
    }
    let { x, y, z } = hinge,
      angle = 0;
    const t = clamp((seconds - 0.25) / (whole - 0.25)),
      ground = groundHeight(hinge.x, hinge.z, self.map);
    if (kind === "top") {
      // Slow to start and gathering all the way, as anything so tall goes over.
      angle = 104 * t ** 2.7;
      y += (ground + 1.2 - y) * t ** 3;
      x += toward.x * 5 * t ** 2.4;
      z += toward.z * 5 * t ** 2.4;
    } else {
      angle = 30 * t ** 3;
      y -= 7 * Math.max(0, (t - 0.45) / 0.55) ** 2;
    }
    pivot.setPosition(x, y, z);
    pivot.setRotation(turned.setFromAxisAngle(axis, angle));
  }
}

function poseBridge(fall: MomentFall, seconds: number) {
  const g = fall.plan.ground as Ground<"sag">,
    down = (Math.atan2(fall.plan.middle.y - g.low, g.half) * 180) / Math.PI;
  for (const { pivot, kind, hinge } of fall.parts.values()) {
    const west = kind.startsWith("w"),
      rest = rests[kind as keyof typeof rests],
      north = kind.endsWith("n");
    // Heaved up by the charge, then let go; it strikes the bed and rocks once.
    const heave = seconds < breaks ? -5 * Math.sin((Math.PI * Math.max(0, seconds)) / breaks) : 0,
      drop = clamp((seconds - breaks) / (hits - breaks)) ** 2,
      rock = seconds > hits ? Math.exp(-(seconds - hits) * 5) * Math.abs(Math.sin((seconds - hits) * 9)) * 2.2 : 0,
      pitch = heave + down * drop - rock,
      late = clamp((seconds - breaks - (north ? 0.35 : 0.1)) / (fall.plan.drop - breaks - 0.35)) ** 2;
    turned.setFromEulerAngles(0, rest.yaw * late, west ? -pitch : pitch);
    rolled.setFromEulerAngles(rest.roll * late * (north ? -1 : 1), 0, 0);
    pivot.setPosition(hinge.x, hinge.y - rest.sink * late, hinge.z);
    pivot.setRotation(turned.mul(rolled));
  }
}
// The rocks a cliff leaves start at its lip, one after another, and tumble down to where they lie.
function poseSlide(self: Renderer, fall: MomentFall, seconds: number) {
  const g = fall.plan.ground as Ground<"slide">,
    dx = g.foot.x - g.top.x,
    dz = g.foot.z - g.top.z,
    long = Math.hypot(dx, dz);
  for (const [i, leaf] of fall.plan.leaves.entries()) {
    const visual = self.objectVisuals.get(leaf.id!);
    if (!visual || !fall.ready.includes(leaf.id!)) continue;
    const down = ((leaf.x - g.top.x) * dx + (leaf.z - g.top.z) * dz) / long,
      t = clamp((seconds - 0.2 - i * 0.12) / (fall.plan.drop - 0.4 - i * 0.12)) ** 1.6,
      back = down * (1 - t),
      hop = Math.abs(Math.sin(t * 9 + i)) * (1 - t) * 1.2;
    visual.enabled = seconds > 0.2;
    visual.setPosition((-dx / long) * back, (g.high - g.low) * (back / long) + hop, (-dz / long) * back);
  }
}
const pose = (self: Renderer, fall: MomentFall, seconds: number) =>
  fall.plan.fall.kind === "slide"
    ? poseSlide(self, fall, seconds)
    : fall.plan.fall.kind === "bridge"
      ? poseBridge(fall, seconds)
      : poseTower(self, fall, fall.plan.fall as Topple, seconds);

// Each once, as its time passes.
function towerEffects(self: Renderer, fall: MomentFall, topple: Topple, passes: (at: number) => boolean) {
  const { foot, toward } = topple,
    core = self.battle().core,
    ground = groundHeight(foot.x, foot.z, self.map),
    along = (d: number, y: number): V3 => ({ x: foot.x + toward.x * d, y: ground + y, z: foot.z + toward.z * d });
  if (passes(0)) {
    core.blast(along(0.4, 1.5), "field", 31, 1);
    core.shake(along(0, 0), 0.6, 1.5);
    self.debris.spawn(along(1, 9), "chalk", 10, 77, { scale: 1.6, speed: 1.6, lift: 1 });
  }
  if (passes(0.55)) self.debris.spawn(along(1.5, 10), "chalk", 6, 78, { scale: 1.3, speed: 0.8 });
  if (passes(figureFall(self, fall, topple)?.lands ?? Infinity)) {
    const { x, z } = restOf(fall.plan, topple)!,
      at = { x, y: groundHeight(x, z, self.map), z };
    core.shake(at, 0.4, 1);
    core.shellDust(at, 0.7, 41);
  }
  // The lower walls go into their own dust.
  if (passes(1)) core.stoneDust(along(0, 0), 5, 42);
  if (passes(1.5)) core.stoneDust(along(3, 3), 5, 43);
  if (passes(fall.plan.drop)) {
    for (const [i, d] of [1, 6, 11, 16, 21].entries()) {
      core.stoneDust(along(d, 0), 6 + i, 50 + i);
      self.debris.spawn(along(d, 0.8), "chalk", 5, 90 + i, { scale: 1.9, speed: 1.2, lift: 0.9 });
    }
    core.shake(along(12, 0), 1, 3.5);
  }
}
function bridgeEffects(self: Renderer, fall: MomentFall, passes: (at: number) => boolean) {
  const core = self.battle().core,
    { middle, ground } = fall.plan,
    g = ground as Ground<"sag">,
    at = (dx: number, y: number, dz = 0): V3 => ({ x: middle.x + dx, y, z: middle.z + dz });
  if (passes(0)) {
    core.mine(at(0, g.low), 5, 7.31);
    core.shake(at(0, middle.y), 1, 3);
    self.debris.spawn(at(0, middle.y + 1), "wood", 14, 71, { scale: 1.7, speed: 2, lift: 1.4 });
  }
  // Charges at the quays, a beat after.
  if (passes(0.14)) core.blast(at(-g.half * 0.55, middle.y - 0.6), "field", 32, 1);
  if (passes(0.24)) core.blast(at(g.half * 0.55, middle.y - 0.6), "field", 33, 1);
  // The canal thrown up white after the smoke, and again as the deck strikes it.
  if (passes(0.1)) for (const [i, dx] of [-3, 3].entries()) core.stoneDust(at(dx, g.low + 1, i ? 3 : -3), 4, 80 + i);
  if (passes(hits)) {
    for (const [i, dz] of [-6, 6].entries()) core.stoneDust(at(0, g.low, dz), 4.5, 84 + i);
    for (const [i, dz] of [-4, 0, 4].entries()) core.shellDust(at(i - 1, g.low + 0.3, dz), 1.2, 60 + i);
    core.shake(at(0, g.low), 0.7, 2.5);
  }
  if (passes(fall.plan.drop - 0.1)) core.shellDust(at(3, g.low + 0.2, 5), 1, 65);
}

function slideEffects(self: Renderer, fall: MomentFall, passes: (at: number) => boolean) {
  const core = self.battle().core,
    { top, foot, half, high, low } = fall.plan.ground as Ground<"slide">,
    at = (t: number, side: number): V3 => {
      const dx = foot.x - top.x,
        dz = foot.z - top.z,
        long = Math.hypot(dx, dz);
      return { x: top.x + dx * t + (dz / long) * side, y: high + (low - high) * t, z: top.z + dz * t - (dx / long) * side };
    };
  // Charges along the face, then the whole of it runs down in its own dust.
  for (const [i, side] of [0, -half * 0.8, half * 0.8].entries()) if (passes(i * 0.12)) core.blast(at(0.35, side), "heavy", 31 + i, 1);
  for (let k = 0; k < 6; k++)
    if (passes(0.4 + k * 0.4)) {
      const t = 0.1 + k * 0.17;
      for (const side of [-half * 0.6, half * 0.6]) core.stoneDust(at(t, side), 4 + k * 0.6, 40 + k * 2 + Number(side > 0));
      self.debris.spawn(at(t, (k % 3) * 2 - 2), "sand", 7, 80 + k, { scale: 2, speed: 1.3, lift: 0.7 });
      core.shake(at(t, 0), 0.6, 1.2);
    }
  if (passes(fall.plan.drop)) for (const side of [-half, 0, half]) core.stoneDust(at(1, side), 7, 60 + Math.round(side));
}

/** Its wreck goes into the still scenery with everything else. */
function settle(self: Renderer, fall: MomentFall) {
  fall.settled = true;
  const batch = self.worldBatch(self.coverBatch, fall.plan.middle.x, fall.plan.middle.z);
  for (const { pivot } of fall.parts.values())
    for (const render of pivot.findComponents("render") as pc.RenderComponent[]) if (render.enabled) render.batchGroupId = batch;
  self.queueWorldBatch(batch);
}

export function drawMomentFall(self: Renderer, g: RenderScene, tick: number) {
  const pieces = self.setPieces,
    m = g.moment,
    plan = self.map.moment;
  // Railhead has no set pieces of its own, and its vans go up all the same.
  if (m && plan?.fall.kind === "burst") return drawVanBurst(self, g, tick);
  // Nor has Fort Vaux, whose kit draws it.
  if (m && plan?.fall.kind === "breach") return fortKit().drawFortBreach(self, g, tick);
  // The airship draws what becomes of her own bombs (src/render/airship-leap.ts).
  if (plan?.fall.kind === "bombs") return;
  // A mine is drawn as any mine is (src/render/effects.ts).
  if (!pieces || !m || !plan || plan.fall.kind === "mine") return;
  if (m.stage === "ready" && !pieces.fall) return;
  const joined = !pieces.fall && m.stage === "down";
  // A tower's heap is part of the map by then.
  if (joined && plan.fall.kind !== "bridge") return;
  const fall = (pieces.fall ??= begin(self, plan));
  if (fall.settled) return;
  const seconds = m.stage === "ready" || m.stage === "lit" ? -1 : (tick - m.at) / 30;
  for (let i = 0; fall.waiting.length && (i < liftsAFrame || (seconds >= 0 && !joined)); i++) liftNext(self, fall);
  if (joined || fall.drawn === Infinity) {
    fall.drawn = Infinity;
    if (fall.waiting.length) return;
    loosen(fall);
    noteGone(self, fall);
    pose(self, fall, 1e3);
    return settle(self, fall);
  }
  readyNext(self, fall);
  if (seconds < 0) return;
  if (!fall.loose) loosen(fall);
  const from = fall.drawn,
    passes = (at: number) => from < at && seconds >= at;
  if (plan.fall.kind === "bridge") bridgeEffects(self, fall, passes);
  else if (plan.fall.kind === "slide") slideEffects(self, fall, passes);
  else if (plan.fall.kind === "topple") towerEffects(self, fall, plan.fall, passes);
  fall.drawn = seconds;
  pose(self, fall, plan.fall.kind === "bridge" ? seconds : Math.min(seconds, plan.drop));
  if (seconds < plan.drop) return;
  if (plan.fall.kind === "bridge") {
    if (seconds > plan.drop + 1) settle(self, fall);
    return;
  }
  for (const { pivot } of fall.parts.values()) pivot.enabled = false;
  if (m.stage === "down") fall.settled = true;
}
// Lifted already: noted as gone, so its scenery is not built again without it.
function noteGone(self: Renderer, fall: MomentFall) {
  for (const id of fall.lifted) {
    const object = self.map.destruction!.objects[id];
    if (object.stage === 2 && !self.objectVisuals.has(id)) self.buildDestructible(object);
  }
}
/** What is drawn with the moment and not with the other scenery: those, and what a broken roof or opened hatches leave (src/render/fort-breach.ts, src/render/airship-leap.ts). */
export const drawnWithMoment = (map: MapDefinition, b: Box) =>
  fallsAlone(map, b) || (!!map.moment && /^(breach|bombs)$/.test(map.moment.fall.kind) && map.moment.leaves.some((l) => l.id === b.id));

/** What it leaves is on the ground: what was made ready is shown, on its own, and no scenery is built again for it. */
export function landPieces(self: Renderer, change: DestructionChange) {
  const fall = self.setPieces?.fall;
  if (!fall) return;
  for (const { id } of change.objects) {
    const visual = self.objectVisuals.get(id);
    if (visual && fall.ready.includes(id)) visual.enabled = true;
  }
  noteGone(self, fall);
}
export function dropMomentFall(self: Renderer) {
  const fall = self.setPieces?.fall;
  if (!fall) return;
  // Anything made ready that never came down (a tank stood there, or the battle began again).
  for (const id of fall.ready) {
    if (self.map.destruction?.objects[id]) continue;
    self.objectVisuals.get(id)?.destroy();
    self.objectVisuals.delete(id);
    self.objectStates.delete(id);
  }
  for (const { pivot } of fall.parts.values()) pivot.destroy();
  self.setPieces!.fall = undefined;
}
