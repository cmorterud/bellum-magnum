// Squad jobs: what a co-op squad may do for its side that nobody else can
// (Cody, 2026-12-28). When a flag falls and the guns go quiet, the squad is
// offered one job behind the enemy's lines. The attack goes on without it, so
// it's a choice: help with the next flag, or gamble on the job.
//
// The first job is his big gun (OffensivePlan.guns). One of the squad holds
// Interact to set a bomb on it, they keep his men off until it goes up, and then
// one of those who were there has to get back to a flag their side holds. If one
// does, the enemy has no artillery until the next flag falls. If nobody does, or
// time runs out, he charges.
//
// Only a squad that fights on one side is offered any: the losing side has to be
// all bots (src/coop/room.ts). The bots' part is in src/bot-job.ts.
import type { Command } from "./command";
import { chargeAt } from "./counterattack";
import { dominationRules } from "./domination";
import type { V3, Vec } from "./engine/vec";
import { lullNow, stung } from "./lull";
import { dist, groundHeight } from "./map";
import { layMission, artilleryRules } from "./artillery";
import { laneSpawn, lanesInUse, objectiveOpen, teamSpawn, type OffensiveState } from "./offensive";
import { flagsFallen } from "./offensive-lanes";
import { gunChargeProfile } from "./orders";
import { sceneHolds } from "./phase-scenes";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { earnValour } from "./valour";

export const jobRules = {
  // The offer stands through the quiet and this long after it.
  offer: 8 * 30,
  // From the end of one job, or an offer let go by, to the next offer.
  apart: 150 * 30,
  // None is offered with less than this left on the attack's clock,
  left: 180 * 30,
  // or while the enemy comes back this near his gun.
  spawnClear: 26,
  // To set the bomb, and then to get home.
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
  // Home is a flag this far from the gun at least.
  homeFrom: 60,
  // A silence lasts this long even when the next flag falls sooner.
  silentTicks: 90 * 30,
  // He puts up a new gun once no player is this near.
  unseen: 70,
  // His charge after a job that failed: how long he tries, from how far off, and how often.
  charge: { ticks: 45 * 30, within: 60, times: 2 },
};

export type JobStage = "none" | "offered" | "go" | "lit" | "home";
/** Why a job failed: nobody set the bomb in time, or nobody came home. */
export type JobFailure = "late" | "lost";
export interface SquadJob {
  // The squad's side.
  team: Team;
  stage: JobStage;
  // When the stage runs out, and when the raid does (a bomb that is stopped goes back to it).
  until: number;
  raidUntil: number;
  // No offer before this.
  readyAt: number;
  // The player who has just asked for the job.
  asked?: number;
  // A man setting the bomb or stopping it: who, how far he is, and when he last worked.
  work?: { by: number; ticks: number; at: number };
  // Who set it.
  by: number;
  // Players who have been at the gun and are not home, those who are, and how many set out for home.
  out: number[];
  home: number[];
  sent: number;
  // The enemy's guns are silent: until this at least, and until a flag falls.
  silent?: { least: number; fell: boolean };
  // How many flags had fallen when last looked.
  fallen: number;
  // Guns blown up, as MapDefinition.siegeGuns counts them, and when.
  blown: { gun: number; at: number }[];
  // The enemy's answer to a job that failed.
  charge?: { flag: number; until: number; left: number };
}
export type JobEvent =
  | { type: "job"; phase: "offered" | "passed" | "back" }
  | { type: "job"; phase: "taken" | "set" | "stopped" | "home"; actor: number }
  | { type: "job"; phase: "blown"; actor: number; at: V3 }
  | { type: "job"; phase: "won" }
  | { type: "job"; phase: "done"; home: number; sent: number }
  | { type: "job"; phase: "failed"; why: JobFailure; flag: string };

const other = (t: Team): Team => (t === "blue" ? "red" : "blue");

/** A squad's jobs for this battle, where its battlefield plans any. */
export function createJob(g: Pick<Game, "map" | "offensive">, team: Team): SquadJob | undefined {
  if (!g.map.offensive?.guns || !g.offensive || g.map.hold) return undefined;
  return { team, stage: "none", until: 0, raidUntil: 0, readyAt: 0, by: -1, out: [], home: [], sent: 0, fallen: 0, blown: [] };
}

type Jobbed = Pick<Game, "map" | "job">;
/** The gun the job is about, and where the bomb goes. */
export const jobGun = (g: Jobbed) => g.map.offensive!.guns![other(g.job!.team)];
/** Whether a side's guns are silent. */
export const gunsSilent = (g: Pick<Game, "job">, team: Team) => !!g.job?.silent && g.job.team !== team;
/** The squad is on its way there, or waiting for the bomb to go off. */
export const jobRunning = (g: Pick<Game, "job">) => g.job?.stage === "go" || g.job?.stage === "lit";

/** Whether the blast lets a raider slip by one of the enemy's bots. */
export const slipsBy = (g: Game, p: Soldier, raider: Soldier, distance: number) =>
  g.job?.stage === "home" &&
  p.team !== g.job.team &&
  distance > jobRules.dazed.near &&
  g.job.out.includes(raider.id) &&
  g.tick - g.job.blown.at(-1)!.at < jobRules.dazed.ticks &&
  !stung(g, p);

const players = (g: Pick<Game, "players" | "humanPlayerIds">, team: Team) =>
  g.humanPlayerIds.map((id) => g.players[id]).filter((p) => p?.team === team);

/** Where the squad is safe: flags its side holds away from the gun, or its own return point. */
export function jobHomes(g: Pick<Game, "map" | "job" | "sectors" | "offensive">): Vec[] {
  const { team } = g.job!,
    gun = jobGun(g),
    flags = g.sectors.filter((s) => s.owner === team && !s.contested && dist(s, gun) >= jobRules.homeFrom);
  return flags.length ? flags : [teamSpawn(g, team)];
}
export const nearestHome = (g: Pick<Game, "map" | "job" | "sectors" | "offensive">, p: Vec): Vec =>
  jobHomes(g).reduce((a, b) => (dist(p, b) < dist(p, a) ? b : a));

/** What a man can do to the gun where he stands: set the bomb, or stop it. */
export function jobWork(g: Game, p: Soldier): "set" | "stop" | undefined {
  const job = g.job;
  if (!job || !jobRunning(g) || g.phase !== "playing" || p.hp <= 0 || p.downed || p.mantle || p.melee) return undefined;
  if (p.tank !== undefined || p.sidecar !== undefined || p.mountedGun !== undefined) return undefined;
  const at = jobGun(g);
  if (dist(p, at) > jobRules.reach || Math.abs(p.y - groundHeight(at.x, at.z, g.map)) > 1.5) return undefined;
  if (p.team !== job.team) return job.stage === "lit" ? "stop" : undefined;
  return job.stage === "go" && g.humanPlayerIds.includes(p.id) ? "set" : undefined;
}
export const jobWorking = (g: Pick<Game, "job" | "tick">) => {
  const w = g.job?.work;
  return w && g.tick - w.at <= jobRules.graceTicks ? w : undefined;
};
/** A man holding Interact at the gun sets the bomb or stops it. Whether that is what he is busy with. */
export function workJob(g: Game, p: Soldier, c: Command): boolean {
  const job = g.job,
    work = job && c.interact ? jobWork(g, p) : undefined;
  if (!job || !work) return false;
  const now = jobWorking(g);
  // One man at a time.
  if (now && now.by !== p.id && g.players[now.by].hp > 0) return false;
  if (now?.by !== p.id) job.work = { by: p.id, ticks: 0, at: g.tick };
  job.work!.ticks++;
  job.work!.at = g.tick;
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = false;
  p.protectedUntil = 0;
  if (job.work!.ticks < (work === "set" ? jobRules.setTicks : jobRules.stopTicks)) return true;
  job.work = undefined;
  if (work === "set") Object.assign(job, { stage: "lit", until: g.tick + jobRules.fuseTicks, by: p.id });
  else Object.assign(job, { stage: "go", until: Math.max(job.raidUntil, g.tick + jobRules.againTicks) });
  g.emit({ type: "job", phase: work === "set" ? "set" : "stopped", actor: p.id });
  return true;
}

/** A player says yes to the offer. The whole squad has the job then, whoever of them goes. */
export function askJob(g: Pick<Game, "job">, p: Pick<Soldier, "id" | "team" | "hp">) {
  if (g.job?.stage === "offered" && p.hp > 0 && p.team === g.job.team) g.job.asked = p.id;
}

// Flags that have ever fallen: one won back and lost again is not the next one.
const everFallen = (o: OffensiveState) =>
  o.lanes
    ? Math.max(
        flagsFallen(o.lanes),
        o.lanes.reduce((n, l) => n + l.best, 0),
      )
    : o.phases.slice(0, o.phase).flat().length;

/** Runs once a tick, after the attack's flags are settled. */
export function advanceJob(g: Game) {
  const job = g.job,
    o = g.offensive;
  if (!job || !o || g.phase !== "playing") return;
  const fallen = everFallen(o),
    fell = fallen > job.fallen;
  job.fallen = fallen;
  if (sceneHolds(g)) {
    // Nobody can move while a scene plays: the squad's clocks wait too.
    job.until++;
    job.raidUntil++;
    if (job.charge) job.charge.until++;
  }
  hush(g, job, fell);
  answer(g, job);
  if (job.stage === "none") {
    if (o.lull?.at === g.tick && mayOffer(g, job, o)) {
      Object.assign(job, { stage: "offered", until: o.lull.until + jobRules.offer, asked: undefined, out: [], home: [], sent: 0, by: -1 });
      g.emit({ type: "job", phase: "offered" });
    }
  } else if (job.stage === "offered") {
    if (o.lull) job.until = Math.max(job.until, o.lull.until + jobRules.offer);
    if (job.asked !== undefined) {
      const until = g.tick + jobRules.raidTicks;
      g.emit({ type: "job", phase: "taken", actor: job.asked });
      Object.assign(job, { stage: "go", until, raidUntil: until, asked: undefined });
    } else if (g.tick >= job.until) {
      rest(g, job);
      g.emit({ type: "job", phase: "passed" });
    }
  } else if (job.stage === "home") goHome(g, job);
  else {
    const gun = jobGun(g);
    for (const p of players(g, job.team)) if (dist(p, gun) <= jobRules.there && !job.out.includes(p.id)) job.out.push(p.id);
    stillOut(g, job);
    if (g.tick < job.until) return;
    if (job.stage === "go") fail(g, job, "late");
    else blow(g, job);
  }
}

function mayOffer(g: Game, job: SquadJob, o: OffensiveState) {
  if (g.tick < job.readyAt || job.silent || job.charge || job.blown.length || o.deadline - g.tick < jobRules.left) return false;
  if (!players(g, job.team).length) return false;
  // Not into the men who are coming back beside it.
  const enemy = other(job.team),
    gun = jobGun(g),
    back = o.lanes ? lanesInUse(o.lanes, enemy === o.defender).map((l) => laneSpawn(g, enemy, l)) : [teamSpawn(g, enemy)];
  return back.every((at) => dist(at, gun) >= jobRules.spawnClear);
}
function rest(g: Game, job: SquadJob) {
  Object.assign(job, { stage: "none", readyAt: g.tick + jobRules.apart, work: undefined, asked: undefined });
}

// The dead, and those who have left the battle, are out of it.
function stillOut(g: Game, job: SquadJob) {
  if (job.out.some((id) => g.players[id].hp <= 0 || !g.humanPlayerIds.includes(id)))
    job.out = job.out.filter((id) => g.players[id].hp > 0 && g.humanPlayerIds.includes(id));
}

function blow(g: Game, job: SquadJob) {
  const { gun: n } = jobGun(g),
    gun = g.map.siegeGuns![n],
    at = { x: gun.x, y: groundHeight(gun.x, gun.z, g.map) + 1.6, z: gun.z };
  job.blown.push({ gun: n, at: g.tick });
  job.work = undefined;
  // From over the gun: its own bulk must not shield the men round it.
  g.explode({ ...at, y: at.y + 3 }, job.by, job.team, gunChargeProfile);
  g.emit({ type: "job", phase: "blown", actor: job.by, at });
  stillOut(g, job);
  Object.assign(job, { stage: "home", until: g.tick + jobRules.homeTicks, sent: job.out.length });
  if (!job.sent) fail(g, job, "lost");
}

function goHome(g: Game, job: SquadJob) {
  stillOut(g, job);
  const homes = jobHomes(g);
  for (const id of [...job.out]) {
    const p = g.players[id];
    if (p.downed || !homes.some((at) => dist(p, at) <= dominationRules.radius + 4)) continue;
    job.out = job.out.filter((q) => q !== id);
    job.home.push(id);
    earnValour(g, id, "job");
    g.emit({ type: "job", phase: "home", actor: id });
    if (job.home.length > 1) continue;
    // One is enough for it to count.
    job.silent = { least: g.tick + jobRules.silentTicks, fell: false };
    g.emit({ type: "job", phase: "won" });
  }
  if (job.out.length && g.tick < job.until) return;
  if (!job.home.length) return fail(g, job, "lost");
  g.emit({ type: "job", phase: "done", home: job.home.length, sent: job.sent });
  rest(g, job);
}

// No artillery for the enemy while his guns are silent, and then a new gun where the old one stood.
function hush(g: Game, job: SquadJob, fell: boolean) {
  const enemy = other(job.team);
  if (job.silent) {
    job.silent.fell ||= fell;
    if (!job.silent.fell || g.tick < job.silent.least) {
      g.artillery.readyAt[enemy] = Math.max(g.artillery.readyAt[enemy], g.tick + artilleryRules.initialDelay);
      return;
    }
    job.silent = undefined;
    g.emit({ type: "job", phase: "back" });
  }
  if (job.blown.length && job.stage === "none" && !players(g, job.team).some((p) => p.hp > 0 && dist(p, jobGun(g)) < jobRules.unseen))
    job.blown = [];
}

function fail(g: Game, job: SquadJob, why: JobFailure) {
  rest(g, job);
  const flag = answerAt(g, job);
  job.charge = { flag, until: g.tick + jobRules.charge.ticks, left: jobRules.charge.times };
  g.emit({ type: "job", phase: "failed", why, flag: g.sectors[flag].id });
}
// The flag he comes for: one the squad's side holds or, where it holds none in play, the one its men press hardest.
function answerAt(g: Game, job: SquadJob) {
  const open = g.sectors.map((_, i) => i).filter((i) => objectiveOpen(g, i)),
    ours = open.filter((i) => g.sectors[i].owner === job.team),
    side = ours.length ? other(job.team) : job.team;
  const near = (i: number) => g.players.filter((p) => p.team === side && p.hp > 0 && dist(p, g.sectors[i]) < 50).length;
  return (ours.length ? ours : open).reduce((a, b) => (near(b) > near(a) ? b : a));
}
function answer(g: Game, job: SquadJob) {
  const now = job.charge;
  if (!now) return;
  if (g.tick >= now.until || !now.left || !objectiveOpen(g, now.flag)) {
    job.charge = undefined;
    return;
  }
  // Not in the quiet: he waits for its end like everyone.
  if (lullNow(g) || g.tick % 15) return;
  const enemy = other(job.team),
    at = g.sectors[now.flag];
  const man = chargeAt(g, enemy, at, jobRules.charge.within);
  if (!man) return;
  now.left--;
  // The second lot goes as soon as it can be got together.
  if (now.left) g.charges.readyAt[enemy] = g.tick + 60;
  // His shells too, if his guns are ready: never more often than anyone's.
  if (g.artillery.enabled && g.tick >= g.artillery.readyAt[enemy] && !g.artillery.missions.some((m) => m.team === enemy)) {
    g.artillery.readyAt[enemy] = g.tick + artilleryRules.cooldown;
    layMission(g, { actor: man.id, team: enemy, target: at, radius: artilleryRules.mapRadius });
  }
}
