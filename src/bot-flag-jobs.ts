// Bots at the flags' jobs (src/flag-jobs.ts). A few men are sent to do each
// one, and to stop the bomb; everybody else fights as he always would. With a
// player of theirs close by they leave him the first half minute, so that he
// may do it himself or see it done.
import type { Command } from "./command";
import type { Vec } from "./engine/vec";
import { atBomb, blockShut, flagWork, isKind, jobPlan, jobTank, openJobs, type FlagJob, type FlagJobPlan } from "./flag-job-state";
import { dist, groundHeight } from "./map";
import { sectionOf } from "./section-roster";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";

export const botFlagJobRules = {
  // Men sent at once: to the barricade in the way, to walk with the tank, to set the bomb, to keep the enemy off it, and to stop it.
  clearers: 2,
  escorts: 4,
  setters: 6,
  guards: 8,
  stoppers: 3,
  // A player of theirs this near has this long before they start.
  playerNear: 60,
  patience: 30 * 30,
  // A man at work gives up for an enemy this close that he can see.
  fightWithin: 9,
  // How far off a barricade's middle, and behind the tank, they stand.
  stand: 1.6,
  behind: 7,
};
const rules = botFlagJobRules;
type Part = { goal: Vec; press: true; over: false };
type Post = { job: FlagJob; goal: Vec };

const fit = (g: Game, p: Soldier) =>
  p.hp > 0 &&
  !p.downed &&
  p.tank === undefined &&
  p.mountedGun === undefined &&
  p.sidecar === undefined &&
  !p.aloft &&
  !p.tending &&
  !g.humanPlayerIds.includes(p.id) &&
  !sectionOf(g, p.id);

const sent = new WeakMap<Game, { tick: number; posts: Map<number, Post> }>();
/** Who has which place to go to: picked again twice a second, whoever is nearest. */
function posts(g: Game): Map<number, Post> {
  const known = sent.get(g);
  if (known && g.tick >= known.tick && g.tick - known.tick < 15) return known.posts;
  const next = new Map<number, Post>(),
    attacker = g.offensive!.attacker,
    defender: Team = attacker === "blue" ? "red" : "blue";
  const send = (job: FlagJob, team: Team, to: Vec, most: number, place: (n: number) => Vec) => {
    if (team === attacker && leftToPlayer(g, job, to)) return;
    g.players
      .filter((p) => p.team === team && !next.has(p.id) && fit(g, p))
      // Whoever is on his way already stays on it, a few metres' difference or not.
      .map((p) => ({ id: p.id, d: dist(p, to) - (known?.posts.get(p.id)?.job === job ? 6 : 0) }))
      .sort((a, b) => a.d - b.d || a.id - b.id)
      .slice(0, most)
      .forEach((p, n) => next.set(p.id, { job, goal: place(n) }));
  };
  // The way the attack goes.
  const on = Math.sign(g.map.spawn[defender].x - g.map.spawn[attacker].x);
  for (const job of openJobs(g)) {
    if (isKind(job, "road")) {
      // One after the other, as the attack comes to them.
      const b = jobPlan(g, job).blocks.find((_, i) => blockShut(job, i));
      if (b) send(job, attacker, b, rules.clearers, (n) => ({ x: b.x - on * rules.stand, z: b.z + (n - 0.5) * (b.width / 3) }));
    } else if (isKind(job, "tank")) {
      const t = jobTank(g, jobPlan(g, job).goal);
      if (t)
        send(job, attacker, t, rules.escorts, (n) => ({
          x: t.x - on * (rules.behind + (n >> 1) * 2),
          z: t.z + (n % 2 ? 1.5 : -1.5),
        }));
    } else {
      const flag = g.sectors[job.flag];
      const round = (r: number) => (n: number) => ({ x: flag.x + Math.cos(n * 1.3) * r, z: flag.z + Math.sin(n * 1.3) * r });
      send(job, attacker, flag, job.charge ? rules.guards : rules.setters, round(job.charge ? 3.5 : 2));
      if (job.charge) send(job, defender, flag, rules.stoppers, round(2));
    }
  }
  sent.set(g, { tick: g.tick, posts: next });
  return next;
}
/** Whether a player of the attack is near enough to do it, and has not had his half minute yet. */
export const leftToPlayer = (g: Game, job: FlagJob, at: Vec) =>
  g.tick - (job.since ?? g.tick) < rules.patience &&
  g.humanPlayerIds.some((id) => {
    const p = g.players[id];
    return p?.team === g.offensive!.attacker && p.hp > 0 && dist(p, at) < rules.playerNear;
  });

/** Where a flag's job sends a bot, or undefined to leave him to his own judgement. */
export function flagJobPart(g: Game, p: Soldier): Part | undefined {
  const post = g.flagJobs && fit(g, p) ? posts(g).get(p.id) : undefined;
  if (!post) return undefined;
  const { x, z } = post.goal;
  return { goal: { x, z, y: groundHeight(x, z, g.map) } as Vec, press: true, over: false };
}

const modes: Record<FlagJobPlan["kind"], string> = {
  road: "Clearing the road",
  tank: "With the tank",
  gun: "Laying the charge",
};
/** The last word on his tick: at his job he gets to work. */
export function flagJobBotCommand(g: Game, p: Soldier, c: Command): Command {
  const post = g.flagJobs && posts(g).get(p.id),
    at = post && flagWork(g, p);
  if (!at || at.job !== post.job) return c;
  // Somebody else is at the bomb: this one keeps watch.
  const now = at.work === "clear" ? undefined : atBomb(g, at.job);
  if (now && now.by !== p.id) return c;
  const foe = p.target >= 0 ? g.players[p.target] : undefined;
  // With the fuse burning there is no time to fight first.
  if (at.work !== "stop" && foe && foe.hp > 0 && p.awareness.visible && dist(p, foe) < rules.fightWithin) return c;
  p.mode = at.work === "stop" ? "Pulling the charge" : modes[at.job.kind];
  const work = { ...c, x: 0, z: 0, sprint: false, fire: false, aim: false, grenade: false, crouch: true, interact: true };
  if (at.block !== undefined && isKind(at.job, "road")) {
    const b = jobPlan(g, at.job).blocks[at.block];
    work.yaw = Math.atan2(b.x - p.x, 0);
    work.pitch = -0.3;
  }
  return work;
}
