// The big dogfight of the Dawn Patrol: a whole circus of the enemy, led by the
// red triplane, meets the squadron over the front on the way home. A few of
// them go for the players, the rest for the squadron, and only one or two at a
// time are deadly to a friend, so that there is always somebody to help and
// time to do it. It is won by planes shot down and friends saved.
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { MissionState, Plane } from "../types";
import { apart, newPlane, news } from "./planes";
import { patrolRules as R } from "./rules";
import { foes, mates } from "./state";

/** The circus waits in a wheel over the front, between the players and home. */
export function callCircus(g: Game, m: MissionState, own: Plane) {
  const t = m.tally,
    n = onDifficulty(g, R.circus),
    z = Math.max(-900, Math.min(900, own.z * 0.5));
  for (const p of mates(m)) p.hp = R.mateHp;
  for (let i = 0; i <= n; i++) {
    const ace = i === n,
      id = ++t.planes,
      round = (i / n) * 2 * Math.PI,
      at = {
        x: 330 + Math.sin(round) * 130,
        y: 330 + (i % 3) * 32 + (ace ? 90 : 0),
        z: z - Math.cos(round) * 130,
        yaw: round + Math.PI / 2,
      };
    m.planes!.push(newPlane(id, "theirs", ace ? "triplane" : "albatros", at, onDifficulty(g, ace ? R.aceHp : R.meleeHp), g.tick));
    t[`speed${id}`] = 44;
    t[`rest${id}`] = 0;
  }
  t.fight = 0;
  t.fightNeed = onDifficulty(g, R.fightNeed);
  t.fightKills = t.down ?? 0;
  t.fightSaves = t.saved ?? 0;
  delete t.met;
  news(g, "melee", n);
}
/** Shares the enemy out between the players and the squadron, now and again. Returns whether the fight is over. */
export function runMelee(g: Game, m: MissionState, own: Plane) {
  const t = m.tally,
    all = foes(m).filter((p) => p.kind !== "triplane");
  t.fight = (t.down ?? 0) - t.fightKills + (t.saved ?? 0) - t.fightSaves;
  if (t.fight >= t.fightNeed || g.tick - m.since > R.fightSeconds * 30 || all.length < 3) return true;
  // Nobody comes on before the two sides meet.
  if (!t.met) {
    if (g.tick - m.since < 600 && !all.some((p) => apart(p, own) < 520)) return false;
    t.met = 1;
  }
  if ((g.tick - m.since) % 20) return false;
  const friends = mates(m);
  let mine = all.filter((p) => t[`for${p.id}`] === 1).length;
  for (const p of all) {
    if (p.prey !== undefined || t[`for${p.id}`] || g.tick < t[`rest${p.id}`]) continue;
    // The nearest few make for the players.
    if (mine < onDifficulty(g, R.onPlayers)) {
      mine++;
      t[`for${p.id}`] = 1;
      continue;
    }
    const chased = (q: Plane) => all.filter((o) => o.prey === q.id).length;
    p.prey = friends.filter((q) => chased(q) < 2).sort((a, b) => chased(a) - chased(b) || apart(a, p) - apart(b, p))[0]?.id;
  }
  return false;
}
/** Whether this one is only circling: waiting for the fight, or for somebody to be free. */
export const idles = (m: MissionState, p: Plane) =>
  m.stage === "melee" && (p.kind === "triplane" || !m.tally.met || (p.prey === undefined && !m.tally[`for${p.id}`]));
/** They have had enough: all but the triplane turn for home. */
export function scatterCircus(m: MissionState, tick: number) {
  for (const p of foes(m)) {
    if (p.kind === "triplane") continue;
    p.prey = p.onTail = undefined;
    m.tally[`flees${p.id}`] = tick;
  }
}
