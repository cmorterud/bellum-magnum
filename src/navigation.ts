// The game's battlefields as route-graph worlds (src/engine/nav/route-graph.ts
// does the graph work for any world). This file says where a battlefield's
// node candidates lie (the lattice over the play area, authored points, posts,
// ramps, trench bends, communication routes, craters and breaches), how a
// candidate tests out on our ground, what a walk is, what swimming costs and
// which region a destruction change touches. The exported functions keep
// taking a `MapDefinition`, so callers never see the world object.
import { throughFire } from "./airship-voyage";
import { rollingLane } from "./rolling-stock";
import { botWorkRules } from "./ai/scheduler";
import { runtimeMap, runtimeSource, type DestructionChange } from "./destruction";
import * as routes from "./engine/nav/route-graph";
import { nodeCandidate, type ClosestProgress, type NavigationBounds, type NavWorld, type NodeCandidate } from "./engine/nav/route-graph";
import type { Work } from "./engine/sliced-work";
import { dist, type Vec } from "./engine/vec";
import {
  blocked,
  bodyBlocked,
  canalDepthInto,
  groundHeight,
  testYard,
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
import { swimRules } from "./swimming";

export {
  navigationChecksPerTick,
  navigationSegmentTouches,
  nodeSampleReach,
  routeTrimReach,
  closestMemoSize,
  navigationComponents,
  spendSearchRoom,
  type ClosestFound,
  type ClosestProgress,
  type NavigationGraph,
  type PristineGraph,
} from "./engine/nav/route-graph";

const worlds = new WeakMap<MapDefinition, NavWorld>();
/** The route-graph world of a battlefield (one per map object, kept as long as the map lives). */
export function navWorld(map: MapDefinition): NavWorld {
  let world = worlds.get(map);
  if (world) return world;
  // How far west and east a canal's water reaches: most steps through a town are nowhere near it.
  const { points = [], width = 0 } = map.canal ?? {},
    xs = points.map((p) => p.x),
    west = Math.min(...xs) - width / 2 - 1,
    east = Math.max(...xs) + width / 2 + 1;
  world = {
    get revision() {
      return map.destruction?.revision ?? 0;
    },
    get spacing() {
      return map.navSpacing;
    },
    budget: botWorkRules,
    walk: (a, b) => walkSegment(a, b, map),
    step: (a, b) => navigationStep(a, b, map),
    walkSamples: () => walkWork.samples,
    nodeCandidates: () => nodeCandidates(map),
    testNode: (x, z, probe) => {
      let y = probe;
      // Match soldiers' support footprint on narrow treads. A point sample can
      // leave an otherwise valid stair anchor embedded in the next riser.
      if (map.buildings) y = supportHeight(x, z, map, (y ?? groundHeight(x, z, map)) + 0.23, 0.45);
      const open = map.buildings
        ? !(bodyBlocked(x, z, y!, 0.6, map) || Math.abs(supportHeight(x, z, map, y! + 0.02, 0.45) - y!) > 0.1)
        : !blocked(x, z, 0.7, map);
      return { y, open };
    },
    // In the sky, a point with no deck under it is open air, not a route.
    keepsNode: map.sky ? (y) => !(y! < map.sky!.fallLimit) : undefined,
    barred: map.zeppelin ? (a, b) => throughFire(map, a, b) : undefined,
    // A metre swum costs a planner several walked (src/swimming.ts).
    edgeCost: map.canal
      ? (u, v) => {
          const x = (u.x + v.x) / 2,
            z = (u.z + v.z) / 2;
          if (x < west || x > east) return 0;
          // The canal's baked field first: off the water no ground height is needed
          // (it was a fifth of all bot time at Nimy, for edges nowhere near the canal).
          return canalDepthInto(x, z, map) > -0.5 && swimmingAt(x, z, groundHeight(x, z, map), map)
            ? dist(u, v) * (swimRules.routeCost - 1)
            : 0;
        }
      : undefined,
    source: () => {
      const source = runtimeSource(map);
      return source && navWorld(source);
    },
    fork: () => navWorld(runtimeMap(map)),
  };
  worlds.set(map, world);
  return world;
}

/**
 * Lets go of the routes prepared for an authored map, some 10 MB on a big one,
 * which otherwise stay as long as the map does: for good. A battle under way on
 * it keeps its own; the next one to start there prepares them again.
 */
export const forgetRoutes = (map: MapDefinition) => void worlds.delete(map);

// The authored candidates (lattice, posts, ramps, trench bends, routes) and
// their memo keys never change during a match; only craters and breaches add
// more. Building their key strings again on every restart (each shell) was
// most of a rebuild's own bookkeeping on Spring Offensive.
const authoredCandidates = new WeakMap<
  MapDefinition,
  { step: number; points: unknown; buildings: unknown; terrain: unknown; width: number; depth: number; list: NodeCandidate[] }
>();
function authoredNavigationCandidates(map: MapDefinition): NodeCandidate[] {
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
  const list: NodeCandidate[] = [];
  const add = (x: number, z: number, y?: number) => {
    list.push(nodeCandidate(x, z, y));
  };
  // The lattice covers the play area only: bots never route through a dead zone.
  // Fort Vaux has rock down there, but for its Cistern: its own points cover every floor.
  for (let x = -area.width / 2 + step; !map.fort && x <= area.width / 2 - step; x += step)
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
function nodeCandidates(map: MapDefinition) {
  const extra: NodeCandidate[] = [];
  const add = (x: number, z: number) => {
    extra.push(nodeCandidate(x, z));
  };
  for (const crater of map.destruction?.craters ?? [])
    for (const [dx, dz] of [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ])
      add(crater.x + dx * crater.radius, crater.z + dz * crater.radius);
  // Either side of a blast hole through a ground-floor wall (breachVault).
  for (const h of map.destruction?.breaches ?? []) for (const side of [-1.1, 1.1]) add(h.x + h.nx * side, h.z + h.nz * side);
  return { fixed: authoredNavigationCandidates(map), extra };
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
  const rolled = (track: string) => {
    const lane = rollingLane(map, track);
    if (lane) include(lane.x0 - 1, lane.x1 + 1, lane.z0 - 1, lane.z1 + 1);
  };
  if (cells)
    for (const { key } of change.terrain) {
      const comma = key.indexOf(","),
        x = Number(key.slice(0, comma)),
        z = Number(key.slice(comma + 1));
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
    // A wagon gone from its rake opens the line wherever it stands.
    if (b) for (const t of map.rollingStock ?? []) if (t.boxes.includes(object.id)) rolled(t.id);
  }
  for (const id of change.swings ?? []) {
    const c = map.canal?.crossings.find((q) => q.id === id);
    if (c) include(c.x - c.w / 2 - 2, c.x + c.w / 2 + 2, c.z - c.d / 2 - 2, c.z + c.d / 2 + 2);
  }
  if (change.rolled) rolled(change.rolled);
  return Number.isFinite(minX) ? { minX, maxX, minZ, maxZ } : undefined;
}

// Route caches after a destruction change on a match's map.
export function invalidateNavigationSegments(
  map: MapDefinition,
  change: DestructionChange,
  bounds?: NavigationBounds,
  recount?: NavigationBounds,
) {
  routes.invalidateNavigationSegments(navWorld(map), change.revision, bounds, recount);
}
export const carryUnchangedWalking = (map: MapDefinition, revision: number) => routes.carryUnchangedWalking(navWorld(map), revision);
export const carryClosestMemo = (map: MapDefinition, revision: number, bounds?: NavigationBounds) =>
  routes.carryClosestMemo(routes.navigation.get(navWorld(map)), revision, bounds);
export const cancelNavigationRebuild = (map: MapDefinition) => routes.cancelNavigationRebuild(navWorld(map));
/** The last finished route graph of a map, if any. */
export const finishedNavigation = (map: MapDefinition) => routes.navigation.get(navWorld(map));

export function advanceNavigation(
  map: MapDefinition,
  near: Vec[] = [],
  budget?: number,
  deadline?: number,
  maxSteps?: number,
  restart?: boolean,
) {
  routes.advanceNavigation(navWorld(map), near, budget, deadline, maxSteps, restart);
}
export const navigationNodes = (map: MapDefinition) => routes.navigationNodes(navWorld(map));
export const graph = (map: MapDefinition, shared = true) => routes.graph(navWorld(map), shared);
export const staleNavigationChecks = (map: MapDefinition) => routes.staleNavigationChecks(navWorld(map));
export const currentNavigationGraph = (map: MapDefinition, fresh = false) => routes.currentNavigationGraph(navWorld(map), fresh);
// Build the graph ahead of a match, e.g. while the briefing is open. Passing
// the authored map prepares every later match on it.
export const prepareNavigation = (map: MapDefinition) => routes.prepareNavigation(navWorld(map));
export const prepareNavigationWork = (map: MapDefinition): Work => routes.prepareNavigationWork(navWorld(map));
export const closestNode = (nodes: Vec[], p: Vec, map: MapDefinition, limit = Infinity, resume?: ClosestProgress) =>
  routes.closestNode(nodes, p, navWorld(map), limit, resume);
export const staleClosestAnswers = (map: MapDefinition) => routes.staleClosestAnswers(navWorld(map));
export const routesJoin = (a: Vec, goals: readonly Vec[], map: MapDefinition) => routes.routesJoin(a, goals, navWorld(map));
/** Whether a soldier at `a` can walk straight to the graph node its routes start from. */
export const leavesFrom = (a: Vec, map: MapDefinition) => routes.leavesFrom(a, navWorld(map));
/** Whether any graph node can be walked to from `a` itself: the cheap first test of a spot. */
export const reachesNode = (a: Vec, map: MapDefinition) => routes.reachesNode(a, navWorld(map));
export function pathfind(
  a: Vec,
  b: Vec,
  map: MapDefinition = testYard,
  deferred = false,
  extra?: ((a: Vec, b: Vec) => number) & { bars?: (a: Vec, b: Vec) => boolean },
  limit = Infinity,
  pull = 1,
): Vec[] {
  return routes.pathfind(a, b, navWorld(map), deferred, extra, limit, pull);
}
export const searchRoom = () => routes.searchRoom(botWorkRules);
