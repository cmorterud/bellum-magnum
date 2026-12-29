// The enemy's bots while a co-op squad is on a job behind his lines
// (src/squad-job.ts): a few of them go back to guard his gun or his officer, or to
// look for the men who are cut off. Once the bomb is set they run to stop it, and
// they go after an officer or a patrol on the way home.
import type { Command } from "./command";
import type { Vec } from "./engine/vec";
import { patrolPart } from "./job-men";
import { heldFast, jobGun, jobPlace, jobRunning, jobWork, jobWorking } from "./job-state";
import { dist, groundHeight } from "./map";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const botJobRules = {
  // Men at the gun: as many as the squad has players, up to this many, and one more for their officer.
  // Of them, those who run for the bomb.
  guards: 3,
  stoppers: 2,
  // They stand this far off it, and the men who look for the patrol this far from where it lies.
  post: 7,
  search: 18,
  // The one stopping it turns on an enemy this close that he can see.
  fightWithin: 7,
};
type JobPart = { goal: Vec; press: true; over: false };

const fit = (g: Game, p: Soldier) =>
  p.hp > 0 && !p.downed && p.tank === undefined && p.mountedGun === undefined && p.sidecar === undefined && p.team !== g.job!.team;
/** Where they are wanted: at the gun, the post or the hiding place, or after the men on their way home. */
function about(g: Game): Vec {
  const job = g.job!;
  if (job.stage !== "home" || job.kind === "guns") return jobPlace(g);
  return g.players[(job.men.find((m) => m.home === undefined) ?? job.men[0]).id];
}
const wanted = (g: Game) => jobRunning(g) || (g.job?.stage === "home" && g.job.kind !== "guns" && g.job.men.length > 0);
const sent = new WeakMap<Game, { tick: number; men: number[] }>();
/** Who is at the gun now, nearest first: picked again twice a second. */
function party(g: Game): number[] {
  const known = sent.get(g);
  if (known && g.tick >= known.tick && g.tick - known.tick < 15) return known.men;
  const at = about(g);
  const men = g.players
    .filter((p) => fit(g, p))
    // Whoever is on his way already stays on it, a few metres' difference or not.
    .map((p) => ({ id: p.id, d: dist(p, at) - (known?.men.includes(p.id) ? 12 : 0) }))
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .slice(0, Math.min(botJobRules.guards, g.humanPlayerIds.length) + (g.job!.kind === "officer" ? 1 : 0))
    .map((p) => p.id);
  sent.set(g, { tick: g.tick, men });
  return men;
}
const stopping = (g: Game, p: Soldier) => {
  const n = party(g).indexOf(p.id);
  return (
    (g.job!.stage === "lit" || (g.job!.kind === "officer" && g.job!.stage === "home" && !heldFast(g, about(g)))) &&
    n >= 0 &&
    n < botJobRules.stoppers
  );
};

/** Where the raid sends a bot, or undefined to leave him to his own judgement. */
export function jobPart(g: Game, p: Soldier): JobPart | undefined {
  const homeward = patrolPart(g, p);
  if (homeward) return homeward;
  if (!wanted(g) || !fit(g, p) || !party(g).includes(p.id)) return undefined;
  const { kind, stage } = g.job!,
    at = about(g),
    r = stopping(g, p) ? 1.2 : kind === "patrol" && stage === "go" ? botJobRules.search : botJobRules.post,
    a = party(g).indexOf(p.id) * ((2 * Math.PI) / botJobRules.guards) + 0.8,
    // The gun itself stands on one side of the spot: the guard keeps to the other.
    side = kind === "guns" ? Math.sign(at.z - g.map.siegeGuns![jobGun(g).gun].z) || 1 : 0,
    x = at.x + Math.cos(a) * r,
    z = at.z + (side ? side * Math.abs(Math.sin(a)) : Math.sin(a)) * r;
  return { goal: { x, z, y: groundHeight(x, z, g.map) } as Vec, press: true, over: false };
}

/** The last word on his tick: at the bomb, or beside his officer, he gets to work. */
export function jobBotCommand(g: Game, p: Soldier, c: Command): Command {
  const work = wanted(g) ? jobWork(g, p) : undefined;
  if ((work !== "stop" && work !== "free") || !stopping(g, p)) return c;
  // Somebody else is at it: this one keeps watch.
  const now = jobWorking(g);
  if (now && now.by !== p.id) return c;
  const foe = p.target >= 0 ? g.players[p.target] : undefined;
  if (foe && foe.hp > 0 && p.awareness.visible && dist(p, foe) < botJobRules.fightWithin) return c;
  p.mode = work === "stop" ? "Stopping the bomb" : "Freeing the officer";
  return { ...c, x: 0, z: 0, sprint: false, fire: false, aim: false, grenade: false, crouch: true, interact: true };
}
