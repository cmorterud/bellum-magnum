// Cover that gives way: walls and timbers failing after damage, and the map's
// destruction state changing under the battle.
//
// Functions here take the Game (src/simulation.ts) as `g`; the Game keeps a
// method of the same name that calls each.
import type { Soldier } from "../sim-types";
import { checkEmplacementSupport } from "../emplacements";
import { navigationSteps } from "../bot-aim";
import { battlePerformance } from "../engine/battle-performance";
import { igniteFromChange } from "../timber-fire";
import { insideCrushZone, kitCrushZone, kitFall } from "../kit-fall";
import { supportHeight, bodyBlocked, type Box } from "../map";
import { strainMoment } from "../moments";
import { strainRoad } from "../flag-jobs";
import type { DestructionChange } from "../destruction";
import type { Vec } from "../engine/vec";
import {
  cancelNavigationRebuild,
  carryClosestMemo,
  carryUnchangedWalking,
  invalidateNavigationSegments,
  navigationChangeBounds,
  navigationSegmentTouches,
} from "../navigation";
import { collapseDamage, collapseRepeatTicks } from "../combat-rules";
import type { Game } from "../simulation";

// Falling kit floors and roofs hurt whoever is still beneath them when the
// warning ends, and toppling walls whoever is where they land
// (src/kit-fall.ts); the collapse itself never kills outright.
// The tick a falling wall last crushed each soldier.
export const crushedAt = new WeakMap<Soldier, number>();

export function structuralFailure(g: Game, change: DestructionChange) {
  const fallen = change.objects
    .map((o) => g.map.destruction!.objects[o.id]?.original)
    .filter(
      (b): b is Box => !!b?.architecture && (b.architecture.part === "floor" || b.architecture.part === "roof") && b.architecture.level > 0,
    );
  const struck = g.players.filter(
    (p) =>
      p.hp > 0 &&
      fallen.some(
        (b) =>
          Math.abs(p.x - b.x) <= b.w / 2 + 0.2 &&
          Math.abs(p.z - b.z) <= b.d / 2 + 0.2 &&
          p.y < (b.baseY ?? 0) &&
          p.y > (b.baseY ?? 0) - 4.5,
      ),
  );
  // A tall wall goes over onto whoever stands in the strip it lands on.
  const zones = change.objects
    .map((o) => g.map.destruction!.objects[o.id]?.original)
    .filter((b): b is Box => b?.architecture?.part === "wall")
    .map((b) => kitCrushZone(kitFall(g.map, b)))
    .filter((z) => !!z);
  if (zones.length)
    for (const p of g.players) if (p.hp > 0 && !struck.includes(p) && zones.some((z) => insideCrushZone(z, p))) struck.push(p);
  g.applyDestruction(-1, change);
  // One building coming down hurts a soldier once, however many pieces land on them.
  for (const p of struck) {
    if (g.tick - (crushedAt.get(p) ?? -Infinity) < collapseRepeatTicks) continue;
    crushedAt.set(p, g.tick);
    g.damage(p, collapseDamage, -1, null, { kind: "collapse", weapon: "Falling masonry", from: { ...change.at } });
  }
}

// A bot checks his next step once for each change to the battlefield
// (safeBotDestination, src/bot-aim.ts). One that comes nowhere near that step
// leaves the answer as it was: on Spring Offensive every shell and every
// settling crater set all 64 men walking theirs through again, an eighth of
// an online room's work.
function keepCheckedStep(p: Soldier, revision: number) {
  const checked = navigationSteps.get(p);
  if (checked?.revision === revision - 1) checked.revision = revision;
}

export function applyDestruction(g: Game, actor: number, change: DestructionChange) {
  strainMoment(g, actor, change);
  strainRoad(g, change);
  igniteFromChange(g.fires, g.map, change, g.tick);
  if (change.geometry === false) {
    // Cosmetic tree damage advances the global destruction revision, but does
    // not change walkability. Preserve a graph pending a local rebuild instead
    // of discarding all its directed checks on the next path request.
    carryUnchangedWalking(g.map, change.revision);
    for (const p of g.players) keepCheckedStep(p, change.revision);
    g.collision.updateWorld?.(change);
    g.emit({ type: "destruction", actor, change });
    return;
  }
  const bounds = navigationChangeBounds(g.map, change),
    cells = navigationChangeBounds(g.map, change, true);
  invalidateNavigationSegments(g.map, change, cells, bounds);
  carryClosestMemo(g.map, change.revision, cells);
  // Keep the last complete graph available while new checks are scheduled.
  // Completed local checks survive cancellation by overlapping shell edits.
  if (g.navigationRestart && cancelNavigationRebuild(g.map)) battlePerformance.count("navigationRestarts");
  g.crowd?.ground.changed(change.at.x, change.at.z, Math.max(5, (change.crater?.radius ?? 0) * 2));
  g.collision.updateWorld?.(change);
  checkEmplacementSupport(g);
  for (const p of g.players) {
    const step = p.path[0];
    if (step && cells && !navigationSegmentTouches(p, step, cells)) keepCheckedStep(p, change.revision);
    let previous: Vec = p;
    // A crater settling (src/destruction.ts) only eases the bowl the blast
    // just cut, and that blast already sent the soldiers over it to plan
    // again: a second time a tick later held them up twice per shell.
    const affected =
      change.kind !== "settle" &&
      (!bounds ||
        p.path.some((point) => {
          const touches = navigationSegmentTouches(previous, point, bounds);
          previous = point;
          return touches;
        }));
    if (affected) {
      p.path = [];
      p.nextThink = g.tick + (p.id % 30);
    }
    if (p.mantle) {
      const m = p.mantle;
      if (
        Math.abs(supportHeight(m.from.x, m.from.z, g.map, m.from.y + 0.05) - m.from.y) < 0.02 &&
        Math.abs(supportHeight(m.to.x, m.to.z, g.map, m.to.y + 0.05) - m.to.y) < 0.02 &&
        !bodyBlocked(m.to.x, m.to.z, m.to.y, 0.45, g.map)
      )
        continue;
      p.mantle = null;
      p.landedAt = g.tick;
    }
    const ground = supportHeight(p.x, p.z, g.map, p.y + 0.23, 0.45);
    if (!p.hop && !p.fall) {
      if (p.hp > 0 && p.y - ground > 0.23) g.startFall(p);
      else p.y = ground;
    }
  }
  g.emit({ type: "destruction", actor, change });
}
