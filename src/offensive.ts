import { groundHeight, playArea, type MapDefinition, type OffensivePlan, type PhaseSpawn } from "./map";
import type { Vec } from "./engine/vec";
import { flagContains } from "./domination";
import type { Game } from "./simulation";
import type { Sector, Soldier, Team } from "./sim-types";
import {
  advanceLanes,
  createLanes,
  flagsFallen,
  laneOf,
  laneOpen,
  laneRules,
  laneStep,
  lanesDepth,
  lanesThrough,
  laneTaken,
  type Lane,
} from "./offensive-lanes";
import type { CounterattackState } from "./counterattack";
import { orderSpawn, type OrdersState } from "./orders";
import type { PhaseScene } from "./phase-scenes";
import { liftBarrage, type ZeroHourState } from "./zero-hour";

// Attack and defend: an optional mode for a map that sets MapDefinition.offensive.
// The defender starts holding every flag. Only the open phase's flags can
// change hands; later ones are locked, and a phase's flags lock in the
// attacker's hands once every one of them is taken. Each phase taken adds time
// to the clock and men to the attacker's pool, and moves the spawns. The
// attacker wins by taking the last phase; the defender by holding out until
// the clock runs down, or until the attacker's pool is spent and its last man
// falls (src/reinforcements.ts keeps the pool). Flag rings capture exactly as
// in domination, so Game.scoring stays "domination" and every flag system
// (rings, labels, the squad commander, trench assaults) keeps working; they
// ask objectiveOpen() which flags are in play.

export interface OffensiveState {
  attacker: Team;
  defender: Team;
  // Index of the open phase; phases.length once the attack has taken them all.
  phase: number;
  // Sector indices, phase by phase.
  phases: number[][];
  // Lanes that advance apart (src/offensive-lanes.ts). The phases are then the
  // lanes' steps in depth, and `phase` the slowest lane's.
  lanes?: Lane[];
  // Sector indices the attacker holds from the start and never loses (OffensivePlan.held).
  held: number[];
  // Tick at which the attack fails if the open phase still stands.
  deadline: number;
  // When the open phase opened.
  since: number;
  result: "taken" | "time" | null;
  // The opening bombardment, the whistles and the barrages (src/zero-hour.ts).
  zeroHour?: ZeroHourState;
  // The last counterattack to go in (src/counterattack.ts).
  counterattack?: CounterattackState;
  // The last scene shown as a line fell, and which have had their turn, a bit each (src/phase-scenes.ts).
  scene?: PhaseScene;
  scenesDue?: number;
}

export type OffensiveEvent =
  | {
      type: "offensive";
      phase: "taken";
      taken: number;
      next: number | null;
      flags: string[];
      added: { seconds: number; reinforcements: number };
      // The lane it fell in, and the flag that opens behind it.
      lane?: { name: string; opens: string | null };
    }
  | { type: "offensive"; phase: "retaken"; flag: string; lane: string }
  | { type: "offensive"; phase: "counterattack"; flag: string }
  | { type: "offensive"; phase: "time" };

const other = (t: Team): Team => (t === "blue" ? "red" : "blue");

// The same battlefield played as plain domination (?mode=domination).
export function dominationMap(map: MapDefinition): MapDefinition {
  if (!map.offensive) return map;
  if (map.offensive.even) return map.offensive.even();
  const { offensive: _, ...rest } = map;
  return rest;
}

export const offensiveTicks = (plan: OffensivePlan, taken: number) => (plan.clock.start + plan.clock.perPhase * taken) * 30;

// The longest the attack can run: every phase taken on its last second.
export const offensiveDuration = (plan: OffensivePlan) => offensiveTicks(plan, plan.phases.length - 1);

// Every flag starts in the defender's hands, except those behind the
// attacker's own start line (OffensivePlan.held).
export function createOffensive(map: MapDefinition, sectors: Sector[]): OffensiveState | undefined {
  const plan = map.offensive;
  if (!plan) return undefined;
  const defender = other(plan.attacker);
  for (const s of sectors) {
    const side = plan.held?.includes(s.id) ? plan.attacker : defender;
    s.owner = side;
    s.control = side === "blue" ? 1 : -1;
    s.contested = false;
  }
  return {
    attacker: plan.attacker,
    defender,
    phase: 0,
    phases: plan.phases.map((p) => p.flags.map((id) => sectors.findIndex((s) => s.id === id)).filter((i) => i >= 0)),
    ...(plan.lanes ? { lanes: createLanes(plan.lanes, sectors) } : {}),
    held: (plan.held ?? []).map((id) => sectors.findIndex((s) => s.id === id)).filter((i) => i >= 0),
    deadline: offensiveTicks(plan, 0),
    since: 0,
    result: null,
  };
}

const indexOf = (g: Pick<Game, "sectors">, s: Sector | number) => (typeof s === "number" ? s : g.sectors.indexOf(s));

// Whether a flag can change hands now: always, outside this mode.
type Fought = Pick<Game, "offensive" | "sectors"> & { orders?: OrdersState };
export function objectiveOpen(g: Fought, s: Sector | number): boolean {
  // Changing Orders is fought at one flag at a time (src/orders.ts).
  if (g.orders) return g.orders.flag === indexOf(g, s);
  const o = g.offensive;
  if (!o) return true;
  const i = indexOf(g, s);
  return o.lanes ? laneOpen(o.lanes, i) : !!o.phases[o.phase]?.includes(i);
}

// The flags in play now, by index.
export const openFlags = (g: Fought) => g.sectors.map((_, i) => i).filter((i) => objectiveOpen(g, i));
// How many flags the attack has taken.
export const flagsTaken = (o: OffensiveState) => (o.lanes ? flagsFallen(o.lanes) : o.phases.slice(0, o.phase).flat().length);

// Whether a point stands in a locked flag's ring (a later phase's, or one
// already taken). Bots keep out of these: a soldier crouched in a locked
// flag's pit looks as though he is trying to take it.
export function inLockedRing(g: Fought & Pick<Game, "map" | "collision">, at: Vec): boolean {
  if (!g.offensive && !g.orders) return false;
  const p = { ...at, y: groundHeight(at.x, at.z, g.map) };
  return g.sectors.some((s, i) => !objectiveOpen(g, i) && flagContains(g as Game, p, s));
}

// The phase a flag belongs to, or -1.
export const flagPhase = (o: OffensiveState, i: number) => o.phases.findIndex((p) => p.includes(i));

// "open", "taken" (locked for the attacker) or "locked" (a later phase).
export function flagStatus(g: Fought, s: Sector | number): "open" | "taken" | "locked" {
  if (g.orders) return objectiveOpen(g, s) ? "open" : "locked";
  const o = g.offensive;
  if (!o) return "open";
  const i = indexOf(g, s);
  if (o.lanes) return laneOpen(o.lanes, i) ? "open" : laneTaken(o.lanes, i) ? "taken" : "locked";
  const phase = flagPhase(o, i);
  if (phase < 0 && o.held.includes(i)) return "taken";
  return phase === o.phase ? "open" : phase >= 0 && phase < o.phase ? "taken" : "locked";
}

// Where a side deploys now.
export function teamSpawn(g: Pick<Game, "map" | "offensive"> & { orders?: OrdersState }, team: Team): PhaseSpawn {
  if (g.orders) return orderSpawn(g, team);
  const plan = g.map.offensive,
    o = g.offensive;
  if (!plan || !o) return g.map.spawn[team];
  return phaseSpawn(g.map, o.phase, team);
}
// Where a lane's soldiers come back: behind its own front, or a step further
// back when the enemy is standing there. Null on a plan without lanes, and
// until the attack goes in (both sides form up along the whole front).
export const lanesDeploying = (g: Pick<Game, "offensive" | "tick">) =>
  g.offensive?.lanes && g.tick > (g.offensive.zeroHour?.at ?? 0) ? g.offensive.lanes : undefined;
export function laneSpawn(g: Pick<Game, "map" | "offensive" | "players">, team: Team, lane: Lane): Vec {
  const back = team === g.offensive!.attacker ? -1 : 1,
    last = lane.flags.length - 1,
    step = laneStep(lane);
  const place = (n: number): Vec => ({
    x: phaseSpawn(g.map, n, team).x,
    z: g.map.sectors.find((s) => s.id === g.map.offensive!.lanes!.find((l) => l.name === lane.name)!.flags[n])!.z,
  });
  const at = place(step),
    other = Math.max(0, Math.min(last, step + back));
  const hot = g.players.some((q) => q.team !== team && q.hp > 0 && Math.hypot(q.x - at.x, q.z - at.z) < laneRules.spawnClear);
  if (!hot) return at;
  if (other !== step) return place(other);
  // The defence always has the rear of its last line to fall back on.
  return back > 0 ? { x: phaseSpawn(g.map, g.map.offensive!.phases.length - 1, team).x, z: at.z } : at;
}
// The lanes a side comes back in. While one lane is still fought over, the
// defence comes back along its whole line rather than all of it straight behind
// the last flag: on Mons Germany won 3 of 30 bot matches when it did, most of
// them lost in front of one last flag (2026-12-25).
export const lanesInUse = (lanes: Lane[], defending: boolean) => {
  const live = lanes.filter((l) => l.at < l.flags.length);
  return defending && live.length === 1 ? lanes : live;
};
// The lane a soldier comes back in: the one a player picked (Soldier.deployAt),
// else his squad's, else his turn among those still fought over.
export const laneDeploy = (lane: number) => `lane:${lane}`;
export function soldierLane(
  lanes: Lane[],
  p: Pick<Soldier, "deployAt" | "objective" | "teamIndex">,
  player: boolean,
  defending = false,
): Lane {
  const live = lanes.filter((l) => l.at < l.flags.length),
    use = lanesInUse(lanes, defending);
  const picked = player ? live.find((l) => p.deployAt === laneDeploy(lanes.indexOf(l))) : undefined;
  // Spread along the whole line, or behind his own squad's objective.
  const own = use.length === live.length ? live.find((l) => l === lanes[laneOf(lanes, p.objective)]) : undefined;
  return picked ?? own ?? use[p.teamIndex % use.length] ?? lanes[0];
}

// Where a side deploys while a given phase is open.
export function phaseSpawn(map: MapDefinition, phase: number, team: Team): PhaseSpawn {
  const plan = map.offensive;
  if (!plan) return map.spawn[team];
  const at = plannedSpawn(plan, map, phase, team);
  return team === plan.attacker && phase > 0 ? attackerSetback(map, plan, phase, at) : at;
}
function plannedSpawn(plan: OffensivePlan, map: MapDefinition, phase: number, team: Team): PhaseSpawn {
  for (let i = Math.min(phase, plan.phases.length - 1); i >= 0; i--) {
    const at = plan.phases[i].spawn?.[team];
    if (at) return at;
  }
  return map.spawn[team];
}

// With 3 s redeploys on both sides (Cody, 2026-12-13) the attacker deploys at
// least this far behind the open phase's nearest flag (along the line of
// attack), so the men it loses come back as a wave rather than a stream
// straight onto the ring. Spawns already further back are left alone, and so
// is the first phase (zero hour forms up there); the line stops short of the
// play area's end.
export const attackerSpawnRules = { minFlagDistance: 40, endMargin: 12 };
function attackerSetback(map: MapDefinition, plan: OffensivePlan, phase: number, at: PhaseSpawn): PhaseSpawn {
  const defender = plan.attacker === "red" ? "blue" : "red";
  const dir = Math.sign(map.spawn[plan.attacker].x - map.spawn[defender].x);
  const flags = plan.phases[Math.min(phase, plan.phases.length - 1)].flags
    .map((id) => map.sectors.find((s) => s.id === id))
    .filter((s) => !!s);
  if (!dir || !flags.length) return at;
  // On the floor above the flags (Fort Vaux) they already have the stairs to come down.
  if (at.y !== undefined && flags.every((s) => s.y !== undefined && Math.abs(s.y - at.y!) > 3)) return at;
  const nearest = dir > 0 ? Math.max(...flags.map((s) => s.x)) : Math.min(...flags.map((s) => s.x));
  const want = nearest + dir * attackerSpawnRules.minFlagDistance;
  if ((at.x - want) * dir >= 0) return at;
  const end = playArea(map).width / 2 - attackerSpawnRules.endMargin;
  return { ...at, x: dir > 0 ? Math.min(end, want) : Math.max(-end, want) };
}

// How long every soldier waits to come back after falling: 5 s, whichever side
// he is on, on every map and in every mode (Cody, 2026-12-24). An attack is
// balanced by where each side comes back (phases[].spawn) and by the attacker's
// men and time, never by a longer wait. The death sequence
// (src/death-sequence.ts) fits inside it.
export const redeployTicks = 150;

// Flags each side holds: the score strip and the end of match line.
function tally(g: Game) {
  g.scores.blue = g.sectors.filter((s) => s.owner === "blue").length;
  g.scores.red = g.sectors.filter((s) => s.owner === "red").length;
}

// Runs once a tick after flag capture. Locks a phase once the attacker holds
// all of it and opens the next; returns the winner when the attack is decided.
export function advanceOffensive(g: Game): Team | undefined {
  const o = g.offensive,
    plan = g.map.offensive;
  if (!o || !plan || g.phase !== "playing") return undefined;
  if (o.lanes) return advanceLaneAttack(g, o, plan);
  const open = o.phases[o.phase] ?? [];
  const won = (i: number) => g.sectors[i].owner === o.attacker;
  if (open.length && open.every(won)) {
    for (const i of open) {
      const s = g.sectors[i];
      s.owner = o.attacker;
      s.control = o.attacker === "blue" ? 1 : -1;
      s.contested = false;
    }
    o.phase++;
    o.since = g.tick;
    const last = o.phase >= o.phases.length;
    const men = g.players.filter((p) => p.team === o.attacker).length;
    const added = last
      ? { seconds: 0, reinforcements: 0 }
      : {
          seconds: plan.clock.perPhase,
          reinforcements: Math.round(men * plan.pool.perPhase),
        };
    if (!last) {
      // The guns lift onto the next line and walk a barrage in ahead of the attack.
      liftBarrage(g);
      o.deadline = Math.max(o.deadline, g.tick) + added.seconds * 30;
      // The "low" warning is a share of what the side has to start the phase with.
      g.reinforcements.remaining[o.attacker] += added.reinforcements;
      g.reinforcements.pool[o.attacker] = g.reinforcements.remaining[o.attacker];
      g.reinforcements.low[o.attacker] = false;
    }
    g.emit({
      type: "offensive",
      phase: "taken",
      taken: o.phase,
      next: last ? null : o.phase,
      flags: open.map((i) => g.sectors[i].id),
      added,
    });
    tally(g);
    if (last) {
      o.result = "taken";
      return o.attacker;
    }
  }
  tally(g);
  return outOfTime(g, o);
}
function outOfTime(g: Game, o: OffensiveState): Team | undefined {
  if (g.tick < o.deadline) return undefined;
  o.result = "time";
  g.emit({ type: "offensive", phase: "time" });
  return o.defender;
}

// What each flag of a lane attack pays when it first falls: the plan's time
// and men for its phases, shared out among the flags.
export function laneBonus(plan: OffensivePlan, flags: number) {
  const share = (plan.phases.length - 1) / Math.max(1, flags - 1);
  return { seconds: Math.floor(plan.clock.perPhase * share), perSoldier: plan.pool.perPhase * share };
}

function advanceLaneAttack(g: Game, o: OffensiveState, plan: OffensivePlan): Team | undefined {
  const lanes = o.lanes!;
  for (const c of advanceLanes(lanes, g.sectors, o.attacker, g.tick)) {
    const lane = lanes[c.lane],
      flag = g.sectors[c.flag].id;
    if (c.kind === "retaken") g.emit({ type: "offensive", phase: "retaken", flag, lane: lane.name });
    if (c.kind !== "fell") continue;
    o.since = g.tick;
    const through = lanesThrough(lanes),
      bonus = laneBonus(plan, lanes.flatMap((l) => l.flags).length);
    const men = g.players.filter((p) => p.team === o.attacker).length;
    const added =
      through || !c.first
        ? { seconds: 0, reinforcements: 0 }
        : { seconds: bonus.seconds, reinforcements: Math.round(men * bonus.perSoldier) };
    if (added.seconds) {
      o.deadline += added.seconds * 30;
      g.reinforcements.remaining[o.attacker] += added.reinforcements;
      g.reinforcements.pool[o.attacker] = g.reinforcements.remaining[o.attacker];
      g.reinforcements.low[o.attacker] = false;
    }
    const opens = g.sectors[lane.flags[lane.at]]?.id ?? null;
    g.emit({
      type: "offensive",
      phase: "taken",
      taken: flagsFallen(lanes),
      next: through ? null : flagsFallen(lanes),
      flags: [flag],
      added,
      lane: { name: lane.name, opens },
    });
  }
  tally(g);
  if (lanesThrough(lanes)) {
    o.phase = o.phases.length;
    o.result = "taken";
    return o.attacker;
  }
  o.phase = lanesDepth(lanes);
  return outOfTime(g, o);
}
