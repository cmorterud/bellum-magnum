// How a flag's job stands, and who can do what at it (src/flag-jobs.ts does
// the work). Apart, so that tanks may ask it where they are wanted.
import { flagOccupant } from "./domination";
import type { V3, Vec } from "./engine/vec";
import { dist, groundHeight } from "./map";
import { laneOpen } from "./offensive-lanes";
import { ordersRules } from "./orders";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import type { Tank } from "./tanks";

export const flagJobRules = {
  // The ring works as well once a flag has been open this long.
  ringAfter: 180 * 30,
  // One man's work on a barricade, in ticks. An engineer does two men's, and no more than this many help.
  road: 15 * 30,
  hands: 3,
  engineer: 2,
  // How near a barricade's edge, metres, he works from.
  reach: 1.8,
  // An engineer's charge this near one blows it up.
  blast: 2.5,
  // The tank rolls with one of its own side on foot this near, and is there this near the crossroads.
  escort: 14,
  there: 13,
  // Each man on foot beside it mends this much of its hull a tick, no more than so many of them,
  // and one that can't move rolls again at this share of its strength.
  mend: 0.12,
  menders: 4,
  rolls: 0.5,
  climbsIn: 3 * 30,
  // A bomb at a gun or a kiln goes off this long after it is set.
  bombFuse: 25 * 30,
  // The phone cable: one man's work, and how long the enemy's guns then get no calls.
  cable: 20 * 30,
  silence: 90 * 30,
  // A house is taken once the attack alone has stood in it this long in all.
  house: 4 * 30,
  // Something to carry: picked up from this near, set down this near its end, and let lie this
  // long before whoever put it down can take it up again. Left alone it goes back where it was.
  take: 1.7,
  home: 3.2,
  lie: 45,
  lost: 40 * 30,
  // The enemy standing by the maps with nobody of the attack this near has them back in this long.
  back: 2 * 30,
  beside: 2.5,
  // How near the kiln's explosives a man lights the fuse, or puts it out.
  fuse: 3,
  // What it takes off the pillbox: engineers' charges, a gun's shell, one of a barrage's or a mortar's, and a grenade.
  breach: { reach: 2.6, charge: 0.5, shell: 0.34, barrage: 0.12, grenade: 0.07 },
};

export interface RoadBlock extends Vec {
  id: string;
  /** Across the road, and along it. */
  width: number;
  depth: number;
}
export interface House extends Vec {
  name: string;
  width: number;
  depth: number;
  /** Where men stand in its rooms: clear floor that can be walked to. */
  rooms: Vec[];
}
export type FlagJobPlan = { flag: string } & (
  | { kind: "road"; blocks: RoadBlock[] }
  | { kind: "tank" /** Where it stands until the road is clear, and where it is wanted. */; waits: Vec; goal: Vec }
  | { kind: "gun" /** Which of siegeGuns. */; gun: number }
  | { kind: "cable"; blocks: RoadBlock[] }
  | { kind: "houses"; houses: House[] }
  | { kind: "maps"; from: Vec; to: Vec }
  | { kind: "kiln"; from: Vec; to: Vec /** The boxes it brings down. */; falls: string[] }
  | { kind: "pillbox"; at: Vec; width: number; depth: number /** Its boxes: nothing else brings them down. */; falls: string[] }
);
export interface FlagJobsPlan {
  jobs: FlagJobPlan[];
  /** Flags that stand somewhere else with their job, or go by another name. */
  flags?: Record<string, Partial<Vec & { name: string }>>;
  /** Where a side comes back to while such a flag is fought over, when not straight behind it. */
  spawns?: Record<string, Partial<Record<Team, Vec>>>;
  /** The attack's time, where the jobs need another. */
  clock?: { start: number; perPhase: number };
}

export interface FlagJob {
  flag: number;
  kind: FlagJobPlan["kind"];
  /** The first tick anybody could get to work. */
  since?: number;
  /** The ring works too. */
  ring?: true;
  /** When it was done, or the flag fell without it. */
  done?: number;
  /** Somebody has begun, and everybody has been told. */
  begun?: true;
  /** Who has had a hand in it. */
  by: number[];
  /** Each barricade: ticks of work done, and how many hands this tick. */
  blocks?: { work: number; tick: number; hands: number }[];
  /** Each house: ticks the attack has stood in it alone. */
  houses?: number[];
  /** What is to be carried: where it is, whose hands it is in, and whether it is at its end. */
  load?: { at: V3; by?: number; home?: true; since: number; from?: number; back: number };
  /** How much of the pillbox is broken, of 1. */
  broken?: number;
  /** A man setting the bomb or stopping it, and the bomb once set. */
  work?: { by: number; ticks: number; at: number };
  charge?: { by: number; at: number };
}
export interface FlagJobsState {
  jobs: FlagJob[];
  blown: { gun: number; at: number }[];
}
export type FlagJobEvent = {
  type: "flagJob";
  phase: "begun" | "cleared" | "set" | "stopped" | "blown" | "done" | "ring" | "taken" | "dropped" | "back" | "home";
  kind: FlagJob["kind"];
  flag: string;
  actor: number;
  team: Team;
  at?: V3;
};

export type JobsOf = Pick<Game, "map" | "sectors" | "offensive" | "flagJobs" | "tick" | "phase">;
export const jobAt = (g: Pick<Game, "flagJobs">, flag: number) => g.flagJobs?.jobs.find((j) => j.flag === flag);
export const jobPlan = <K extends FlagJobPlan["kind"]>(g: Pick<Game, "map" | "flagJobs">, j: FlagJob & { kind: K }) =>
  g.map.flagJobs!.jobs[g.flagJobs!.jobs.indexOf(j)] as Extract<FlagJobPlan, { kind: K }>;
export const isKind = <K extends FlagJobPlan["kind"]>(j: FlagJob, kind: K): j is FlagJob & { kind: K } => j.kind === kind;
/** Somebody can work at it now. */
export const jobOpen = (g: JobsOf, j: FlagJob) =>
  g.phase === "playing" &&
  !j.done &&
  j.since !== undefined &&
  g.sectors[j.flag].owner !== g.offensive!.attacker &&
  laneOpen(g.offensive!.lanes!, j.flag);
/** It is what the flag asks for, now or once the attack goes in. */
export const jobStands = (g: JobsOf, j: FlagJob) =>
  !j.done && g.sectors[j.flag].owner !== g.offensive!.attacker && laneOpen(g.offensive!.lanes!, j.flag);
export const openJobs = (g: JobsOf) => g.flagJobs?.jobs.filter((j) => jobOpen(g, j)) ?? [];
/** Men in the ring take nothing here: the job has to be done. */
export const ringShut = (g: JobsOf, flag: number) => {
  const j = jobAt(g, flag);
  return !!j && !j.done && !j.ring && g.sectors[flag].owner !== g.offensive!.attacker;
};

export const blockGap = (b: RoadBlock, p: Vec) =>
  Math.hypot(Math.max(0, Math.abs(p.x - b.x) - b.depth / 2), Math.max(0, Math.abs(p.z - b.z) - b.width / 2));
/** One man's work on one of its barricades, or on what lies over the cable. */
export const blockWork = (j: FlagJob) => (j.kind === "cable" ? flagJobRules.cable : flagJobRules.road);
export const blockShut = (j: FlagJob, n: number) => j.blocks![n].work < blockWork(j);
export const isDig = (j: FlagJob): j is FlagJob & { kind: "road" | "cable" } => j.kind === "road" || j.kind === "cable";
export const isLoad = (j: FlagJob): j is FlagJob & { kind: "maps" | "kiln" } => j.kind === "maps" || j.kind === "kiln";
/** There is a bomb to set or to stop: under the gun, or at the kiln once the explosives are there. */
export const isBomb = (j: FlagJob): j is FlagJob & { kind: "gun" | "kiln" } => j.kind === "gun" || (j.kind === "kiln" && !!j.load?.home);
/** What this man carries for a flag, with both hands. */
export const flagLoad = (g: Pick<Game, "flagJobs">, p: Pick<Soldier, "id">) => g.flagJobs?.jobs.find((j) => !j.done && j.load?.by === p.id);
export const houseTaken = (j: FlagJob, n: number) => j.houses![n] >= flagJobRules.house;
export const inHouse = (g: Pick<Game, "map">, h: House, p: Soldier) =>
  p.hp > 0 &&
  !p.downed &&
  p.tank === undefined &&
  Math.abs(p.x - h.x) < h.width / 2 &&
  Math.abs(p.z - h.z) < h.depth / 2 &&
  p.y > groundHeight(h.x, h.z, g.map) - 1;
/** Whether a player of the attack is near enough to do it, and has not had his half minute yet. */
export const playersTurn = { near: 60, patience: 30 * 30 };
export const leftToPlayer = (g: Game, job: FlagJob, at: Vec) =>
  g.tick - (job.since ?? g.tick) < playersTurn.patience &&
  g.humanPlayerIds.some((id) => {
    const p = g.players[id];
    return p?.team === g.offensive!.attacker && p.hp > 0 && dist(p, at) < playersTurn.near;
  });

export type FlagWork = "clear" | "set" | "stop";
/** What this man can do with his hands here, and at which barricade. */
export function flagWork(g: JobsOf, p: Soldier): { job: FlagJob; work: FlagWork; block?: number } | undefined {
  // Nor does a spy take a flag this way in the enemy's coat (src/spy.ts).
  if (
    !g.flagJobs ||
    p.hp <= 0 ||
    p.downed ||
    p.coat ||
    p.melee ||
    p.mantle ||
    p.tank !== undefined ||
    p.mountedGun !== undefined ||
    p.aloft
  )
    return undefined;
  const attacks = p.team === g.offensive!.attacker;
  for (const job of openJobs(g)) {
    if (isDig(job) && attacks) {
      const { blocks } = jobPlan(g, job),
        block = blocks.findIndex(
          (b, n) => blockShut(job, n) && blockGap(b, p) <= flagJobRules.reach && Math.abs(p.y - groundHeight(p.x, p.z, g.map)) < 1,
        );
      if (block >= 0) return { job, work: "clear", block };
    }
    if (isBomb(job) && attacks === !job.charge && atBombPlace(g, job, p)) return { job, work: attacks ? "set" : "stop" };
  }
  return undefined;
}
function atBombPlace(g: JobsOf, job: FlagJob, p: Soldier) {
  if (!isKind(job, "kiln")) return !!flagOccupant(g as Game, p, g.sectors[job.flag]);
  const { at } = job.load!;
  return dist(p, at) < flagJobRules.fuse && Math.abs(p.y - at.y) < 1.5;
}
/** The man at the bomb now, if any. */
export const atBomb = (g: Pick<Game, "tick" | "players">, j: FlagJob) =>
  j.work && g.tick - j.work.at <= ordersRules.graceTicks && g.players[j.work.by].hp > 0 ? j.work : undefined;

/** The attack's tank that the crossroads wait for, whether or not it can move: its men can mend it. */
export function jobTank(g: Pick<Game, "tanks" | "offensive">, goal: Vec): Tank | undefined {
  return g.tanks.list
    .filter((t) => t.team === g.offensive!.attacker && t.state !== "wreck")
    .sort((a, b) => dist(a, goal) - dist(b, goal))[0];
}
export const onFootBy = (g: Pick<Game, "players">, t: Tank) =>
  g.players.filter(
    (p) => p.team === t.team && p.hp > 0 && !p.downed && p.tank === undefined && !p.aloft && dist(p, t) <= flagJobRules.escort,
  );

// The road's job and the tank's hang together: the tank stands behind the barricades until they are gone.
const tankJob = (g: Pick<Game, "flagJobs">) => g.flagJobs?.jobs.find((j): j is FlagJob & { kind: "tank" } => isKind(j, "tank"));
/** Where a job sends this side's tank, if one does. */
export function tankJobGoal(g: Game, team: Team): Vec | undefined {
  const j = team === g.offensive?.attacker ? tankJob(g) : undefined;
  if (!j || j.done) return undefined;
  const plan = jobPlan(g, j);
  return jobOpen(g, j) ? plan.goal : plan.waits;
}
/** Its crew wait for men on foot before they drive on. */
export function tankWantsEscort(g: Game, t: Tank): boolean {
  const j = t.team === g.offensive?.attacker ? tankJob(g) : undefined;
  return !!j && jobOpen(g, j) && !onFootBy(g, t).length;
}
