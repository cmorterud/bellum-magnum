// Last Trench (src/maps/last-trench/): a few players and twenty friends against a horde
// that never stops coming, by night, on Ypres. Nobody wins it: the score is how
// long the players last. This file holds the numbers, what is kept of a run and
// how the battlefield is laid out; src/horde/mode.ts runs it.
//
// The horde is no army of soldiers. A soldier costs far too much to have
// hundreds of, so its dead men are rows in plain arrays (src/horde/crowd.ts)
// that know how to run, climb and claw and nothing else.
import { groundHeight, type Box, type MapDefinition } from "../map";
import { lastTrenchTraits } from "../maps/last-trench/traits";
import type { Vec } from "../engine/vec";
import type { Team } from "../sim-types";

export interface HordeLine {
  name: string;
  /** Where its flag stands, and the fight is centred. */
  x: number;
  z: number;
  /** Where its men stand to shoot; they look toward +x. */
  posts: Vec[];
}
export interface HordePlan {
  /** Players and bots together. */
  friends: number;
  lines: HordeLine[];
}

export const hordeRules = {
  // No run is longer than this.
  longest: 3 * 3600 * 30,
  // The player and twenty more.
  friends: 21,
  // Time to look about and build before the first rush, and between rushes.
  firstQuiet: 25 * 30,
  quiet: 20 * 30,
  // How long a rush lasts, and how much longer each is than the last.
  rush: 45 * 30,
  rushMore: 4 * 30,
  // Nobody new gets up after that; the quiet begins once they are all but gone, or this much later.
  linger: 22 * 30,
  // The dead on their feet at once in the first rush, more in each after it, and the most there can be.
  crowd: 60,
  crowdMore: 56,
  crowdMost: 360,
  // How many get up each second, and how many more in each rush after it.
  rate: 6,
  rateMore: 3.4,
  // In the quiet so many may be on their feet for each rush there has been, and so many a second get up. None: numbered rounds.
  stragglers: 4,
  straggle: 1.2,
  // They get up so many together, more in each rush, and a pack is this wide to either side.
  pack: 12,
  packMore: 5,
  packMost: 44,
  packWide: 11,
  // Each player after the first brings this much more of both.
  perPlayer: 0.15,
  // How far in front of the line they get up, and how far to each side.
  ahead: [94, 110],
  aside: 38,
  // A line is lost when this many are in it, and more than so many for each man still holding, for so long.
  inside: 12,
  insidePerMan: 1.2,
  breakTicks: 5 * 30,
  // ...or at once when this few are left to hold it (never the last line).
  tooFew: 4,
  // A line that has only just been taken up is not given up for want of men until those on their way have come.
  stand: 20 * 30,
  // How long the fallen have to come back in.
  relief: 210,
  // In the trench they have taken the dead slow to this much of their pace for so long: a start for those who run.
  feast: 6 * 30,
  feastPace: 0.6,
  // What counts as in it: so far to either side of its flag, along the front and across.
  reach: { across: 7, along: 27 },
  // The field is no deeper than this: twenty men can hold it.
  depth: 100,
  // Nothing new gets up for this long after a line falls, so that there is time to run.
  mercy: 11 * 30,
  // A flare goes up over the ground in front this often.
  flareEvery: 9 * 30,
  // What everybody has to build with after each rush: sandbags cost one and wire two.
  supplies: 4,
  // What a man can make out in the dark, unlit.
  sight: 24,
};

export type HordePhase = "quiet" | "rush";
/** What is kept of a run, and sent to every page. */
export interface HordeState {
  phase: HordePhase;
  /** The rush that is on or comes next, from 1. */
  rush: number;
  since: number;
  until: number;
  /** When the first rush began: the clock the score is read from. */
  began?: number;
  /** When it was over. */
  ended?: number;
  /** The line being held, from 0, and since when. */
  line: number;
  lineSince: number;
  /** How near the line is to falling, 0 to 1. */
  press: number;
  /** Put down so far, by all, and by each player. */
  felled: number;
  by: Record<number, number>;
  /** On their feet now. */
  up: number;
  /** Until this tick the fallen may come back. */
  relief: number;
  /** The horde as it stands, packed (src/horde/wire.ts). */
  crowd: string;
}
/** How one of them went down: by a round, thrown by a blast, by a blade, or burnt. */
export type FellBy = "shot" | "blast" | "blade" | "fire";
export type HordeEvent =
  | { type: "horde"; phase: "rush"; rush: number }
  | { type: "horde"; phase: "quiet"; rush: number }
  | { type: "horde"; phase: "fallBack"; line: number }
  | { type: "horde"; phase: "over"; ticks: number }
  // One of them was hit and is still coming, or is down. `way` is where the blow came from, as the heading it travelled.
  | { type: "horde"; phase: "hit"; actor: number; at: { x: number; y: number; z: number }; head: boolean }
  | {
      type: "horde";
      phase: "fell";
      actor: number;
      one: number;
      at: { x: number; y: number; z: number };
      yaw: number;
      way: number;
      force: number;
      by: FellBy;
      head: boolean;
    };

/** How long a run has lasted, in ticks. */
export const hordeTicks = (h: HordeState, tick: number) => (h.began === undefined ? 0 : Math.max(0, (h.ended ?? tick) - h.began));

/** "7 min 12 s", as the results and the board of best runs say it. */
export function saidTime(ticks: number) {
  const s = Math.floor(ticks / 30),
    m = Math.floor(s / 60);
  return m ? `${m} min ${s % 60} s` : `${s} s`;
}
export const heldFor = (h: HordeState, tick: number) => saidTime(hordeTicks(h, tick));

/** Players fight for the side that holds the west. */
export const hordeSide: Team = "blue";

// A wall of sandbags across the front, for a line with no trench.
const sandbags = (id: string, x: number, z: number, map: MapDefinition, d = 3.4): Box => ({
  id: `horde-${id}`,
  x,
  z,
  w: 0.7,
  d,
  h: 1.05,
  baseY: Math.min(groundHeight(x, z - d / 2, map), groundHeight(x, z, map), groundHeight(x, z + d / 2, map)) - 0.05,
  kind: "sandbag",
});

/**
 * Ypres by day laid out for it: the British lines one behind another, back to the
 * village on the ridge. The first two are its trenches; the others are walls
 * of sandbags in the open.
 */
export function hordeGround(map: MapDefinition): MapDefinition {
  const lines = lastTrenchTraits.horde!,
    posts = (map.terrain?.firingPositions ?? []).filter((p) => p.team === hordeSide),
    walls: Box[] = [];
  const plan: HordePlan = {
    friends: hordeRules.friends,
    lines: lines.map((l, n) => {
      if (l.walls) {
        const own: Vec[] = [];
        l.walls.forEach(({ x, z }, i) => {
          walls.push(sandbags(`${n}-${i}`, x, z, map));
          for (const side of [-1.1, 0, 1.1]) own.push({ x: x - 0.95, z: z + side });
        });
        return { name: l.name, x: l.x, z: l.z, posts: own };
      }
      const near = posts
        .filter((p) => Math.abs(p.x - l.x) < 9 && Math.abs(p.z - l.z) < 26)
        .sort((a, b) => Math.abs(a.z - l.z) - Math.abs(b.z - l.z))
        .map(({ x, z }) => ({ x, z }));
      return { name: l.name, x: l.x, z: l.z, posts: near };
    }),
  };
  const first = plan.lines[0];
  return {
    ...map,
    scoring: "sectors",
    offensive: undefined,
    ordersLayout: undefined,
    ctfLayout: undefined,
    deployments: undefined,
    mine: undefined,
    moment: undefined,
    nests: undefined,
    homesHeld: undefined,
    flamethrower: false,
    gas: false,
    night: { sight: hordeRules.sight },
    playArea: { width: map.width, depth: hordeRules.depth },
    sectors: plan.lines.map((l, i) => ({ id: "ABCDEF"[i], name: l.name, x: l.x, z: l.z, home: hordeSide })),
    spawn: { ...map.spawn, blue: { x: first.x - 6, z: first.z } },
    boxes: [...map.boxes, ...walls],
    horde: plan,
  };
}
