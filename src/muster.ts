// The player's whistle: call the men round you, form them up on you, and go
// over together.
//
// The first press asks the hive for men (src/ai/call.ts). They come up to a
// line on either side of the player and wait there, low. When most are up,
// or after a while, or when the player presses again, the whistle blows and
// they charge as any whistled charge does (src/charge.ts). His own section is
// with him already and goes too. With too few men about nothing is spent, and
// the player is told so.
import { answerCall, sendCalled } from "./ai/call";
import { blowWhistle, chargeRules, whistleTarget } from "./charge";
import { angleDelta } from "./awareness";
import { blocked, dist, walkSegment } from "./map";
import { objectiveOpen } from "./offensive";
import { sectionOf } from "./section-roster";
import type { Event, Soldier, Team } from "./sim-types";
import type { Command } from "./command";
import type { Vec, V3 } from "./engine/vec";
import type { Game } from "./simulation";

export const musterRules = {
  // Men within this of him may be called, this many in all, and fewer than this won't go.
  reach: 45,
  most: 12,
  few: 3,
  // The line: between men, between ranks, and men to a rank.
  gap: 2.2,
  rankGap: 2.6,
  perRank: 6,
  // On his place.
  arrive: 2.6,
  // The line is drawn again when the player has moved this far.
  follow: 3.5,
  // They go without a second press once this share is up, but not before the
  // player has had a moment to press again, and in any case after this long.
  ready: 0.8,
  soonest: 3 * 30,
  waitTicks: 12 * 30,
  // Men farther than this from him when the whistle blows are left behind.
  strayed: 16,
  // A second press sends them the way he looks, unless he has turned to look at them.
  turned: 1.1,
  // How fast they cover the ground, metres a tick, and the longest they run.
  pace: 5 / 30,
  runTicks: 16 * 30,
  // And how long they fight on for the flag he took them to.
  stayTicks: 35 * 30,
};

export interface Muster {
  leader: number;
  target: Vec;
  startedAt: number;
  // Where the player stood when the line was drawn.
  at: Vec;
  // Each man and his place; his own section keep to him and have none.
  men: { id: number; x?: number; z?: number }[];
}
export type MusterEvent =
  | { type: "muster"; phase: "call"; actor: number; at: V3; men: number[] }
  // Why nobody came: too few near, the whistle not ready again, his hands full, or another player's men forming.
  | { type: "muster"; phase: "refused"; actor: number; why: "few" | "wait" | "other" | "seat"; count: number };

const bearing = (from: Vec, to: Vec) => Math.atan2(to.x - from.x, from.z - to.z);
const standing = (p: Soldier | undefined): p is Soldier => !!p && p.hp > 0 && !p.downed;
const able = (g: Game, q: Soldier) =>
  standing(q) &&
  q.weapon === "serviceRifle" &&
  !g.humanPlayerIds.includes(q.id) &&
  q.assaultId === null &&
  q.tank === undefined &&
  q.sidecar === undefined &&
  q.mountedGun === undefined &&
  !q.charge;

const flagAt = (g: Game, target: Vec) => g.sectors.findIndex((s) => s.x === target.x && s.z === target.z);

/** What the whistle key does for a player. */
export function pressWhistle(g: Game, p: Soldier, aim: { yaw: number; pitch: number }) {
  if (!standing(p) || g.phase !== "playing") return;
  const refuse = (why: "few" | "wait" | "other" | "seat", count: number) =>
    g.emit({ type: "muster", phase: "refused", actor: p.id, why, count });
  if (p.mountedGun !== undefined || p.tank !== undefined) return refuse("seat", 0);
  const forming = g.charges.musters[p.team];
  if (forming) {
    if (forming.leader !== p.id) return refuse("other", 0);
    const now = whistleTarget(g, p, aim.yaw, aim.pitch);
    const turned = Math.abs(angleDelta(bearing(p, forming.target), aim.yaw)) > musterRules.turned;
    return go(g, p, forming, turned ? forming.target : now);
  }
  const wait = g.charges.readyAt[p.team] - g.tick;
  if (wait > 0) return refuse("wait", Math.ceil(wait / 30));
  const target = whistleTarget(g, p, aim.yaw, aim.pitch);
  const own = (g.sections[p.id]?.men ?? [])
    .map((m) => g.players[m.id])
    .filter((q) => able(g, q) && dist(p, q) <= musterRules.reach)
    .map((q) => q.id);
  const others = answerCall(g, p.team, p, flagAt(g, target), g.tactics?.squads ?? [], musterRules.reach, Infinity)
    .filter((id) => able(g, g.players[id]))
    .slice(0, musterRules.most - own.length);
  const men = [...own, ...others];
  if (men.length < musterRules.few) return refuse("few", men.length);
  const muster: Muster = { leader: p.id, target, startedAt: g.tick, at: p, men: men.map((id) => ({ id })) };
  drawLine(g, p, muster, new Set(own));
  g.charges.musters[p.team] = muster;
  for (const id of others) comeUp(g, g.players[id]);
  g.emit({ type: "muster", phase: "call", actor: p.id, at: { x: p.x, y: p.y + 1.6, z: p.z }, men });
}

function comeUp(g: Game, q: Soldier) {
  q.villagePlan = null;
  q.path = [];
  q.nextThink = g.tick + (q.id % 8);
}

// Ranks to the player's left and right, on ground a man can walk to from him:
// in a trench that is along it. Those there is no room for close up on him.
function drawLine(g: Game, p: Soldier, muster: Muster, own: ReadonlySet<number>) {
  muster.at = { x: p.x, z: p.z };
  const heading = bearing(p, muster.target),
    ahead = { x: Math.sin(heading), z: -Math.cos(heading) },
    across = { x: Math.cos(heading), z: Math.sin(heading) };
  const places: Vec[] = [];
  for (let rank = 0; rank < 4 && places.length < muster.men.length; rank++)
    for (let i = 1; i <= musterRules.perRank; i++) {
      const aside = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * musterRules.gap,
        back = rank * musterRules.rankGap;
      const at = { x: p.x + across.x * aside - ahead.x * back, z: p.z + across.z * aside - ahead.z * back };
      if (!blocked(at.x, at.z, 0.5, g.map) && walkSegment(p, at, g.map)) places.push(at);
    }
  // Nearest man to each place, the front rank first.
  const left = muster.men.filter((m) => !own.has(m.id));
  for (const place of places) {
    if (!left.length) break;
    const i = left.reduce((best, m, k) => (dist(g.players[m.id], place) < dist(g.players[left[best].id], place) ? k : best), 0);
    Object.assign(left[i], place);
    left.splice(i, 1);
  }
  for (const m of left) Object.assign(m, { x: p.x, z: p.z });
}

const up = (g: Game, muster: Muster, m: Muster["men"][number]) => {
  const q = g.players[m.id];
  return m.x === undefined
    ? dist(q, g.players[muster.leader]) < musterRules.strayed
    : dist(q, m as Vec) < musterRules.arrive + (m.x === muster.at.x ? 2.5 : 0);
};

/** How many of a line are up, of how many still coming. */
export function musterCount(g: Game, muster: Muster) {
  const men = muster.men.filter((m) => standing(g.players[m.id]));
  return { up: men.filter((m) => up(g, muster, m)).length, all: men.length };
}
/** The line a player is forming, if any. */
export const musterOf = (g: Game, p: Soldier) => {
  const muster = g.charges.musters[p.team];
  return muster?.leader === p.id ? muster : undefined;
};

/** Where a called man is to stand, and whether he is there; null for everyone else. */
export function musterPlace(g: Game, p: Soldier): { at: Vec; there: boolean } | null {
  const muster = g.charges.musters[p.team],
    m = muster?.men.find((m) => m.id === p.id);
  return m?.x === undefined ? null : { at: m as Vec, there: up(g, muster!, m) };
}

/** Called up, he makes for his place before anything else. */
export function musterPart(g: Game, p: Soldier) {
  const place = musterPlace(g, p);
  return place && { goal: place.there ? { x: p.x, z: p.z } : place.at, press: !place.there, over: false };
}

/** Up on the line, he keeps still and low until the whistle; he may still shoot. */
export function waitForWhistle(g: Game, p: Soldier, c: Command) {
  if (!musterPlace(g, p)?.there) return;
  c.x = c.z = 0;
  c.sprint = false;
  c.crouch = true;
  if (p.target >= 0) return;
  c.yaw = bearing(p, g.charges.musters[p.team]!.target);
  p.mode = "Waiting for the whistle";
}

export function advanceMusters(g: Game) {
  for (const team of ["blue", "red"] as Team[]) {
    const muster = g.charges.musters[team];
    if (!muster) continue;
    const p = g.players[muster.leader];
    // Without him to go over with, they go back to their squads.
    if (!standing(p) || !g.humanPlayerIds.includes(p.id) || p.tank !== undefined || g.phase !== "playing") {
      delete g.charges.musters[team];
      continue;
    }
    muster.men = muster.men.filter((m) => able(g, g.players[m.id]));
    if (g.tick % 10 === 0 && dist(p, muster.at) > musterRules.follow) {
      drawLine(g, p, muster, new Set(muster.men.filter((m) => sectionOf(g, m.id)).map((m) => m.id)));
      for (const m of muster.men)
        if (m.x !== undefined) g.players[m.id].nextThink = Math.min(g.players[m.id].nextThink, g.tick + (m.id % 8));
    }
    const count = musterCount(g, muster);
    const waited = g.tick - muster.startedAt;
    if ((waited >= musterRules.soonest && count.up >= count.all * musterRules.ready) || waited >= musterRules.waitTicks)
      go(g, p, muster, muster.target);
  }
}

function go(g: Game, p: Soldier, muster: Muster, target: Vec) {
  delete g.charges.musters[p.team];
  const men = muster.men.map((m) => g.players[m.id]).filter((q) => able(g, q) && dist(p, q) <= musterRules.strayed);
  if (!men.length) {
    g.emit({ type: "muster", phase: "refused", actor: p.id, why: "few", count: 0 });
    return;
  }
  const run = Math.max(chargeRules.durationTicks, Math.min(musterRules.runTicks, dist(p, target) / musterRules.pace));
  blowWhistle(g, p, { yaw: p.yaw, pitch: 0 }, target, { recruits: men, ticks: Math.round(run) });
  const flag = flagAt(g, target);
  if (flag >= 0 && objectiveOpen(g, flag))
    sendCalled(
      g,
      p.team,
      men.map((q) => q.id),
      flag,
      g.tick + musterRules.stayTicks,
    );
}

/** What the player reads of his whistle. */
export function musterNotice(e: Event, listener: Soldier) {
  if (e.type !== "muster" || e.actor !== listener.id) return undefined;
  // While they come up a banner counts them (src/app/hud.ts).
  if (e.phase === "call") return undefined;
  if (e.why === "wait") return `WHISTLE READY IN ${e.count}s`;
  if (e.why === "seat") return "LEAVE YOUR GUN OR TANK FIRST";
  if (e.why === "other") return "YOUR SIDE IS ALREADY FORMING UP";
  return e.count
    ? `ONLY ${e.count} ${e.count === 1 ? "MAN" : "MEN"} NEAR · YOU NEED ${musterRules.few}`
    : "NO MEN NEAR · GET CLOSER TO YOURS";
}
