// The lull: a fallen flag is followed by quiet (OffensivePlan.lull).
//
// Without it an attack never drew breath. In bot battles on the big maps the
// quarter of a minute after a flag fell was as loud as any other (2026-12-27), so
// no moment stood out. Now both sides stop for a while when a flag falls. The
// attack forms its next line in front of the next flag, the defence mans its own,
// everyone dresses his wounds and the wounded are fetched in; the clock waits for
// them. In its last seconds the guns open, and the attack goes over together
// (src/ai/wave.ts).
//
// Only the bots keep it. A player may go on as he likes, and any man who is shot
// at, or finds an enemy close, fights.
import { swimming } from "./swimming";
import { idle, type Command } from "./command";
import { dist, type Vec } from "./engine/vec";
import { objectiveOpen } from "./objective-open";
import type { OffensiveState } from "./offensive";
import type { Sector, Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";

export const lullRules = {
  ticks: 18 * 30,
  // Flags that fall this soon after the last quiet ended bring no other: lanes fall one on another.
  apart: 30 * 30,
  // The guns may open this long before its end.
  guns: 7 * 30,
  // An enemy this near is fought, quiet or no quiet,
  near: 10,
  // and so is anyone, for this long after being hit, or while under fire this hot.
  stungTicks: 4 * 30,
  stung: 0.35,
  // Nobody goes nearer than this to a flag the enemy holds.
  keepOff: 36,
  tankKeepOff: 60,
  // A wound worse than this may be dressed, and helpers come this far.
  dressBelow: 90,
  rescue: 1.5,
};

export interface Lull {
  at: number;
  until: number;
}

type Quiet = Pick<Game, "offensive" | "tick" | "phase">;
/** The quiet under way, if any. */
export const lullNow = (g: Quiet): Lull | undefined => {
  const l = g.offensive?.lull;
  return l && g.phase === "playing" && g.tick < l.until ? l : undefined;
};
/** Seconds left of it. */
export const lullLeft = (g: Quiet) => {
  const l = lullNow(g);
  return l ? Math.ceil((l.until - g.tick) / 30) : 0;
};

/** A flag has fallen and another is open: the quiet begins, unless one has only just ended. Returns its length. */
export function startLull(g: Game, o: OffensiveState): number {
  if (!g.map.offensive?.lull || g.hold || g.orders || !g.lulls) return 0;
  if (o.lull && g.tick < o.lull.until + lullRules.apart) return 0;
  o.lull = { at: g.tick, until: g.tick + lullRules.ticks };
  o.deadline += lullRules.ticks;
  g.duration += lullRules.ticks;
  quieten(g, o.lull.until);
  // A second dressing for everyone, whether or not he has had his first.
  for (const p of g.players) if (p.hp > 0) p.dressed = false;
  return lullRules.ticks;
}
/** Longer by this much, for a scene that plays in the middle of it (src/phase-scenes.ts). */
export function holdLull(g: Game, ticks: number) {
  const l = lullNow(g);
  if (!l) return;
  l.until += ticks;
  quieten(g, l.until);
}
// No stray shells and no raids until it is over.
function quieten(g: Game, until: number) {
  g.artillery.ambient.nextAt = Math.max(g.artillery.ambient.nextAt, until);
  for (const team of ["blue", "red"] as const) g.assaults.readyAt[team] = Math.max(g.assaults.readyAt[team], until);
}

/** Hit a moment ago, or under hot fire: he fights whoever it is. */
export const stung = (g: Game, p: Soldier) =>
  p.suppression > lullRules.stung || g.tick - (p.recentDamage?.at(-1)?.tick ?? -Infinity) < lullRules.stungTicks;
/** Whether a bot leaves an enemy this far off alone. */
export const spares = (g: Game, p: Soldier, distance: number) => !!lullNow(g) && distance > lullRules.near && !stung(g, p);

/** Below this a man's wound can be dressed. */
export const dressLimit = (g: Quiet, usual: number) => (lullNow(g) ? Math.max(usual, lullRules.dressBelow) : usual);
export const rescueReach = (g: Quiet, usual: number) => (lullNow(g) ? usual * lullRules.rescue : usual);

function heldBy(g: Game, team: Team, at: Vec, within: number): Sector | undefined {
  return g.sectors.find((s, i) => s.owner !== null && s.owner !== team && dist(s, at) < within && objectiveOpen(g, i));
}

/** Whether a tank holds off the enemy's flag until the quiet is over. */
export const tankWaits = (g: Game, t: Vec & { team: Team }) => !!lullNow(g) && !!heldBy(g, t.team, t, lullRules.tankKeepOff);

/** The last word on what a bot does in a lull: no shooting that nobody started, and no nearer to the enemy's flag. */
export function lullCommand(g: Game, p: Soldier, c: Command): Command {
  const lull = lullNow(g);
  if (!lull || p.downed) return c;
  const enemy = p.target >= 0 ? g.players[p.target] : undefined;
  if (stung(g, p) || (enemy && enemy.hp > 0 && dist(p, enemy) <= lullRules.near)) return c;
  const quiet: Command = { ...idle(), ...c, fire: false, aim: false, grenade: false };
  if (g.tick < lull.until - lullRules.guns) {
    quiet.smoke = false;
    quiet.artillery = undefined;
  }
  quiet.gasStrike = undefined;
  quiet.whistle = undefined;
  // Nobody waits in the water.
  const flag = p.tank === undefined && !p.tending && !swimming(g.map, p) && heldBy(g, p.team, p, lullRules.keepOff);
  if (flag && quiet.x * (flag.x - p.x) + quiet.z * (flag.z - p.z) > 0) {
    quiet.x = quiet.z = 0;
    quiet.sprint = false;
    quiet.crouch = true;
    p.mode = "Forming up";
  }
  return quiet;
}
