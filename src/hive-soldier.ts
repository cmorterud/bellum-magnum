// Soldier scoring, the hive brain's bottom layer (docs/BOT_BRAIN.md): which
// enemy a soldier fights. The legacy brain keeps its own choice (the nearest
// visible man, or the most dangerous of the nearest few with squad tactics).
//
// A hive soldier weighs every enemy within reach by a cost in metres: his
// distance, less a credit for each thing that makes him the man to shoot now
// (aiming at this soldier, a machine gun, on a flag of ours, shooting one of
// our side, wounded, the man this soldier was fighting a moment ago), plus a
// charge for each comrade already on him beyond the first, so fire spreads
// across the enemy's front instead of piling on one man. He keeps his man
// while that man is in sight unless another is clearly better.
//
// Taking back an enemy he lost from sight a moment ago is not a fresh
// sighting: he knows where to look and has already reacted, so his reaction
// and settling of the sights carry on from where they were (the legacy brain
// starts both again from nothing each time).
import { angleDelta } from "./awareness";
import { flagContains } from "./domination";
import { dist } from "./map";
import type { Game, Soldier } from "./simulation";

export const targetRules = {
  // Off, a hive soldier chooses as the legacy brain does (tests that check
  // another hive layer changes nothing in play turn it off).
  scoring: true,
  // Nearest enemies within reach weighed each look.
  pool: 8,
  // Credits, in metres of distance.
  aimingAtMe: 15,
  gun: 8,
  onOurFlag: 10,
  shootingOurs: 6,
  wounded: 5,
  // The man he was fighting a moment ago (within reacquireTicks).
  lately: 10,
  // Charge for each comrade already on that man beyond freeShooters.
  crowd: 4,
  freeShooters: 1,
  // Another man must be this much cheaper to take a soldier off the man he has.
  switchMargin: 12,
  // How long a lost enemy counts as "a moment ago".
  reacquireTicks: 75,
  // Wounded below this much health.
  woundedHp: 60,
};

// Where a hive soldier fights from: he commits to the post he picked
// (src/village-tactics.ts planVillageMove). The legacy brain picks a new post
// every 6 to 7 s, so most men never reach the one they chose.
export const postRules = {
  commit: true,
  // Once at his post he stays at least this long before the timer replans.
  dwellTicks: 240,
  // A walk to a post that takes longer than this is given up.
  travelTicks: 900,
  // Halting to fire within this long is fighting, not being stuck.
  firedWithin: 60,
};

export const hiveSoldier = (g: Game, p: Soldier) => targetRules.scoring && g.settingsOf(p.team).brain === "hive";

// The last enemy each soldier fought, when he first saw him and when he lost him.
const lastFought = new WeakMap<Soldier, { id: number; spotted: number; lost: number }>();

// Called whenever a hive soldier's target changes. When the new target is
// the man he lost a moment ago, returns the tick he first spotted him, so his
// reaction and awareness carry on; otherwise undefined.
export function rememberTarget(g: Game, p: Soldier, from: number, to: number): number | undefined {
  const memory = lastFought.get(p);
  if (from >= 0) lastFought.set(p, { id: from, spotted: p.spottedAt, lost: g.tick });
  return to >= 0 && memory && memory.id === to && g.tick - memory.lost <= targetRules.reacquireTicks ? memory.spotted : undefined;
}
const lately = (g: Game, p: Soldier, q: Soldier) => {
  const memory = lastFought.get(p);
  return !!memory && memory.id === q.id && g.tick - memory.lost <= targetRules.reacquireTicks;
};

// How many of each side's soldiers have each enemy as their target, counted
// once a tick.
const shootersCache = new WeakMap<Game, { tick: number; counts: Map<number, number> }>();
function shootersOn(g: Game, id: number) {
  let cache = shootersCache.get(g);
  if (!cache || cache.tick !== g.tick) {
    const counts = new Map<number, number>();
    for (const q of g.players) if (q.hp > 0 && q.target >= 0) counts.set(q.target, (counts.get(q.target) ?? 0) + 1);
    cache = { tick: g.tick, counts };
    shootersCache.set(g, cache);
  }
  return cache.counts.get(id) ?? 0;
}

const soldierById = (g: Game, id: number) => (g.players[id]?.id === id ? g.players[id] : g.players.find((q) => q.id === id));

// `holding`: the soldier already has a man in sight. Then another he fought
// a moment ago earns no credit (it would pull him back and forth between
// two), and comrades on a man are no charge: spreading fire is for choosing a
// fresh man, not a reason to leave one already in the sights.
export function targetCost(g: Game, p: Soldier, q: Soldier, d = dist(p, q), holding = false) {
  const r = targetRules;
  const aiming = q.command.aim && Math.abs(angleDelta(q.yaw, Math.atan2(p.x - q.x, q.z - p.z))) < 0.12;
  const victim = q.target >= 0 ? soldierById(g, q.target) : undefined;
  const others = shootersOn(g, q.id) - (p.target === q.id ? 1 : 0);
  return d
    - (aiming ? r.aimingAtMe : 0)
    - (q.weapon === "machineGun" || q.mountedGun !== undefined ? r.gun : 0)
    - (g.sectors.some((s) => s.owner === p.team && flagContains(g, q, s)) ? r.onOurFlag : 0)
    - (victim && victim.team === p.team && victim !== p ? r.shootingOurs : 0)
    - (q.hp < r.woundedHp ? r.wounded : 0)
    - (!holding && lately(g, p, q) ? r.lately : 0)
    + (holding ? 0 : Math.max(0, others - r.freeShooters) * r.crowd);
}

// The enemy a hive soldier fights: `ranged` holds the enemies within reach
// with their distances, `visible` the (costly) sight test.
export function scoredTarget(
  g: Game,
  p: Soldier,
  ranged: { q: Soldier; d: number }[],
  existing: Soldier | undefined,
  visible: (q: Soldier) => boolean,
): Soldier | undefined {
  const keep = existing && visible(existing) ? existing : undefined;
  const pool = ranged.sort((a, b) => a.d - b.d).slice(0, targetRules.pool)
    .map((r) => ({ q: r.q, cost: targetCost(g, p, r.q, r.d, !!keep) }))
    .sort((a, b) => a.cost - b.cost);
  const best = pool.find((c) => c.q === keep || visible(c.q));
  if (!keep) return best?.q;
  if (!best || best.q === keep) return keep;
  const held = pool.find((c) => c.q === keep)?.cost ?? targetCost(g, p, keep, dist(p, keep), true);
  return best.cost + targetRules.switchMargin < held ? best.q : keep;
}
