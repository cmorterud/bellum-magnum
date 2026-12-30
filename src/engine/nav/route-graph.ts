// Route graphs for any world: a height-aware lattice of walkable nodes, the
// walk checks between them (kept across local changes), nearest-node
// lookups, connected components and budgeted route searches.
//
// The engine knows nothing about a game's ground. A game describes its world
// as a `NavWorld` (src/navigation.ts builds one per battlefield): where node
// candidates lie, how a candidate tests out, whether one point can walk to
// another, and a revision that moves whenever walking may have changed.
// Every cache here is keyed by that world object, so a game keeps one
// `NavWorld` per map for as long as the map lives.
import { battlePerformance } from "../battle-performance";
import type { Work } from "../sliced-work";
import { dist, type Vec } from "../vec";
import { NavigationEdges, type NavigationBounds } from "./edges";
import { nearestCandidates } from "./nearest";
import { searchGraph, searchWork } from "./search";

export type { NavigationBounds } from "./edges";

/** What one node candidate's support and clearance tests found. */
export type NodeTest = { y: number | undefined; open: boolean };
/** A point to test as a route node; `probe` is a height to test at (decks, stairs). `key` names the test. */
export type NodeCandidate = { x: number; z: number; probe: number | undefined; key: string };
export const nodeCandidate = (x: number, z: number, probe?: number): NodeCandidate => ({ x, z, probe, key: `${x},${z},${probe}` });

/** Limits on route work, shared with whatever schedules bot decisions. Read live, so a game may tune them. */
export interface RouteBudget {
  // Ground samples that cost one unit of work.
  readonly samplesPerUnit: number;
  // The most nodes one deferred (bot) search opens.
  readonly searchNodes: number;
  // What a search is promised even when the tick's room has run out, and the least it gets.
  readonly searchFloor: number;
  readonly searchCrumb: number;
}

export interface NavWorld {
  /** Moves whenever walking may have changed (destruction). 0 for the world as authored. */
  readonly revision: number;
  /** The lattice spacing in metres; walk checks join nodes up to about 1.45 spacings apart. */
  readonly spacing: number;
  readonly budget: RouteBudget;
  /** Whether a soldier can walk from `a` straight to `b`. */
  walk(a: Vec, b: Vec): boolean;
  /** Whether the graph joins `a` to `b` (a walk, or a move the game allows between nodes, such as a vault). */
  step(a: Vec, b: Vec): boolean;
  /** Ground samples taken by `walk` so far (a running counter), for budgets. */
  walkSamples(): number;
  /**
   * Every node candidate, in a fixed order: `fixed`, the ones that never
   * change while the world lives (a game should hand back the same list each
   * time, since building key strings on every rebuild is dear), then `extra`,
   * the ones changes added (craters, breaches).
   */
  nodeCandidates(): { fixed: readonly NodeCandidate[]; extra: readonly NodeCandidate[] };
  /** The dear tests for one candidate on the world as it is now. */
  testNode(x: number, z: number, probe?: number): NodeTest;
  /** Whether a tested open node at height `y` is a route node (false for open air). */
  keepsNode?(y: number | undefined): boolean;
  /** An extra cost per edge, never negative (swimming), or undefined. */
  readonly edgeCost?: (u: Vec, v: Vec) => number;
  /** Whether something passing lies across the straight way from `a` to `b` (a fire): the graph's own costs find the way round. */
  barred?(a: Vec, b: Vec): boolean;
  /** For a match's copy of an authored world: the authored world, whose pristine graph it may share. */
  source?(): NavWorld | undefined;
  /** For an authored world: a private copy to build its pristine graph on. */
  fork?(): NavWorld;
}

export type NavigationGraph = { nodes: Vec[]; edges: number[][]; revision: number };
// The graph of each authored world before any change, built once on a private
// copy and shared by every match on it (each match gets its own copy of the
// retained walk checks).
export type PristineGraph = { nodes: Vec[]; edges: number[][]; checks: NavigationEdges };

// Each world's last finished graph.
export const navigation = new WeakMap<NavWorld, NavigationGraph>();
// Reuse unchanged graph-edge walk checks across local changes. Directed keys
// preserve the original sample order and exact route tie-breaking.
export const navigationSegments = new WeakMap<NavWorld, { revision: number; edges: NavigationEdges }>();
export const navigationWork = new WeakMap<NavWorld, { revision: number; work: Generator<boolean, { nodes: Vec[]; edges: number[][] }> }>();
export const pristineNavigation = new WeakMap<NavWorld, PristineGraph>();

export function navigationSegmentTouches(a: Vec, b: Vec, bounds: NavigationBounds) {
  return (
    Math.min(a.x, b.x) - 0.7 <= bounds.maxX &&
    Math.max(a.x, b.x) + 0.7 >= bounds.minX &&
    Math.min(a.z, b.z) - 0.7 <= bounds.maxZ &&
    Math.max(a.z, b.z) + 0.7 >= bounds.minZ
  );
}
// After a change to `revision`: checks over `bounds` walk again; the rest of
// `recount` only count as walked (NavigationEdges.invalidate), so graphs
// publish on the same tick as when all of `recount` was walked again and
// seeded battles stay the same.
export function invalidateNavigationSegments(world: NavWorld, revision: number, bounds?: NavigationBounds, recount?: NavigationBounds) {
  forgetNodeSamples(world, revision, recount ?? bounds);
  const memo = navigationSegments.get(world);
  if (!memo) return;
  memo.edges.invalidate(recount && bounds, recount);
  memo.revision = world.revision;
}
// A change that leaves walking as it was (cosmetic damage) still moves the
// revision: carry every cache across it instead of rebuilding.
export function carryUnchangedWalking(world: NavWorld, revision: number) {
  const memo = navigationSegments.get(world);
  if (memo && memo.revision === revision - 1) memo.revision = revision;
  const cached = navigation.get(world),
    pending = navigationWork.get(world);
  carryClosestMemo(cached, revision, { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity });
  if (cached?.revision === revision - 1) cached.revision = revision;
  if (pending) pending.revision = revision;
  carryNodeSamples(world, revision);
}
/** Drops a rebuild in progress (the last finished graph stays). True if there was one. */
export function cancelNavigationRebuild(world: NavWorld) {
  return navigationWork.delete(world);
}

// What each node candidate's tests found, kept between rebuilds. Every change
// used to test every candidate again (some 70% of a rebuild's own work on
// Spring Offensive), though a change reaches only the ground and cover around
// it. A sample is dropped when a change's region, grown by `nodeSampleReach`,
// covers it; a gap in the revisions (a change that did not come through here)
// drops them all.
export const nodeSampleReach = 3;
// `node` is the candidate's node key, `${x},${z}` or `${x},${z},${y}`.
// and `id` a small number that stands for that key.
type NodeSample = NodeTest & { x: number; z: number; node: string; id: number };
type NodeSamples = {
  revision: number;
  // The samples of the world's fixed candidates by their place in that list,
  // so a rebuild finds the thousands no change touched without hashing keys;
  // those of the extra candidates by key.
  fixed: readonly NodeCandidate[];
  known: (NodeSample | undefined)[];
  samples: Map<string, NodeSample>;
  ids: Map<string, number>;
};
const nodeSamples = new WeakMap<NavWorld, NodeSamples>();
function forgetNodeSamples(world: NavWorld, revision: number, bounds: NavigationBounds | undefined) {
  const memo = nodeSamples.get(world);
  if (!memo) return;
  if (memo.revision !== revision - 1 || !bounds) {
    nodeSamples.delete(world);
    return;
  }
  memo.revision = revision;
  const r = nodeSampleReach;
  const inside = (s: NodeSample) => s.x >= bounds.minX - r && s.x <= bounds.maxX + r && s.z >= bounds.minZ - r && s.z <= bounds.maxZ + r;
  const known = memo.known;
  for (let i = 0; i < known.length; i++) {
    const s = known[i];
    if (s && inside(s)) known[i] = undefined;
  }
  for (const [key, s] of memo.samples) if (inside(s)) memo.samples.delete(key);
}
export function carryNodeSamples(world: NavWorld, revision: number) {
  const memo = nodeSamples.get(world);
  if (memo && memo.revision === revision - 1) memo.revision = revision;
}
function nodeSampleMemo(world: NavWorld) {
  const revision = world.revision;
  let memo = nodeSamples.get(world);
  if (!memo || memo.revision !== revision) {
    memo = { revision, fixed: [], known: [], samples: new Map(), ids: new Map() };
    nodeSamples.set(world, memo);
  }
  return memo;
}
const countedStep = (world: NavWorld) => (a: Vec, b: Vec) => {
  battlePerformance.count("navigationChecks");
  return world.step(a, b);
};
export function* navigationRebuild(world: NavWorld, near: Vec[]): Generator<boolean, { nodes: Vec[]; edges: number[][] }> {
  const { nodes, nodeKeys } = yield* navigationNodeWork(world);
  const edges = yield* navigationMemo(world).slices(nodes, nodeKeys, world.spacing, countedStep(world), near);
  return { nodes, edges };
}
export const navigationChecksPerTick = 256;
// A deterministic limit of walk checks per tick keeps path scheduling
// independent of render FPS in headless games. The rebuild's bookkeeping
// (node sampling, cached rows) pauses too but doesn't count toward it.
// The browser also passes a wall-clock deadline shared by every tick of one
// frame, so catch-up ticks after a slow frame don't multiply the work.
// maxSteps also caps the bookkeeping steps (a server, whose clock can't
// serve as a deadline).
export function advanceNavigation(
  world: NavWorld,
  near: Vec[] = [],
  budget = navigationChecksPerTick,
  deadline = Infinity,
  maxSteps = Infinity,
  restart = true,
) {
  const revision = world.revision;
  const cached = navigation.get(world);
  if (cached?.revision === revision || (!cached && !revision)) return;
  const start = battlePerformance.begin();
  try {
    let pending = navigationWork.get(world);
    if (!pending || (restart && pending.revision !== revision)) {
      pending = { revision, work: navigationRebuild(world, near) };
      navigationWork.set(world, pending);
    }
    for (let checks = 0, steps = 0; checks < budget && steps < maxSteps; steps++) {
      const result = pending.work.next();
      if (result.done) {
        navigation.set(world, { ...result.value, revision: pending.revision });
        navigationWork.delete(world);
        battlePerformance.count("navigationPublishes");
        return;
      }
      if (result.value) checks++;
      if (deadline !== Infinity && performance.now() >= deadline) return;
    }
  } finally {
    battlePerformance.end("navigationSlice", start);
  }
}
export function navigationMemo(world: NavWorld) {
  const revision = world.revision;
  let memo = navigationSegments.get(world);
  if (!memo || memo.revision !== revision) {
    memo = { revision, edges: new NavigationEdges() };
    navigationSegments.set(world, memo);
  }
  return memo.edges;
}
// Navigation nodes are sampled in two passes: cheap candidate points first,
// then the support and clearance tests, which yield so a rebuild can pause.
export function navigationNodes(world: NavWorld) {
  const work = navigationNodeWork(world);
  let result = work.next();
  while (!result.done) result = work.next();
  return result.value;
}
export function* navigationNodeWork(world: NavWorld): Generator<boolean, { nodes: Vec[]; nodeKeys: string[] }> {
  const nodes: Vec[] = [],
    nodeKeys: string[] = [];
  const memo = nodeSampleMemo(world);
  const { fixed, extra } = world.nodeCandidates();
  if (memo.fixed !== fixed) {
    memo.fixed = fixed;
    memo.known = new Array(fixed.length).fill(undefined);
  }
  const { known, samples, ids } = memo;
  // The tests for one candidate, as they come out on the world as it is now.
  const test = ({ x, z, probe }: NodeCandidate): NodeSample => {
    const { y, open } = world.testNode(x, z, probe);
    const node = `${x},${z}${y === undefined ? "" : "," + y}`;
    let id = ids.get(node);
    if (id === undefined) ids.set(node, (id = ids.size));
    return { x, z, y, open, node, id };
  };
  // The node ids this pass has listed.
  let listed = new Uint8Array(ids.size + 1024);
  const evaluate = (s: NodeSample) => {
    if (!s.open || (world.keepsNode && !world.keepsNode(s.y))) return;
    if (s.id >= listed.length) {
      const more = new Uint8Array(s.id * 2);
      more.set(listed);
      listed = more;
    }
    if (listed[s.id]) return;
    listed[s.id] = 1;
    // A new point each pass: walkers tell a new graph's nodes from the last one's.
    nodes.push(s.y === undefined ? { x: s.x, z: s.z } : { x: s.x, z: s.z, y: s.y });
    nodeKeys.push(s.node);
  };
  for (let i = 0, total = fixed.length + extra.length; i < total; i++) {
    if (i < fixed.length) evaluate((known[i] ??= test(fixed[i])));
    else {
      const c = extra[i - fixed.length];
      let found = samples.get(c.key);
      if (!found) samples.set(c.key, (found = test(c)));
      evaluate(found);
    }
    if (i % 16 === 15) yield false;
  }
  return { nodes, nodeKeys };
}
export function pristineGraph(source: NavWorld): PristineGraph {
  let pristine = pristineNavigation.get(source);
  if (!pristine) {
    const world = source.fork ? source.fork() : source,
      built = graph(world, false);
    pristine = { nodes: built.nodes, edges: built.edges, checks: navigationMemo(world) };
    pristineNavigation.set(source, pristine);
  }
  return pristine;
}
export function graph(world: NavWorld, shared = true): NavigationGraph {
  const revision = world.revision;
  const cached = navigation.get(world);
  if (cached?.revision === revision) return cached;
  const source = shared && !revision && !navigationSegments.has(world) ? world.source?.() : undefined;
  if (source) {
    const pristine = pristineGraph(source);
    const result = { nodes: pristine.nodes, edges: pristine.edges, revision };
    navigation.set(world, result);
    navigationSegments.set(world, { revision, edges: pristine.checks.clone() });
    navigationWork.delete(world);
    return result;
  }
  const start = battlePerformance.begin();
  const { nodes, nodeKeys } = navigationNodes(world);
  const edges = navigationMemo(world).build(nodes, nodeKeys, world.spacing, countedStep(world));
  const result = { nodes, edges, revision };
  navigation.set(world, result);
  navigationWork.delete(world);
  battlePerformance.end("navigationBuild", start);
  return result;
}
// Retained walk checks whose kept result no longer matches walking the
// segment on the world as it is now. Tests expect none after changes.
export function staleNavigationChecks(world: NavWorld) {
  const stale: { a: Vec; b: Vec; pass: boolean }[] = [];
  let checked = 0;
  for (const check of navigationSegments.get(world)?.edges.retained() ?? []) {
    checked++;
    if (world.step(check.a, check.b) !== check.pass) stale.push(check);
  }
  return { checked, stale };
}
// The graph for the world as it is now: from the retained walk checks, as play
// builds it, or (fresh) from none. Tests compare the two after changes.
export function currentNavigationGraph(world: NavWorld, fresh = false) {
  if (!fresh) return graph(world, false);
  const { nodes, nodeKeys } = navigationNodes(world);
  return { nodes, edges: new NavigationEdges().build(nodes, nodeKeys, world.spacing, (a, b) => world.step(a, b)) };
}
// Build the graph ahead of a match, e.g. while a briefing is open. Passing an
// authored world prepares every later match on it.
export function prepareNavigation(world: NavWorld) {
  if (world.source?.()) graph(world);
  else pristineGraph(world);
}
// prepareNavigation as a job that yields between walk checks. It builds the
// same graph as pristineGraph, by the same steps in the same order.
export function* prepareNavigationWork(world: NavWorld): Work {
  if (world.source?.()) {
    graph(world);
    return;
  }
  if (pristineNavigation.has(world)) return;
  const runtime = world.fork ? world.fork() : world,
    revision = runtime.revision;
  const start = battlePerformance.begin();
  const { nodes, nodeKeys } = yield* navigationNodeWork(runtime);
  const edges = yield* navigationMemo(runtime).slices(nodes, nodeKeys, runtime.spacing, countedStep(runtime));
  navigation.set(runtime, { nodes, edges, revision });
  navigationWork.delete(runtime);
  battlePerformance.end("navigationBuild", start);
  // A match that started meanwhile built its own; keep that one.
  if (!pristineNavigation.has(world)) pristineNavigation.set(world, { nodes, edges, checks: navigationMemo(runtime) });
}
// Weakly connected components of a navigation graph, cached per graph
// object (a rebuilt graph is a new object).
export const componentCache = new WeakMap<object, Int32Array>();
// Each remembered nearest node keeps the box around every walk check that
// chose it (its candidates, and the nudged starts beside a wall), so a change
// elsewhere keeps it: only answers whose checks the change touches go.
export type ClosestFound = { at: Vec; i: number | undefined; revision?: number; minX: number; maxX: number; minZ: number; maxZ: number };
export const closestMemoSize = 4096;
export const closestMemo = new WeakMap<
  object,
  {
    revision: number;
    found: Map<string, ClosestFound>;
    unfinished?: Map<string, ClosestProgress>;
    // Answers of nodeAmong, kept while the world stays as it is.
    among?: Map<string, number | undefined>;
  }
>();
// A lookup from a spot no node can be walked to from is the dearest thing a
// bot does (every candidate from the spot and from sixteen spots round it,
// some 13,000 ground samples, 2,600 units of work). `limit` ground samples
// are spent on it in one call; a lookup that needs more hands back its place
// (`resume`) and the next call carries on from there.
export type ClosestProgress = { box: ClosestFound; stage: number; index: number };
export function closestNode(
  nodes: Vec[],
  p: Vec,
  world: NavWorld,
  limit = Infinity,
  resume?: ClosestProgress,
): ClosestFound | ClosestProgress {
  const box: ClosestFound = resume?.box ?? {
    at: { x: p.x, z: p.z, ...(p.y === undefined ? {} : { y: p.y }) },
    i: undefined,
    minX: p.x - 0.4,
    maxX: p.x + 0.4,
    minZ: p.z - 0.4,
    maxZ: p.z + 0.4,
  };
  const walk = (from: Vec, node: Vec) => {
    box.minX = Math.min(box.minX, node.x);
    box.maxX = Math.max(box.maxX, node.x);
    box.minZ = Math.min(box.minZ, node.z);
    box.maxZ = Math.max(box.maxZ, node.z);
    return world.walk(from, node);
  };
  const candidates = nearestCandidates(nodes, p);
  const began = world.walkSamples();
  // Stage 0 looks from the spot itself. A soldier can stand nearer a wall
  // than the planner's clearance allows, and then no route leaves its feet:
  // stages 1 to 16 plan from the nearest clear spot beside it instead (eight
  // round it at 0.2 m, then eight at 0.4 m); it walks there on the way to the
  // first node. Narrow stairs and catwalks need it, and so does a soldier
  // pressed against the corner of a prop on open ground.
  for (let stage = resume?.stage ?? 0, index = resume?.index ?? 0; stage <= 16; stage++, index = 0) {
    const k = (stage - 1) % 8,
      reach = stage <= 8 ? 0.2 : 0.4;
    const from = stage === 0 ? p : { ...p, x: p.x + Math.cos((k * Math.PI) / 4) * reach, z: p.z + Math.sin((k * Math.PI) / 4) * reach };
    for (; index < candidates.length; index++) {
      if (world.walkSamples() - began >= limit) return { box, stage, index };
      if (walk(from, nodes[candidates[index].i])) {
        box.i = candidates[index].i;
        return box;
      }
    }
  }
  return box;
}
// Every nearest node remembered for the world's graph, against a fresh search
// now. Tests check none went stale through a barrage.
export function staleClosestAnswers(world: NavWorld) {
  const available = navigation.get(world),
    memo = available && closestMemo.get(available);
  const stale: { key: string; kept?: number; now?: number }[] = [];
  let checked = 0,
    carried = 0;
  if (memo && memo.revision === world.revision)
    for (const [key, f] of memo.found) {
      if (f.revision !== memo.revision) carried++;
      const now = (closestNode(available.nodes, f.at, world) as ClosestFound).i;
      checked++;
      if (now !== f.i) stale.push({ key, kept: f.i, now });
    }
  return { checked, carried, stale };
}
export function carryClosestMemo(graph: object | undefined, revision: number, bounds?: NavigationBounds) {
  const memo = graph && closestMemo.get(graph);
  if (!memo || memo.revision !== revision - 1) return;
  memo.revision = revision;
  memo.among = undefined;
  if (!bounds) {
    memo.found.clear();
    return;
  }
  for (const [key, f] of memo.found)
    if (f.minX - 0.7 <= bounds.maxX && f.maxX + 0.7 >= bounds.minX && f.minZ - 0.7 <= bounds.maxZ && f.maxZ + 0.7 >= bounds.minZ)
      memo.found.delete(key);
}
export function navigationComponents(graph: { nodes: Vec[]; edges: number[][] }) {
  let component = componentCache.get(graph);
  if (component) return component;
  const n = graph.nodes.length,
    links: number[][] = Array.from({ length: n }, () => []);
  graph.edges.forEach((out, u) => {
    for (const v of out) {
      links[u].push(v);
      links[v]?.push(u);
    }
  });
  component = new Int32Array(n).fill(-1);
  for (let i = 0, id = 0; i < n; i++) {
    if (component[i] >= 0) continue;
    const stack = [i];
    component[i] = id;
    while (stack.length)
      for (const v of links[stack.pop()!])
        if (component[v] < 0) {
          component[v] = id;
          stack.push(v);
        }
    id++;
  }
  componentCache.set(graph, component);
  return component;
}
// The nearest graph node a soldier at `p` can walk to, or undefined.
// Planners try several goals from one start, and many soldiers share goals:
// each point's answer is remembered for this graph and revision.
export function rememberedClosest(available: NavigationGraph, world: NavWorld, p: Vec): number | undefined {
  const nodes = available.nodes;
  let memo = closestMemo.get(available);
  const revision = world.revision;
  if (!memo || memo.revision !== revision) closestMemo.set(available, (memo = { revision, found: new Map() }));
  const key = p.x.toFixed(2) + "," + p.z.toFixed(2) + "," + (p.y === undefined ? "" : p.y.toFixed(2));
  const answers = memo.found;
  const known = answers.get(key);
  // Least recently used first: a soldier stuck where no node can be reached
  // asks about the same spot every few ticks, and that answer is the dearest
  // (some 13,000 ground samples). Clearing everything at a size cap, with
  // a hundred soldiers' positions pouring in, lost it every few seconds.
  if (known) {
    answers.delete(key);
    answers.set(key, known);
    return known.i;
  }
  if (answers.size >= closestMemoSize) {
    let drop = closestMemoSize / 4;
    for (const old of answers.keys()) {
      answers.delete(old);
      if (--drop <= 0) break;
    }
  }
  // A bot's decision spends on this only what its tick has left.
  const limit = Number.isFinite(searchWork.room) ? searchRoom(world.budget) * world.budget.samplesPerUnit : Infinity;
  const began = world.walkSamples();
  const result = closestNode(nodes, p, world, limit, memo.unfinished?.get(key));
  if (Number.isFinite(limit)) spendSearchRoom((world.walkSamples() - began) / world.budget.samplesPerUnit);
  if ("stage" in result) {
    if ((memo.unfinished ??= new Map()).size >= closestMemoSize) memo.unfinished.clear();
    memo.unfinished.set(key, result);
    return undefined;
  }
  memo.unfinished?.delete(key);
  const found = result;
  found.revision = revision;
  answers.set(key, found);
  return found.i;
}
// The nearest node of one component that can be walked to from `p`. A spot in a
// doorway can step out either way, and its nearest node may be in a room that has
// been cut off: Ypres's Borry Farm flag stands at a pillbox door, and once shells
// had shut the pillbox no route led to the flag from the open field beside it.
function nodeAmong(available: NavigationGraph, world: NavWorld, p: Vec, component: ArrayLike<number>, wanted: number): number | undefined {
  const memo = closestMemo.get(available),
    key = wanted + "@" + p.x.toFixed(2) + "," + p.z.toFixed(2) + "," + (p.y === undefined ? "" : p.y.toFixed(2)),
    among = memo && (memo.among ??= new Map());
  if (among?.has(key)) return among.get(key);
  const found = nearestCandidates(available.nodes, p).find((c) => component[c.i] === wanted && world.walk(p, available.nodes[c.i]))?.i;
  if (among && among.size >= closestMemoSize) among.clear();
  among?.set(key, found);
  return found;
}
// The nodes a route from `a` to `b` runs between, or undefined where none does.
function routeEnds(available: NavigationGraph, world: NavWorld, a: Vec, b: Vec): { start: number; goal: number } | undefined {
  const start = rememberedClosest(available, world, a),
    goal = rememberedClosest(available, world, b);
  if (start === undefined || goal === undefined) return undefined;
  // Different components can never connect: skip a search that would visit
  // every node it can reach before failing.
  const component = navigationComponents(available);
  if (component[start] === component[goal]) return { start, goal };
  const beside = nodeAmong(available, world, b, component, component[start]);
  return beside === undefined ? undefined : { start, goal: beside };
}
// The last finished graph, or for an unchanged world the shared one (built on
// demand); undefined while a changed world's first rebuild runs.
function finishedGraph(world: NavWorld) {
  return navigation.get(world) ?? (world.revision ? undefined : graph(world));
}
// Whether the last finished route graph joins `a` to any of `goals` (one
// lookup per point and a component compare, no search): undefined while no
// graph is ready yet.
export function routesJoin(a: Vec, goals: readonly Vec[], world: NavWorld): boolean | undefined {
  const available = finishedGraph(world);
  if (!available) return undefined;
  return goals.some((b) => routeEnds(available, world, a, b) !== undefined);
}
// Whether the node routes from `a` start at can be walked to from `a` itself,
// rather than only from a clear spot beside it (closestNode's later stages).
export function leavesFrom(a: Vec, world: NavWorld): boolean {
  const available = finishedGraph(world);
  const start = available && rememberedClosest(available, world, a);
  return start !== undefined && world.walk(a, available!.nodes[start]);
}
// Whether any node can be walked to from `a` itself: rememberedClosest's first
// stage alone. Where none can, the full lookup goes on to sixteen spots beside
// `a`, over ten times the work, for an answer `leavesFrom` then turns down.
// Ask this first about a spot that is no use unless it can be left on foot.
export function reachesNode(a: Vec, world: NavWorld): boolean {
  const available = finishedGraph(world);
  if (!available) return false;
  return nearestCandidates(available.nodes, a).some((c) => world.walk(a, available.nodes[c.i]));
}
export const routeTrimReach = 30;
export function pathfind(
  a: Vec,
  b: Vec,
  world: NavWorld,
  deferred = false,
  // Optional extra cost per edge, never negative, such as a danger map. `bars` says
  // where a straight line, walkable as it is, crosses enough of it to look for a way round.
  extra?: ((a: Vec, b: Vec) => number) & { bars?: (a: Vec, b: Vec) => boolean },
  // No route longer than this (in metres, with any extra cost) is wanted:
  // the search stops as soon as none can exist.
  limit = Infinity,
  // How hard the goal draws the search on (searchGraph): above 1 a quicker search for a route a little dearer.
  pull = 1,
): Vec[] {
  const straight = (to: Vec) => world.walk(a, to) && !world.barred?.(a, to) && !extra?.bars?.(a, to);
  if (straight(b)) return [{ ...b }];
  // With no way round to be found, a barred line is still a way.
  const through = (): Vec[] => (extra?.bars?.(a, b) && world.walk(a, b) && !world.barred?.(a, b) ? [{ ...b }] : []);
  const available = deferred ? finishedGraph(world) : graph(world);
  if (!available) return through();
  const { nodes, edges } = available;
  const ends = routeEnds(available, world, a, b);
  if (!ends) return through();
  const { start, goal } = ends;
  const own = world.edgeCost;
  // Bots' searches (the deferred ones) open at most budget.searchNodes nodes.
  // One cut short leads toward the goal as far as it got, and the walker asks
  // again from there. Nor does a search take the tick past its ceiling: it
  // gets what room the tick has left, and never less than the search floor.
  const cap = deferred ? Math.min(world.budget.searchNodes, searchRoom(world.budget)) : Infinity;
  const opened = searchWork.expanded;
  const found = searchGraph(nodes, edges, start, goal, own && extra ? (u, v) => own(u, v) + extra(u, v) : (own ?? extra), limit, cap, pull);
  if (deferred) spendSearchRoom(searchWork.expanded - opened);
  if (!found) return through();
  const route: Vec[] = found.map((i) => nodes[i]);
  if (!searchWork.cut) route.push({ ...b });
  // Do not walk back to a nearby lattice anchor when the next one is clear.
  // Only anchors within `routeTrimReach`: each test walks the whole line from
  // `a` again, so on open ground with the route in view for 100 m this loop
  // alone took up to 32,000 ground samples in one decision. The walker asks
  // again long before it gets that far. The first anchor is always tested,
  // however far the next lies: it may be behind the walker.
  for (let first = true; route.length > 1 && (first || dist(a, route[1]) <= routeTrimReach) && straight(route[1]); first = false)
    route.shift();
  return route;
}
// What the next search of a bot's decision may spend: the room its tick has
// left, or the search floor while the decision's share of it lasts.
export function searchRoom(budget: RouteBudget): number {
  if (searchWork.room >= budget.searchFloor) return searchWork.room;
  return Math.max(searchWork.room, Math.min(budget.searchFloor, searchWork.floor), budget.searchCrumb);
}
export function spendSearchRoom(units: number) {
  const past = units - Math.max(0, searchWork.room);
  if (past > 0) searchWork.floor -= past;
  searchWork.room -= units;
}
