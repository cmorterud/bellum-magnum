// The two jobs about men. In one the squad takes the enemy's officer at his post
// and walks him home with his hands up: his own men won't shoot at whoever walks
// beside him, and get him free if he is left alone. In the other a patrol of its own side lies
// cut off behind the enemy's lines, and gets up and fights its way home with the
// squad. They are ordinary soldiers of the two sides, taken out of the battle for it.
import { idle, type Command } from "./command";
import { dominationRules } from "./domination";
import type { Vec } from "./engine/vec";
import {
  jobHomes,
  jobMan,
  jobPlace,
  jobRules,
  menRules,
  onHisFeet,
  otherSide,
  squadOnSide,
  waitsForSquad,
  type JobFailure,
  type JobMan,
  type SquadJob,
} from "./job-state";
import { equipLoadout, kitFor, switchWeapon } from "./loadouts";
import { stung } from "./lull";
import { dist, groundHeight, walkSegment } from "./map";
import { isPrisoner } from "./prisoner";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { fresh, moveTo, standInRules, type State } from "./stand-in-players";
import { earnValour } from "./valour";

/** The places for it now: behind the enemy's line, but not in the middle of the fight for a flag. */
export function menPlaces(g: Game, job: Pick<SquadJob, "team" | "at">, back: Vec[]): Vec[] {
  const flags = g.sectors;
  return (g.map.offensive?.jobPlaces ?? []).filter((at) => {
    if (at === job.at || back.some((b) => dist(b, at) < jobRules.spawnClear) || flags.some((s) => dist(s, at) < menRules.flagClear))
      return false;
    const nearest = flags.reduce((a, b) => (dist(a, at) <= dist(b, at) ? a : b));
    if (nearest.owner === job.team) return false;
    const home = Math.min(...jobHomes({ ...pick(g), job: { ...job, kind: "officer" } as SquadJob }, at).map((h) => dist(h, at)));
    return home >= menRules.from && home <= menRules.to;
  });
}
const pick = (g: Game) => ({ tick: g.tick, map: g.map, sectors: g.sectors, offensive: g.offensive });

/** The squad has said yes: the men are where it will find them. */
export function sendMen(g: Game, job: SquadJob) {
  const officer = job.kind === "officer",
    team = officer ? otherSide(job.team) : job.team,
    people = squadOnSide(g, job.team);
  const near = (p: Soldier) => Math.min(...people.map((q) => dist(p, q)));
  // The fallen first, and then whoever is furthest from the squad, who would see him go.
  const free = g.players
    .filter((p) => p.team === team && !g.humanPlayerIds.includes(p.id) && p.tank === undefined && p.sidecar === undefined)
    .filter((p) => p.mountedGun === undefined && !p.downed && p.assaultId === null && !p.plate)
    .map((p) => ({ p, rank: p.hp <= 0 ? 1e6 - p.respawnAt * 1e-6 : near(p) }))
    .sort((a, b) => b.rank - a.rank || a.p.id - b.p.id)
    .slice(0, officer ? 1 : menRules.patrol);
  // They leave whichever player's section they were in.
  for (const section of Object.values(g.sections)) section.men = section.men.filter((m) => !free.some(({ p }) => p.id === m.id));
  job.men = free.map(({ p }) => ({ id: p.id, by: -1 }));
  const at = jobPlace(g);
  job.men.forEach((m, i) => {
    const p = g.players[m.id],
      to = i ? beside(g, at, i, 1.7) : at;
    g.respawn(p);
    Object.assign(p, { x: to.x, z: to.z, y: to.y ?? groundHeight(to.x, to.z, g.map), villagePlan: null, path: [] });
    // An officer has his pistol, whatever class he fought as.
    if (officer) {
      equipLoadout(p, p.loadout ?? "rifleman", kitFor(g.map));
      switchWeapon(p, "sidearm", g.tick);
    }
  });
}
// A place round a man where another can walk to from his.
function beside(g: Game, at: Vec, i: number, far: number): Vec {
  for (let turn = 0; turn < 6; turn++) {
    const a = i * 2.1 + turn * 1.05,
      x = at.x + Math.sin(a) * far,
      z = at.z - Math.cos(a) * far,
      to = { x, z, y: groundHeight(x, z, g.map) };
    if (Math.abs(to.y - (at.y ?? to.y)) < 0.8 && walkSegment(at, to, g.map)) return to;
  }
  return at;
}

/** Runs once a tick while a job is about men. Says how it ends, if it does. */
export function advanceMen(g: Game, job: SquadJob): JobFailure | "home" | undefined {
  // A friend who joins may take over one of them, and the dead are gone.
  job.men = job.men.filter((m) => g.players[m.id].hp > 0 && !g.humanPlayerIds.includes(m.id));
  if (!job.men.length) return job.home.length ? "home" : "lost";
  if (job.stage === "go") {
    for (const m of job.men) spare(g, g.players[m.id]);
    if (job.kind === "patrol") {
      const at = g.players[job.men[0].id],
        by = nearest(g, job, at, menRules.meet);
      if (by) found(g, job, by);
    }
    return g.tick >= job.until ? "late" : undefined;
  }
  const homes = jobHomes(g),
    officer = job.kind === "officer";
  for (const m of job.men) {
    const p = g.players[m.id];
    if (officer) spare(g, p);
    if (m.home !== undefined) continue;
    const by = g.players[m.by];
    // The one who leads him, or whoever of the squad comes by when that one is dead or far off.
    if (m.by < 0 || by.hp <= 0 || !g.humanPlayerIds.includes(m.by) || dist(p, by) > menRules.follow || (by.downed && officer))
      m.by = nearest(g, job, p, officer ? menRules.meet : menRules.follow)?.id ?? -1;
    if (p.downed || !homes.some((at) => dist(p, at) <= dominationRules.radius + 4)) continue;
    m.home = g.tick;
    job.home.push(m.id);
    if (job.home.length > 1) continue;
    for (const q of squadOnSide(g, job.team)) if (q.hp > 0 && (q.id === m.by || dist(q, p) < jobRules.there)) earnValour(g, q.id, "job");
    return "home";
  }
  if (job.men.every((m) => m.home !== undefined)) return "home";
  return g.tick >= job.until ? (job.home.length ? "home" : "late") : undefined;
}
/** Somebody has got to them: up, and home. */
export function found(g: Game, job: SquadJob, by: Soldier) {
  for (const m of job.men) {
    m.by = by.id;
    Object.assign(g.players[m.id], { protectedUntil: job.kind === "patrol" ? g.tick + 60 : 0, nextThink: 0, path: [] });
  }
  Object.assign(job, { stage: "home", until: g.tick + menRules.homeTicks, sent: job.men.length, home: [], work: undefined });
  g.emit({ type: "job", phase: "found", actor: by.id });
}
// Nobody hurts him, and the bots leave him alone (justBack in src/safe-spawn.ts).
function spare(g: Game, p: Soldier) {
  p.protectedUntil = g.tick + 60;
  p.hp = 100;
}
function nearest(g: Game, job: SquadJob, at: Vec, within: number) {
  let best: Soldier | undefined;
  for (const q of squadOnSide(g, job.team)) if (onHisFeet(q) && dist(q, at) < (best ? dist(best, at) : within)) best = q;
  return best;
}

/** The job is over, and an officer still sits at the flag: he is gone once nobody looks. */
export function clearMen(g: Game, job: SquadJob) {
  const m = job.men[0],
    p = m && g.players[m.id];
  if (!m) return;
  const officer = p.team !== job.team;
  if (officer && m.home !== undefined && p.hp > 0) {
    spare(g, p);
    const R = menRules.sits;
    if (g.tick < m.home + R.ticks && squadOnSide(g, job.team).some((q) => q.hp > 0 && dist(q, p) < R.unseen)) return;
    g.respawn(p);
  } else if (officer) p.protectedUntil = 0;
  job.men = [];
}

const legs = new WeakMap<Soldier, State>();
/** What a man a job is about does, unless he may fight as he likes. */
export function jobManCommand(g: Game, p: Soldier): Command | undefined {
  if (!g.job?.men.length) return undefined;
  const m = jobMan(g, p.id);
  if (!m) return undefined;
  const still: Command = { ...idle(), yaw: p.yaw, pitch: 0 };
  if (waitsForSquad(g, p.id)) {
    p.mode = g.job.kind === "officer" ? "At his post" : "Cut off";
    // The officer looks about him; the patrol lies low.
    return g.job.kind === "officer" ? { ...still, yaw: p.id + Math.sin(g.tick / 90) * 0.9 } : { ...still, prone: true };
  }
  if (!isPrisoner(g, p)) return undefined;
  p.mode = "Prisoner";
  if (m.home !== undefined) return { ...still, crouch: true };
  return leadOn(g, p, m, still);
}
function leadOn(g: Game, p: Soldier, m: JobMan, c: Command): Command {
  const by = g.players[m.by];
  if (!onHisFeet(by)) return { ...c, crouch: true };
  let st = legs.get(p);
  if (!st) legs.set(p, (st = fresh()));
  // No way to him just now: straight at him, and no new search every time he thinks.
  if (!st.path.length && g.tick - st.plannedAt < standInRules.replanTicks) st.path = [{ x: by.x, z: by.z }];
  // He won't be hurried: whoever leads him has to walk.
  moveTo(g, p, st, c, by, "captor", 2.4);
  c.sprint = false;
  return c;
}
/** Where a man of the patrol goes on the way home: beside whoever leads him. */
export function patrolPart(g: Game, p: Soldier): { goal: Vec; press: true; over: false } | undefined {
  const job = g.job;
  if (job?.kind !== "patrol" || job.stage !== "home" || p.team !== job.team) return undefined;
  const i = job.men.findIndex((m) => m.id === p.id),
    m = job.men[i],
    by = m && m.home === undefined ? g.players[m.by] : undefined;
  if (!by || by.hp <= 0) return undefined;
  const here = { x: p.x, y: p.y, z: p.z };
  return { goal: dist(p, by) < 5 ? here : beside(g, { x: by.x, y: by.y, z: by.z }, i, 2.4), press: true, over: false };
}
/** Whether an enemy holds his fire for fear of hitting his own officer. */
export const shieldedBy = (g: Game, p: Soldier, q: Soldier, distance: number) => {
  const job = g.job;
  if (job?.kind !== "officer" || job.stage !== "home" || distance < menRules.shield.from || q.team !== job.team || p.team === q.team)
    return false;
  const man = g.players[job.men[0]?.id];
  return !!man && dist(man, q) < menRules.shield.by && !stung(g, p);
};
