// A bot that keeps pressing to move but goes nowhere (wedged on a lip, in a
// corner a route doesn't fit, sliding to and fro along a wall) steps off in
// the first direction the ground lets it, then plans again from there. Only
// a stuck bot pays for the probes. The game says whether a bot is pressing
// to move and whether it should be watched at all (not while it shelters on
// purpose, rides or climbs), and how far a short step in a direction gets.
import type { Vec } from "../engine/vec";

export const unstickRules = {
  // Moving less than this...
  still: 0.15,
  // ...for this long while ordered to walk counts as stuck.
  ticks: 45,
  // How long the side step lasts.
  stepTicks: 15,
  // A bot moving back and forth (an assault wave along a trench wall) moves,
  // but gets nowhere: less than `wander` metres from where it was this long
  // ago counts as stuck too.
  wander: 1.2,
  wanderTicks: 90,
  // A station further off than this is somewhere to go, not where the bot stands.
  stationFar: 8,
  // A route leg refused within this many ticks counts as pressing to walk.
  refusedWithin: 10,
  // ...refused this many times running without his moving.
  refusedTimes: 3,
  // A bot whose turn to decide has not come for this long still counts as watched all the while: one in
  // a crowded battle carries its order up to botWorkRules.hardCarry ticks and its stride. At three, a
  // man on Mons's quay with no route stood there for good (2026-12-28).
  gap: 20,
};

interface Watch {
  x: number;
  z: number;
  tick: number;
  seen: number;
  step?: { x: number; z: number; until: number };
  // Where a wandering bot stood when it last got somewhere (unstickRules.wander).
  anchor?: { x: number; z: number; tick: number };
  // The anchor before that: back within `wander` of it is to and fro, not progress.
  before?: { x: number; z: number; tick: number };
  // Where it last stepped off, and how many times running it has been stuck there.
  stuck?: { x: number; z: number; times: number };
}
const watches = new WeakMap<object, Watch>();

export interface StuckQuery {
  tick: number;
  /** Pressing to move: a real stride, or no route at all to somewhere it means to go. */
  pressing: boolean;
  /** Following a route or steering on its own, and in no state that may press against a wall on purpose. */
  watched: boolean;
  /** Moves the bot makes that can shuttle to and fro (an assault wave): watched for wandering as well. */
  wanders: boolean;
  /** No route at all: try straight on first. */
  routeless: boolean;
  /** Where it means to go (only asked when it is stuck). */
  toward(): Vec;
  /** Whether a short step from where it stands, along (x, z), gets anywhere. */
  steps(x: number, z: number): boolean;
}
/** What to do this tick: carry on with a step (`carry`), start one (`step`), or nothing. */
export type StuckAnswer = { carry: boolean; x: number; z: number } | undefined;

function sliding(at: Vec, tick: number, w: Watch, wanders: boolean) {
  if (!wanders) {
    w.anchor = w.before = undefined;
    return false;
  }
  if (!w.anchor || Math.hypot(at.x - w.anchor.x, at.z - w.anchor.z) > unstickRules.wander) {
    // Back where it was before: the clock runs on from then.
    const back = w.before && Math.hypot(at.x - w.before.x, at.z - w.before.z) <= unstickRules.wander ? w.before : undefined;
    w.before = w.anchor;
    w.anchor = back ?? { x: at.x, z: at.z, tick };
  }
  if (tick - w.anchor.tick < unstickRules.wanderTicks) return false;
  w.anchor = w.before = undefined;
  // The usual wait has passed: step off now.
  w.tick = tick - unstickRules.ticks;
  return true;
}

/** Watches one bot (`body`, at its position) and answers whether it should step off. */
export function unstickStep(body: Vec & object, q: StuckQuery): StuckAnswer {
  const tick = q.tick;
  let w = watches.get(body);
  if (!w) watches.set(body, (w = { x: body.x, z: body.z, tick, seen: tick }));
  // A long gap in this bot's orders (dead or down) starts the watch again.
  if (tick - w.seen > unstickRules.gap) {
    w.x = body.x;
    w.z = body.z;
    w.tick = tick;
    w.step = undefined;
    w.anchor = w.before = undefined;
  }
  w.seen = tick;
  // Carry on with the step even while the route is being planned again.
  if (w.step && tick < w.step.until) return { carry: true, x: w.step.x, z: w.step.z };
  w.step = undefined;
  if (!q.pressing || !q.watched || (Math.hypot(body.x - w.x, body.z - w.z) >= unstickRules.still && !sliding(body, tick, w, q.wanders))) {
    w.x = body.x;
    w.z = body.z;
    w.tick = tick;
    return undefined;
  }
  if (tick - w.tick < unstickRules.ticks) return undefined;
  const toward = q.toward();
  const heading = Math.atan2(toward.x - body.x, toward.z - body.z);
  let answer: StuckAnswer;
  // Stuck again where it stepped off before: that way led nowhere, so begin with the next one. Always
  // taking the first that moved him, a man shuffled about a pocket of the quay at Mons for good (2026-12-28).
  const again = w.stuck && Math.hypot(body.x - w.stuck.x, body.z - w.stuck.z) < unstickRules.wander ? w.stuck : undefined,
    times = again ? again.times + 1 : 0,
    turns = q.routeless ? [0, 0.785, -0.785, 1.571, -1.571, 2.356, -2.356, 3.142] : [0.785, -0.785, 1.571, -1.571, 2.356, -2.356, 3.142];
  w.stuck = { x: again?.x ?? body.x, z: again?.z ?? body.z, times };
  for (let i = 0; i < turns.length; i++) {
    const turn = turns[(i + times) % turns.length],
      x = Math.sin(heading + turn),
      z = Math.cos(heading + turn);
    if (!q.steps(x, z)) continue;
    w.step = { x, z, until: tick + unstickRules.stepTicks };
    answer = { carry: false, x, z };
    break;
  }
  w.x = body.x;
  w.z = body.z;
  w.tick = tick;
  return answer;
}
