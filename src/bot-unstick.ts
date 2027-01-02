// A bot that keeps pressing to move but goes nowhere (wedged on the lip of
// a trench, in a corner a route doesn't fit) steps off in the first
// direction the ground lets it, then plans again from there. Only a stuck
// bot pays for the probes.
import { dropRoute } from "./bot-route";
import { dist, moveOnMap, walkSegment } from "./map";
import type { Vec } from "./engine/vec";
import { usesVillageTactics } from "./village-tactics";
import { refusedLegs } from "./bot-aim";
import type { Game } from "./simulation";
import { firingPosition } from "./combat-rules";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";
import { unstickRules, unstickStep } from "./ai/unstick";

export { unstickRules } from "./ai/unstick";

// Where a routeless bot still means to go: its post, or on a village-tactics
// map with no post found, its flag (not a firing-step station).
function wantedGoal(g: Game, p: Soldier): Vec | undefined {
  if (p.villagePlan) return dist(p, p.villagePlan.goal) > 3 ? p.villagePlan.goal : undefined;
  // Standing as if on his firing step with the step still far off and no
  // route to it (a soldier put down in a pocket the shelling closed stood
  // there for the rest of his life). One on a flag is busy there.
  const station = firingPosition(g, p);
  if (station && !g.ctf && p.mode === "Firing step" && dist(p, station) > unstickRules.stationFar) return station;
  const flag = g.sectors[p.objective];
  if (!flag || !usesVillageTactics(g.map) || dist(p, flag) <= 6 || g.ctf || firingPosition(g, p)) return undefined;
  return flag;
}

// Orders that keep a bot where it is on purpose.
const keptStill = new Set([
  "Laying the charge",
  "Pulling the charge",
  "Clearing the road",
  "Waiting for zero hour",
  "Following the barrage",
  "Falling back behind the barrage",
  "Forming up",
  "Stacking",
  "Overwatch",
  "Holding the line",
  "Firing prone",
  "Scanning",
  "Gone to ground",
  "Braced behind cover",
  "Artillery shelter",
  "Evade artillery",
  "Escape gas",
  "Manning gun",
  "Laying mortar",
  "Siting gun",
  "Setting up gun",
  "Tank",
]);

export function unstick(g: Game, p: Soldier, c: Command): Command {
  // Ordered to walk, or left with no route at all to a post still well off
  // (no planned route leaves some spots on a fire step or a trench lip).
  const goal = !p.path.length && p.target < 0 && !keptStill.has(p.mode) ? wantedGoal(g, p) : undefined;
  // His route's first leg refused a moment ago (src/bot-aim.ts): each replan
  // hands him the same leg and he stands still between them, wedged.
  const refused = refusedLegs.get(p);
  const wedged =
    !!refused &&
    refused.count >= unstickRules.refusedTimes &&
    g.tick - refused.tick <= unstickRules.refusedWithin &&
    !keptStill.has(p.mode) &&
    p.target < 0;
  const routeless = !!goal || wedged;
  // Standing on a waypoint whose next leg it can't walk from there (two men
  // of a village garrison met in a doorway on one, 2026-12-13): its steps
  // come to nothing, so it presses on nowhere and counts as walking.
  const parked =
    p.path.length > 1 &&
    dist(p, p.path[0]) < 0.35 &&
    p.target < 0 &&
    !keptStill.has(p.mode) &&
    Math.hypot(c.x, c.z) < 0.5 &&
    !walkSegment(p, p.path[1], g.map);
  const moving = Math.hypot(c.x, c.z) >= 0.5 || routeless || parked;
  // Only a bot following its route: sheltering from shells or gas, a cover
  // dash or a charge may press against a wall on purpose.
  // An assault wave steers straight for its next crater or trench with no
  // planned route (src/assault.ts), and can press into a trench wall it
  // cannot climb: watch it as if it followed one.
  const steered = p.path.length > 0 || routeless || p.mode === "Advancing with squad";
  const answer = unstickStep(p, {
    tick: g.tick,
    pressing: moving,
    watched:
      steered &&
      // In the canal he only ever swims for the bank, whatever he was about before (src/bot-brain.ts).
      (p.mode === "Swimming" ||
        !(
          p.artilleryEvade ||
          p.gasEscape ||
          p.combatCover ||
          p.charge ||
          p.mantle ||
          p.hop ||
          p.fall ||
          p.downed ||
          p.tending ||
          p.carrying ||
          p.rescueOf !== undefined ||
          p.mountedGun !== undefined ||
          p.tank !== undefined ||
          p.sidecar !== undefined
        )),
    // An assault wave sliding to and fro along a trench wall it means to
    // cross (src/assault.ts), or a village soldier relocating to his post
    // who shuffles about a pier at a doorway, each step undone by the next
    // replan (Spring Offensive's presbytery, 2026-12-19).
    wanders: p.mode === "Advancing with squad" || (p.mode === "Moving to cover" && !!p.villagePlan),
    routeless,
    toward: () => goal ?? (wedged ? refused!.toward : { x: p.x + c.x, z: p.z + c.z }),
    steps: (x, z) => dist(moveOnMap(p, { x: x * 0.3, z: z * 0.3 }, g.map), p) >= 0.2,
  });
  if (!answer) return c;
  c.x = answer.x;
  c.z = answer.z;
  c.sprint = false;
  if (!answer.carry) {
    p.path = [];
    dropRoute(p);
    p.nextThink = Math.min(p.nextThink, g.tick + unstickRules.stepTicks);
  }
  return c;
}
