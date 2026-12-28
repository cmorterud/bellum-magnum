// A scripted player for missions, with the same eyes, hands and aim as the
// stand-ins of src/stand-in-players.ts: goes for the nearest open goal, stops
// to shoot what he sees, helps a man who is down and patches himself up. For
// tests and for measuring how hard a mission is, not a model of a person.
import { angleDelta, turnToward } from "../awareness";
import { dist } from "../map";
import type { Vec } from "../engine/vec";
import { idle, type Command } from "../command";
import { engage, fresh, moveTo, type State } from "../stand-in-players";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { apart, canStandAgain, enemies, goalInReach, off, players, standing } from "./crew";

/** `own`: what a mission's script would have him do itself, where it has a say (director.ts, playsItself). */
export function missionPlayers(own?: (g: Game, p: Soldier) => Command | undefined) {
  const states = new Map<number, State>(),
    // The job each has set himself, so that two as near as each other don't send him to and fro.
    set = new Map<number, string>();
  return (g: Game, p: Soldier): Command => {
    const c: Command = { ...idle(), yaw: p.yaw, pitch: p.pitch, firstPerson: true };
    const m = g.mission!;
    let st = states.get(p.id);
    if (!st) states.set(p.id, (st = fresh()));
    if (p.hp <= 0) return c;
    // In the air there is nothing to do but ride, unless he has the gun of an aeroplane that is his to work.
    if (off(p)) return (p.aloft && m.eye && own?.(g, p)) || c;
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
    // A job that still has to be guarded keeps them both by it.
    // The last of them goes to what can't wait.
    const urgent = order === players(g).filter(standing).length - 1 ? open.find((q) => q.urgent) : undefined,
      guard = urgent ? undefined : m.goals.find((q) => q.until !== undefined && !q.wait);
    const goal = urgent ?? open.find((q) => q.id === set.get(p.id)) ?? open[Math.min(order, open.length - 1)] ?? open[0];
    if (goal) set.set(p.id, goal.id);
    // At the wheel one has hold of it and the rest stand between him and the door.
    const helm = guard?.id === "wheel" && order > 0 ? { ...guard, x: guard.x - 1.6 * order, z: order % 2 ? -1.3 : 1.3 } : guard;
    const to: (Vec & { y?: number }) | undefined = mate ?? helm ?? goal;
    if (to) {
      const near = mate ? 1.1 : (guard ?? goal).reach * 0.6,
        // On the deck over it he has not come to it yet.
        level = Math.abs((to.y ?? p.y) - p.y) < 1.3;
      const there = moveTo(g, p, st, c, to, mate ? `mate${mate.id}` : (guard ?? goal).id, level ? near : -1);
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
