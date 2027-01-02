import type { Vec } from "./engine/vec";
import { wayCost, wayPull } from "./house-fighting";
import { dist, walkSegment } from "./map";
import { pathfind } from "./navigation";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { inTheWater } from "./swimming";

/** How long, in ticks, a bot of an online room walks on by a good route before it asks for a new one. */
export const keepRouteTicks = 150;
// Farther from it than this (metres), he has been moved off his route: a new life, a ride.
const nearRoute = 20;
const kept = new WeakMap<Soldier, { goal: Vec; path: Vec[]; until: number }>();

/** A bot that got stuck on its route needs another one. */
export const dropRoute = (p: Soldier) => void kept.delete(p);

/** The way from one place to another as this soldier would go: clear of danger, in a town mostly off the street, and never to a place in the water. */
export const wayFor = (g: Game, p: Soldier) => (from: Vec, to: Vec) =>
  inTheWater(g.map, to) ? [] : pathfind(from, to, g.map, true, wayCost(g, p), Infinity, wayPull(g.map));

/**
 * A bot's way to a place it was sent to. It asks once a second, and in an online
 * room three in four of those searches were for the very goal it was already
 * walking to (Mons, 2026-12-28; 8% of the room's work). There it keeps its route
 * for a few seconds, as long as nothing else led it elsewhere, the goal stands
 * where it did and the next leg can still be walked. Stopped by fire or a moment in
 * cover (an empty path), it takes the same route up again.
 */
export function routeTo(g: Game, p: Soldier, goal: Vec): Vec[] {
  const old = kept.get(p);
  if (
    old &&
    g.scheduler.pace < 1 &&
    g.tick < old.until &&
    (p.path === old.path || !p.path.length) &&
    old.path.length > 2 &&
    dist(goal, old.goal) < 1 &&
    Math.abs((goal.y ?? 0) - (old.goal.y ?? 0)) < 1 &&
    dist(p, old.path[0]) < nearRoute &&
    walkSegment(p, old.path[0], g.map)
  )
    return old.path;
  const path = wayFor(g, p)(p, goal);
  kept.set(p, { goal: { ...goal }, path, until: g.tick + keepRouteTicks });
  return path;
}

/**
 * The ways a village move asks for (src/village-tactics.ts). Its own are kept as
 * routeTo keeps them: a man stopped by fire had his whole way to the same post
 * searched again each time he got up.
 */
export const villageRoute = (g: Game, p: Soldier) => (from: Vec, to: Vec) => (from === p ? routeTo(g, p, to) : wayFor(g, p)(from, to));
