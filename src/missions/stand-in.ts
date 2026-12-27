// A scripted player for missions, with the same eyes, hands and aim as the
// stand-ins of src/stand-in-players.ts: goes for the nearest open goal, stops
// to shoot what he sees, helps a man who is down and patches himself up. For
// tests and for measuring how hard a mission is, not a model of a person.
import { angleDelta, turnToward } from "../awareness";
import { flareLight } from "../flares";
import { dist } from "../map";
import type { Vec } from "../engine/vec";
import { idle, type Command } from "../command";
import { engage, fresh, moveTo, type State } from "../stand-in-players";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { takedownTarget } from "../melee";
import { wireInReach } from "../sapper";
import { apart, canStandAgain, enemies, goalInReach, off, players, standing } from "./crew";

/** `own`: what a mission's script would have him do itself, where it has a say (director.ts, playsItself). */
export function missionPlayers(own?: (g: Game, p: Soldier) => Command | undefined) {
  const states = new Map<number, State>();
  return (g: Game, p: Soldier): Command => {
    const c: Command = { ...idle(), yaw: p.yaw, pitch: p.pitch, firstPerson: true };
    const m = g.mission!;
    let st = states.get(p.id);
    if (!st) states.set(p.id, (st = fresh()));
    if (p.hp <= 0 || off(p)) return c;
    if (p.downed) {
      c.interact = canStandAgain(g, p);
      return c;
    }
    const scripted = own?.(g, p);
    if (scripted) return scripted;
    const mate = players(g).find((q) => q !== p && q.downed && q.hp > 0 && apart(q, p) < 25);
    // Two men take different jobs where they can.
    const open = m.goals.filter((q) => q.open && !q.done).sort((a, b) => apart(a, p) - apart(b, p));
    const order = players(g).filter(standing).indexOf(p);
    const goal = open[Math.min(order, open.length - 1)] ?? open[0];
    // A job that still has to be guarded keeps them both by it.
    const guard = m.goals.find((q) => q.until !== undefined);
    // At the wheel one has hold of it and the rest stand between him and the door.
    const helm = guard?.id === "wheel" && order > 0 ? { ...guard, x: guard.x - 1.6 * order, z: order % 2 ? -1.3 : 1.3 } : guard;
    const to: (Vec & { y?: number }) | undefined = mate ?? helm ?? goal;
    if (to) {
      const there = moveTo(g, p, st, c, to, mate ? `mate${mate.id}` : (guard ?? goal).id, mate ? 1.1 : (guard ?? goal).reach * 0.6);
      // Watching first one way, then the other; with her bow behind him in the control car there is only the one.
      if (there && guard && !mate) {
        c.crouch = true;
        const ahead = guard.id !== "wheel" && (((g.tick / 75) | 0) + p.id) % 2;
        c.yaw = turnToward(p.yaw, ahead ? Math.PI / 2 : -Math.PI / 2, 0.08);
      }
    }
    const fighting = engage(g, p, st, c, 60);
    const hurry = m.deadline !== undefined || m.stage === "burning";
    if (fighting && !hurry) c.x = c.z = 0;
    if (fighting) return c;
    if (mate && dist(mate, p) < 1.5) c.interact = true;
    else if (!guard && goalInReach(g, p) === goal && goal && dist(goal, p) <= goal.reach * 0.6) c.interact = true;
    else if (p.hp < 45 && !hurry) {
      c.x = c.z = 0;
      c.sprint = false;
      c.interact = true;
    }
    return c;
  };
}

/** A scripted observer: his gun on whoever is nearest the men on foot, and a bomb on a knot of them well clear. */
export function missionObserver(aim = 0.02) {
  return (g: Game, p: Soldier): Command => {
    const c: Command = { ...idle(), yaw: p.yaw, pitch: p.pitch, firstPerson: true };
    const men = players(g).filter((q) => !q.aloft && q.hp > 0);
    const near = (q: Vec) => Math.min(...men.map((m) => dist(m, q)));
    const flak = (q: Soldier) => g.mission!.roles[q.id]?.kind === "flak",
      eye = g.mission!.eye;
    // The fire first; then up out of it while she is badly hit and there are guns about.
    if (eye?.way === "away") return { ...c, interact: true };
    const push = eye && g.mission!.tally.plane < 40 && eye.way !== "high" ? -1 : 0;
    c.x = push * Math.sin(p.yaw);
    c.z = -push * Math.cos(p.yaw);
    // The tank, once it comes, is his alone to stop: straight at it, bomb after bomb.
    const tank =
      g.mission!.tally.bombs > 0 &&
      g.mission!.tally.tank0 &&
      g.tanks.list.find((t) => t.team !== p.team && t.state !== "wreck" && t.x < 100);
    if (tank && eye) {
      const far = dist(p, tank);
      c.yaw = turnToward(p.yaw, Math.atan2(tank.x - p.x, p.z - tank.z), 0.12);
      c.pitch = Math.atan2(tank.y + 1 - p.y - 1.65, far);
      // Going round something else, he has her go over it.
      if (eye.way !== "pass" && g.tick % 60 === 0) {
        c.x = Math.sin(c.yaw);
        c.z = -Math.cos(c.yaw);
      }
      c.grenade = far < 27 && near(tank) > 9 && Math.abs(angleDelta(c.yaw, Math.atan2(tank.x - p.x, p.z - tank.z))) < 0.1;
      if (far < 45) return c;
    }
    // The guns that reach for the aeroplane come before anyone still far from the men on foot.
    const worth = (q: Soldier) => (flak(q) ? Math.min(near(q), 18) : near(q));
    const threat = enemies(g)
      .filter((q) => q.hp > 0)
      .sort((a, b) => worth(a) - worth(b))[0];
    if (!threat || !men.length) return c;
    const from = p.y + 1.65,
      flat = dist(p, threat),
      // Ahead of a man on the move, by as long as the round takes to get there.
      late = Math.hypot(flat, from - threat.y) / 288,
      at = Math.atan2(threat.x + threat.vx * late - p.x, p.z - threat.z - threat.vz * late),
      sway = Math.sin(g.tick / 9) * aim;
    c.yaw = turnToward(p.yaw, at + sway, 0.12);
    c.pitch = Math.atan2(threat.y + 0.8 - from, flat) + sway * 0.6;
    c.aim = true;
    c.fire = g.tick % 40 < 22 && Math.abs(angleDelta(c.yaw, at)) < aim * 2;
    c.grenade = near(threat) > 14 && enemies(g).filter((q) => q.hp > 0 && dist(q, threat) < 6).length > 1;
    return c;
  };
}

/**
 * A scripted raider for a mission nobody is to notice: goes low along a way he
 * has been given, stops dead under a flare, lies still when a sentry grows doubtful, and takes with the
 * knife whoever stands with his back to him in it.
 */
export function missionRaider(route: Vec[]) {
  const st = fresh();
  let next = 0,
    still = 0;
  return (g: Game, p: Soldier): Command => {
    const c: Command = { ...idle(), yaw: p.yaw, pitch: 0, firstPerson: true, crouch: true };
    if (!standing(p)) return { ...c, interact: canStandAgain(g, p) };
    const wary = Math.max(0, ...(g.mission!.wary ?? []).map(([, doubt]) => doubt));
    if (takedownTarget(g, p)) {
      c.melee = !p.melee;
      return c;
    }
    const job = goalInReach(g, p);
    if (job) {
      c.interact = true;
      return c;
    }
    // The last few metres to a job are his own to find.
    const by = g.mission!.goals.find((q) => q.open && !q.done && !q.place && dist(q, p) < 4 && Math.abs(q.y - p.y) < 1.2);
    // Found out: no more creeping.
    if (g.mission!.tally.alarm !== undefined) {
      while (next < route.length && dist(p, route[next]) < 1.8) next++;
      if (by) moveTo(g, p, st, c, by, by.id, 0.5);
      else if (next < route.length) moveTo(g, p, st, c, route[next], `way${next}`, 0.5);
      c.crouch = false;
      return c;
    }
    if (flareLight(g, p) > 0.03 || g.flares.flares.some((f) => f.burstAt - g.tick < 20 && f.burstAt > g.tick && dist(f, p) < 60)) return c;
    if (wary >= 0.3 && wary < 1) still = g.tick + 45;
    if (g.tick < still) {
      c.prone = true;
      return c;
    }
    const ahead = enemies(g)
      .filter((q) => q.hp > 0 && dist(p, q) < 9 && Math.abs(q.y - p.y) < 1.5)
      .sort((a, b) => dist(p, a) - dist(p, b))[0];
    if (ahead) {
      const away = Math.abs(angleDelta(ahead.yaw, Math.atan2(p.x - ahead.x, ahead.z - p.z)));
      if (away > 1.9 && dist(p, ahead) < 7) {
        moveTo(g, p, st, c, ahead, `man${ahead.id}`, 0.6);
        c.sprint = false;
        return c;
      }
      // He may turn: wait out of his reach.
      if (away < 1.4) {
        c.prone = true;
        return c;
      }
    }
    if (wireInReach(g, p)) {
      c.interact = true;
      return c;
    }
    while (next < route.length && dist(p, route[next]) < 1.2) next++;
    if (by) moveTo(g, p, st, c, by, by.id, 0.5);
    else if (next < route.length) moveTo(g, p, st, c, route[next], `way${next}`, 0.5);
    c.sprint = false;
    return c;
  };
}
