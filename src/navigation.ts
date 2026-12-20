import { battlePerformance } from "./engine/battle-performance";
import { botWorkRules } from "./ai/scheduler";
import { runtimeMap, runtimeSource, type DestructionChange } from "./destruction";
import type { Vec } from "./engine/vec";
import {
  blocked,
  bodyBlocked,
  canalDepthInto,
  dist,
  groundHeight,
  industrialMap,
  navigationStep,
  playArea,
  supportHeight,
  swimmingAt,
  terrainPatchSize,
  terrainResolution,
  walkSegment,
  walkWork,
  type MapDefinition,
} from "./map";
import { NavigationEdges, type NavigationBounds } from "./navigation-edges";
import { nearestCandidates } from "./navigation-nearest";
import { searchGraph, searchWork } from "./navigation-search";
import type { Work } from "./engine/sliced-work";
import { swimRules } from "./swimming";

// Each map owns a cached height-aware navigation graph.
export const navigation = new WeakMap<MapDefinition, { nodes: Vec[]; edges: number[][]; revision: number }>();
// Reuse unchanged graph-edge walk checks across local explosions. Directed keys
// preserve the original sample order and exact route tie-breaking.
export const navigationSegments = new WeakMap<MapDefinition, { revision: number; edges: NavigationEdges }>();
export function navigationSegmentTouches(a: Vec, b: Vec, bounds: NavigationBounds) {
  return (
    Math.min(a.x, b.x) - 0.7 <= bounds.maxX &&
    Math.max(a.x, b.x) + 0.7 >= bounds.minX &&
    Math.min(a.z, b.z) - 0.7 <= bounds.maxZ &&
    Math.max(a.z, b.z) + 0.7 >= bounds.minZ
  );
}
// The region whose retained walk checks a change makes stale. By default the
// 8 m terrain patches it touched (soldiers' paths through them are dropped).
// With `cells`, only the cut cells and one cell around them: the ground moved
// nowhere else, and a height between cells is read from its four neighbours.
export function navigationChangeBounds(map: MapDefinition, change: DestructionChange, cells = false): NavigationBounds | undefined {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  const include = (x0: number, x1: number, z0: number, z1: number) => {
    minX = Math.min(minX, x0);
    maxX = Math.max(maxX, x1);
    minZ = Math.min(minZ, z0);
    maxZ = Math.max(maxZ, z1);
  };
  if (cells)
    for (const { key } of change.terrain) {
      const [x, z] = key.split(",").map(Number);
      include((x - 1) * terrainResolution, (x + 1) * terrainResolution, (z - 1) * terrainResolution, (z + 1) * terrainResolution);
    }
  else
    for (const key of change.patches) {
      const [x, z] = key.split(",").map(Number);
      include(x * terrainPatchSize, (x + 1) * terrainPatchSize, z * terrainPatchSize, (z + 1) * terrainPatchSize);
    }
  for (const object of change.objects) {
    const b = map.destruction?.objects[object.id]?.original;
    if (b) include(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2);
  }
  for (const id of change.swings ?? []) {
    const c = map.canal?.crossings.find((q) => q.id === id);
    if (c) include(c.x - c.w / 2 - 2, c.x + c.w / 2 + 2, c.z - c.d / 2 - 2, c.z + c.d / 2 + 2);
  }
  return Number.isFinite(minX) ? { minX, maxX, minZ, maxZ } : undefined;
}
// Checks over `bounds` walk again; the rest of `recount` only count as walked
// (NavigationEdges.invalidate), so graphs publish on the same tick as when
// all of `recount` was walked again and seeded battles stay the same.
export function invalidateNavigationSegments(
  map: MapDefinition,
  change: DestructionChange,
  bounds?: NavigationBounds,
  recount?: NavigationBounds,
) {
  forgetNodeSamples(map, change, recount ?? bounds);
  const memo = navigationSegments.get(map);
  if (!memo) return;
  memo.edges.invalidate(recount && bounds, recount);
  memo.revision = map.destruction?.revision ?? 0;
}
// What each node candidate's support and clearance tests found, kept between
// rebuilds. Every shell used to test every candidate on the map again (some
// 70% of a rebuild's own work on Spring Offensive), though a change reaches
// only the ground and cover around it. A sample is dropped when a change's
// region, grown by `nodeSampleReach`, covers it; a gap in the revisions (a
// change that did not come through here) drops them all.
export const nodeSampleReach = 3;
// `node` is the candidate's node key, `${x},${z}` or `${x},${z},${y}`.
type NodeSample = { x: number; z: number; y: number | undefined; open: boolean; probe: number | undefined; node: string };
const nodeSamples = new WeakMap<MapDefinition, { revision: number; samples: Map<string, NodeSample> }>();
function forgetNodeSamples(map: MapDefinition, change: DestructionChange, bounds: NavigationBounds | undefined) {
  const memo = nodeSamples.get(map);
  if (!memo) return;
  if (memo.revision !== change.revision - 1 || !bounds) {
    nodeSamples.delete(map);
    return;
  }
  memo.revision = change.revision;
  const r = nodeSampleReach;
  for (const [key, s] of memo.samples)
    if (s.x >= bounds.minX - r && s.x <= bounds.maxX + r && s.z >= bounds.minZ - r && s.z <= bounds.maxZ + r) memo.samples.delete(key);
}
// A change that leaves walking as it was (cosmetic tree damage) keeps them.
export function carryNodeSamples(map: MapDefinition, revision: number) {
  const memo = nodeSamples.get(map);
  if (memo && memo.revision === revision - 1) memo.revision = revision;
}
function nodeSampleMemo(map: MapDefinition) {
  const revision = map.destruction?.revision ?? 0;
  let memo = nodeSamples.get(map);
  if (!memo || memo.revision !== revision) {
    memo = { revision, samples: new Map() };
    nodeSamples.set(map, memo);
  }
  return memo.samples;
}
export const navigationWork = new WeakMap<
  MapDefinition,
  {
    revision: number;
    work: Generator<boolean, { nodes: Vec[]; edges: number[][] }>;
  }
>();
export function* navigationRebuild(map: MapDefinition, near: Vec[]): Generator<boolean, { nodes: Vec[]; edges: number[][] }> {
  const { nodes, nodeKeys } = yield* navigationNodeWork(map);
  const edges = yield* navigationMemo(map).slices(
    nodes,
    nodeKeys,
    map.navSpacing,
    (a, b) => {
      battlePerformance.count("navigationChecks");
      return navigationStep(a, b, map);
    },
    near,
  );
  return { nodes, edges };
}
export const navigationChecksPerTick = 256;
// A deterministic limit of walk checks per tick keeps path scheduling
// independent of render FPS in headless games. The rebuild's bookkeeping
// (node sampling, cached rows) pauses too but doesn't count toward it.
// The browser also passes a wall-clock deadline shared by every tick of one
// frame, so catch-up ticks after a slow frame don't multiply the work.
// maxSteps also caps the bookkeeping steps (the co-op Worker, whose clock
// can't serve as a deadline).
export function advanceNavigation(
  map: MapDefinition,
  near: Vec[] = [],
  budget = navigationChecksPerTick,
  deadline = Infinity,
  maxSteps = Infinity,
  restart = true,
) {
  const revision = map.destruction?.revision ?? 0;
  const cached = navigation.get(map);
  if (cached?.revision === revision || (!cached && !revision)) return;
  const start = battlePerformance.begin();
  try {
    let pending = navigationWork.get(map);
    if (!pending || (restart && pending.revision !== revision)) {
      pending = { revision, work: navigationRebuild(map, near) };
      navigationWork.set(map, pending);
    }
    for (let checks = 0, steps = 0; checks < budget && steps < maxSteps; steps++) {
      const result = pending.work.next();
      if (result.done) {
        navigation.set(map, { ...result.value, revision: pending.revision });
        navigationWork.delete(map);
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
export function navigationMemo(map: MapDefinition) {
  const revision = map.destruction?.revision ?? 0;
  let memo = navigationSegments.get(map);
  if (!memo || memo.revision !== revision) {
    memo = { revision, edges: new NavigationEdges() };
    navigationSegments.set(map, memo);
  }
  return memo.edges;
}
// Navigation nodes are sampled in two passes: cheap candidate points first,
// then the support and clearance tests, which yield so a rebuild can pause.
export function navigationNodes(map: MapDefinition) {
  const work = navigationNodeWork(map);
  let result = work.next();
  while (!result.done) result = work.next();
  return result.value;
}
// The authored candidates (lattice, posts, ramps, trench bends, routes) and
// their memo keys never change during a match; only craters and breaches add
// more. Building their key strings again on every restart (each shell) was
// most of a rebuild's own bookkeeping on Spring Offensive.
type Candidate = { x: number; z: number; probe: number | undefined; key: string };
const authoredCandidates = new WeakMap<
  MapDefinition,
  { step: number; points: unknown; buildings: unknown; terrain: unknown; width: number; depth: number; list: Candidate[] }
>();
const candidate = (x: number, z: number, probe?: number): Candidate => ({ x, z, probe, key: `${x},${z},${probe}` });
function authoredNavigationCandidates(map: MapDefinition): Candidate[] {
  const step = map.navSpacing,
    area = playArea(map);
  const cached = authoredCandidates.get(map);
  if (
    cached &&
    cached.step === step &&
    cached.points === map.navigationPoints &&
    cached.buildings === map.buildings &&
    cached.terrain === map.terrain &&
    cached.width === area.width &&
    cached.depth === area.depth
  )
    return cached.list;
  const list: Candidate[] = [];
  const add = (x: number, z: number, y?: number) => {
    list.push(candidate(x, z, y));
  };
  // The lattice covers the play area only: bots never route through a dead zone.
  for (let x = -area.width / 2 + step; x <= area.width / 2 - step; x += step)
    for (let z = -area.depth / 2 + step; z <= area.depth / 2 - step; z += step) add(x, z);
  for (const point of map.navigationPoints ?? []) add(point.x, point.z, point.y);
  for (const b of map.buildings ?? []) for (const post of b.posts) add(post.x, post.z, post.y);
  // Include the actual ends/middle of narrow ramps. A regular lattice alone can
  // strand one mirrored firing step when a node falls exactly on a bank edge.
  for (const r of map.terrain?.ramps ?? []) {
    for (const x of [r.x - r.w / 2, r.x, r.x + r.w / 2]) for (const z of [r.z - r.d / 2 + 0.8, r.z, r.z + r.d / 2 - 0.8]) add(x, z);
    // Leave a ramp on its low side before going around its longitudinal end.
    // Tight, offset sections may otherwise have no lattice point on that floor.
    const lowX = r.x - r.direction * (r.w / 2 + 0.4);
    for (const z of [r.z - r.d / 2 - 0.8, r.z + r.d / 2 + 0.8]) add(lowX, z);
  }
  // Authored communication bends can fall between the regular nav lattice.
  for (const line of map.terrain?.trenchLines ?? [])
    line.sections.forEach((s, index) => {
      for (let z = s.z - s.length / 2 + 0.5; z < s.z + s.length / 2; z += 1) add(s.x, z);
      const next = line.sections[index + 1];
      if (!next) return;
      const end = s.z + s.length / 2;
      for (let x = Math.min(s.x, next.x); x <= Math.max(s.x, next.x); x += 1) add(x, end);
    });
  for (const route of [...(map.terrain?.communicationRoutes ?? []), ...(map.terrain?.branchRoutes ?? [])])
    for (let i = 0; i < route.points.length - 1; i++) {
      const a = route.points[i],
        b = route.points[i + 1];
      const steps = Math.ceil(dist(a, b) / (step / 2));
      for (let j = 0; j <= steps; j++) add(a.x + ((b.x - a.x) * j) / steps, a.z + ((b.z - a.z) * j) / steps);
    }
  authoredCandidates.set(map, {
    step,
    points: map.navigationPoints,
    buildings: map.buildings,
    terrain: map.terrain,
    width: area.width,
    depth: area.depth,
    list,
  });
  return list;
}
export function* navigationNodeWork(map: MapDefinition): Generator<boolean, { nodes: Vec[]; nodeKeys: string[] }> {
  const nodes: Vec[] = [],
    nodeKeys: string[] = [];
  const unique = new Set<string>();
  const samples = nodeSampleMemo(map);
  // The tests for one candidate, as they come out on the map as it is now.
  const sample = ({ x, z, probe, key }: Candidate): NodeSample => {
    let found = samples.get(key);
    if (found) return found;
    let y = probe;
    // Match soldiers' support footprint on narrow treads. A point sample can
    // leave an otherwise valid stair anchor embedded in the next riser.
    if (map.buildings) y = supportHeight(x, z, map, (y ?? groundHeight(x, z, map)) + 0.23, 0.45);
    const open = map.buildings
      ? !(bodyBlocked(x, z, y!, 0.6, map) || Math.abs(supportHeight(x, z, map, y! + 0.02, 0.45) - y!) > 0.1)
      : !blocked(x, z, 0.7, map);
    found = { x, z, y, open, probe, node: `${x},${z}${y === undefined ? "" : "," + y}` };
    samples.set(key, found);
    return found;
  };
  const evaluate = (c: Candidate) => {
    const { x, z, y, open, node } = sample(c);
    // In the sky, a point with no deck under it is open air, not a route.
    if (map.sky && y! < map.sky.fallLimit) return;
    if (open && !unique.has(node)) {
      unique.add(node);
      nodes.push(y === undefined ? { x, z } : { x, z, y });
      nodeKeys.push(node);
    }
  };
  const authored = authoredNavigationCandidates(map),
    candidates: Candidate[] = [];
  for (const crater of map.destruction?.craters ?? [])
    for (const [dx, dz] of [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ])
      candidates.push(candidate(crater.x + dx * crater.radius, crater.z + dz * crater.radius));
  // Either side of a blast hole through a ground-floor wall (breachVault).
  for (const h of map.destruction?.breaches ?? [])
    for (const side of [-1.1, 1.1]) candidates.push(candidate(h.x + h.nx * side, h.z + h.nz * side));
  for (let i = 0, total = authored.length + candidates.length; i < total; i++) {
    evaluate(i < authored.length ? authored[i] : candidates[i - authored.length]);
    if (i % 16 === 15) yield false;
  }
  return { nodes, nodeKeys };
}
// The graph of each authored map before any destruction, built once on a
// private runtime copy and shared by every match on that map (each match
// gets its own copy of the retained walk checks).
export type PristineGraph = { nodes: Vec[]; edges: number[][]; checks: NavigationEdges };
export type NavigationGraph = { nodes: Vec[]; edges: number[][]; revision: number };
export const pristineNavigation = new WeakMap<MapDefinition, PristineGraph>();
export function pristineGraph(source: MapDefinition): PristineGraph {
  let pristine = pristineNavigation.get(source);
  if (!pristine) {
    const map = runtimeMap(source),
      built = graph(map, false);
    pristine = { nodes: built.nodes, edges: built.edges, checks: navigationMemo(map) };
    pristineNavigation.set(source, pristine);
  }
  return pristine;
}
export function graph(map: MapDefinition, shared = true): NavigationGraph {
  const revision = map.destruction?.revision ?? 0;
  const cached = navigation.get(map);
  if (cached?.revision === revision) return cached;
  const source = shared && !revision && !navigationSegments.has(map) ? runtimeSource(map) : undefined;
  if (source) {
    const pristine = pristineGraph(source);
    const result = { nodes: pristine.nodes, edges: pristine.edges, revision };
    navigation.set(map, result);
    navigationSegments.set(map, { revision, edges: pristine.checks.clone() });
    navigationWork.delete(map);
    return result;
  }
  const start = battlePerformance.begin();
  const { nodes, nodeKeys } = navigationNodes(map);
  const edges = navigationMemo(map).build(nodes, nodeKeys, map.navSpacing, (a, b) => {
    battlePerformance.count("navigationChecks");
    return navigationStep(a, b, map);
  });
  const result = { nodes, edges, revision };
  navigation.set(map, result);
  navigationWork.delete(map);
  battlePerformance.end("navigationBuild", start);
  return result;
}
// Retained walk checks whose kept result no longer matches walking the
// segment on the map as it is now. Tests expect none after destruction.
export function staleNavigationChecks(map: MapDefinition) {
  const stale: { a: Vec; b: Vec; pass: boolean }[] = [];
  let checked = 0;
  for (const check of navigationSegments.get(map)?.edges.retained() ?? []) {
    checked++;
    if (navigationStep(check.a, check.b, map) !== check.pass) stale.push(check);
  }
  return { checked, stale };
}
// The graph for the map as it is now: from the retained walk checks, as play
// builds it, or (fresh) from none. Tests compare the two after destruction.
export function currentNavigationGraph(map: MapDefinition, fresh = false) {
  if (!fresh) return graph(map, false);
  const { nodes, nodeKeys } = navigationNodes(map);
  return { nodes, edges: new NavigationEdges().build(nodes, nodeKeys, map.navSpacing, (a, b) => navigationStep(a, b, map)) };
}
// Build the graph ahead of a match, e.g. while the briefing is open. Passing
// the authored map prepares every later match on it.
export function prepareNavigation(map: MapDefinition) {
  if (runtimeSource(map)) graph(map);
  else pristineGraph(map);
}
// prepareNavigation as a job that yields between walk checks, for building
// the graph behind the briefing. It builds the same graph as pristineGraph,
// by the same steps in the same order.
export function* prepareNavigationWork(map: MapDefinition): Work {
  if (runtimeSource(map)) {
    graph(map);
    return;
  }
  if (pristineNavigation.has(map)) return;
  const runtime = runtimeMap(map),
    revision = runtime.destruction?.revision ?? 0;
  const start = battlePerformance.begin();
  const { nodes, nodeKeys } = yield* navigationNodeWork(runtime);
  const edges = yield* navigationMemo(runtime).slices(nodes, nodeKeys, runtime.navSpacing, (a, b) => {
    battlePerformance.count("navigationChecks");
    return navigationStep(a, b, runtime);
  });
  navigation.set(runtime, { nodes, edges, revision });
  navigationWork.delete(runtime);
  battlePerformance.end("navigationBuild", start);
  // A match that started meanwhile built its own; keep that one.
  if (!pristineNavigation.has(map)) pristineNavigation.set(map, { nodes, edges, checks: navigationMemo(runtime) });
}
// Weakly connected components of a navigation graph, cached per graph
// object (a rebuilt graph is a new object).
export const componentCache = new WeakMap<object, Int32Array>();
// Each remembered nearest node keeps the box around every walk check that
// chose it (its candidates, and the nudged starts beside a wall), so a blast
// elsewhere keeps it: only answers whose checks the blast's cells touch go.
export type ClosestFound = { at: Vec; i: number | undefined; revision?: number; minX: number; maxX: number; minZ: number; maxZ: number };
export const closestMemoSize = 4096;
export const closestMemo = new WeakMap<
  object,
  { revision: number; found: Map<string, ClosestFound>; unfinished?: Map<string, ClosestProgress> }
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
  map: MapDefinition,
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
    return walkSegment(from, node, map);
  };
  const candidates = nearestCandidates(nodes, p);
  const began = walkWork.samples;
  // Stage 0 looks from the spot itself. A soldier can stand nearer a wall
  // than the planner's clearance allows, and then no route leaves its feet:
  // stages 1 to 16 plan from the nearest clear spot beside it instead (eight
  // round it at 0.2 m, then eight at 0.4 m); it walks there on the way to the
  // first node. The airship's narrow stairs and catwalks need it, and so
  // does a soldier pressed against the corner of a prop on open ground.
  for (let stage = resume?.stage ?? 0, index = resume?.index ?? 0; stage <= 16; stage++, index = 0) {
    const k = (stage - 1) % 8,
      reach = stage <= 8 ? 0.2 : 0.4;
    const from = stage === 0 ? p : { ...p, x: p.x + Math.cos((k * Math.PI) / 4) * reach, z: p.z + Math.sin((k * Math.PI) / 4) * reach };
    for (; index < candidates.length; index++) {
      if (walkWork.samples - began >= limit) return { box, stage, index };
      if (walk(from, nodes[candidates[index].i])) {
        box.i = candidates[index].i;
        return box;
      }
    }
  }
  return box;
}
// Every nearest node remembered for the map's graph, against a fresh search
// now. Tests check none went stale through a barrage.
export function staleClosestAnswers(map: MapDefinition) {
  const available = navigation.get(map),
    memo = available && closestMemo.get(available);
  const stale: { key: string; kept?: number; now?: number }[] = [];
  let checked = 0,
    carried = 0;
  if (memo && memo.revision === (map.destruction?.revision ?? 0))
    for (const [key, f] of memo.found) {
      if (f.revision !== memo.revision) carried++;
      const now = (closestNode(available.nodes, f.at, map) as ClosestFound).i;
      checked++;
      if (now !== f.i) stale.push({ key, kept: f.i, now });
    }
  return { checked, carried, stale };
}
export function carryClosestMemo(map: MapDefinition, graph: object | undefined, revision: number, bounds?: NavigationBounds) {
  const memo = graph && closestMemo.get(graph);
  if (!memo || memo.revision !== revision - 1) return;
  memo.revision = revision;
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
export function rememberedClosest(available: NavigationGraph, map: MapDefinition, p: Vec): number | undefined {
  const nodes = available.nodes;
  let memo = closestMemo.get(available);
  const revision = map.destruction?.revision ?? 0;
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
  // A bot's decision spends on this only what its tick has left (botCommand).
  const limit = Number.isFinite(searchWork.room) ? searchRoom() * botWorkRules.samplesPerUnit : Infinity;
  const began = walkWork.samples;
  const result = closestNode(nodes, p, map, limit, memo.unfinished?.get(key));
  if (Number.isFinite(limit)) spendSearchRoom((walkWork.samples - began) / botWorkRules.samplesPerUnit);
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
// Whether the last finished route graph joins `a` to any of `goals` (one
// lookup per point and a component compare, no search): undefined while no
// graph is ready yet.
export function routesJoin(a: Vec, goals: readonly Vec[], map: MapDefinition): boolean | undefined {
  const available = navigation.get(map) ?? ((map.destruction?.revision ?? 0) ? undefined : graph(map));
  if (!available) return undefined;
  const from = rememberedClosest(available, map, a);
  if (from === undefined) return false;
  const component = navigationComponents(available);
  return goals.some((b) => {
    const to = rememberedClosest(available, map, b);
    return to !== undefined && component[to] === component[from];
  });
}
export const routeTrimReach = 30;
export function pathfind(
  a: Vec,
  b: Vec,
  map: MapDefinition = industrialMap,
  deferred = false,
  // Optional extra cost per edge, never negative, such as a danger map.
  extra?: (a: Vec, b: Vec) => number,
  // No route longer than this (in metres, with any extra cost) is wanted:
  // the search stops as soon as none can exist.
  limit = Infinity,
): Vec[] {
  if (walkSegment(a, b, map)) return [{ ...b }];
  const available = deferred ? (navigation.get(map) ?? ((map.destruction?.revision ?? 0) ? undefined : graph(map))) : graph(map);
  if (!available) return [];
  const { nodes, edges } = available;
  const closest = (p: Vec) => rememberedClosest(available, map, p);
  const start = closest(a),
    goal = closest(b);
  if (start === undefined || goal === undefined) return [];
  // Different components can never connect: skip a search that would visit
  // every node it can reach before failing.
  const component = navigationComponents(available);
  if (component[start] !== component[goal]) return [];
  // A metre swum costs a planner several walked (src/swimming.ts).
  const swim = map.canal
    ? (u: Vec, v: Vec) => {
        const x = (u.x + v.x) / 2,
          z = (u.z + v.z) / 2;
        // The canal's baked field first: off the water no ground height is needed
        // (it was a fifth of all bot time at Nimy, for edges nowhere near the canal).
        return canalDepthInto(x, z, map) > -0.5 && swimmingAt(x, z, groundHeight(x, z, map), map)
          ? dist(u, v) * (swimRules.routeCost - 1)
          : 0;
      }
    : undefined;
  // Bots' searches (the deferred ones) open at most botWorkRules.searchNodes
  // nodes. One cut short leads toward the goal as far as it got, and the
  // walker asks again from there.
  // Nor does a search take the tick past botWorkRules.ceiling: it gets what
  // room the tick has left, and never less than `searchFloor`.
  const cap = deferred ? Math.min(botWorkRules.searchNodes, searchRoom()) : Infinity;
  const opened = searchWork.expanded;
  const found = searchGraph(nodes, edges, start, goal, swim && extra ? (u, v) => swim(u, v) + extra(u, v) : (swim ?? extra), limit, cap);
  if (deferred) spendSearchRoom(searchWork.expanded - opened);
  if (!found) return [];
  const route: Vec[] = found.map((i) => nodes[i]);
  if (!searchWork.cut) route.push({ ...b });
  // Do not walk back to a nearby lattice anchor when the next one is clear.
  // Only anchors within `routeTrimReach`: each test walks the whole line from
  // `a` again, so on open ground with the route in view for 100 m this loop
  // alone took up to 32,000 ground samples in one decision (Nimy, capture the
  // flag). The walker asks again long before it gets that far.
  // The first anchor is always tested, however far the next lies: it may be
  // behind the walker.
  for (let first = true; route.length > 1 && (first || dist(a, route[1]) <= routeTrimReach) && walkSegment(a, route[1], map); first = false)
    route.shift();
  return route;
}
// What the next search of a bot's decision may spend: the room its tick has
// left, or the search floor while the decision's share of it lasts.
export function searchRoom(): number {
  if (searchWork.room >= botWorkRules.searchFloor) return searchWork.room;
  return Math.max(searchWork.room, Math.min(botWorkRules.searchFloor, searchWork.floor), botWorkRules.searchCrumb);
}
export function spendSearchRoom(units: number) {
  const past = units - Math.max(0, searchWork.room);
  if (past > 0) searchWork.floor -= past;
  searchWork.room -= units;
}
