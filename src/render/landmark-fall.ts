// A landmark coming down in its scene (src/phase-scenes.ts), drawn: its own
// pieces are lifted out of the scenery as the scene opens, the figure on top
// comes away first, and the rest breaks at the belfry and topples after it.
// Where everything is follows from the tick alone, so every page sees the same
// fall; the rules swap the standing pieces for the heap as it lands.
import * as pc from "playcanvas";
import type { DestructionChange } from "../destruction";
import type { V3 } from "../engine/vec";
import { laidPiece } from "../lay-pieces";
import { groundHeight } from "../map";
import { sceneNow, scenePlan, sceneRules, type FallPlan } from "../phase-scenes";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";

interface Part {
  pivot: pc.Entity;
  kind: "figure" | "top" | "foot";
  /** The point it turns about. */
  hinge: V3;
}
export interface LandmarkFall {
  at: number;
  plan: FallPlan;
  parts: Part[];
  /** What it will leave, built out of sight before it is wanted. */
  ready: string[];
  drawn: number;
}

const figureDelay = 0.12,
  figureFlight = 1.45,
  // Pieces standing this far off the ground break away as the top.
  belfry = 4;

const restOf = (plan: FallPlan) => plan.leaves.find((b) => b.id === plan.lies);

function liftPieces(self: Renderer, plan: FallPlan, at: number): LandmarkFall {
  const objects = Object.values(self.map.destruction!.objects).filter((o) => o.id.startsWith(plan.pieces) && o.stage < 2),
    ground = groundHeight(plan.foot.x, plan.foot.z, self.map),
    parts = new Map<Part["kind"], Part>();
  for (const { id, original: b } of objects) {
    const base = b.baseY ?? ground,
      kind = id === plan.figure ? "figure" : base > ground + belfry ? "top" : "foot";
    const hinge = kind === "figure" ? { x: b.x, y: base, z: b.z } : { ...plan.foot, y: kind === "top" ? base : ground };
    let part = parts.get(kind);
    if (!part) {
      const pivot = new pc.Entity(`landmark ${kind}`);
      self.app.root.addChild(pivot);
      parts.set(kind, (part = { pivot, kind, hinge }));
    } else if (kind === "top") part.hinge.y = Math.min(part.hinge.y, base);
    const visual = self.liftDestructible(id);
    // Built anew if the battle starts again with it in the air.
    self.objectStates.delete(id);
    if (!visual) continue;
    for (const body of visual.findComponents("rigidbody")) body.entity.destroy();
    for (const body of visual.findComponents("collision")) body.entity.destroy();
    visual.reparent(part.pivot);
  }
  for (const { pivot, hinge } of parts.values())
    for (const visual of pivot.children as pc.Entity[]) {
      visual.setLocalPosition(-hinge.x, -hinge.y, -hinge.z);
      visual.setLocalEulerAngles(0, 0, 0);
    }
  return { at, plan, parts: [...parts.values()], ready: [], drawn: -Infinity };
}

const turned = new pc.Quat(),
  axis = new pc.Vec3();
function pose(self: Renderer, fall: LandmarkFall, seconds: number) {
  const { toward } = fall.plan,
    whole = sceneRules.drop / 30;
  axis.set(toward.z, 0, -toward.x);
  for (const { pivot, kind, hinge } of fall.parts) {
    let { x, y, z } = hinge,
      angle = 0;
    if (kind === "figure") {
      const t = Math.max(0, Math.min(1, (seconds - figureDelay) / figureFlight)),
        rest = restOf(fall.plan);
      if (rest) {
        const floor = groundHeight(rest.x, rest.z, self.map);
        x += (rest.x - x) * t;
        z += (rest.z - z) * t;
        // Let go from rest, she falls as anything does.
        y += (floor + 0.05 - y) * t * t;
      }
      angle = 48 * Math.sin(Math.PI * t) * (1 - t * 0.4);
    } else {
      const t = Math.max(0, Math.min(1, (seconds - 0.25) / (whole - 0.25))),
        ground = groundHeight(hinge.x, hinge.z, self.map);
      if (kind === "top") {
        angle = 104 * t ** 2.1;
        y += (ground + 1.2 - y) * t ** 2.4;
        x += toward.x * 5 * t ** 1.5;
        z += toward.z * 5 * t ** 1.5;
      } else {
        angle = 30 * t ** 3;
        y -= 7 * Math.max(0, (t - 0.45) / 0.55) ** 2;
      }
    }
    pivot.setPosition(x, y, z);
    pivot.setRotation(turned.setFromAxisAngle(axis, angle));
  }
}

// The shell in the belfry, then stone and dust: once each, as its moment passes.
function effects(self: Renderer, fall: LandmarkFall, from: number, to: number) {
  const { foot, toward } = fall.plan,
    core = self.battle().core,
    ground = groundHeight(foot.x, foot.z, self.map),
    passes = (at: number) => from < at && to >= at,
    along = (d: number, y: number): V3 => ({ x: foot.x + toward.x * d, y: ground + y, z: foot.z + toward.z * d });
  if (passes(0)) {
    core.blast(along(0.4, 9.5), "field", 31, 1);
    self.debris.spawn(along(1, 9), "chalk", 10, 77, { scale: 1.6, speed: 1.6, lift: 1 });
  }
  if (passes(0.55)) self.debris.spawn(along(1.5, 10), "chalk", 6, 78, { scale: 1.3, speed: 0.8 });
  if (passes(figureDelay + figureFlight)) {
    const rest = restOf(fall.plan);
    if (rest) core.shellDust({ x: rest.x, y: groundHeight(rest.x, rest.z, self.map), z: rest.z }, 0.7, 41);
  }
  // The lower walls go into their own dust.
  if (passes(1)) core.stoneDust(along(0, 0), 5, 42);
  if (passes(1.5)) core.stoneDust(along(3, 3), 5, 43);
  if (passes(sceneRules.drop / 30)) {
    for (const [i, d] of [2, 7, 12].entries()) {
      core.stoneDust(along(d, 0), 6, 50 + i);
      self.debris.spawn(along(d, 0.8), "chalk", 6, 90 + i, { scale: 1.8, speed: 1.1, lift: 0.8 });
    }
    core.shake(along(6, 0), 0.8, 3);
  }
}

export function drawLandmarkFall(self: Renderer, g: RenderScene, tick: number) {
  const pieces = self.setPieces;
  if (!pieces) return;
  const s = sceneNow(g, tick);
  const falling = s?.lands !== undefined && tick < s.lands;
  if (!pieces.fall) {
    if (!s || !falling) return;
    pieces.fall = liftPieces(self, scenePlan(g.map, s).fall!, s.at);
  }
  const fall = pieces.fall,
    lands = s && s.at === fall.at ? s.lands : undefined;
  // Told from the landing, so a skipped scene comes down at once.
  const seconds = lands === undefined ? Infinity : (tick - lands + sceneRules.drop) / 30;
  if (lands !== undefined) effects(self, fall, fall.drawn, seconds);
  fall.drawn = seconds;
  if (seconds < sceneRules.drop / 30) {
    readyNext(self, fall);
    return pose(self, fall, seconds);
  }
  for (const { pivot } of fall.parts) if (pivot.enabled) pivot.enabled = false;
  if (s && s.at === fall.at) return;
  dropLandmarkFall(self);
}
// Building the heap took 120 ms in the frame it landed. Instead a piece a frame
// is built while the men who took the flag are on the screen, and only shown then.
function readyNext(self: Renderer, fall: LandmarkFall) {
  const leaf = fall.plan.leaves[fall.ready.length];
  if (!leaf) return;
  fall.ready.push(leaf.id!);
  const hp = leaf.maxHp ?? 180;
  self.buildDestructible({ id: leaf.id!, original: laidPiece(self.map, leaf), hp, maxHp: hp, stage: 0, lining: false }, -1);
  const visual = self.objectVisuals.get(leaf.id!);
  if (visual) visual.enabled = false;
}
/** The heap is on the ground: what was made ready is shown, on its own, and no scenery is built again for it. */
export function landPieces(self: Renderer, change: DestructionChange) {
  const fall = self.setPieces?.fall;
  if (!fall) return;
  for (const { id } of change.objects) {
    const object = self.map.destruction!.objects[id],
      visual = self.objectVisuals.get(id);
    if (visual && fall.ready.includes(id)) visual.enabled = true;
    // Lifted already: noted as gone here, so its scenery is not built again without it.
    if (!visual && object.stage === 2) self.buildDestructible(object);
  }
}
export function dropLandmarkFall(self: Renderer) {
  // Anything made ready that never came down (a tank stood there, or the battle began again).
  for (const id of self.setPieces?.fall?.ready ?? []) {
    if (self.map.destruction?.objects[id]) continue;
    self.objectVisuals.get(id)?.destroy();
    self.objectVisuals.delete(id);
    self.objectStates.delete(id);
  }
  for (const { pivot } of self.setPieces?.fall?.parts ?? []) pivot.destroy();
  if (self.setPieces) self.setPieces.fall = undefined;
}
