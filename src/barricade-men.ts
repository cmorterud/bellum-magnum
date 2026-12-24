// Bots at the sandbag walls of Fort Vaux (src/barricades.ts): the garrison's
// nearest idle man shuts a gallery worth shutting, and one of the attackers
// pulls down a wall that stands in front of him.
import { barricadeRules, mayBuild, spotEnds, stands, wantedBarricades, type BarricadeSpot } from "./barricades";
import { walkSegment } from "./map";
import type { Vec } from "./engine/vec";
import type { Command } from "./command";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

const rules = { reach: 13, look: 12 };
type Job = { spot: BarricadeSpot; end: Vec; until: number };
const jobs = new WeakMap<Soldier, Job | { until: number }>();
const free = (g: Game, p: Soldier) =>
  p.hp > 0 &&
  !p.downed &&
  p.target < 0 &&
  p.mountedGun === undefined &&
  !p.mantle &&
  p.suppression < 0.4 &&
  !g.humanPlayerIds.includes(p.id);

function find(g: Game, p: Soldier): Job | undefined {
  const builds = g.offensive ? mayBuild(g, p.team) : g.sectors.some((s) => s.owner === p.team);
  const spots = [
    ...(builds ? wantedBarricades(g, p.team) : []),
    ...(g.offensive && !mayBuild(g, p.team) ? g.map.fort!.barricades.filter((s) => stands(g, s)) : []),
  ];
  let best: Job | undefined,
    near = rules.reach;
  for (const spot of spots) {
    if (Math.abs(spot.y - p.y) > 1) continue;
    const [a, b] = spotEnds(spot),
      end = Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b,
      d = Math.hypot(end.x - p.x, end.z - p.z);
    if (d >= near || !walkSegment(p, end, g.map)) continue;
    // One man to a wall: the nearest.
    if (
      g.players.some(
        (q) => q !== p && q.team === p.team && free(g, q) && Math.abs(q.y - p.y) < 1 && Math.hypot(end.x - q.x, end.z - q.z) < d - 0.01,
      )
    )
      continue;
    best = { spot, end, until: g.tick + rules.look };
    near = d;
  }
  return best;
}

export function barricadeBotCommand(g: Game, p: Soldier, base: () => Command): Command | null {
  if (!g.barricades || !free(g, p)) return null;
  let job = jobs.get(p);
  if (!p.bagging && (!job || g.tick >= job.until)) jobs.set(p, (job = find(g, p) ?? { until: g.tick + rules.look }));
  if (!job || !("spot" in job)) return null;
  const { spot, end } = job,
    c = base(),
    off = Math.hypot(end.x - p.x, end.z - p.z);
  c.yaw = Math.atan2(spot.x - p.x, -(spot.z - p.z));
  c.fire = c.aim = c.sprint = false;
  p.mode = "At the sandbags";
  const across = spot.axis === "x" ? Math.abs(p.x - spot.x) : Math.abs(p.z - spot.z);
  if (off > 0.35 && !(p.bagging && across < barricadeRules.reach))
    return { ...c, x: (end.x - p.x) / Math.max(0.1, off), z: (end.z - p.z) / Math.max(0.1, off), interact: false };
  return { ...c, x: 0, z: 0, interact: true };
}
