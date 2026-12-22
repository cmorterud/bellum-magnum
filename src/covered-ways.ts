import { dist } from "./map";
import type { MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import type { Team } from "./sim-types";
// Covered ways (MapDefinition.coveredWays): sunken lanes and hollows that hide
// a walking man, as lines across the map. A bot carrying a flag, unarmed and
// slow, takes one home rather than the straight line over open ground.

export const coveredWayRules = {
  // How much further than the straight line he will walk to stay hidden.
  detour: 1.4,
  // He leaves the way for his drop point once this little of it is left, metres.
  leave: 15,
  // Points nearer than this along the way are passed already, metres.
  passed: 6,
};

// Where the nearest point of a line is: metres along it, and metres off it.
function along(p: Vec, points: readonly Vec[]) {
  let best = { off: Infinity, at: 0 },
    run = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dz = b.z - a.z,
      length = Math.hypot(dx, dz) || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (length * length)));
    const off = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
    if (off < best.off) best = { off, at: run + t * length };
    run += length;
  }
  return { ...best, length: run };
}

// The next bend to make for on the covered way home, or undefined to go
// straight there. Each side uses the way that comes out by its own spawn, so
// he meets his own soldiers on it and not the enemy's.
export function coveredWayHome(map: Pick<MapDefinition, "coveredWays" | "spawn">, team: Team, p: Vec, home: Vec): Vec | undefined {
  const ways = (map.coveredWays ?? []).map((w) => (dist(w[0], home) < dist(w[w.length - 1], home) ? [...w].reverse() : w));
  if (!ways.length) return undefined;
  const spawn = map.spawn[team];
  const way = ways.reduce((a, b) => (dist(b[b.length - 1], spawn) < dist(a[a.length - 1], spawn) ? b : a));
  const { off, at, length } = along(p, way);
  const left = length - at;
  if (left < coveredWayRules.leave) return undefined;
  if (off + left + dist(way[way.length - 1], home) > dist(p, home) * coveredWayRules.detour) return undefined;
  let run = 0;
  for (let i = 0; i < way.length; i++) {
    if (i) run += dist(way[i - 1], way[i]);
    if (run > at + (off > coveredWayRules.passed ? -1 : coveredWayRules.passed)) return way[i];
  }
  return way[way.length - 1];
}
