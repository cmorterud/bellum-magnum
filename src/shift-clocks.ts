import { delayMoment } from "./moment-plan";
import { shiftOrders } from "./orders";
import type { Game } from "./simulation";

/** Moves every clock set from the first tick, when the match starts later (or sooner) than that. */
export function shiftClocks(g: Game, ticks: number) {
  if (g.duration !== Number.MAX_SAFE_INTEGER) g.duration += ticks;
  if (g.offensive) g.offensive.deadline += ticks;
  if (g.hold) g.hold.until += ticks;
  if (g.orders) shiftOrders(g.orders, ticks);
  if (g.mine) g.mine.at += ticks;
  delayMoment(g, ticks);
  for (const team of ["blue", "red"] as const) {
    g.artillery.readyAt[team] += ticks;
    g.assaults.readyAt[team] += ticks;
  }
  g.artillery.ambient.nextAt += ticks;
  for (const p of g.players) p.protectedUntil += ticks;
}
