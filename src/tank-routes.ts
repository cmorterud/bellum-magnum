// Routes for bot-driven tanks. A tank is 8 m long, turns slowly, cannot
// climb a bank or cross a gap wider than its tracks bridge, so it cannot use
// the infantry's paths. Bots plan on a coarse grid of their own: a step from
// one node to the next is open when the hull fits, facing along the step, at
// the step's middle and at its end (src/tanks.ts tankFits). Checks are cached
// for a while and spread over ticks, so planning stays cheap.
import type { Vec } from "./engine/vec";

export const routeRules = {
  // Metres between grid nodes.
  cell: 3,
  // Nodes a single plan may open before it settles for the closest approach.
  expansions: 1800,
  // How long a step's check is trusted before it is looked at again: craters,
  // wrecks and fallen walls change the ground.
  cacheTicks: 40 * 30,
  // How long a step a tank actually got stuck on stays closed.
  blockedTicks: 45 * 30,
  // Replan this often while driving, or sooner if the goal moves.
  replanTicks: 8 * 30,
  // Waypoints this close are reached.
  reach: 3.5,
  // Fresh hull checks a plan may make in one tick before it goes on next
  // tick. Most plans finish inside it; the long searches that stalled the
  // server for 250-580 ms are spread out. A check (34 ground samples under
  // the tracks and the obstacle tests) measured 20-25 µs, so this is about
  // 25-30 ms (2026-12-09). It was 3000 (~75 ms). Lower caps only reshuffle
  // the seeded rounds: over seven Ypres CTF seeds 3000 and 800 each had a
  // flag taken inside 160 s in three or four, but 800 and 1000 missed the
  // one bot-progress plays (12345), where 1200 takes it at 133 s.
  checksPerTick: 1200,
  // What a replan gets on a tick the bots have already filled.
  floorChecksPerTick: 300,
  // A plan still going after this long starts again from where the tank is.
  planTicks: 10 * 30,
  // A fresh tank's first route is warmed over the last ticks of the respawn
  // wait, this many checks a tick (src/tanks.ts warmSpawnRoute).
  warmTicks: 4 * 30,
  warmChecksPerTick: 1000,
};

export interface TankRoute {
  goal: Vec;
  points: Vec[];
  until: number;
  // Whether the route reaches the goal or only the nearest place it could.
  complete: boolean;
  // Whether the plan ran out of budget before it finished searching: its end
  // is only a stage on the way, not the closest the tank can get.
  exhausted: boolean;
}

type Fits = (x: number, z: number, yaw: number) => boolean;
interface Cache {
  tick: number;
  steps: Map<number, { ok: boolean; tick: number }>;
  blocked: Map<number, number>;
}
const caches = new WeakMap<object, Cache>();

// Eight neighbours, clockwise from north (-z), with their headings.
const steps = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
] as const;
const headings = steps.map(([dx, dz]) => Math.atan2(dx, -dz));
const nodeKey = (i: number, j: number) => (i + 2048) * 4096 + (j + 2048);
const stepKey = (i: number, j: number, d: number) => nodeKey(i, j) * 8 + d;

function cacheFor(owner: object) {
  let c = caches.get(owner);
  if (!c) caches.set(owner, (c = { tick: 0, steps: new Map(), blocked: new Map() }));
  return c;
}

// Close the step a tank stuck on (the node it was heading for) for a while.
export function blockRouteNear(owner: object, at: Vec, tick: number) {
  const c = cacheFor(owner),
    cell = routeRules.cell;
  const i = Math.round(at.x / cell),
    j = Math.round(at.z / cell);
  for (let di = -1; di <= 1; di++)
    for (let dj = -1; dj <= 1; dj++) if (!di || !dj) c.blocked.set(nodeKey(i + di, j + dj), tick + routeRules.blockedTicks);
}

// A plan in progress: the A* search state, kept between ticks so a long
// search spreads over several of them (continueTankPlan).
export interface TankPlan {
  from: Vec;
  goal: Vec;
  standoff: number;
  started: number;
  si: number;
  sj: number;
  gi: number;
  gj: number;
  start: number;
  g: Map<number, number>;
  parent: Map<number, number>;
  where: Map<number, [number, number]>;
  heap: [number, number][];
  closed: Set<number>;
  best: number;
  bestH: number;
  expansions: number;
}

export function startTankPlan(from: Vec, goal: Vec, tick: number, standoff = 0): TankPlan {
  const cell = routeRules.cell;
  const si = Math.round(from.x / cell),
    sj = Math.round(from.z / cell);
  const gi = Math.round(goal.x / cell),
    gj = Math.round(goal.z / cell);
  const start = nodeKey(si, sj),
    h0 = Math.hypot(si - gi, sj - gj);
  return {
    from: { x: from.x, z: from.z },
    goal: { x: goal.x, z: goal.z },
    standoff,
    started: tick,
    si,
    sj,
    gi,
    gj,
    start,
    g: new Map([[start, 0]]),
    parent: new Map(),
    where: new Map([[start, [si, sj]]]),
    heap: [[h0, start]],
    closed: new Set(),
    best: start,
    bestH: h0,
    expansions: 0,
  };
}

/**
 * Runs a plan on until it finishes or has made `budget` fresh hull checks
 * (cached steps cost nothing), and returns the route once it is done. Each
 * check is a few ground samples under the hull; an uncached plan used to make
 * up to 57,600 of them in one tick (253 ms measured, 2026-12-09).
 */
export function continueTankPlan(owner: object, plan: TankPlan, tick: number, fits: Fits, budget = Infinity): TankRoute | undefined {
  const c = cacheFor(owner),
    cell = routeRules.cell;
  c.tick = tick;
  const { gi, gj, heap } = plan;
  let checks = 0;
  const open = (i: number, j: number, d: number) => {
    const blockedUntil = c.blocked.get(nodeKey(i + steps[d][0], j + steps[d][1]));
    if (blockedUntil !== undefined && blockedUntil > tick) return false;
    const key = stepKey(i, j, d),
      known = c.steps.get(key);
    if (known && tick - known.tick < routeRules.cacheTicks) return known.ok;
    // The hull must fit facing along the step from where it starts to where
    // it ends: it turns onto the step at the start and crosses at an angle.
    const yaw = headings[d];
    let ok = true;
    for (const k of [0, 0.34, 0.67, 1]) {
      checks++;
      if (!(ok = fits((i + steps[d][0] * k) * cell, (j + steps[d][1] * k) * cell, yaw))) break;
    }
    c.steps.set(key, { ok, tick });
    return ok;
  };
  const h = (i: number, j: number) => Math.hypot(i - gi, j - gj);
  // A plain binary heap of [f, key].
  const push = (item: [number, number]) => {
    heap.push(item);
    for (let n = heap.length - 1; n > 0; ) {
      const up = (n - 1) >> 1;
      if (heap[up][0] <= heap[n][0]) break;
      [heap[up], heap[n]] = [heap[n], heap[up]];
      n = up;
    }
  };
  const pop = () => {
    const top = heap[0],
      last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let n = 0; ; ) {
        const l = n * 2 + 1,
          r = l + 1;
        let m = n;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === n) break;
        [heap[m], heap[n]] = [heap[n], heap[m]];
        n = m;
      }
    }
    return top;
  };
  const { g, parent, where, closed } = plan;
  let reached = false;
  const near = Math.max(0, plan.standoff / cell);
  // A node is expanded whole: the budget is looked at between nodes, so a
  // tick does at most one node's eight steps (32 checks) past it.
  while (heap.length && plan.expansions < routeRules.expansions) {
    if (checks >= budget) return undefined;
    const [, key] = pop();
    if (closed.has(key)) continue;
    closed.add(key);
    plan.expansions++;
    const [i, j] = where.get(key)!;
    const left = h(i, j);
    if (left < plan.bestH) {
      plan.bestH = left;
      plan.best = key;
    }
    if (left <= Math.max(0.5, near)) {
      plan.best = key;
      reached = true;
      break;
    }
    for (let d = 0; d < 8; d++) {
      const ni = i + steps[d][0],
        nj = j + steps[d][1],
        next = nodeKey(ni, nj);
      if (closed.has(next) || !open(i, j, d)) continue;
      const cost = (g.get(key) ?? 0) + (d % 2 ? Math.SQRT2 : 1);
      if (cost >= (g.get(next) ?? Infinity)) continue;
      g.set(next, cost);
      parent.set(next, key);
      where.set(next, [ni, nj]);
      push([cost + h(ni, nj) * 1.05, next]);
    }
  }
  const chain: Vec[] = [];
  for (let k: number | undefined = plan.best; k !== undefined && k !== plan.start; k = parent.get(k)) {
    const [i, j] = where.get(k)!;
    chain.push({ x: i * cell, z: j * cell });
  }
  chain.reverse();
  const goal = plan.goal;
  if (reached && chain.length) chain.push({ x: goal.x, z: goal.z });
  return {
    goal: { x: goal.x, z: goal.z },
    points: smooth(plan.from, chain, fits),
    until: tick + routeRules.replanTicks,
    complete: reached,
    exhausted: !reached && plan.expansions >= routeRules.expansions,
  };
}

// A* from a tank's position towards a goal, all at once. Returns waypoints
// (not including the start), or an empty list when even the first step is closed.
export function planTankRoute(owner: object, from: Vec, goal: Vec, tick: number, fits: Fits, standoff = 0): TankRoute {
  return continueTankPlan(owner, startTankPlan(from, goal, tick, standoff), tick, fits)!;
}

// Drop waypoints the hull can drive straight past: a tank on a zig-zag of
// grid steps would spend its time turning.
function smooth(from: Vec, points: Vec[], fits: Fits) {
  if (points.length < 3) return points;
  const out: Vec[] = [];
  let anchor = from,
    i = 0;
  while (i < points.length) {
    let far = i;
    for (let k = Math.min(points.length - 1, i + 6); k > i; k--)
      if (straight(anchor, points[k], fits)) {
        far = k;
        break;
      }
    out.push(points[far]);
    anchor = points[far];
    i = far + 1;
  }
  return out;
}

function straight(a: Vec, b: Vec, fits: Fits) {
  const length = Math.hypot(b.x - a.x, b.z - a.z),
    yaw = Math.atan2(b.x - a.x, a.z - b.z);
  for (let d = 0.75; d < length; d += 0.75) {
    const k = d / length;
    if (!fits(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, yaw)) return false;
  }
  return true;
}
