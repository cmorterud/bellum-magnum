import { describe, expect, it } from "vitest";
import type { Vec } from "../vec";
import {
  advanceNavigation,
  graph,
  invalidateNavigationSegments,
  nodeCandidate,
  pathfind,
  routesJoin,
  type NavWorld,
  type NodeCandidate,
} from "./route-graph";

// A made-up world: open 40 x 40 m ground with a wall along x = 0 from
// z = -20 to `gapAt`, so routes must go round its end.
const lattice: NodeCandidate[] = [];
for (let x = -19; x <= 19; x += 2) for (let z = -19; z <= 19; z += 2) lattice.push(nodeCandidate(x, z));

function wallWorld(gapAt = 10) {
  let samples = 0;
  const state = { revision: 0, gapAt };
  const crosses = (a: Vec, b: Vec) => {
    if (Math.sign(a.x) === Math.sign(b.x) || a.x === 0 || b.x === 0) return false;
    const t = a.x / (a.x - b.x),
      z = a.z + (b.z - a.z) * t;
    return z < state.gapAt;
  };
  const walk = (a: Vec, b: Vec) => {
    samples += Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.25);
    return !crosses(a, b) && Math.abs(a.x - b.x) <= 40 && Math.abs(a.z - b.z) <= 40;
  };
  const world: NavWorld = {
    get revision() {
      return state.revision;
    },
    spacing: 2,
    budget: { samplesPerUnit: 5, searchNodes: Infinity, searchFloor: 0, searchCrumb: 0 },
    walk,
    step: walk,
    walkSamples: () => samples,
    nodeCandidates: () => ({ fixed: lattice, extra: [] }),
    testNode: () => ({ y: undefined, open: true }),
  };
  return { world, state };
}

describe("route graph on a world the engine knows nothing about", () => {
  it("routes round a wall and joins both sides", () => {
    const { world } = wallWorld();
    const route = pathfind({ x: -5, z: -15 }, { x: 5, z: -15 }, world);
    expect(route.length).toBeGreaterThan(1);
    expect(route.at(-1)).toEqual({ x: 5, z: -15 });
    // Every leg of the route is walkable and it passes the wall's end.
    let at: Vec = { x: -5, z: -15 };
    for (const p of route) {
      expect(world.walk(at, p)).toBe(true);
      at = p;
    }
    expect(Math.max(...route.map((p) => p.z))).toBeGreaterThanOrEqual(10);
    expect(routesJoin({ x: -5, z: -15 }, [{ x: 5, z: -15 }], world)).toBe(true);
  });
  it("finds no route once the wall closes, after the rebuild publishes", () => {
    const { world, state } = wallWorld();
    graph(world);
    state.gapAt = 40;
    state.revision = 1;
    invalidateNavigationSegments(world, 1);
    // Until the rebuild publishes, bot (deferred) searches keep the last finished graph.
    expect(pathfind({ x: -5, z: -15 }, { x: 5, z: -15 }, world, true).length).toBeGreaterThan(1);
    for (let i = 0; i < 200; i++) advanceNavigation(world);
    expect(routesJoin({ x: -5, z: -15 }, [{ x: 5, z: -15 }], world)).toBe(false);
    expect(pathfind({ x: -5, z: -15 }, { x: -5, z: 15 }, world).at(-1)).toEqual({ x: -5, z: 15 });
  });
  it("comes to a spot in a doorway from either side, whichever its nearest node is on", () => {
    const { world } = wallWorld(40),
      door = { x: 0, z: -15 };
    for (const x of [-5, 5]) {
      expect(routesJoin({ x, z: 15 }, [door], world)).toBe(true);
      expect(pathfind({ x: x * 3, z: 15 }, door, world).at(-1)).toEqual(door);
    }
    expect(routesJoin({ x: -5, z: -15 }, [{ x: 5, z: -15 }], world)).toBe(false);
  });
});
