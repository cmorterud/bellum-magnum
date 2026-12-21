// How often and how well bots throw frags and fire rifle grenades.
//
// A bot plans a throw with the exact arc onto where an enemy was seen, which
// no player can do by eye, and every squad threw on its own clock, so a big
// side sent dozens of bombs a minute. Two limits, the same on every map:
// - scatter: the aim point is off by a share of the range, as a player's
//   throw by eye is, scaled by the side's aim error (difficulty);
// - a side-wide allowance that refills with the side's size, so a 64-a-side
//   match is not sixteen times as loud as a 4-a-side one per soldier.
// Rolls come from a hash of the soldier and tick, so g.random's stream (and
// every other seeded outcome) stays as it was.
import type { Vec } from "./engine/vec";
import type { Team } from "./sim-types";
import type { Game } from "./simulation";

export type FragKind = "hand" | "rifle";

export const botFragRules = {
  // Throws a side may make per soldier per minute, and how many it may save up
  // (per soldier, never below `minStore`).
  perSoldierPerMinute: { hand: 0.12, rifle: 0.05 },
  store: { hand: 0.06, rifle: 0.03 },
  minStore: { hand: 2, rifle: 1 },
  // Aim error at regular aim, in metres: `base` plus `share` of the range,
  // the typical (not largest) miss.
  scatter: { hand: { base: 1, share: 0.12 }, rifle: { base: 2, share: 0.16 } },
  // The aim error regular bots have (bot-settings defaultBotSettings.aimError).
  regularAim: 0.05,
};

export type FragStore = Partial<Record<Team, FragAllowance>>;
export interface FragAllowance {
  tokens: Record<FragKind, number>;
  tick: number;
}

const ticksPerMinute = 60 * 30;

function allowanceFor(g: Game, store: FragStore, team: Team) {
  const size = Math.max(1, g.players.filter((p) => p.team === team).length);
  const cap = (kind: FragKind) => Math.max(botFragRules.minStore[kind], size * botFragRules.store[kind]);
  const a = (store[team] ??= { tokens: { hand: cap("hand"), rifle: cap("rifle") }, tick: g.tick });
  const minutes = Math.max(0, g.tick - a.tick) / ticksPerMinute;
  a.tick = g.tick;
  for (const kind of ["hand", "rifle"] as const)
    a.tokens[kind] = Math.min(cap(kind), a.tokens[kind] + minutes * size * botFragRules.perSoldierPerMinute[kind]);
  return a;
}

/** Whether a side may throw (or fire) one more frag of this kind now. */
export function fragAllowed(g: Game, store: FragStore, team: Team, kind: FragKind) {
  return allowanceFor(g, store, team).tokens[kind] >= 1;
}

export function spendFrag(g: Game, store: FragStore, team: Team, kind: FragKind) {
  allowanceFor(g, store, team).tokens[kind] -= 1;
}

function unit(a: number, b: number, salt: number) {
  let h = (Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Where a bot actually aims a frag meant for `target`: off in a random
 * direction by a roughly normal miss whose typical size grows with range.
 */
export function scatteredAim<T extends Vec>(g: Game, id: number, from: Vec, target: T, kind: FragKind, aimError: number): T {
  const range = Math.hypot(target.x - from.x, target.z - from.z);
  const { base, share } = botFragRules.scatter[kind];
  const skill = Math.max(0.5, Math.min(2, aimError / botFragRules.regularAim));
  const typical = (base + share * range) * skill;
  // Box-Muller radius: a Rayleigh miss whose median is `typical`.
  const u = Math.max(1e-6, unit(id, g.tick, g.seed ^ 0x51f7));
  const miss = (typical / 1.1774) * Math.sqrt(-2 * Math.log(u));
  const angle = unit(id, g.tick, g.seed ^ 0x2c9d) * Math.PI * 2;
  return { ...target, x: target.x + Math.cos(angle) * miss, z: target.z + Math.sin(angle) * miss };
}
