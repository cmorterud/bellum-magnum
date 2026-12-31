// Coming back out of the enemy's sight.
//
// A man used to come back at his own place in his side's line whoever was
// looking at it: in one bot battle at Ypres two in three came back with an
// enemy's clear line on them, and one in eight had a rifle turned on him inside
// three seconds (2026-12-27). Now his place is only where the search starts. If
// an enemy can see it he takes another along the same line, near ones first, and
// if they can all be seen, one a little farther back; failing that, the one the
// fewest can see. Nobody waits any longer for it.
//
// For his first seconds he can't be hurt either, until he shoots, and the bots
// don't turn on him (justBack): a man shot the moment that ends was as good as
// shot when he came back.
import type { Vec } from "./engine/vec";
import { dist, groundHeight } from "./map";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { clearSpawnSpot, frontSpawn } from "./spawn-front";

export const safeSpawnRules = {
  /** How long a man just back can't be hurt, unless he shoots first. */
  protectedTicks: 3 * 30,
  /** Enemies within this can see him. */
  sight: 110,
  /** Places tried along the line, as men to either side of his own. */
  along: [3, -3, 7, -7, 12, -12, 18, -18],
  /** and behind it, metres. */
  behind: [5, 9],
  /** Enough men seeing a place to call it seen by all. */
  crowd: 4,
  /** Sight lines looked along in a tick, for everyone coming back in it. */
  raysPerTick: 260,
  eye: 1.6,
  chest: 1.3,
};

const spent = new WeakMap<Game, { tick: number; rays: number }>();

/** How many enemies have a clear line on a man standing here, up to `crowd`. */
export function watchers(g: Game, p: Pick<Soldier, "team">, at: Vec, budget = { tick: g.tick, rays: 0 }): number {
  const R = safeSpawnRules,
    to = { x: at.x, y: groundHeight(at.x, at.z, g.map) + R.chest, z: at.z };
  let n = 0;
  for (const q of g.players) {
    if (q.team === p.team || q.hp <= 0 || q.downed || q.coat || g.tick < q.protectedUntil || dist(q, at) > R.sight) continue;
    budget.rays++;
    if (g.collision.ray({ x: q.x, y: q.y + R.eye, z: q.z }, to) > 0.99 && ++n >= R.crowd) break;
  }
  return n;
}

/** Where a man comes back on a side's line: his own place, or a better hidden one near it. Null where there is no line. */
export function hiddenFrontSpawn(g: Game, p: Soldier): Vec | null {
  const R = safeSpawnRules,
    own = frontSpawn(g, p);
  // Everyone starts the battle in his own place, and waits for zero hour there.
  if (!own || g.tick <= (g.offensive?.zeroHour?.at ?? 0)) return own;
  let budget = spent.get(g);
  if (budget?.tick !== g.tick) spent.set(g, (budget = { tick: g.tick, rays: 0 }));
  if (budget.rays >= R.raysPerTick) return own;
  let best = own,
    fewest = watchers(g, p, own, budget);
  const look = (at: Vec | null) => {
    if (!at || budget.rays >= R.raysPerTick) return;
    const n = watchers(g, p, at, budget);
    if (n < fewest) [best, fewest] = [at, n];
  };
  for (const k of R.along) {
    if (!fewest) break;
    const place = p.teamIndex + k;
    if (place >= 0 && place < g.teamSize) look(frontSpawn(g, p, place));
  }
  const rear = Math.sign(g.map.spawn[p.team].x - g.map.spawn[p.team === "blue" ? "red" : "blue"].x);
  for (const back of R.behind) if (fewest) look(clearSpawnSpot(g, p, { x: own.x + rear * back, z: own.z }, rear, 2));
  return best;
}

/** Whether he came back only just now, and no bot turns on him. The start of a battle is no coming back. */
export const justBack = (g: Pick<Game, "tick">, q: Pick<Soldier, "protectedUntil">) =>
  g.tick < q.protectedUntil &&
  q.protectedUntil > safeSpawnRules.protectedTicks &&
  q.protectedUntil - g.tick <= safeSpawnRules.protectedTicks;
