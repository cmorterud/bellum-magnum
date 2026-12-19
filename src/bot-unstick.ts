// A bot that keeps pressing to move but goes nowhere (wedged on the lip of
// a trench, in a corner a route doesn't fit) steps off in the first
// direction the ground lets it, then plans again from there. Only a stuck
// bot pays for the probes.
import { dist, moveOnMap, walkSegment } from "./map";
import type { Vec } from "./engine/vec";
import { usesVillageTactics } from "./village-tactics";
import { refusedLegs } from "./bot-aim";
import type { Game } from "./simulation";
import { firingPosition } from "./combat-rules";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";

export const unstickRules = {
  // Moving less than this...
  still: 0.15,
  // ...for this long while ordered to walk counts as stuck.
  ticks: 45,
  // How long the side step lasts.
  stepTicks: 15,
  // An assault wave sliding back and forth along a trench wall moves, but
  // gets nowhere: less than `wander` metres from where it was this long ago
  // counts as stuck too.
  wander: 1.2,
  wanderTicks: 90,
  // A station further off than this is somewhere to go, not where the bot stands.
  stationFar: 8,
  // A route leg refused within this many ticks counts as pressing to walk.
  refusedWithin: 10,
  // ...refused this many times running without his moving.
  refusedTimes: 3,
};

// Where a routeless bot still means to go: its post, or on a village-tactics
// map with no post found, its flag (not a firing-step station).
function wantedGoal(g: Game, p: Soldier): Vec | undefined {
  if (p.villagePlan) return dist(p, p.villagePlan.goal) > 3 ? p.villagePlan.goal : undefined;
  // Standing as if on his firing step with the step still far off and no
  // route to it (a soldier put down in a pocket the shelling closed stood
  // there for the rest of his life). One on a flag is busy there.
  const station = firingPosition(g, p);
  if (station && !g.ctf && p.mode === "Firing step" && dist(p, station) > unstickRules.stationFar) return station;
  const flag = g.sectors[p.objective];
  if (!flag || !usesVillageTactics(g.map) || dist(p, flag) <= 6 || g.ctf || firingPosition(g, p)) return undefined;
  return flag;
}

// Orders that keep a bot where it is on purpose.
const keptStill = new Set([
  "Waiting for zero hour",
  "Following the barrage",
  "Falling back behind the barrage",
  "Forming up",
  "Stacking",
  "Overwatch",
  "Holding the line",
  "Firing prone",
  "Scanning",
  "Gone to ground",
  "Braced behind cover",
  "Artillery shelter",
  "Evade artillery",
  "Escape gas",
  "Manning gun",
  "Laying mortar",
  "Siting gun",
  "Setting up gun",
  "Tank",
]);

interface Watch {
  x: number;
  z: number;
  tick: number;
  seen: number;
  step?: { x: number; z: number; until: number };
  // Where an assault wave stood when it last got somewhere (unstickRules.wander).
  anchor?: { x: number; z: number; tick: number };
  // The anchor before that: back within `wander` of it is to and fro, not progress.
  before?: { x: number; z: number; tick: number };
}
const watches = new WeakMap<Soldier, Watch>();

// An assault wave that keeps moving without getting anywhere: sliding to and
// fro along a trench wall it means to cross (src/assault.ts).
// So is a village soldier relocating to his post who shuffles about a pier
// at a doorway, each step undone by the next replan (Spring Offensive's
// presbytery, 2026-12-19).
function sliding(g: Game, p: Soldier, w: Watch) {
  if (p.mode !== "Advancing with squad" && !(p.mode === "Moving to cover" && p.villagePlan)) {
    w.anchor = w.before = undefined;
    return false;
  }
  if (!w.anchor || dist(p, w.anchor) > unstickRules.wander) {
    // Back where it was before (a wave shuttling 2 m along a trench wall at
    // Ypres, 2026-12-19): the clock runs on from then.
    const back = w.before && dist(p, w.before) <= unstickRules.wander ? w.before : undefined;
    w.before = w.anchor;
    w.anchor = back ?? { x: p.x, z: p.z, tick: g.tick };
  }
  if (g.tick - w.anchor.tick < unstickRules.wanderTicks) return false;
  w.anchor = w.before = undefined;
  // The usual wait has passed: step off now.
  w.tick = g.tick - unstickRules.ticks;
  return true;
}

export function unstick(g: Game, p: Soldier, c: Command): Command {
  // Ordered to walk, or left with no route at all to a post still well off
  // (no planned route leaves some spots on a fire step or a trench lip).
  const goal = !p.path.length && p.target < 0 && !keptStill.has(p.mode) ? wantedGoal(g, p) : undefined;
  // His route's first leg refused a moment ago (src/bot-aim.ts): each replan
  // hands him the same leg and he stands still between them, wedged.
  const refused = refusedLegs.get(p);
  const wedged =
    !!refused &&
    refused.count >= unstickRules.refusedTimes &&
    g.tick - refused.tick <= unstickRules.refusedWithin &&
    !keptStill.has(p.mode) &&
    p.target < 0;
  const routeless = !!goal || wedged;
  // Standing on a waypoint whose next leg it can't walk from there (two men
  // of a village garrison met in a doorway on one, 2026-12-13): its steps
  // come to nothing, so it presses on nowhere and counts as walking.
  const parked =
    p.path.length > 1 &&
    dist(p, p.path[0]) < 0.35 &&
    p.target < 0 &&
    !keptStill.has(p.mode) &&
    Math.hypot(c.x, c.z) < 0.5 &&
    !walkSegment(p, p.path[1], g.map);
  const moving = Math.hypot(c.x, c.z) >= 0.5 || routeless || parked;
  let w = watches.get(p);
  if (!w) watches.set(p, (w = { x: p.x, z: p.z, tick: g.tick, seen: g.tick }));
  // A gap in this bot's orders (dead, down, or not its turn to think for a
  // while) starts the watch again.
  if (g.tick - w.seen > 3) {
    w.x = p.x;
    w.z = p.z;
    w.tick = g.tick;
    w.step = undefined;
    w.anchor = w.before = undefined;
  }
  w.seen = g.tick;
  if (w.step && g.tick < w.step.until) {
    // Carry on with the step even while the route is being planned again.
    c.x = w.step.x;
    c.z = w.step.z;
    c.sprint = false;
    return c;
  }
  w.step = undefined;
  // Only a bot following its route: sheltering from shells or gas, a cover
  // dash or a charge may press against a wall on purpose.
  // An assault wave steers straight for its next crater or trench with no
  // planned route (src/assault.ts), and can press into a trench wall it
  // cannot climb: watch it as if it followed one.
  const steered = p.path.length > 0 || routeless || p.mode === "Advancing with squad";
  if (
    !moving ||
    !steered ||
    p.artilleryEvade ||
    p.gasEscape ||
    p.combatCover ||
    p.charge ||
    p.mantle ||
    p.hop ||
    p.fall ||
    p.downed ||
    p.tending ||
    p.carrying ||
    p.rescueOf !== undefined ||
    p.mountedGun !== undefined ||
    p.tank !== undefined ||
    p.sidecar !== undefined ||
    (dist(p, w) >= unstickRules.still && !sliding(g, p, w))
  ) {
    w.x = p.x;
    w.z = p.z;
    w.tick = g.tick;
    return c;
  }
  if (g.tick - w.tick < unstickRules.ticks) return c;
  const toward = goal ?? (wedged ? refused!.toward : { x: p.x + c.x, z: p.z + c.z });
  const heading = Math.atan2(toward.x - p.x, toward.z - p.z);
  for (const turn of routeless
    ? [0, 0.785, -0.785, 1.571, -1.571, 2.356, -2.356, 3.142]
    : [0.785, -0.785, 1.571, -1.571, 2.356, -2.356, 3.142]) {
    const x = Math.sin(heading + turn),
      z = Math.cos(heading + turn);
    const to = moveOnMap(p, { x: x * 0.3, z: z * 0.3 }, g.map);
    if (dist(to, p) < 0.2) continue;
    w.step = { x, z, until: g.tick + unstickRules.stepTicks };
    c.x = x;
    c.z = z;
    c.sprint = false;
    p.path = [];
    p.nextThink = Math.min(p.nextThink, g.tick + unstickRules.stepTicks);
    break;
  }
  w.x = p.x;
  w.z = p.z;
  w.tick = g.tick;
  return c;
}
