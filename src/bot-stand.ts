// A defender told off to a place in his flag's line (src/ai/stand.ts) goes to
// it and keeps it, as he would a post he had picked for himself
// (src/village-tactics.ts), so all that a man at a post does, he does there.
import { standingTo, standPlace } from "./ai/stand";
import { storming, stormPoint } from "./ai/storm";
import { goingOver, wavePlace } from "./ai/wave";
import { perceivedArtillery } from "./artillery";
import { idle, type Command } from "./command";
import { canLieDown } from "./crouch";
import type { Vec } from "./engine/vec";
import { searchWork } from "./engine/nav/search";
import { dist } from "./map";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { turnToward } from "./awareness";
import { squadOf } from "./squads";
import { villageReplanRules } from "./village-tactics";

// Standing on his place.
const there = 1.5;
// This near it, he runs on to it through falling shells.
const nearly = 14;
// Shelled, he gets up only for an enemy this near.
const onHim = 14;
// and stays down this long after the last burst near him, long enough for men who follow the shells in to be on him.
const shakenTicks = 4 * 30;
const lowUntil = new WeakMap<Soldier, number>();
const unreachable = new WeakMap<Soldier, { x: number; z: number; until: number }>();

/** True while he has a place in the line, with his way to it. */
export function planStandMove(g: Game, p: Soldier, route: (a: Vec, b: Vec) => Vec[]): boolean {
  const place = standPlace(g, p),
    old = p.villagePlan;
  const no = unreachable.get(p);
  if (!place || (no && no.x === place.at.x && no.z === place.at.z && g.tick < no.until)) {
    // Off the line he picks for himself again.
    if (old?.stand) old.until = 0;
    return false;
  }
  const at = place.at,
    kept = old?.stand && old.goal.x === at.x && old.goal.z === at.z;
  if (kept && (p.path.length || dist(p, at) < 1.2)) return true;
  // Route searches are shared out like any other new post's.
  if (g.scheduler.used(g.tick, "villageReplan") >= villageReplanRules.nodesPerTick) return !!kept;
  const before = searchWork.expanded,
    path = dist(p, at) < 1 ? [] : route(p, at);
  g.scheduler.charge(g.tick, "villageReplan", searchWork.expanded - before);
  if (!path.length && dist(p, at) >= 1) {
    unreachable.set(p, { x: at.x, z: at.z, until: g.tick + 600 });
    return false;
  }
  p.path = path;
  p.villagePlan = {
    objective: p.objective,
    goal: { x: at.x, z: at.z },
    approach: null,
    capture: false,
    cover: 1,
    until: Infinity,
    revision: g.map.destruction?.revision ?? 0,
    progress: { x: p.x, z: p.z },
    progressAt: g.tick,
    madeAt: g.tick,
    stand: true,
  };
  return true;
}

// His place in a line, a defender's or that of a wave or a storm still forming: whether he is on it, or nearly.
function placeInLine(g: Game, p: Soldier): { there: boolean; near: boolean } | null {
  const place = p.villagePlan?.stand
    ? { at: p.villagePlan.goal, there: dist(p, p.villagePlan.goal) <= there }
    : g.tactics && !g.ctf
      ? (stormPoint(g, p, squadOf(g, p)) ?? wavePlace(g, p))
      : null;
  return place && { there: place.there, near: place.there || dist(p, place.at) < nearly };
}

/**
 * Whether shells falling near don't send him running: he is on his place or nearly, or has gone over. One still on
 * his way up takes shelter like anyone, so shells on the way hold up the men who come to fill a line.
 */
export const keepsPlace = (g: Game, p: Soldier) => goingOver(g, p) || storming(g, p, squadOf(g, p)) || !!placeInLine(g, p)?.near;

/** Shells falling near a man on his place: he gets down where he is until they stop, and shoots only at an enemy who is on him. */
export function lieLow(g: Game, p: Soldier): Command | null {
  if (!placeInLine(g, p)?.there) return null;
  if (perceivedArtillery(g, p, p.team)) lowUntil.set(p, g.tick + shakenTicks);
  else if (g.tick >= (lowUntil.get(p) ?? 0)) return null;
  const enemy = p.target >= 0 ? g.players[p.target] : undefined;
  if (enemy && dist(p, enemy) < onHim) return null;
  p.mode = "Lying low";
  return { ...idle(), yaw: p.yaw, pitch: 0, crouch: true, prone: canLieDown(p), reload: p.ammo < 3 };
}

/** On his place he watches the enemy's side, and at the enemy's whistle gets up to his cover with his rifle ready. */
export function standReady(g: Game, p: Soldier, c: Command, fighting: boolean) {
  if (!p.villagePlan?.stand || fighting || p.reloadAt || c.reload) return;
  const place = standPlace(g, p);
  if (!place || dist(p, place.at) > there) return;
  const to = Math.atan2(place.facing.x, -place.facing.z);
  if (standingTo(g, p)) {
    c.x = c.z = 0;
    c.sprint = c.crouch = c.prone = false;
    c.aim = true;
    c.yaw = turnToward(p.yaw, to, 0.08);
    p.mode = "Standing to";
  } else if (p.mode === "Sheltering" || p.mode === "Covering approach") c.yaw = turnToward(p.yaw, to, 0.05);
}
