// A scripted raiding party for Lights Out, to measure how hard it is and to
// test it from end to end (tools/raid-audit.ts). Each man goes low, knows only
// of guards he could see himself, takes the lowest way past them that they
// can't see, uses the knife on a turned back and a tin where the way is
// watched, and lies still under a light. A careful player, not a clever one.
import { angleDelta } from "../awareness";
import { idle, type Command } from "../command";
import type { Vec } from "../engine/vec";
import { flareLight } from "../flares";
import { dist } from "../map";
import { takedownTarget } from "../melee";
import { lightAt } from "../night";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { engage, fresh, moveTo, type State } from "../stand-in-players";
import { wireInReach } from "../sapper";
import { apart, canStandAgain, enemies, goalInReach, players, standing } from "./crew";
import { inDugout, steps, store } from "./raid-ground";
import { sightOf, watching } from "./watch";

export const raiderHabits = {
  // How far off he makes a guard out in the dark.
  knows: 20,
  // He goes for a turned back this near.
  stalks: 6,
  // Watched this long, he throws a tin; and after so long again, he goes on regardless.
  waits: 5 * 30,
  tires: 14 * 30,
  // At the wire he tries another place instead, this far along.
  shifts: 9,
  // A guard's head turns this far while he passes.
  turns: 0.6,
  // The rest keep this far behind the man in front.
  file: 3,
};
/** Where the party goes through the wire, and what it does on the way to the plans. */
export interface RaidRoute {
  /** The lane: z where it crosses the wire. */
  lane: number;
  /** Jobs besides the plans, in order; "store" is both fuses, a man to each where there are two. */
  jobs?: string[];
}
type Stance = "crouch" | "prone" | "still";
interface Raider {
  legs: State;
  watched: number;
  threw: number;
  calm: number;
  leg: number;
  /** Ticks he has stood and fought without getting on. */
  stood: number;
}

/** What he would do between two guards' looks: how plainly any guard he knows of would see him, going like this. */
function seenAs(g: Game, p: Soldier, known: Soldier[], stance: Stance, ahead: Vec) {
  const at = stance === "still" ? p : { x: p.x + ahead.x * 1.2, z: p.z + ahead.z * 1.2 };
  const as = {
    ...p,
    x: at.x,
    z: at.z,
    crouched: stance === "crouch",
    prone: stance !== "crouch",
    vx: stance === "still" ? 0 : ahead.x * 1.5,
    vz: stance === "still" ? 0 : ahead.z * 1.5,
  };
  // He may turn his head: allowed for either way.
  const turns = [0, raiderHabits.turns, -raiderHabits.turns];
  return Math.max(0, ...known.flatMap((q) => turns.map((by) => sightOf(g, { ...q, yaw: q.yaw + by }, as))));
}

/** Before the steps down to the dugout. */
const door = { x: steps.x0 - 1.2, z: (steps.z0 + steps.z1) / 2 };

export function raidParty(route: RaidRoute) {
  const men = new Map<number, Raider>();
  const { jobs = ["line"] } = route;
  let { lane } = route;
  const next = (g: Game, p: Soldier, st: Raider): Vec & { id: string } => {
    const lit = g.mission!.tally.boom;
    // Well clear of the store until it has gone up.
    if (lit !== undefined && g.tick < lit + 30 && Math.hypot(p.x - store.x, p.z - store.z) < 30) return { id: "clear", x: 46.5, z: -4 };
    const place = players(g).filter(standing).indexOf(p);
    const fuse = (i: number) => g.mission!.goals.find((q) => q.id === `fuse${i + 1}` && !q.done);
    const goals = g.mission!.goals,
      job = (id: string) => goals.find((q) => q.id === id && !q.done);
    // Through the wire at the lane, in and out.
    const ways = [
      { id: "wire", x: 31, z: lane },
      { id: "in", x: 41.5, z: lane },
    ];
    if (st.leg < 2) return ways[st.leg];
    const to = [...jobs, "plans"]
      .map((id) => (id === "store" ? (fuse(place % 2) ?? (lit === undefined && place < 2 ? fuse(1 - (place % 2)) : undefined)) : job(id)))
      .find((q) => !!q);
    // Into the dugout by its steps, and out by them.
    const below = inDugout(p);
    if (to?.id === "plans" && !below && dist(p, door) > 1.2 && (p.y > 0.6 || dist(p, door) > 3)) return { id: "door", ...door };
    if (to) return to;
    if (below) return { id: "door", ...door };
    if (st.leg < 4) return { ...ways[3 - st.leg], id: `out${st.leg}` };
    return job("home")!;
  };
  return (g: Game, p: Soldier): Command => {
    const c: Command = { ...idle(), yaw: p.yaw, pitch: 0, firstPerson: true, crouch: true };
    if (!standing(p)) return { ...c, interact: canStandAgain(g, p) };
    let st = men.get(p.id);
    if (!st) men.set(p.id, (st = { legs: fresh(), watched: 0, threw: -9999, calm: 0, leg: 0, stood: 0 }));
    const m = g.mission!,
      party = players(g).filter(standing),
      first = party[0],
      up = m.tally.alarm !== undefined,
      loud = up || m.tally.shout !== undefined;
    let to = next(g, p, st);
    if (st.leg < 4 && /^(wire|in|out)/.test(to.id) && dist(p, to) < 2) {
      st.leg++;
      to = next(g, p, st);
    }
    const mate = party.length ? players(g).find((q) => q !== p && q.downed && q.hp > 0 && apart(q, p) < 25) : undefined;
    if (mate) {
      if (moveTo(g, p, st.legs, c, mate, `mate${mate.id}`, 1.1)) c.interact = true;
      c.sprint = loud;
      if (loud && !c.interact) shoot(g, p, st, c);
      return c;
    }
    const job = goalInReach(g, p),
      mine =
        job &&
        (job.id === to.id || jobs.includes(job.id) || job.id === "plans" || (jobs.includes("store") && /^fuse/.test(job.id))) &&
        dist(p, job) < job.reach * 0.8;
    if (loud && !up) {
      // One has shouted: those who are awake have to be stopped before the gong goes.
      if (p.slung) c.equip = "primary";
      if (shoot(g, p, st, c)) return { ...c, x: 0, z: 0, crouch: true };
    }
    if (loud) {
      // No more creeping: the rifle off his back, and on with it.
      c.crouch = false;
      if (p.slung) c.equip = "primary";
      if (mine) {
        // Whoever is upon him first, but not for long.
        const near = enemies(g).some((q) => q.hp > 0 && dist(p, q) < 12 && Math.abs(q.y - p.y) < 2);
        if (near && st.watched++ < raiderHabits.waits && shoot(g, p, st, c)) c.x = c.z = 0;
        else c.interact = true;
        return c;
      }
      if (wireInReach(g, p) && /^(in|out)/.test(to.id)) return { ...c, crouch: true, interact: true };
      moveTo(g, p, st.legs, c, to, to.id, 0.7);
      const pressed = enemies(g).some((q) => q.hp > 0 && dist(p, q) < 16);
      const { x, z } = c;
      // On the run he stops only for men who are upon him.
      if (pressed && shoot(g, p, st, c)) c.x = c.z = 0;
      else Object.assign(c, { x, z });
      return c;
    }
    if (takedownTarget(g, p)) return { ...c, melee: !p.melee };
    const known = enemies(g).filter(
      (q) =>
        q.hp > 0 &&
        !watching(m, q)?.asleep &&
        dist(p, q) < raiderHabits.knows &&
        g.collision.ray({ x: p.x, y: p.y + 1.2, z: p.z }, { x: q.x, y: q.y + 1.5, z: q.z }) > 0.98,
    );
    // A guard about to shout, near enough to stop; further off he lies low and hopes.
    const sure = known.find((q) => watching(m, q)?.sureAt !== undefined && dist(p, q) < 7);
    const bright = lightAt(g, p) > 0.1;
    if (sure && (!bright || dist(p, sure) < 3.5)) {
      moveTo(g, p, st.legs, c, sure, `stop${sure.id}`, 0.8);
      Object.assign(c, { crouch: dist(p, sure) < 3.5, sprint: dist(p, sure) > 3.5, yaw: Math.atan2(sure.x - p.x, p.z - sure.z) });
      c.fire = dist(p, sure) < 2 && g.tick % 4 < 2;
      return c;
    }
    const popping = g.flares.flares.some((f) => f.burstAt - g.tick < 20 && f.burstAt > g.tick && dist(f, p) < 60);
    if (flareLight(g, p) > 0.03 || popping) return { ...c, prone: known.some((q) => dist(p, q) < 14) };
    const beam = m.tally.beamX !== undefined && Math.hypot(p.x - m.tally.beamX, p.z - m.tally.beamZ) < 9 && p.x < 42;
    if (beam) return { ...c, prone: true };
    if ((m.wary ?? []).some(([id, doubt]) => doubt > 0.12 && doubt < 1 && dist(g.players[id], p) < 24)) st.calm = g.tick + 40;
    const back = known
      .filter((q) => dist(p, q) < raiderHabits.stalks && Math.abs(q.y - p.y) < 1.2)
      .filter((q) => Math.abs(angleDelta(q.yaw, Math.atan2(p.x - q.x, q.z - p.z))) > 1.7)
      .filter((q) => known.every((o) => o === q || sightOf(g, o, { ...q, team: p.team, prone: false, crouched: false }) === 0))
      .sort((a, b) => dist(p, a) - dist(p, b))[0];
    if (back && !(mine && dist(p, back) > 5)) {
      moveTo(g, p, st.legs, c, back, `man${back.id}`, 0.5);
      if (dist(p, back) < 1.5) c.yaw = Math.atan2(back.x - p.x, p.z - back.z);
      return { ...c, sprint: false, crouch: true };
    }
    if (mine) {
      // Not with somebody looking on.
      if (seenAs(g, p, known, "still", { x: 0, z: 0 }) > 0 && st.watched++ < raiderHabits.tires) return { ...c, prone: true };
      return { ...c, interact: true };
    }
    if (g.tick < st.calm) return { ...c, prone: true };
    // In file behind the first man, who does the cutting; but each to his own job and home.
    if (p !== first && dist(p, first) < 14 && !/home/.test(to.id)) {
      if (dist(p, first) < raiderHabits.file) return { ...c, prone: first.prone };
      moveTo(g, p, st.legs, c, first, `file${first.id}`, raiderHabits.file * 0.8);
    } else {
      if (wireInReach(g, p) && /^(in|out)/.test(to.id)) {
        // He cuts when nobody is looking this way, and elsewhere when somebody always is.
        if (seenAs(g, p, known, "crouch", { x: 0.2, z: 0 }) === 0) return { ...c, interact: true };
        if (++st.watched > raiderHabits.tires && st.leg === 1) {
          lane += lane > 30 ? -raiderHabits.shifts * 2 : raiderHabits.shifts;
          for (const other of men.values()) Object.assign(other, { leg: Math.min(other.leg, 0), watched: 0 });
        }
        return tin(g, p, st, c, known) ?? { ...c, prone: true };
      }
      moveTo(g, p, st.legs, c, to, to.id, 0.7);
    }
    if (p.x > 76 && p.y < 0.6) c.mantle = false;
    c.sprint = false;
    const way = { x: c.x, z: c.z };
    if (seenAs(g, p, known, "crouch", way) === 0) {
      st.watched = Math.max(0, st.watched - 2);
      return c;
    }
    if (seenAs(g, p, known, "prone", way) === 0 && p.y > 1) return { ...c, prone: true, mantle: false };
    // Watched whichever way he goes: he waits, then gives them something else to look at.
    if (++st.watched > raiderHabits.tires) return { ...c, prone: p.y > 1 };
    return tin(g, p, st, c, known) ?? { ...c, x: 0, z: 0, mantle: false, prone: true };
  };
}
/** An empty tin off to one side of the nearest man, once he has been in the way for long enough. */
function tin(g: Game, p: Soldier, st: Raider, c: Command, known: Soldier[]): Command | undefined {
  if (g.tick - st.threw < 25) return { ...c, x: 0, z: 0 };
  const man = known.sort((a, b) => dist(p, a) - dist(p, b))[0];
  if (!man || st.watched <= raiderHabits.waits || g.tick - st.threw < 200 || p.smokes <= 0) return undefined;
  const at = Math.atan2(man.x - p.x, p.z - man.z);
  st.threw = g.tick;
  return { ...c, x: 0, z: 0, yaw: at + (g.tick % 2 ? 0.6 : -0.6), pitch: 0.4, smoke: true };
}
/** Shoots at whoever he sees; but not for ever from one spot. */
const shoot = (g: Game, p: Soldier, st: Raider, c: Command) => {
  const on = engage(g, p, st.legs, c, 45) && ++st.stood % 300 < 180;
  if (on) c.equip = undefined;
  return on;
};
