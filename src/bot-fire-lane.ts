// A bot doesn't fire through his own side.
//
// Rounds stop on a comrade without hurting him, so nobody minded: one aimed
// shot in six went into the back of the man in front, one in three on Verdun
// (bot battles, 2026-12-31). With a comrade, or the player, in the way he
// holds his fire and steps to the side that clears him soonest.
import { rifleHeight } from "./combat-rules";
import type { Command } from "./command";
import { hitCentres, hitRadius } from "./crouch";
import { type V3, raySphere } from "./engine/vec";
import { walkSegment } from "./map";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const laneRules = {
  // Room to spare beside a comrade's body.
  spare: 0.12,
  // How far he looks aside for a clear line, and how fast he steps.
  step: 1.2,
  pace: 0.8,
};

/** The nearest comrade standing in the line from his rifle to `at`. */
export function comradeInLine(g: Game, p: Soldier, at: V3): Soldier | undefined {
  const from = { x: p.x, y: p.y + rifleHeight(g.map, p) - 0.1, z: p.z },
    dx = at.x - from.x,
    dz = at.z - from.z,
    length2 = dx * dx + dz * dz;
  let nearest = 1,
    who: Soldier | undefined;
  for (const q of g.players) {
    if (q === p || q.team !== p.team || q.hp <= 0 || q.tank !== undefined || q.aloft) continue;
    // Beside the line, behind him or past the enemy: no need for the exact sum.
    const along = ((q.x - p.x) * dx + (q.z - p.z) * dz) / Math.max(0.01, length2);
    if (along <= -0.05 || along >= 1) continue;
    const x = p.x + dx * along - q.x,
      z = p.z + dz * along - q.z;
    // A prone body reaches past where it is said to lie.
    const wide = q.prone ? 1.7 : 0.6;
    if (x * x + z * z > wide * wide) continue;
    for (const centre of hitCentres(q)) {
      const t = raySphere(from, at, centre, hitRadius(q) + laneRules.spare);
      if (t < nearest) {
        nearest = t;
        who = q;
      }
    }
  }
  return who;
}

const sidesteps = new WeakMap<Soldier, { side: number; until: number }>();
/** Holds his fire and steps out from behind `mate`, unless he has a place he must keep. */
export function clearLane(g: Game, p: Soldier, c: Command, at: V3, mate: Soldier, stays: boolean) {
  c.fire = false;
  if (stays || p.prone) return;
  const d = Math.max(0.1, Math.hypot(at.x - p.x, at.z - p.z)),
    right = { x: -(at.z - p.z) / d, z: (at.x - p.x) / d };
  let step = sidesteps.get(p);
  if (!step || g.tick >= step.until) {
    // The side he already leans to, seen from the man in front.
    const lean = (p.x - mate.x) * right.x + (p.z - mate.z) * right.z;
    const first = Math.abs(lean) > 0.05 ? Math.sign(lean) : p.id % 2 ? 1 : -1;
    const side = [first, -first].find((s) =>
      walkSegment(p, { x: p.x + right.x * s * laneRules.step, z: p.z + right.z * s * laneRules.step }, g.map),
    );
    sidesteps.set(p, (step = { side: side ?? 0, until: g.tick + 24 }));
  }
  c.x = right.x * step.side * laneRules.pace;
  c.z = right.z * step.side * laneRules.pace;
  c.sprint = false;
}
