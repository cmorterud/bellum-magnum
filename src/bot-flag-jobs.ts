// Bots at the flags' jobs (src/flag-jobs.ts). A few men are sent to do each
// one, and to stop the bomb; everybody else fights as he always would. With a
// player of theirs close by they leave him the first half minute, so that he
// may do it himself or see it done.
import type { Command } from "./command";
import type { Vec } from "./engine/vec";
import {
  atBomb,
  blockShut,
  flagLoad,
  flagWork,
  houseTaken,
  isBomb,
  isDig,
  isKind,
  isLoad,
  jobPlan,
  jobTank,
  leftToPlayer,
  openJobs,
  type FlagJob,
  type FlagJobPlan,
} from "./flag-job-state";
import { dist, groundHeight } from "./map";
import { sectionOf } from "./section-roster";
import { throwAt } from "./squads";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";

export const botFlagJobRules = {
  // Men sent at once: to the barricade in the way, to walk with the tank, to set the bomb, to keep the enemy off it, and to stop it.
  clearers: 2,
  escorts: 4,
  setters: 6,
  guards: 8,
  stoppers: 3,
  // A man at work gives up for an enemy this close that he can see.
  fightWithin: 9,
  // How far off a barricade's middle, and behind the tank, they stand.
  stand: 1.6,
  behind: 7,
  // Into the houses, shared among those still to take, and those who hold each.
  roomers: 12,
  lodgers: 2,
  // Those who go for what is to be carried, and walk with whoever has it.
  fetchers: 3,
  beside: 5,
  // With grenades for the pillbox, thrown from about this far.
  breakers: 6,
  throwFrom: 13,
  throwMost: 19,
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
  !p.coat &&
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
    if (isDig(job)) {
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
    } else if (isKind(job, "houses")) {
      const { houses } = jobPlan(g, job),
        each = Math.ceil(rules.roomers / Math.max(1, houses.filter((_, n) => !houseTaken(job, n)).length));
      houses.forEach((h, n) => {
        if (houseTaken(job, n)) return;
        const room = (k: number) => h.rooms[k % h.rooms.length];
        send(job, attacker, h, each, room);
        send(job, defender, h, rules.lodgers, room);
      });
    } else if (isKind(job, "pillbox")) {
      const { at } = jobPlan(g, job);
      send(job, attacker, at, rules.breakers, (n) => ({ x: at.x - on * rules.throwFrom, z: at.z + (n - 2.5) * 2 }));
    } else if (isLoad(job) && !isBomb(job)) {
      const load = job.load!,
        { from, to } = jobPlan(g, job);
      if (load.by !== undefined) {
        const man = g.players[load.by];
        if (fit(g, man)) next.set(man.id, { job, goal: to });
        const way = Math.max(1, dist(man, to));
        // Before him and beside him, on the way he goes.
        send(job, attacker, man, rules.beside, (n) => ({
          x: man.x + ((to.x - man.x) / way) * (4 - (n >> 1) * 4) + (n % 2 ? 2 : -2),
          z: man.z + ((to.z - man.z) / way) * (4 - (n >> 1) * 4) + (n % 2 ? 2 : -2),
        }));
      } else {
        send(job, attacker, load.at, rules.fetchers, () => load.at);
        if (isKind(job, "maps") && dist(load.at, from) > 1) send(job, defender, load.at, rules.stoppers, () => load.at);
      }
    } else if (isBomb(job)) {
      const flag = isKind(job, "kiln") ? job.load!.at : g.sectors[job.flag];
      const round = (r: number) => (n: number) => ({ x: flag.x + Math.cos(n * 1.3) * r, z: flag.z + Math.sin(n * 1.3) * r });
      send(job, attacker, flag, job.charge ? rules.guards : rules.setters, round(job.charge ? 3.5 : 2));
      if (job.charge) send(job, defender, flag, rules.stoppers, round(2));
    }
  }
  sent.set(g, { tick: g.tick, posts: next });
  return next;
}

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
  cable: "Cutting the phone cable",
  houses: "Clearing the houses",
  maps: "Taking the maps",
  kiln: "Lighting the fuse",
  pillbox: "Breaking the pillbox",
};
/** In throwing range he bombs it, whoever else is about, as long as he has grenades. */
function breakPillbox(g: Game, p: Soldier, c: Command, at: Vec): Command {
  const d = dist(p, at);
  if (d > rules.throwMost || d < 8) return c;
  const on = { ...c, x: 0, z: 0, sprint: false };
  // The near face of it.
  const to = { x: at.x + ((p.x - at.x) / d) * 3, z: at.z + ((p.z - at.z) / d) * 3 };
  if (!throwAt(g, p, { ...to, y: groundHeight(to.x, to.z, g.map) }, on)) return c;
  p.mode = modes.pillbox;
  return on;
}
/** The last word on his tick: at his job he gets to work. */
export function flagJobBotCommand(g: Game, p: Soldier, c: Command): Command {
  const post = g.flagJobs && posts(g).get(p.id);
  if (post && isKind(post.job, "pillbox")) return breakPillbox(g, p, c, jobPlan(g, post.job).at);
  // He doesn't stop for anybody on the way.
  if (post && flagLoad(g, p)) p.mode = post.job.kind === "maps" ? "Carrying the maps" : "Carrying the explosives";
  const at = post && flagWork(g, p);
  if (!at || at.job !== post.job) return c;
  // Somebody else is at the bomb: this one keeps watch.
  const now = at.work === "clear" ? undefined : atBomb(g, at.job);
  if (now && now.by !== p.id) return c;
  const foe = p.target >= 0 ? g.players[p.target] : undefined;
  // With the fuse burning there is no time to fight first.
  if (at.work !== "stop" && foe && foe.hp > 0 && p.awareness.visible && dist(p, foe) < rules.fightWithin) return c;
  p.mode = at.work === "stop" ? "Pulling the charge" : modes[at.job.kind];
  const work = { ...c, x: 0, z: 0, sprint: false, fire: false, aim: false, grenade: false, crouch: true, interact: true };
  if (at.block !== undefined && isDig(at.job)) {
    const b = jobPlan(g, at.job).blocks[at.block];
    work.yaw = Math.atan2(b.x - p.x, 0);
    work.pitch = -0.3;
  }
  return work;
}
