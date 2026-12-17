// Morale, part of the hive brain's soldier layer (docs/BOT_BRAIN.md). A hive
// soldier's nerve runs from 1 (steady) down to 0. It drains when comrades
// fall beside him, when he is hit and while rounds keep cracking past; it
// comes back when the fire slackens, faster among his own squad, and a kill
// steadies the men near it. Low nerve shows in what he does:
//
// - shaken: he no longer sprints across open ground and moves at a walk;
// - pinned: shaken and under fire, he stays down where he is and shoots back;
// - broken: he runs back toward his own side for a while, without firing,
//   then rallies with some of his nerve back.
//
// The difficulty's nerve (BotSettings.nerve) scales every drain: recruits
// break sooner than veterans. Players have no morale; legacy bots neither,
// nor anyone in capture the flag.
import { dist, walkSegment } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Event, Soldier } from "./sim-types";
import { pathfind } from "./navigation";
import { idle, type Command } from "./command";

const sameSquad = (g: Game, a: Soldier, b: Soldier) => {
  const i = g.tactics?.squadOf[a.id];
  return i !== undefined && i === g.tactics!.squadOf[b.id];
};

export const moraleRules = {
  on: true,
  // A comrade falling within deathReach; more for one of the same squad.
  deathReach: 15,
  comradeDies: 0.12,
  squadmateDies: 0.08,
  // Being hit, per point of damage (a 40-point wound costs 0.2).
  perDamage: 0.005,
  // Every second, per unit of suppression above suppressedFrom.
  suppressedFrom: 0.3,
  suppressedPerSecond: 0.09,
  // A kill steadies the killer and comrades within the reach.
  kill: 0.06,
  // Coming back, per second once calm for calmTicks; faster with squadmates near.
  calmTicks: 90,
  recoverPerSecond: 0.03,
  together: 3,
  togetherReach: 10,
  togetherBoost: 1.6,
  // Thresholds.
  shaken: 0.55,
  pinnedSuppression: 0.4,
  broken: 0.2,
  // A broken man runs this far back for this long, then rallies to `rally`.
  fallBack: 22,
  brokenTicks: 360,
  rally: 0.45,
  shakenPace: 0.6,
};

export type MoraleState = "steady" | "shaken" | "pinned" | "broken";
type Nerve = { v: number; at: number; calmFrom: number; brokenUntil: number; route: Vec[]; to?: Vec; state: MoraleState };
const nerves = new WeakMap<Soldier, Nerve>();

// Capture the flag is a game of raids, not of holding ground: no morale there.
const feels = (g: Game, p: Soldier) => moraleRules.on && !g.ctf && p.hp > 0 && !g.humanPlayerIds.includes(p.id);

function nerveOf(g: Game, p: Soldier): Nerve {
  let n = nerves.get(p);
  if (!n) nerves.set(p, (n = { v: 1, at: g.tick, calmFrom: g.tick, brokenUntil: 0, route: [], state: "steady" }));
  return n;
}

// Brings a soldier's nerve up to this tick: drained by suppression, restored
// once calm.
function settle(g: Game, p: Soldier, n: Nerve) {
  const seconds = (g.tick - n.at) / 30;
  if (seconds <= 0) return;
  n.at = g.tick;
  const pressed = p.suppression - moraleRules.suppressedFrom;
  if (pressed > 0) {
    n.v -= pressed * moraleRules.suppressedPerSecond * seconds * g.settingsOf(p.team).nerve;
    n.calmFrom = g.tick;
  } else if (g.tick - n.calmFrom >= moraleRules.calmTicks && g.tick >= n.brokenUntil) {
    let near = 0;
    for (const q of g.players) {
      if (q === p || q.hp <= 0 || q.team !== p.team || !sameSquad(g, p, q)) continue;
      if (
        Math.abs(q.x - p.x) < moraleRules.togetherReach &&
        Math.abs(q.z - p.z) < moraleRules.togetherReach &&
        ++near >= moraleRules.together
      )
        break;
    }
    n.v += moraleRules.recoverPerSecond * seconds * (near >= moraleRules.together ? moraleRules.togetherBoost : 1);
  }
  n.v = Math.max(0, Math.min(1, n.v));
}

function shift(g: Game, p: Soldier, amount: number) {
  const n = nerveOf(g, p);
  settle(g, p, n);
  n.v = Math.max(0, Math.min(1, n.v + (amount < 0 ? amount * g.settingsOf(p.team).nerve : amount)));
  if (amount < 0) n.calmFrom = g.tick;
}

// Last tick's deaths, wounds and kills, read at the start of the next.
export function observeMorale(g: Game, events: readonly Event[]) {
  if (!moraleRules.on) return;
  for (const e of events) {
    if (e.type === "respawn") {
      const p = g.players.find((q) => q.id === e.actor);
      if (p) nerves.delete(p);
    } else if (e.type === "damage") {
      const p = g.players.find((q) => q.id === e.actor);
      if (p && feels(g, p)) shift(g, p, -(e.amount ?? 0) * moraleRules.perDamage);
    } else if (e.type === "death") {
      const dead = g.players.find((q) => q.id === e.actor);
      if (!dead) continue;
      for (const q of g.players) {
        if (
          q === dead ||
          !feels(g, q) ||
          Math.abs(q.x - dead.x) > moraleRules.deathReach ||
          Math.abs(q.z - dead.z) > moraleRules.deathReach
        )
          continue;
        if (dist(q, dead) > moraleRules.deathReach) continue;
        if (q.team === dead.team) shift(g, q, -(moraleRules.comradeDies + (sameSquad(g, q, dead) ? moraleRules.squadmateDies : 0)));
        else shift(g, q, moraleRules.kill);
      }
      const killer = e.killer === undefined ? undefined : g.players.find((q) => q.id === e.killer);
      if (killer && killer.team !== dead.team && feels(g, killer) && dist(killer, dead) > moraleRules.deathReach)
        shift(g, killer, moraleRules.kill);
    }
  }
}

// A soldier's nerve now, 0 to 1 (1 for anyone who has none).
export function nerve(g: Game, p: Soldier) {
  if (!feels(g, p)) return 1;
  const n = nerveOf(g, p);
  settle(g, p, n);
  return n.v;
}

export function moraleState(g: Game, p: Soldier): MoraleState {
  if (!feels(g, p)) return "steady";
  const n = nerveOf(g, p);
  settle(g, p, n);
  if (g.tick < n.brokenUntil) return "broken";
  if (n.v < moraleRules.broken) return "broken";
  if (n.v < moraleRules.shaken) return p.suppression >= moraleRules.pinnedSuppression ? "pinned" : "shaken";
  return "steady";
}

// Wraps a bot's decision. A broken man's own run back replaces it; pinned
// and shaken men keep their decision with their feet held back.
export function moraleBotCommand(g: Game, p: Soldier, decide: () => Command, holdFast = false): Command {
  if (!feels(g, p) || p.downed) return decide();
  const n = nerveOf(g, p);
  let state = moraleState(g, p);
  // Men storming a position (src/hive-storm.ts) are carried on by it: they
  // can still break, but are not pinned or slowed.
  if (holdFast && (state === "pinned" || state === "shaken")) state = "steady";
  if (state !== n.state) {
    if (state === "broken" && n.brokenUntil <= g.tick) {
      n.brokenUntil = g.tick + moraleRules.brokenTicks;
      n.to = fallBackPoint(g, p);
      n.route = fallBackRoute(g, p, n.to);
    }
    g.emit({ type: "morale", actor: p.id, state, nerve: Math.round(n.v * 100) / 100 });
    n.state = state;
  }
  if (state === "broken") {
    if (g.tick + 1 >= n.brokenUntil) {
      n.v = Math.max(n.v, moraleRules.rally);
      n.calmFrom = g.tick;
    }
    return fleeCommand(p, n);
  }
  const c = decide();
  if (state === "pinned") {
    c.x = c.z = 0;
    c.sprint = false;
    c.crouch = true;
    p.mode = "Pinned";
  } else if (state === "shaken") {
    c.x *= moraleRules.shakenPace;
    c.z *= moraleRules.shakenPace;
    c.sprint = false;
  }
  return c;
}

// Back toward his own side, along a route when the graph has one; without
// one he heads straight for the spot.
function fallBackPoint(g: Game, p: Soldier): Vec {
  const home = g.map.spawn[p.team];
  const d = Math.max(1, dist(p, home));
  const step = Math.min(moraleRules.fallBack, d);
  return { x: p.x + ((home.x - p.x) / d) * step, z: p.z + ((home.z - p.z) / d) * step };
}
function fallBackRoute(g: Game, p: Soldier, to: Vec): Vec[] {
  const route = pathfind(p, to, g.map, true);
  return route.length ? route : walkSegment(p, to, g.map) ? [to] : [];
}

function fleeCommand(p: Soldier, n: Nerve): Command {
  while (n.route.length && dist(p, n.route[0]) < 1) n.route.shift();
  const next = n.route[0] ?? (n.to && dist(p, n.to) > 1.5 ? n.to : undefined);
  const c: Command = { ...idle(), yaw: p.yaw, pitch: 0, reload: true, crouch: !next };
  if (next) {
    const d = Math.max(0.1, dist(p, next));
    c.x = (next.x - p.x) / d;
    c.z = (next.z - p.z) / d;
    c.yaw = Math.atan2(c.x, -c.z);
    c.sprint = true;
  }
  p.mode = "Falling back";
  p.target = -1;
  return c;
}
