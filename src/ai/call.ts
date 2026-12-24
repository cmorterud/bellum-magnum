// A player's whistle calls on the hive (src/muster.ts): which of the side's
// men come to him, and where they fight once they have gone over with him.
//
// The commander knows what every squad is about, so it sends the men it can
// spare: those bound for the same flag or held in reserve first, then the
// nearest. It keeps back a squad holding a flag the enemy is on and one gone
// round by a covered way, and the machine guns that cover the rest.
import type { AiSoldier, AiSquad, AiWorld, Side } from "./world";
import { dist, type Vec } from "../engine/vec";
import { squadDrill } from "./section";

export const callRules = {
  // How many metres nearer than he is a man of a squad on the same errand, or in reserve, counts.
  sameFlag: 12,
  reserve: 8,
};
// Who fights for a flag he was called to, and until when.
export type Called = Record<number, { flag: number; until: number }>;

const boardOf = (g: AiWorld, team: Side) => g.picture?.sides[team]?.board;

/** The men the side sends to a call from `at`, at most `most`, the first to come first. `flag` is where they'll go, or -1. */
export function answerCall(
  g: AiWorld,
  team: Side,
  at: Vec,
  flag: number,
  squads: readonly AiSquad[],
  reach: number,
  most: number,
): number[] {
  const missions = boardOf(g, team)?.missions;
  const worth: { id: number; cost: number }[] = [];
  const consider = (p: AiSoldier | undefined, nearer: number) => {
    if (!p || p.team !== team || p.hp <= 0 || p.downed || g.ai.heavyWeapon(p) || g.ai.spokenFor(p)) return;
    const d = dist(p, at);
    if (d <= reach) worth.push({ id: p.id, cost: d - nearer });
  };
  for (const s of squads) {
    if (s.team !== team || squadDrill(s)?.kind === "coveredWay") continue;
    const m = missions?.[s.id];
    const post = m ?? { kind: s.reserve ? "reserve" : "assault", flag: s.objective };
    if (post.kind === "hold" && post.flag !== flag && g.sectors[post.flag]?.contested) continue;
    const nearer = post.flag === flag ? callRules.sameFlag : post.kind === "reserve" ? callRules.reserve : 0;
    for (const id of s.members) consider(g.players[id], nearer);
  }
  return worth
    .sort((a, b) => a.cost - b.cost || a.id - b.id)
    .slice(0, most)
    .map((w) => w.id);
}

/** They fight on for that flag, whatever their squads are sent to, until this tick. */
export function sendCalled(g: AiWorld, team: Side, men: readonly number[], flag: number, until: number) {
  const board = boardOf(g, team);
  if (!board || flag < 0) return;
  board.called = Object.fromEntries(Object.entries(board.called ?? {}).filter(([, c]) => c.until > g.tick));
  for (const id of men) board.called[id] = { flag, until };
}

/** The flag a called man fights for; undefined for everyone else. */
export function calledFlag(g: AiWorld, p: AiSoldier): number | undefined {
  const called = boardOf(g, p.team)?.called?.[p.id];
  return called && g.tick < called.until && g.sectors[called.flag].owner !== p.team && g.ai.objectiveOpen(called.flag)
    ? called.flag
    : undefined;
}
