import { bodyBlocked, dist, groundHeight } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
// Several places to come back (MapDefinition.respawnSpots). On a tiny map one
// fixed spawn is soon known to the other side, who shoot soldiers as they
// appear, so a side comes back at whichever of its spots is furthest from the
// enemy just then. Everyone still starts the battle at the main spawn.

export const respawnSpotRules = {
  // Closest a soldier appears to another, metres.
  elbowRoom: 1.2,
  // How far from the spot itself a crowd may spread.
  reach: 3,
};

// The spot whose nearest living enemy is furthest away. The first listed wins
// a tie, so an empty yard always gives the main one.
export function safestSpot(g: Pick<Game, "players">, team: Team, spots: readonly Vec[]): Vec {
  const enemies = g.players.filter((q) => q.team !== team && q.hp > 0 && !q.coat);
  const room = (s: Vec) => Math.min(Infinity, ...enemies.map((q) => dist(q, s)));
  return spots.reduce((a, b) => (room(b) > room(a) ? b : a));
}

// Where a soldier comes back on a map with respawn spots, or null for the
// usual spawn. Rings out from the spot to the first place with room to stand.
export function respawnPlace(g: Game, p: Soldier): Vec | null {
  const spots = g.map.respawnSpots?.[p.team];
  if (!spots?.length || g.tick === 0) return null;
  const s = safestSpot(g, p.team, spots);
  const clear = (x: number, z: number) =>
    !bodyBlocked(x, z, groundHeight(x, z, g.map), 0.5, g.map) &&
    !g.players.some((q) => q !== p && q.hp > 0 && Math.hypot(q.x - x, q.z - z) < respawnSpotRules.elbowRoom);
  for (let r = 0; r <= respawnSpotRules.reach; r += 1)
    for (let k = 0; k < Math.max(1, r * 6); k++) {
      const a = (k / Math.max(1, r * 6)) * Math.PI * 2,
        x = s.x + Math.cos(a) * r,
        z = s.z + Math.sin(a) * r;
      if (clear(x, z)) return { x, z };
    }
  return { x: s.x, z: s.z };
}
