// Squad jobs: what a co-op squad may do for its side that nobody else can
// (Cody, 2026-12-28). When a flag falls and the guns go quiet, the squad is
// offered one job behind the enemy's lines. The attack goes on without it, so
// it's a choice: help with the next flag, or gamble on the job.
//
// There are three. His big gun (OffensivePlan.guns): one of the squad holds
// Interact to set a bomb on it, they keep his men off until it goes up, and then
// one of those who were there has to get back to a flag their side holds. His
// officer, to take at his post and walk home. A patrol of ours that is cut off, to
// find and bring home (src/job-men.ts). Done, each wins something until the next
// flag falls: the enemy has no artillery, or fights worse without his officer, or
// all his men show on the squad's maps. If it fails, he charges.
//
// Only a squad that fights on one side is offered any: the losing side has to be
// all bots (src/coop/room.ts). The bots' part is in src/bot-job.ts.
import type { Command } from "./command";
import { artilleryRules, layMission } from "./artillery";
import { chargeAt } from "./counterattack";
import { dominationRules } from "./domination";
import { dist, groundHeight } from "./map";
import { advanceMen, clearMen, found, menPlaces, sendMen } from "./job-men";
import {
  jobGun,
  jobHomes,
  jobRules,
  jobWork,
  jobWorking,
  onHisFeet,
  otherSide as other,
  squadOnSide as players,
  workTicks,
  type JobFailure,
  type JobKind,
  type SquadJob,
} from "./job-state";
import { lullNow, stung } from "./lull";
import { laneSpawn, lanesInUse, objectiveOpen, teamSpawn, type OffensiveState } from "./offensive";
import { flagsFallen } from "./offensive-lanes";
import { gunChargeProfile } from "./orders";
import { sceneHolds } from "./phase-scenes";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { earnValour } from "./valour";

/** A squad's jobs for this battle, where its battlefield plans any. */
export function createJob(g: Pick<Game, "map" | "offensive">, team: Team): SquadJob | undefined {
  const plan = g.map.offensive;
  if (!(plan?.guns || plan?.jobPlaces?.length) || !g.offensive || g.map.hold) return undefined;
  return {
    ...{ team, kind: "guns", stage: "none", until: 0, raidUntil: 0, readyAt: 0, by: -1 },
    ...{ out: [], home: [], sent: 0, men: [], fallen: 0, blown: [] },
  } as SquadJob;
}

/** Whether the blast lets a raider slip by one of the enemy's bots. */
export const slipsBy = (g: Game, p: Soldier, raider: Soldier, distance: number) =>
  g.job?.stage === "home" &&
  p.team !== g.job.team &&
  distance > jobRules.dazed.near &&
  g.job.out.includes(raider.id) &&
  g.tick - g.job.blown.at(-1)!.at < jobRules.dazed.ticks &&
  !stung(g, p);

/** A man holding Interact at the gun or the officer is at work on it. Whether that is what he is busy with. */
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
  if (job.work!.ticks < workTicks(work)) return true;
  job.work = undefined;
  if (work === "take") found(g, job, p);
  if (work === "free") fail(g, job, "freed");
  if (work === "take" || work === "free") return true;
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
    if (job.men.length) clearMen(g, job);
    const next = o.lull?.at === g.tick && !job.men.length ? pickJob(g, job, o) : undefined;
    if (next) {
      Object.assign(job, { ...next, stage: "offered", until: o.lull!.until + jobRules.offer });
      Object.assign(job, { asked: undefined, out: [], home: [], sent: 0, by: -1 });
      g.emit({ type: "job", phase: "offered" });
    }
  } else if (job.stage === "offered") {
    if (o.lull) job.until = Math.max(job.until, o.lull.until + jobRules.offer);
    if (job.asked !== undefined) {
      const until = g.tick + jobRules.raidTicks;
      g.emit({ type: "job", phase: "taken", actor: job.asked });
      Object.assign(job, { stage: "go", until, raidUntil: until, asked: undefined });
      if (job.kind !== "guns") sendMen(g, job);
    } else if (g.tick >= job.until) {
      rest(g, job);
      g.emit({ type: "job", phase: "passed" });
    }
  } else if (job.kind !== "guns") {
    const end = advanceMen(g, job);
    if (end === "home") menHome(g, job);
    else if (end) fail(g, job, end);
  } else if (job.stage === "home") goHome(g, job);
  else {
    const gun = jobGun(g);
    for (const p of players(g, job.team)) if (!p.aloft && dist(p, gun) <= jobRules.there && !job.out.includes(p.id)) job.out.push(p.id);
    stillOut(g, job);
    if (g.tick < job.until) return;
    if (job.stage === "go") fail(g, job, "late");
    else blow(g, job);
  }
}

// A job that can be done now, and not the last one again if there is another.
function pickJob(g: Game, job: SquadJob, o: OffensiveState): Pick<SquadJob, "kind" | "at"> | undefined {
  if (g.tick < job.readyAt || job.prize || job.charge || job.blown.length || o.deadline - g.tick < jobRules.left) return undefined;
  if (!players(g, job.team).length) return undefined;
  // Not into the men who are coming back beside it.
  const enemy = other(job.team),
    back = o.lanes ? lanesInUse(o.lanes, enemy === o.defender).map((l) => laneSpawn(g, enemy, l)) : [teamSpawn(g, enemy)],
    kinds: JobKind[] = [];
  const gun = g.map.offensive!.guns?.[enemy];
  // Not the gun that a flag falls with (src/flag-jobs.ts): that one is the whole side's job.
  const flagged = g.map.flagJobs?.jobs.some((j) => j.kind === "gun" && j.gun === gun?.gun);
  if (gun && !flagged && back.every((at) => dist(at, gun) >= jobRules.spawnClear)) kinds.push("guns");
  const places = menPlaces(g, job, back);
  if (places.length) kinds.push("officer", "patrol");
  const fresh = kinds.filter((k) => k !== job.last),
    from = fresh.length ? fresh : kinds;
  if (!from.length) return undefined;
  const kind = from[Math.floor(g.random() * from.length)];
  return { kind, at: kind === "guns" ? undefined : places[Math.floor(g.random() * places.length)] };
}
function rest(g: Game, job: SquadJob) {
  Object.assign(job, { stage: "none", last: job.kind, readyAt: g.tick + jobRules.apart, work: undefined, asked: undefined });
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
    if (!onHisFeet(p) || !homes.some((at) => dist(p, at) <= dominationRules.radius + 4)) continue;
    job.out = job.out.filter((q) => q !== id);
    job.home.push(id);
    earnValour(g, id, "job");
    g.emit({ type: "job", phase: "home", actor: id });
    if (job.home.length > 1) continue;
    // One is enough for it to count.
    win(g, job);
  }
  if (job.out.length && g.tick < job.until) return;
  if (!job.home.length) return fail(g, job, "lost");
  g.emit({ type: "job", phase: "done", home: job.home.length, sent: job.sent });
  rest(g, job);
}

function win(g: Game, job: SquadJob) {
  job.prize = { kind: job.kind, least: g.tick + jobRules.prizeTicks, fell: false };
  g.emit({ type: "job", phase: "won" });
}
// The first of them is home, and the squad has won; the others may still come.
function menHome(g: Game, job: SquadJob) {
  if (job.home.length === 1 && job.men.some((m) => m.home === g.tick)) win(g, job);
  if (job.men.some((m) => m.home === undefined) && g.tick < job.until) return;
  if (job.kind === "patrol") g.emit({ type: "job", phase: "done", home: job.home.length, sent: job.sent });
  rest(g, job);
}

// What the squad has won, until the next flag falls: his guns are silent, or he has nobody to
// lead a charge (Game.settingsOf has the rest). And then a new gun where the old one stood.
function hush(g: Game, job: SquadJob, fell: boolean) {
  const enemy = other(job.team),
    prize = job.prize;
  if (prize) {
    prize.fell ||= fell;
    if (!prize.fell || g.tick < prize.least) {
      if (prize.kind === "guns") g.artillery.readyAt[enemy] = Math.max(g.artillery.readyAt[enemy], g.tick + artilleryRules.initialDelay);
      if (prize.kind === "officer") g.charges.readyAt[enemy] = Math.max(g.charges.readyAt[enemy], g.tick + 60);
      return;
    }
    job.prize = undefined;
    g.emit({ type: "job", phase: "back", kind: prize.kind });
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
