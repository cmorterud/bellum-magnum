import type { Vec } from "./engine/vec";
import { wayCost } from "./house-fighting";
import { dist, walkSegment } from "./map";
import { pathfind } from "./navigation";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

/** How long, in ticks, a bot of an online room walks on by a good route before it asks for a new one. */
export const keepRouteTicks = 90;
const kept = new WeakMap<Soldier, { goal: Vec; path: Vec[]; until: number }>();

/**
 * A bot's way to a place it was sent to. It asks once a second, and in an online
 * room three in four of those searches were for the very goal it was already
 * walking to (Mons, 2026-12-28; 8% of the room's work). There it keeps its route
 * for a few seconds, as long as nothing else took it off that route, the goal
 * stands where it did and the next leg can still be walked.
 */
export function routeTo(g: Game, p: Soldier, goal: Vec): Vec[] {
  const old = kept.get(p);
  if (
    old &&
    g.scheduler.pace < 1 &&
    g.tick < old.until &&
    p.path === old.path &&
    old.path.length > 2 &&
    dist(goal, old.goal) < 1 &&
    Math.abs((goal.y ?? 0) - (old.goal.y ?? 0)) < 1 &&
    walkSegment(p, old.path[0], g.map)
  )
    return old.path;
  const path = pathfind(p, goal, g.map, true, wayCost(g, p));
  kept.set(p, { goal: { ...goal }, path, until: g.tick + keepRouteTicks });
  return path;
}
