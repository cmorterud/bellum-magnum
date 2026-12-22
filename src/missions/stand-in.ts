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
import { takedownTarget } from "../melee";
import { wireInReach } from "../sapper";
import { apart, enemies, players, standing } from "./crew";
import { canRise, goalInReach } from "./director";

export function missionPlayers() {
  const states = new Map<number, State>();
  return (g: Game, p: Soldier): Command => {
    const c: Command = { ...idle(), yaw: p.yaw, pitch: p.pitch, firstPerson: true };
    const m = g.mission!;
    let st = states.get(p.id);
    if (!st) states.set(p.id, (st = fresh()));
    if (p.hp <= 0 || p.chute !== undefined) return c;
    if (p.downed) {
      c.interact = canRise(g, p);
      return c;
    }
    const mate = players(g).find((q) => q !== p && q.downed && q.hp > 0 && apart(q, p) < 25);
    // Two men take different jobs where they can.
    const open = m.goals.filter((q) => q.open && !q.done).sort((a, b) => apart(a, p) - apart(b, p));
    const order = players(g).filter(standing).indexOf(p);
    const goal = open[Math.min(order, open.length - 1)] ?? open[0];
    // A job that still has to be guarded keeps them both by it.
    const guard = m.goals.find((q) => q.until !== undefined);
    const to: (Vec & { y?: number }) | undefined = mate ?? guard ?? goal;
    if (to) {
      const there = moveTo(g, p, st, c, to, mate ? `mate${mate.id}` : (guard ?? goal).id, mate ? 1.1 : (guard ?? goal).reach * 0.6);
      // Watching first one way, then the other.
      if (there && guard && !mate) {
        c.crouch = true;
        c.yaw = turnToward(p.yaw, (((g.tick / 75) | 0) + p.id) % 2 ? Math.PI / 2 : -Math.PI / 2, 0.08);
      }
    }
    const fighting = engage(g, p, st, c, 60);
    const hurry = m.deadline !== undefined;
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

/**
 * A scripted raider for a mission nobody is to notice: goes low along a way he
 * has been given, lies still when a sentry grows doubtful, and takes with the
 * knife whoever stands with his back to him in it.
 */
export function missionRaider(route: Vec[]) {
  const st = fresh();
  let next = 0,
    still = 0;
  return (g: Game, p: Soldier): Command => {
    const c: Command = { ...idle(), yaw: p.yaw, pitch: 0, firstPerson: true, crouch: true };
    if (!standing(p)) return { ...c, interact: canRise(g, p) };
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
    // Found out: no more creeping.
    if (g.mission!.tally.alarm !== undefined) {
      while (next < route.length && dist(p, route[next]) < 1.8) next++;
      if (next < route.length) moveTo(g, p, st, c, route[next], `way${next}`, 0.5);
      c.crouch = false;
      return c;
    }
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
    if (next < route.length) moveTo(g, p, st, c, route[next], `way${next}`, 0.5);
    c.sprint = false;
    return c;
  };
}
