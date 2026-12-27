// The enemy's dead on a raid (MissionPlan.raid): whoever finds one raises the
// alarm, so a raider can take hold of a body and drag it out of sight. The
// hauling itself is that of a wounded comrade (src/downed.ts).
import { dist } from "../map";
import { wireInReach } from "../sapper";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { goalInReach, isPlayer } from "./crew";
import { raiderRules } from "./raider";

/** The enemy's body this man could take hold of, if no job and no wire to cut is nearer to hand. */
export function bodyInReach(g: Game, p: Soldier): Soldier | undefined {
  if (!g.map.mission?.raid || !isPlayer(g, p) || p.hp <= 0 || p.downed || goalInReach(g, p) || wireInReach(g, p)) return undefined;
  let best: Soldier | undefined,
    near = raiderRules.reach;
  for (const q of g.players) {
    if (q.team === p.team || !isBody(q) || g.tick - (q.lastDeath?.tick ?? -raiderRules.lain) < raiderRules.lain) continue;
    if (g.players.some((o) => o !== p && o.tending?.body && o.tending.target === q.id)) continue;
    const d = dist(p, q);
    if (d <= near && Math.abs(q.y - p.y) < 1.2) {
      best = q;
      near = d;
    }
  }
  return best;
}
/** Dead and still lying there. A page in co-op isn't told when he died. */
export const isBody = (q: Soldier | undefined): q is Soldier => !!q && q.hp <= 0 && !q.away;
