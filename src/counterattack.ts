import { blowWhistle, whistleRecruits } from "./charge";
import { dominationRules } from "./domination";
import { dist } from "./map";
import type { OffensiveState } from "./offensive";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

// A phase's one counterattack (OffensivePlan.phases[].counterattack), in the
// German manner of 1917: the ground is given up, then won back by fresh men
// before the attack can dig in. The first time an attacker reaches one of the
// phase's flags, every defender waiting to come back does so at once, a
// whistle sends the men nearest it in with the bayonet, and for some seconds
// the fallen come back as quickly as the attack does.
export const counterattackRules = {
  // How close to a flag's ring the attack has to come, metres.
  reach: 4,
  // The wave gets this long to form up before the whistle.
  formTicks: 45,
};

export interface CounterattackState {
  // The phase it answers, the flag it is for, and when its men stop coming back early.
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
    return g.players.some((p) => p.team === o.attacker && p.hp > 0 && dist(p, s) < dominationRules.radius + counterattackRules.reach);
  });
  if (flag === undefined) return;
  o.counterattack = {
    phase: o.phase,
    flag,
    until: g.tick + rules.seconds * 30,
    whistleAt: g.tick + counterattackRules.formTicks,
  };
  for (const p of g.players) if (p.team === o.defender && p.hp <= 0) p.respawnAt = Math.min(p.respawnAt, g.tick);
  g.emit({ type: "offensive", phase: "counterattack", flag: g.sectors[flag].id });
}

// The whistle, from the bot with the most men round him to follow it. A
// player on that side may have blown his already; the wave then waits for the next.
function sound(g: Game, o: OffensiveState, now: CounterattackState) {
  if (g.tick < g.charges.readyAt[o.defender]) return;
  const at = g.sectors[now.flag];
  let best: Soldier | undefined,
    most = 2;
  for (const p of g.players) {
    if (p.team !== o.defender || p.hp <= 0 || p.weapon !== "serviceRifle" || p.mountedGun !== undefined || p.tank !== undefined) continue;
    if (g.humanPlayerIds.includes(p.id) || dist(p, at) > 40) continue;
    const men = whistleRecruits(g, p).length;
    if (men > most) [best, most] = [p, men];
  }
  if (best) blowWhistle(g, best, { yaw: best.yaw, pitch: 0 }, { x: at.x, z: at.z });
}
