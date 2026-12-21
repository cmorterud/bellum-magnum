// A side with no human player sends one rifleman up to an observation post
// (src/observation-posts.ts) to watch for the guns. Map-agnostic: the posts
// come from map data. At the post he keeps low, glasses up (Command.observing,
// so his lenses glint and enemy spotters call on him first) and calls fire as
// any bot spotter does (src/artillery.ts botArtilleryTarget), with the post's
// longer reach and tighter lay. A player gets the same from the same posts.
import { observerPost, sidePosts, teamHasHuman } from "./artillery";
import { carriedFlag } from "./ctf";
import { dist } from "./map";
import { opRules } from "./observation-posts";
import type { Command } from "./command";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";

export const botObserverRules = {
  // How often each side's observer is chosen again.
  rosterTicks: 5 * 30,
  // A rifleman this far from a post is not sent for it.
  callUp: 150,
  // Small fights can't spare a man, and the opening rush goes in whole: the
  // observer is only sent up on a side this big, after this long.
  sideAtLeast: 12,
  fromTick: 40 * 30,
  // A man with no route to any post (a reserve trench a parapet away from
  // it) is passed over this long, and another sent.
  refusedTicks: 60 * 30,
};

type Roster = { tick: number; bot: Partial<Record<Team, number>>; refused: Map<number, number> };
const rosters = new WeakMap<Game, Roster>();

function eligible(g: Game, q: Soldier, r: Roster) {
  return (
    g.tick >= (r.refused.get(q.id) ?? -Infinity) &&
    q.hp > 0 &&
    !q.downed &&
    q.loadout === "rifleman" &&
    q.tank === undefined &&
    q.mountedGun === undefined &&
    q.sidecar === undefined &&
    !g.humanPlayerIds.includes(q.id) &&
    !carriedFlag(g, q)
  );
}

function roster(g: Game) {
  let r = rosters.get(g);
  if (!r) rosters.set(g, (r = { tick: -Infinity, bot: {}, refused: new Map() }));
  if (g.tick - r.tick < botObserverRules.rosterTicks) return r.bot;
  r.tick = g.tick;
  for (const team of ["blue", "red"] as const) {
    const posts = g.artillery.enabled && g.map.artillery !== false ? sidePosts(g, team) : [];
    const kept = r.bot[team] !== undefined ? g.players[r.bot[team]!] : undefined;
    const side = g.players.filter((q) => q.team === team);
    const anyone = side[0];
    if (
      !posts.length ||
      !anyone ||
      side.length < botObserverRules.sideAtLeast ||
      g.tick < botObserverRules.fromTick ||
      teamHasHuman(g, anyone)
    ) {
      delete r.bot[team];
      continue;
    }
    const near = (q: Soldier) => Math.min(...posts.map((o) => dist(o, q)));
    if (kept && eligible(g, kept, r) && near(kept) <= botObserverRules.callUp) continue;
    let best: Soldier | undefined,
      bestD = botObserverRules.callUp;
    for (const q of g.players) {
      if (q.team !== team || !eligible(g, q, r)) continue;
      const d = near(q);
      if (d < bestD) {
        best = q;
        bestD = d;
      }
    }
    if (best) r.bot[team] = best.id;
    else delete r.bot[team];
  }
  return r.bot;
}

// Where the side's observer is going: his nearest post. Used as the route goal
// by the bot's own movement (src/bot-brain.ts chooseBotCommand).
export function observerGoal(g: Game, p: Soldier): Vec | undefined {
  // A man in a fight finishes it first.
  if (p.target >= 0 || roster(g)[p.team] !== p.id) return undefined;
  const posts = sidePosts(g, p.team);
  let best: Vec | undefined;
  for (const o of posts) if (!best || dist(o, p) < dist(best, p)) best = o;
  // At the post: no more walking.
  return best && dist(best, p) > opRules.reach * 0.6 ? { x: best.x, z: best.z } : undefined;
}

// No route reaches his post: stand him down and choose again at once.
export function observerUnroutable(g: Game, p: Soldier) {
  const r = rosters.get(g);
  if (!r || r.bot[p.team] !== p.id) return;
  r.refused.set(p.id, g.tick + botObserverRules.refusedTicks);
  delete r.bot[p.team];
  r.tick = -Infinity;
}

// At his post the observer stops, keeps low and watches.
export function observerBotCommand(g: Game, p: Soldier, c: Command): Command {
  if (roster(g)[p.team] !== p.id || !observerPost(g, p) || c.fire) return c;
  return { ...c, x: 0, z: 0, sprint: false, crouch: true, observing: true };
}
