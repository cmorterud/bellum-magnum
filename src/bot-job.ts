// The enemy's bots while a co-op squad raids his gun (src/squad-job.ts): a few
// of them go back to guard it and, once the bomb is on it, run to stop it.
import type { Command } from "./command";
import type { Vec } from "./engine/vec";
import { dist, groundHeight } from "./map";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { jobGun, jobRunning, jobWork, jobWorking } from "./squad-job";

export const botJobRules = {
  // Men at the gun: as many as the squad has players, up to this many. Of them, those who run for the bomb.
  guards: 3,
  stoppers: 2,
  // They stand this far off it.
  post: 7,
  // The one stopping it turns on an enemy this close that he can see.
  fightWithin: 7,
};
type JobPart = { goal: Vec; press: true; over: false };

const fit = (g: Game, p: Soldier) =>
  p.hp > 0 && !p.downed && p.tank === undefined && p.mountedGun === undefined && p.sidecar === undefined && p.team !== g.job!.team;
const sent = new WeakMap<Game, { tick: number; men: number[] }>();
/** Who is at the gun now, nearest first: picked again twice a second. */
function party(g: Game): number[] {
  const known = sent.get(g);
  if (known && g.tick >= known.tick && g.tick - known.tick < 15) return known.men;
  const gun = jobGun(g);
  const men = g.players
    .filter((p) => fit(g, p))
    // Whoever is on his way already stays on it, a few metres' difference or not.
    .map((p) => ({ id: p.id, d: dist(p, gun) - (known?.men.includes(p.id) ? 12 : 0) }))
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .slice(0, Math.min(botJobRules.guards, g.humanPlayerIds.length))
    .map((p) => p.id);
  sent.set(g, { tick: g.tick, men });
  return men;
}
const stopping = (g: Game, p: Soldier) => {
  const n = party(g).indexOf(p.id);
  return g.job!.stage === "lit" && n >= 0 && n < botJobRules.stoppers;
};

/** Where the raid sends a bot, or undefined to leave him to his own judgement. */
export function jobPart(g: Game, p: Soldier): JobPart | undefined {
  if (!jobRunning(g) || !fit(g, p) || !party(g).includes(p.id)) return undefined;
  const gun = jobGun(g),
    r = stopping(g, p) ? 1.2 : botJobRules.post,
    a = party(g).indexOf(p.id) * ((2 * Math.PI) / botJobRules.guards) + 0.8,
    // The gun itself stands on one side of the spot: the guard keeps to the other.
    side = Math.sign(gun.z - g.map.siegeGuns![gun.gun].z) || 1,
    x = gun.x + Math.cos(a) * r,
    z = gun.z + side * Math.abs(Math.sin(a)) * r;
  return { goal: { x, z, y: groundHeight(x, z, g.map) } as Vec, press: true, over: false };
}

/** The last word on his tick: at the bomb he gets to work. */
export function jobBotCommand(g: Game, p: Soldier, c: Command): Command {
  if (g.job?.stage !== "lit" || jobWork(g, p) !== "stop" || !stopping(g, p)) return c;
  // Somebody else is at it: this one keeps watch.
  const now = jobWorking(g);
  if (now && now.by !== p.id) return c;
  const foe = p.target >= 0 ? g.players[p.target] : undefined;
  if (foe && foe.hp > 0 && p.awareness.visible && dist(p, foe) < botJobRules.fightWithin) return c;
  p.mode = "Stopping the bomb";
  return { ...c, x: 0, z: 0, sprint: false, fire: false, aim: false, grenade: false, crouch: true, interact: true };
}
