// A co-op squad's job as the whole game sees it: its rules, its state and the
// questions asked of it. What happens in one is in src/squad-job.ts, and what is
// special to the jobs about men (their officer, our patrol) in src/job-men.ts.
import type { V3, Vec } from "./engine/vec";
import { dist, groundHeight } from "./map";
import { teamSpawn } from "./offensive";
import type { BotSettings, Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";

export const jobRules = {
  // The offer stands through the quiet and this long after it.
  offer: 8 * 30,
  // From the end of one job, or an offer let go by, to the next offer.
  apart: 150 * 30,
  // None is offered with less than this left on the attack's clock,
  left: 180 * 30,
  // or while the enemy comes back this near the place.
  spawnClear: 26,
  // To set the bomb, or to reach the men, and then to get home.
  raidTicks: 240 * 30,
  homeTicks: 120 * 30,
  // One man at the gun: to set the bomb, and to stop it.
  setTicks: 4 * 30,
  stopTicks: 8 * 30,
  fuseTicks: 16 * 30,
  // Stopped, the squad has at least this long to set another.
  againTicks: 25 * 30,
  // He may let go this long without starting again.
  graceTicks: 12,
  reach: 2.6,
  // The blast throws his men into confusion: for this long they miss the raiders further off than this, unless shot at.
  dazed: { ticks: 20 * 30, near: 10 },
  // Whoever has been this near the gun, and lived, has to get home.
  there: 30,
  // Home is a flag this far from the place at least.
  homeFrom: 60,
  // A prize lasts this long even when the next flag falls sooner.
  prizeTicks: 90 * 30,
  // He puts up a new gun once no player is this near.
  unseen: 70,
  // His charge after a job that failed: how long he tries, from how far off, and how often.
  charge: { ticks: 45 * 30, within: 60, times: 2 },
};
export const menRules = {
  // Men in the patrol.
  patrol: 3,
  // The place is this far from home at least, and at most, and no flag in play is nearer than this.
  from: 55,
  to: 150,
  flagClear: 14,
  // To take the officer, and for his own men to free him.
  takeTicks: 75,
  freeTicks: 5 * 30,
  // They get him free only while none of the squad on his feet is this near him.
  heldWithin: 7,
  // This near, the patrol gets up and comes along. So does an officer whose captor has fallen.
  meet: 6,
  // They keep up with whoever of the squad leads them, until he is this far off.
  follow: 45,
  // His men won't shoot at whoever walks this near their officer, from further off than this.
  shield: { by: 6, from: 18 },
  // To bring them home.
  homeTicks: 150 * 30,
  // Home, an officer sits at the flag this long, or until no player is this near.
  sits: { ticks: 40 * 30, unseen: 35 },
  // Without him his side aims this much worse and is this much slower to shoot.
  leaderless: { aim: 1.5, reaction: 1.5 },
};

/** Their big gun to blow up, their officer to take, our patrol to fetch. */
export type JobKind = "guns" | "officer" | "patrol";
export type JobStage = "none" | "offered" | "go" | "lit" | "home";
/** Why a job failed: too late to do it, nobody came home, or their officer was freed. */
export type JobFailure = "late" | "lost" | "freed";
/** One of the men a job is about: who, and which player he follows (-1: nobody). */
export interface JobMan {
  id: number;
  by: number;
  // When he was brought home.
  home?: number;
}
export interface SquadJob {
  // The squad's side.
  team: Team;
  kind: JobKind;
  stage: JobStage;
  // Where it is.
  at?: Vec;
  // When the stage runs out, and when the raid does (a bomb that is stopped goes back to it).
  until: number;
  raidUntil: number;
  // The last one, and no offer before this.
  last?: JobKind;
  readyAt: number;
  // The player who has just asked for the job.
  asked?: number;
  // A man at work on it: who, how far he is, and when he last worked.
  work?: { by: number; ticks: number; at: number };
  // Who set the bomb.
  by: number;
  // Players who have been at the gun and are not home, those who are, and how many set out for home.
  out: number[];
  home: number[];
  sent: number;
  // The officer or the patrol.
  men: JobMan[];
  // What the squad won: until this at least, and until a flag falls.
  prize?: { kind: JobKind; least: number; fell: boolean };
  // How many flags had fallen when last looked.
  fallen: number;
  // Guns blown up, as MapDefinition.siegeGuns counts them, and when.
  blown: { gun: number; at: number }[];
  // The enemy's answer to a job that failed.
  charge?: { flag: number; until: number; left: number };
}
export type JobEvent =
  | { type: "job"; phase: "offered" | "passed" }
  | { type: "job"; phase: "back"; kind: JobKind }
  | { type: "job"; phase: "taken" | "set" | "stopped" | "home" | "found"; actor: number }
  | { type: "job"; phase: "blown"; actor: number; at: V3 }
  | { type: "job"; phase: "won" }
  | { type: "job"; phase: "done"; home: number; sent: number }
  | { type: "job"; phase: "failed"; why: JobFailure; flag: string };

export const otherSide = (t: Team): Team => (t === "blue" ? "red" : "blue");
type Jobbed = Pick<Game, "map" | "job">;
/** The gun the job is about, and where the bomb goes. */
export const jobGun = (g: Jobbed) => g.map.offensive!.guns![otherSide(g.job!.team)]!;
/** Where the job is: the gun, or where the men are found. */
export const jobPlace = (g: Jobbed): Vec => (g.job!.kind === "guns" ? jobGun(g) : g.job!.at!);
/** What the squad has won against this side, while it lasts. */
export const prizeOver = (g: Pick<Game, "job">, team: Team): JobKind | undefined =>
  g.job?.prize && g.job.team !== team ? g.job.prize.kind : undefined;
/** Whether a side's guns are silent. */
export const gunsSilent = (g: Pick<Game, "job">, team: Team) => prizeOver(g, team) === "guns";
/** A side fights worse while its officer is a prisoner. */
export function ledBy(g: Pick<Game, "job">, team: Team, usual: BotSettings): BotSettings {
  if (prizeOver(g, team) !== "officer") return usual;
  let worse = leaderless.get(usual);
  if (!worse) {
    const { aim, reaction } = menRules.leaderless;
    worse = { ...usual, aimError: usual.aimError * aim, reactionTicks: Math.round(usual.reactionTicks * reaction) };
    leaderless.set(usual, worse);
  }
  return worse;
}
const leaderless = new WeakMap<BotSettings, BotSettings>();
/** The squad is on its way there, or waiting for the bomb to go off. */
export const jobRunning = (g: Pick<Game, "job">) => g.job?.stage === "go" || g.job?.stage === "lit";
/** His entry, if the job is about him. */
export const jobMan = (g: Pick<Game, "job">, id: number) => g.job?.men.find((m) => m.id === id);
/** The officer at his post or the patrol in hiding: out of the fight until somebody comes. */
export const waitsForSquad = (g: Pick<Game, "job">, id: number) => g.job?.stage === "go" && !!jobMan(g, id);
/** A man of the patrol on his way home with the squad. */
export const inPatrol = (g: Pick<Game, "job">, id: number) => g.job?.kind === "patrol" && !!jobMan(g, id);

export const squadOnSide = (g: Pick<Game, "players" | "humanPlayerIds">, team: Team) =>
  g.humanPlayerIds.map((id) => g.players[id]).filter((p) => p?.team === team);
/** Not in the aeroplane his score bought him (src/gunner-turn.ts): from up there he finds nobody and brings nobody home. */
export const onHisFeet = (p: Soldier | undefined): p is Soldier => !!p && p.hp > 0 && !p.downed && !p.aloft;

/** Where the squad is safe: flags its side holds away from the place, or its own return point. */
export function jobHomes(g: Pick<Game, "map" | "job" | "sectors" | "offensive" | "tick">, from = jobPlace(g)): Vec[] {
  const { team, kind } = g.job!,
    flags = g.sectors.filter(
      (s) => s.owner === team && !s.contested && dist(s, from) >= (kind === "guns" ? jobRules.homeFrom : menRules.from),
    );
  return flags.length ? flags : [teamSpawn(g, team)];
}
export const nearestHome = (g: Pick<Game, "map" | "job" | "sectors" | "offensive" | "tick">, p: Vec): Vec =>
  jobHomes(g).reduce((a, b) => (dist(p, b) < dist(p, a) ? b : a));

/** What a man can do where he stands: set the bomb, stop it, take their officer or free him. */
export type JobWork = "set" | "stop" | "take" | "free";
export const workTicks = (w: JobWork) =>
  ({ set: jobRules.setTicks, stop: jobRules.stopTicks, take: menRules.takeTicks, free: menRules.freeTicks })[w];
export function jobWork(g: Game, p: Soldier): JobWork | undefined {
  const job = g.job;
  if (!job || job.stage === "none" || job.stage === "offered" || job.kind === "patrol") return undefined;
  if (g.phase !== "playing" || p.hp <= 0 || p.downed || p.mantle || p.melee) return undefined;
  if (p.tank !== undefined || p.sidecar !== undefined || p.mountedGun !== undefined) return undefined;
  const ours = p.team === job.team && g.humanPlayerIds.includes(p.id);
  if (job.kind === "officer") {
    const man = g.players[job.men[0]?.id];
    if (!man || man === p || dist(p, man) > jobRules.reach || Math.abs(p.y - man.y) > 1.5) return undefined;
    if (job.stage === "go") return ours ? "take" : undefined;
    return p.team !== job.team && !heldFast(g, man) ? "free" : undefined;
  }
  if (!jobRunning(g)) return undefined;
  const at = jobGun(g);
  if (dist(p, at) > jobRules.reach || Math.abs(p.y - groundHeight(at.x, at.z, g.map)) > 1.5) return undefined;
  if (p.team !== job.team) return job.stage === "lit" ? "stop" : undefined;
  return job.stage === "go" && ours ? "set" : undefined;
}
/** Whether one of the squad is near enough to keep hold of the officer. */
export const heldFast = (g: Pick<Game, "job" | "players" | "humanPlayerIds">, man: Vec) =>
  squadOnSide(g, g.job!.team).some((q) => onHisFeet(q) && dist(q, man) < menRules.heldWithin);
export const jobWorking = (g: Pick<Game, "job" | "tick">) => {
  const w = g.job?.work;
  return w && g.tick - w.at <= jobRules.graceTicks ? w : undefined;
};

/** Whether his maps show every man of the enemy's. */
export const mapShowsEnemy = (g: Pick<Game, "job" | "localPlayer">) =>
  g.job?.prize?.kind === "patrol" && g.job.team === g.localPlayer?.team;
