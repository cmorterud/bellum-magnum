// A week of the shared front made up in the browser (?front=demo), to look at
// it before players have it. The real rules move the line; only the battles are
// invented, about as many as are fought in a day, and the same for everybody.
import type { FrontSource } from "./front-client";
import { partOf } from "./front-place";
import {
  bigPush,
  freshLine,
  frontDay,
  frontParts,
  frontScore,
  frontVersion,
  frontWeek,
  noWins,
  pushed,
  weekStarts,
  winWorth,
  worthAll,
  type FrontPart,
  type FrontReply,
  type FrontSide,
  type PastWeek,
} from "./shared-front";

const winsADay = 48,
  dayMs = 86_400_000,
  // Where people play, and how many of the wins there are the Allies'.
  habits: Record<FrontPart, [share: number, allies: number]> = {
    flanders: [0.16, 0.78],
    artois: [0.1, 0.5],
    somme: [0.34, 0.4],
    champagne: [0.08, 0.8],
    verdun: [0.15, 0.72],
    vosges: [0.09, 0.8],
    east: [0.08, 0.7],
  };

interface Won {
  at: number;
  part: FrontPart;
  side: FrontSide;
}
/** The battles won from `from` to `to`. */
function battles(from: number, to: number): Won[] {
  const won: Won[] = [],
    step = dayMs / winsADay;
  for (let n = Math.ceil(from / step); n * step <= to; n++) {
    let seed = Math.imul(n ^ 0x5bd1e995, 2246822519) >>> 0;
    const roll = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    let pick = roll();
    const part = frontParts.find((p) => (pick -= habits[p][0]) < 0) ?? "somme";
    won.push({ at: n * step, part, side: roll() < habits[part][1] ? "allies" : "germany" });
  }
  return won;
}

export function demoWeek(now: number, own: readonly Won[] = []) {
  const weeks: PastWeek[] = [],
    week = frontWeek(now),
    from = weekStarts(week - 4),
    all = [...battles(from, now), ...own].sort((a, b) => a.at - b.at);
  let line = freshLine(),
    at = week - 4,
    wins = { allies: 0, germany: 0 },
    recent: Won[] = [],
    moved = 0;
  const counts = (when: number) => {
    recent = recent.filter((w) => frontDay(w.at) > frontDay(when) - 7);
    const c = noWins();
    for (const w of recent) c[w.part][w.side]++;
    return c;
  };
  const turn = (to: number) => {
    for (; at < to; at++) {
      weeks.unshift({ week: at, ...frontScore(line) });
      line = freshLine();
      wins = { allies: 0, germany: 0 };
    }
  };
  for (const win of all) {
    turn(frontWeek(win.at));
    const km = winWorth(win.part, win.side, counts(win.at), bigPush(win.at)),
      after = pushed(line[win.part], win.side, km, win.at);
    line[win.part] = after.part;
    moved = after.moved;
    wins[win.side]++;
    recent.push(win);
  }
  turn(week);
  const push = bigPush(now);
  const reply: FrontReply = { v: frontVersion, at: now, week, line, push, worth: worthAll(counts(now), push), wins, past: weeks };
  return { reply, moved };
}

export function demoFront(): FrontSource {
  const own: Won[] = [];
  return {
    read: async () => demoWeek(Date.now(), own).reply,
    async win(map, side) {
      const part = partOf({ id: map });
      if (!part) return undefined;
      const now = Date.now();
      own.push({ at: now, part, side });
      const { reply, moved } = demoWeek(now, own);
      return { ...reply, won: { part, side, km: moved } };
    },
  };
}
