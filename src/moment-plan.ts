// What a battlefield says of its one great moment (src/moments.ts): the thing
// its players can bring down or send up, how, and the ground it leaves.
import type { V3, Vec } from "./engine/vec";
import type { Box } from "./map";
import type { Team } from "./sim-types";
import type { Stairway } from "./stairways";

/** New ground, worked out by both ends from the plan alone (src/moment-ground.ts). */
export type MomentGround =
  // A cliff come down: a slope of its earth from `high` at `top` to `low` at `foot`, `half` either side of the line between.
  | { kind: "slide"; top: Vec; foot: Vec; half: number; high: number; low: number }
  // A causeway along x broken in the middle: a path `path` metres either side of
  // its line sinks to `low` halfway, and beside it the ground falls away to `bed`.
  | { kind: "sag"; x: number; z: number; half: number; path: number; side: number; low: number; bed: number };

export interface MomentWords {
  /** After "YOU CAN ...": "FIND THE CHARGE". */
  find: string;
  /** While a man is at it, either way. */
  lighting: string;
  cutting: string;
  /** To his own side, before the seconds left, and to the other. */
  lit: string;
  theirs: string;
  /** To the other side, on the prompt and the mark. */
  cut: string;
  /** Once it is stopped: to the side that did, and to the one that had begun it. */
  saved: string;
  lost: string;
}
export interface MomentPlan {
  /** Also the key it is remembered by once it has happened (DestructionState.fell). */
  id: string;
  /** Who may set the charge while a map is attacked and defended; in the other modes either side may. */
  by: "attacker" | "defender" | "either";
  /** Where a man sets it, with the floor it is on (`y`) where a map has several; red's own firing post, where each side has one. */
  charge: Vec;
  redCharge?: Vec;
  /**
   * On wagons that move (src/rolling-stock.ts): the track that carries `charge` and the danger's
   * `a`, and the one that carries `redCharge` and its `b`. The plan has them where the map stands them.
   */
  rides?: { blue: string; red: string };
  /** Seconds of fighting before anybody can. */
  opens: number;
  /**
   * How soon bots light it where it opens the way and isn't kept for a crisis: seconds
   * from when it can be lit, with no player on their side or with one, who gets the first chance.
   * In an attack they wait for `phase` as well, where its way leads to the flags of that one.
   */
  prompt?: { alone: number; player: number; phase?: number };
  /** Seconds a man holds Interact to light it, and an enemy to put it out. */
  light: number;
  cut: number;
  /** Seconds from lit to the bang. */
  fuse: number;
  /** The damage men's own heavy shells must do to it to bring it about without a charge. */
  strength?: number;
  /** What comes down: every piece whose id starts with this. Nothing else brings it down first. */
  pieces?: string;
  /** Seconds from the bang until it is on the ground, and how it falls (src/render/moment-fall.ts). */
  drop: number;
  fall:
    | { kind: "topple"; foot: Vec; toward: Vec; figure?: string; lies?: string }
    | { kind: "bridge" }
    // A cliff face: what it leaves comes down with it.
    | { kind: "slide" }
    // The mine under the field (MapDefinition.mine, src/mine.ts), and how far round it the wood goes down.
    | { kind: "mine"; fells?: number }
    // Wagons blown to pieces where they stand (src/render/van-burst.ts).
    | { kind: "burst" }
    // The roof of a fort broken through, its rubble a way down (src/fort-breach.ts, src/render/fort-breach.ts).
    | { kind: "breach" }
    // An airship's bombs let go through her floor (src/zeppelin-hatch.ts, src/render/airship-leap.ts).
    | { kind: "bombs" };
  /** What it leaves to fight round. A piece without a baseY lies on the ground. */
  leaves: Box[];
  ground?: MomentGround;
  /** The ways between two floors it opens (src/stairways.ts). */
  ways?: Stairway[];
  /**
   * Whoever stands within `r` of this line dies, as it goes up or as it lands; only with his feet under `below`,
   * where it has one. `also`: a second line, where it goes up in two places.
   */
  danger: { a: Vec; b: Vec; r: number; when: "bang" | "landing"; below?: number; also?: { a: Vec; b: Vec } };
  /** Where the noise and the shaking come from. */
  middle: V3;
  words: {
    /** The thing itself: "THE RAILWAY BRIDGE". */
    name: string;
    /** On the prompts: "BLOW THE BRIDGE". */
    light: string;
    /** To a man in the way: "ON THE BRIDGE". */
    under: string;
    /** When it is over: "THE RAILWAY BRIDGE IS DOWN". */
    done: string;
    /** In the news of who was killed by it. */
    weapon: string;
    /** What is said of working it, where that is no fuse. */
    work?: MomentWords;
  };
}

/** How it stands in this match (src/moments.ts). */
export interface MomentState {
  /** ready: nobody has lit it. lit: the fuse burns. falling: it has gone, and is on its way down. down: over. */
  stage: "ready" | "lit" | "falling" | "down";
  /** The first tick it can be lit. */
  opens: number;
  /** When it goes: while lit, falling and down. */
  at: number;
  /** Who did it, once somebody has, and his side. */
  by: number;
  team: Team | null;
  /** Shelled through: there is no fuse to put out. */
  sure: boolean;
  /** What men's shells have done to it so far. */
  strain: number;
  /** Patches of its new ground opened. */
  opened: number;
}
export type MomentEvent = {
  type: "moment";
  phase: "lit" | "cut" | "groan" | "bang" | "landed";
  actor: number;
  team?: Team;
  at: V3;
};

/** Its clocks go with the match's (src/shift-clocks.ts), and wait while a scene plays. */
export function delayMoment(g: { moment?: MomentState }, ticks: number) {
  const m = g.moment;
  if (!m) return;
  m.opens += ticks;
  if (m.stage === "lit") m.at += ticks;
}
