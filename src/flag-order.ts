import { dist, type MapDefinition } from "./map";
import type { Team } from "./sim-types";

// A team's flags from its own spawn outward. Aboard the airship each side's
// soldiers start on flags in this order, so the team at the other end is
// sent soldier for soldier to the same places, turned about.
export function nearestFlags(map: MapDefinition, team: Team) {
  const s = map.spawn[team];
  return map.sectors
    .map((f, i) => ({ i, d: dist(f, s) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((f) => f.i);
}
