import { blowWhistle, whistleRecruits } from "./charge";
import { dominationRules } from "./domination";
import type { Vec } from "./engine/vec";
import { dist } from "./map";
import type { OffensiveState } from "./offensive";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";

// A phase's one counterattack (OffensivePlan.phases[].counterattack), in the
// German manner of 1917: the ground is given up, then won back by fresh men
// before the attack can dig in. The first time an attacker reaches one of the
// phase's flags, a whistle sends the men nearest it in with the bayonet. The
// fallen wait as long as anyone else: both sides always come back alike.
export const counterattackRules = {
  // How close to a flag's ring the attack has to come, metres.
  reach: 4,
  // The wave gets this long to form up before the whistle.
  formTicks: 45,
};

export interface CounterattackState {
  // The phase it answers, the flag it is for, and when it is spent.
  phase: number;
  flag: number;
  until: number;
  whistleAt: number;
}

// Runs once a tick, before the flags are settled (advanceOffensive).
export function advanceCounterattack(g: Game) {
  const o = g.offensive,
    rules = o && g.map.offensive?.phases[o.phase]?.counterattack;
  if (!o || !rules || g.phase !== "playing") return;
  const now = o.counterattack;
  if (now?.phase === o.phase) {
    if (g.tick >= now.whistleAt && g.tick < now.until) sound(g, o, now);
    return;
  }
  const flag = o.phases[o.phase].find((i) => {
    const s = g.sectors[i];
    return g.players.some(
      (p) => p.team === o.attacker && p.hp > 0 && !p.aloft && dist(p, s) < dominationRules.radius + counterattackRules.reach,
    );
  });
  if (flag === undefined) return;
  o.counterattack = {
    phase: o.phase,
    flag,
    until: g.tick + rules.seconds * 30,
    whistleAt: g.tick + counterattackRules.formTicks,
  };
  g.emit({ type: "offensive", phase: "counterattack", flag: g.sectors[flag].id });
}

// The whistle, from the bot with the most men round him to follow it. A
// player on that side may have blown his already; the wave then waits for the next.
const sound = (g: Game, o: OffensiveState, now: CounterattackState) => void chargeAt(g, o.defender, g.sectors[now.flag], 40);
/** Sends a side's men in at a flag, from no further off than this. Returns whoever blew the whistle. */
export function chargeAt(g: Game, team: Team, at: Vec, within: number): Soldier | undefined {
  if (g.tick < g.charges.readyAt[team]) return undefined;
  let best: Soldier | undefined,
    most = 2;
  for (const p of g.players) {
    if (p.team !== team || p.hp <= 0 || p.weapon !== "serviceRifle" || p.mountedGun !== undefined || p.tank !== undefined) continue;
    if (g.humanPlayerIds.includes(p.id) || dist(p, at) > within) continue;
    const men = whistleRecruits(g, p).length;
    if (men > most) [best, most] = [p, men];
  }
  if (best) blowWhistle(g, best, { yaw: best.yaw, pitch: 0 }, { x: at.x, z: at.z });
  return best;
}
