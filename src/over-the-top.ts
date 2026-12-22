// Crossing ground no walking route crosses. Ypres's front parapets have no
// way out through them, so a man sent to the far side files along his own
// trench to a step near where he is going, climbs out and runs for it
// (src/assault.ts crossOpenGround).
import { dist, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import type { Soldier } from "./sim-types";

export const frontTrench = (map: MapDefinition, team: Soldier["team"]) =>
  map.terrain?.trenchLines?.find((l) => l.team === team && l.role === "front")?.sections;

/** Where he makes for on the way to `goal`: the step to climb out from, or the goal itself once he is there or past it (`over`). */
export function crossingTo(map: MapDefinition, p: Vec & Pick<Soldier, "team">, goal: Vec): { goal: Vec; over: boolean } {
  const front = frontTrench(map, p.team),
    side = p.team === "blue" ? -1 : 1;
  if (!front?.length || Math.min(...front.map((s) => side * (p.x - s.x))) <= -0.5) return { goal, over: true };
  const step = front
    .map((s) => ({ x: s.x - side * 2, z: s.stepZ ?? s.z }))
    .sort((a, b) => dist(a, p) + Math.abs(a.z - goal.z) - dist(b, p) - Math.abs(b.z - goal.z))[0];
  return dist(step, p) < 2.5 ? { goal, over: true } : { goal: step, over: false };
}
