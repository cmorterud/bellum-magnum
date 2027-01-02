// Bots over ground that is about to go up, or have something come down on it (a
// mine, src/mine.ts; a battlefield's great moment, src/moments.ts), run for the
// nearest place clear of it, their own side's first; the rest won't walk onto it
// until it is over.
import { evadePlanRules, evadeWork } from "./artillery";
import { idle, type Command } from "./command";
import type { Vec } from "./engine/vec";
import { beyondPlayArea, blocked, bodyBlocked, dist, offLand, supportHeight } from "./map";
import { pathfind } from "./navigation";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export interface DoomedGround {
  /** The tick it happens, and how long before it men start to leave. */
  at: number;
  clearing: number;
  /** The point of it nearest a man, and how far from there is safe. */
  nearest(p: Vec): Vec;
  radius: number;
}

const routes = new WeakMap<Soldier, { of: number; path: Vec[]; next: number }>();
export function evadeGround(g: Game, p: Soldier, ground: DoomedGround): Command | null {
  if (g.tick >= ground.at + 30 || g.tick < ground.at - ground.clearing || p.tank !== undefined || p.downed) return null;
  const zone = ground.radius,
    m = ground.nearest(p),
    away = dist(p, m);
  if (away >= zone) {
    // On his way onto it: wait at the edge.
    if (g.tick >= ground.at || away > zone + 6 || !p.path.some((v, i) => i < 3 && dist(v, ground.nearest(v)) < zone)) return null;
    return { ...idle(), yaw: Math.atan2(m.x - p.x, -(m.z - p.z)), pitch: p.pitch, crouch: true };
  }
  if (g.tick >= ground.at) return null;
  let route = routes.get(p);
  if (!route || route.of !== ground.at) routes.set(p, (route = { of: ground.at, path: [], next: g.tick + (p.id % 10) }));
  if (!route.path.length && g.tick >= route.next && g.scheduler.used(g.tick, "evade") < evadePlanRules.unitsPerTick * g.scheduler.pace) {
    route.next = g.tick + 20;
    const home = g.map.spawn[p.team],
      out = Math.atan2(p.z - m.z, p.x - m.x),
      back = Math.sign(home.x - m.x) || 1;
    const spots = [0, 0.5, -0.5, 1, -1, 1.6, -1.6]
      .map((turn): Vec => ({ x: m.x + Math.cos(out + turn) * (zone + 2), z: m.z + Math.sin(out + turn) * (zone + 2) }))
      // On a map with floors, on his own.
      .map((v) => (g.map.stairways ? { ...v, y: supportHeight(v.x, v.z, g.map, p.y + 0.9, 0.3) } : v))
      .filter(
        (v) =>
          dist(v, ground.nearest(v)) >= zone &&
          beyondPlayArea(v.x, v.z, g.map) < -1.5 &&
          !offLand(v.x, v.z, 0.6, g.map) &&
          (v.y === undefined ? !blocked(v.x, v.z, 0.6, g.map) : Math.abs(v.y - p.y) < 1.3 && !bodyBlocked(v.x, v.z, v.y, 0.5, g.map)),
      )
      // Six metres further to run is worth not coming out on the enemy's side.
      .sort((a, b) => dist(p, a) - (a.x - m.x) * back * 0.15 - (dist(p, b) - (b.x - m.x) * back * 0.15));
    const before = evadeWork();
    for (const spot of spots.slice(0, 2)) {
      route.path = pathfind(p, spot, g.map, true, undefined, dist(p, spot) * evadePlanRules.detour + 10);
      if (route.path.length) break;
    }
    g.scheduler.charge(g.tick, "evade", evadeWork() - before);
  }
  while (route.path.length && dist(p, route.path[0]) < 0.5) route.path.shift();
  // No way found yet: straight out.
  const to = route.path[0] ?? { x: p.x + (p.x - m.x), z: p.z + (p.z - m.z) },
    d = Math.max(0.7, dist(p, to)),
    c = idle();
  c.x = (to.x - p.x) / d;
  c.z = (to.z - p.z) / d;
  c.yaw = Math.atan2(c.x, -c.z);
  c.sprint = true;
  return c;
}
