// Stand-in players: four scripted "players" with fixed, human-style habits,
// seated in seeded bot matches to measure how each bot difficulty deals with
// a person who rushes, camps, flanks or shoots from long range
// (tools/bot-scorecard.ts --standin). They are a yardstick, so they share
// nothing with the bots' own decisions: they only route with pathfind, see
// with the same sight rules a bot has, and aim within fixed limits.
// Everything here is seeded by the tick and the soldier's id.
//
// They are not people. The limits below are a judgement of an ordinary,
// practised player, not fitted to recorded play (there is none yet), so read
// their results as a comparison between bot versions and difficulties on the
// same seeds, never as what a real player would score.
import { angleDelta, awarenessSample, turnToward } from "./awareness";
import { targetable } from "./downed";
import { dist, mantleLanding, playArea } from "./map";
import type { Vec } from "./engine/vec";
import { objectiveOpen } from "./offensive";
import type { Game } from "./simulation";
import { exposedAimHeight, rifleHeight } from "./combat-rules";
import { pathfind } from "./navigation";
import type { Soldier } from "./sim-types";
import { idle, type Command } from "./command";
import { smokeBlocks } from "./smoke";

export const standInKinds = ["rusher", "camper", "flanker", "marksman"] as const;
export type StandInKind = (typeof standInKinds)[number];

export const standInRules = {
  // The same for every kind: a practised but ordinary player.
  lookTicks: 6,
  viewHalfAngle: 1.05,
  closeMetres: 7,
  sightMetres: 60,
  marksmanSightMetres: 80,
  reactionTicks: 12,
  triggerGapTicks: 14,
  turnPerTick: 0.09,
  pitchPerTick: 0.04,
  // Aim error in radians, each way: steady and settled; added at a full
  // walk (movingSpeed m/s and over); added on first picking up a target,
  // fading over settleTicks. Fast moves and fresh targets cost accuracy, as
  // BotPrize's most human-rated bots were built.
  steadyError: 0.012,
  movingError: 0.03,
  movingSpeed: 4,
  freshError: 0.02,
  settleTicks: 30,
  fireWithin: 0.04,
  // A rifleman slows to shoot: his pace while he has a target.
  engagedPace: 0.5,
  replanTicks: 45,
  // The flanker swings this share of the field's depth to one side.
  // Blocked (under blockedMetres in blockedTicks while pushing on), he tries
  // a way round for sidestepTicks, as a person does at a wall or wire.
  blockedTicks: 30,
  blockedMetres: 0.3,
  sidestepTicks: 30,
  mantleCheckTicks: 6,
  flankShare: 0.35,
  // The marksman settles this far short of the flag he watches.
  marksmanStandoff: 50,
};

export interface State {
  target: number;
  seenAt: number;
  nextTrigger: number;
  path: Vec[];
  plannedAt: number;
  plannedFor: string;
  leg: number;
  flag: number;
  alive: boolean;
  markAt: number;
  markX: number;
  markZ: number;
  sidestepUntil: number;
  sidestepTurn: number;
}
export const fresh = (): State => ({
  target: -1,
  seenAt: 0,
  nextTrigger: 0,
  path: [],
  plannedAt: -1000,
  plannedFor: "",
  leg: 0,
  flag: -1,
  alive: false,
  markAt: -1,
  markX: 0,
  markZ: 0,
  sidestepUntil: 0,
  sidestepTurn: 1,
});

const openFlags = (g: Game) => g.sectors.map((s, i) => ({ s, i })).filter((f) => objectiveOpen(g, f.i));
const nearest = <T extends { s: Vec }>(from: Vec, flags: T[]) =>
  flags.reduce<T | undefined>((best, f) => (!best || dist(from, f.s) < dist(from, best.s) ? f : best), undefined);
// The nearest open flag his side does not hold, else the nearest open flag.
function attackFlag(g: Game, p: Soldier) {
  const open = openFlags(g);
  return (
    nearest(
      p,
      open.filter((f) => f.s.owner !== p.team),
    ) ?? nearest(p, open)
  );
}
// The open flag his side holds nearest its own spawn, else the open flag nearest the spawn.
function homeFlag(g: Game, p: Soldier) {
  const open = openFlags(g),
    spawn = g.map.spawn[p.team];
  return (
    nearest(
      spawn,
      open.filter((f) => f.s.owner === p.team),
    ) ?? nearest(spawn, open)
  );
}

function sees(g: Game, p: Soldier, q: Soldier, range: number) {
  if (q.team === p.team || !targetable(g, q)) return false;
  const d = dist(p, q);
  if (d > range) return false;
  const angle = Math.abs(angleDelta(p.yaw, Math.atan2(q.x - p.x, p.z - q.z)));
  if (d > standInRules.closeMetres && angle > standInRules.viewHalfAngle) return false;
  const from = { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z };
  const to = { x: q.x, y: q.y + exposedAimHeight(g.map, q), z: q.z };
  return !smokeBlocks(g, from, to) && g.collision.ray(from, to) > 0.99;
}

// Walk the route to a point, replanning now and then. True once there.
export function moveTo(g: Game, p: Soldier, st: State, c: Command, goal: Vec, key: string, arrive: number) {
  if (dist(p, goal) <= arrive) return true;
  if (st.plannedFor !== key || g.tick - st.plannedAt >= standInRules.replanTicks || !st.path.length) {
    st.path = pathfind(p, goal, g.map, true);
    st.plannedAt = g.tick;
    st.plannedFor = key;
  }
  while (st.path.length > 1 && dist(p, st.path[0]) < 1) st.path.shift();
  // No route yet (the graph is still building, or the spot is cut off): head straight for it.
  const next = st.path[0] ?? goal;
  const d = Math.max(0.1, dist(p, next));
  c.x = (next.x - p.x) / d;
  c.z = (next.z - p.z) / d;
  // Climb whatever stands in the way when the far side is nearer the goal:
  // the parapet of his own trench, a wall, a bank.
  if (!p.mantle && !p.hop && !p.fall && g.tick >= p.nextMantle && (g.tick + p.id) % standInRules.mantleCheckTicks === 0) {
    const landing = mantleLanding(p, c, g.map);
    c.mantle = !!landing && dist(landing, goal) + 0.3 < dist(p, goal);
  }
  // Getting nowhere: swing wide of the obstacle for a moment, alternate sides.
  if (st.markAt < 0 || g.tick - st.markAt >= standInRules.blockedTicks) {
    if (st.markAt >= 0 && !p.mantle && Math.hypot(p.x - st.markX, p.z - st.markZ) < standInRules.blockedMetres) {
      st.sidestepUntil = g.tick + standInRules.sidestepTicks;
      st.sidestepTurn = -st.sidestepTurn;
    }
    st.markAt = g.tick;
    st.markX = p.x;
    st.markZ = p.z;
  }
  if (g.tick < st.sidestepUntil) {
    const a = st.sidestepTurn * 1.2,
      x = c.x * Math.cos(a) - c.z * Math.sin(a),
      z = c.x * Math.sin(a) + c.z * Math.cos(a);
    c.x = x;
    c.z = z;
  }
  c.sprint = true;
  c.yaw = Math.atan2(c.x, -c.z);
  return false;
}

// Find, track and shoot the nearest enemy in view. True while engaging.
export function engage(g: Game, p: Soldier, st: State, c: Command, range: number) {
  const current = st.target >= 0 ? g.players.find((q) => q.id === st.target) : undefined;
  if (current && !targetable(g, current)) st.target = -1;
  if ((g.tick + p.id) % standInRules.lookTicks === 0) {
    let best: Soldier | undefined;
    for (const q of g.players) if (sees(g, p, q, range) && (!best || dist(p, q) < dist(p, best))) best = q;
    const keep = current && st.target >= 0 && sees(g, p, current, range) ? current : best;
    if ((keep?.id ?? -1) !== st.target) {
      st.target = keep?.id ?? -1;
      st.seenAt = g.tick;
    }
  }
  const target = st.target >= 0 ? g.players.find((q) => q.id === st.target) : undefined;
  c.reload = p.ammo <= 0 || (!target && p.ammo < 2);
  if (!target) return false;
  const eye = p.y + rifleHeight(g.map, p);
  const aimY = target.y + exposedAimHeight(g.map, target);
  const yaw = Math.atan2(target.x - p.x, p.z - target.z);
  const pitch = Math.atan2(aimY - eye, Math.max(0.1, dist(p, target)));
  c.yaw = turnToward(p.yaw, yaw, standInRules.turnPerTick);
  c.pitch = p.pitch + Math.max(-standInRules.pitchPerTick, Math.min(standInRules.pitchPerTick, pitch - p.pitch));
  c.aim = true;
  c.sprint = false;
  c.x *= standInRules.engagedPace;
  c.z *= standInRules.engagedPace;
  if (
    g.tick - st.seenAt >= standInRules.reactionTicks &&
    g.tick >= st.nextTrigger &&
    g.tick >= p.nextShot &&
    !p.reloadAt &&
    p.ammo > 0 &&
    Math.abs(angleDelta(c.yaw, yaw)) < standInRules.fireWithin
  ) {
    c.fire = true;
    st.nextTrigger = g.tick + standInRules.triggerGapTicks;
    // The shot goes where the sights are when the trigger breaks, off by his error.
    const error =
      standInRules.steadyError +
      standInRules.movingError * Math.min(1, Math.hypot(p.vx, p.vz) / standInRules.movingSpeed) +
      standInRules.freshError * Math.max(0, 1 - (g.tick - st.seenAt - standInRules.reactionTicks) / standInRules.settleTicks);
    c.yaw += (awarenessSample(p, g.tick, 701) * 2 - 1) * error;
    c.pitch += (awarenessSample(p, g.tick, 709) * 2 - 1) * error * 0.5;
  }
  return true;
}

// One command source for a set of stand-ins, by soldier id. Seat one as the
// player (humanPlayerIds [0], Game.step with its command for soldier zero),
// so the match treats him as it treats a person.
export function standInPlayers(seats: ReadonlyMap<number, StandInKind>) {
  const states = new Map<number, State>();
  return (g: Game, p: Soldier): Command | undefined => {
    const kind = seats.get(p.id);
    if (!kind) return undefined;
    let st = states.get(p.id);
    if (!st) states.set(p.id, (st = fresh()));
    const c: Command = { ...idle(), yaw: p.yaw, pitch: p.pitch };
    if (p.hp <= 0 || p.downed) {
      st.alive = false;
      return c;
    }
    if (!st.alive) {
      // A new life starts the habit again from the spawn.
      const next = fresh();
      next.alive = true;
      states.set(p.id, (st = next));
    }
    // An attacker waits in place for zero hour, as the briefing tells a player to.
    const zero = g.offensive?.zeroHour;
    if (zero && g.offensive!.attacker === p.team && g.tick < zero.at) return c;
    const area = playArea(g.map),
      spawn = g.map.spawn[p.team];
    if (kind === "rusher") {
      // Straight for the nearest flag to take, never stopping for cover.
      const flag = attackFlag(g, p);
      if (flag) moveTo(g, p, st, c, flag.s, `flag${flag.i}`, 2);
      engage(g, p, st, c, standInRules.sightMetres);
    } else if (kind === "camper") {
      // To one of his side's flags, then crouched on the spot facing the enemy.
      // The spot is chosen once a life: he stays even when the fight moves on.
      if (st.flag < 0) st.flag = homeFlag(g, p)?.i ?? -1;
      const flag = st.flag >= 0 ? { s: g.sectors[st.flag], i: st.flag } : undefined;
      const there = !flag || moveTo(g, p, st, c, flag.s, `home${flag.i}`, 2.5);
      if (there) {
        c.crouch = true;
        const foe = g.map.spawn[p.team === "blue" ? "red" : "blue"];
        c.yaw = turnToward(p.yaw, Math.atan2(foe.x - p.x, p.z - foe.z), standInRules.turnPerTick);
      }
      if (engage(g, p, st, c, standInRules.sightMetres) && there) c.crouch = true;
    } else if (kind === "flanker") {
      // Out to one side of the field, along it, then in on the flag from the flank.
      const flag = attackFlag(g, p);
      if (flag) {
        if (flag.i !== st.flag) {
          st.flag = flag.i;
          st.leg = 0;
        }
        const side = p.id % 2 ? 1 : -1;
        const z = Math.max(-area.depth / 2 + 8, Math.min(area.depth / 2 - 8, flag.s.z + side * area.depth * standInRules.flankShare));
        const legs: Vec[] = [{ x: (spawn.x + flag.s.x) / 2, z }, { x: flag.s.x, z }, flag.s];
        const leg = Math.min(st.leg, legs.length - 1);
        if (moveTo(g, p, st, c, legs[leg], `flank${flag.i}.${leg}`, leg === legs.length - 1 ? 2 : 4) && leg < legs.length - 1)
          st.leg = leg + 1;
      }
      engage(g, p, st, c, standInRules.sightMetres);
    } else {
      // Well short of the flag under attack, flat on the ground, shooting at range.
      const flag = attackFlag(g, p);
      let there = true;
      if (flag) {
        const back = dist(spawn, flag.s);
        const k = back > standInRules.marksmanStandoff ? standInRules.marksmanStandoff / back : 1;
        const post = { x: flag.s.x + (spawn.x - flag.s.x) * k, z: flag.s.z + (spawn.z - flag.s.z) * k };
        there = moveTo(g, p, st, c, post, `post${flag.i}`, 3);
        if (there) c.yaw = turnToward(p.yaw, Math.atan2(flag.s.x - p.x, p.z - flag.s.z), standInRules.turnPerTick);
      }
      if (there) c.prone = true;
      if (engage(g, p, st, c, standInRules.marksmanSightMetres) && there) c.prone = true;
    }
    return c;
  };
}
