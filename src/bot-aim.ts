import { aimWander } from "./ai/aim";
import { exposedAimHeight, rifleHeight } from "./combat-rules";
import type { Vec } from "./engine/vec";
import { dist, navigationStep } from "./map";
import type { BotSettings, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { shellShockRules } from "./shell-shock";

export function botAimOffset(p: Soldier, tick: number, baseSpread: number) {
  const wander = aimWander(p.id, tick);
  const spread = baseSpread * (1 + 0.75 * p.aimBloom + shellShockRules.botSpread * (p.shock ?? 0));
  return { yaw: wander.yaw * spread, pitch: wander.pitch * spread };
}
/** How far below the first part of a man a bot sees (exposedAimHeight) his chest is. */
const chestBelow = { standing: 0.42, low: 0.2 };
/**
 * Where a bot aims on a man, above his feet: his chest when nothing stands
 * between, or else whatever shows over the cover. A head shot skips the
 * wounded state, so aiming at every head left few men to save. On maps whose
 * aim height is the chest already, and at a raised periscope, nothing changes.
 */
export function botAimHeight(g: Game, p: Soldier, target: Soldier) {
  const shows = exposedAimHeight(g.map, target);
  if (!g.map.terrain || (target.periscope && !target.periscope.broken && target.periscope.lift > 0.05)) return shows;
  const chest = shows - (target.crouched || target.prone || target.downed ? chestBelow.low : chestBelow.standing);
  const from = { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z };
  return g.collision.ray(from, { x: target.x, y: target.y + chest, z: target.z }) > 0.99 ? chest : shows;
}
export const navigationSteps = new WeakMap<Soldier, { revision: number; point: Vec }>();
export const closeWaypoint = 1;
// On solid ground only: on an airship's narrow galleries and stairs the
// strict check is what keeps a soldier on the deck.
export const closeStep = (g: Game, p: Vec, dest: Vec) => !g.map.sky && dist(p, dest) <= closeWaypoint;
// When each soldier last had his route's first leg refused, and toward where:
// one refused every replan is wedged (src/bot-unstick.ts steps him off).
export const refusedLegs = new WeakMap<Soldier, { tick: number; toward: Vec; at: Vec; count: number }>();
export function safeBotDestination(g: Game, p: Soldier): Vec | undefined {
  let dest: Vec | undefined = p.path[0];
  const revision = g.map.destruction?.revision ?? 0;
  const checked = navigationSteps.get(p);
  if (dest && (checked?.revision !== revision || checked.point !== dest)) {
    navigationSteps.set(p, { revision, point: dest });
    // A waypoint within a step stays even when the strict check (a 1.2 m
    // wide body) fails from where he stands: off the middle of a 1.25 m
    // doorway it never passes, and every replan gave him the same waypoint
    // back (Spring Offensive's presbytery, 2026-12-19). His walk fits.
    if (!closeStep(g, p, dest) && !navigationStep(p, dest, g.map)) {
      const last = refusedLegs.get(p);
      const again = !!last && g.tick - last.tick <= 10 && dist(p, last.at) < 0.5;
      refusedLegs.set(p, { tick: g.tick, toward: dest, at: again ? last.at : { x: p.x, z: p.z }, count: again ? last.count + 1 : 1 });
      p.path = [];
      dest = undefined;
      p.nextThink = Math.min(p.nextThink, g.tick + 1 + (p.id % 5));
    }
  }
  return dest;
}
// A soldier's senses and fieldcraft, from his side's level.
export function senses(g: Game, p: Soldier): Pick<BotSettings, "sight" | "view" | "shotNotice" | "coverSense"> {
  return g.settingsOf(p.team);
}
