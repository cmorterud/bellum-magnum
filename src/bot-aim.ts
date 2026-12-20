import { aimWander } from "./ai/aim";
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
