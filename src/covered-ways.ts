import { dist } from "./map";
import type { MapDefinition } from "./map";
import { along } from "./engine/polyline";
import type { Vec } from "./engine/vec";
import type { Team } from "./sim-types";
// Covered ways (MapDefinition.coveredWays): sunken lanes and hollows that hide
// a walking man, as lines across the map. A bot carrying a flag, unarmed and
// slow, takes one home rather than the straight line over open ground. A squad on
// the attack takes one round behind a flag (src/ai/section.ts).

export const coveredWayRules = {
  // How much further than the straight line he will walk to stay hidden.
  detour: 1.4,
  // He leaves the way for his drop point once this little of it is left, metres.
  leave: 15,
  // Points nearer than this along the way are passed already, metres.
  passed: 6,
};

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
  return nextBend(way, at, off);
}
// The bend after this far along a way; one still off it goes to where he is nearest.
function nextBend(way: readonly Vec[], at: number, off: number) {
  let run = 0;
  for (let i = 0; i < way.length; i++) {
    if (i) run += dist(way[i - 1], way[i]);
    if (run > at + (off > coveredWayRules.passed ? -1 : coveredWayRules.passed)) return way[i];
  }
  return way[way.length - 1];
}
/** The next bend of a way that leads somewhere, for a man close by it; undefined past its last or far from it. */
export function alongWay(way: readonly Vec[], p: Vec, reach: number): Vec | undefined {
  const { off, at, length } = along(p, way);
  return off > reach || length - at < 3 ? undefined : nextBend(way, at, off);
}
