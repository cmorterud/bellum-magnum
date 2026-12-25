// The trench club in the hand: where the fist goes and which way the head
// points through one swing, over the shoulder, across and down, and back.
// Presentation only; who it hits and when is src/melee.ts. Points are metres
// from the eye for the player's own view, or from the chest for a figure.
import type { MeleeAttack } from "./melee";
import type { V3 } from "./engine/vec";

type Path = { rest: V3; raised: V3; struck: V3 };
export const clubPaths: Record<"view" | "figure", Path> = {
  view: { rest: { x: 0.3, y: -0.5, z: -0.3 }, raised: { x: 0.31, y: 0.03, z: -0.38 }, struck: { x: -0.1, y: -0.2, z: -0.52 } },
  figure: { rest: { x: 0.3, y: 0, z: -0.15 }, raised: { x: 0.46, y: 0.72, z: 0.02 }, struck: { x: -0.05, y: 0.22, z: -0.5 } },
};
const pointing = { rest: { x: 0.1, y: 0.6, z: -0.8 }, raised: { x: 0.3, y: 0.9, z: 0.3 }, over: { x: 0, y: 0.6, z: -0.8 } };
const struckPointing = { x: -0.75, y: -0.15, z: -0.65 };

// The knife of a takedown: held low, drawn back, and driven in at arm's length, point first.
export const knifePaths: Record<keyof typeof clubPaths, Path> = {
  view: { rest: { x: 0.3, y: -0.45, z: -0.25 }, raised: { x: 0.33, y: -0.12, z: -0.27 }, struck: { x: 0.03, y: -0.13, z: -0.66 } },
  figure: { rest: { x: 0.28, y: 0, z: -0.12 }, raised: { x: 0.42, y: 0.32, z: 0.02 }, struck: { x: 0.02, y: 0.34, z: -0.6 } },
};
const knifePointing = {
  rest: { x: 0, y: 0.3, z: -0.95 },
  raised: { x: -0.15, y: 0.12, z: -0.95 },
  struck: { x: -0.25, y: -0.1, z: -0.95 },
};

const ease = (v: number) => {
  v = Math.max(0, Math.min(1, v));
  return v * v * (3 - 2 * v);
};
const mix = (a: V3, b: V3, t: number): V3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

export interface ClubSwing {
  hand: V3;
  // Unit vector from the fist to the club's head.
  toward: V3;
  // 0 to 1: how far the gun has given way to the club.
  ready: number;
  // 0 to 1 through the blow itself, and the jolt of one that lands.
  sweep: number;
  jolt: number;
  knife?: boolean;
}

// In his fist all the time (Soldier.slung): where the fist rests, and which way the head points from it.
const carried: Record<keyof typeof clubPaths, V3> = { view: { x: 0.29, y: -0.34, z: -0.47 }, figure: { x: 0.3, y: 0.02, z: -0.22 } };
const carriedPointing = { x: -0.12, y: 0.72, z: -0.68 };
/** The club of a man who carries it in his hand, through a swing and between them. */
export function clubCarried(a: MeleeAttack | null | undefined, tick: number, view: keyof typeof clubPaths): ClubSwing {
  const swing = a ? clubSwing(a, tick, view) : null,
    rest = carried[view],
    n = Math.hypot(carriedPointing.x, carriedPointing.y, carriedPointing.z);
  const toward = { x: carriedPointing.x / n, y: carriedPointing.y / n, z: carriedPointing.z / n };
  if (!swing) return { hand: rest, toward, ready: 1, sweep: 0, jolt: 0 };
  // Out of the carry and back into it, instead of from the belt.
  const t = swing.ready;
  return { ...swing, hand: mix(rest, swing.hand, t), toward: mix(toward, swing.toward, t), ready: 1 };
}

export function clubSwing(a: MeleeAttack, tick: number, view: keyof typeof clubPaths): ClubSwing | null {
  const knife = a.kind === "takedown";
  if (a.kind !== "club" && !knife) return null;
  const age = tick - a.startTick,
    hit = a.strikeTick - a.startTick,
    end = a.endTick - a.startTick;
  if (age < 0 || age > end) return null;
  const path = (knife ? knifePaths : clubPaths)[view];
  const raise = ease(age / Math.max(1, hit - 2)),
    // The head is level with the man at the strike and carries on through him.
    sweep = ease((age - (hit - 2.5)) / 5),
    back = ease((age - hit - 5) / Math.max(1, end - hit - 5));
  const hand = mix(mix(mix(path.rest, path.raised, raise), path.struck, sweep), path.rest, back);
  // Out and round rather than straight through the chest.
  if (!knife) hand.z -= Math.sin(Math.PI * sweep) * 0.1 * (1 - back);
  const up = mix(pointing.rest, pointing.raised, raise);
  const down = sweep < 0.5 ? mix(up, pointing.over, sweep * 2) : mix(pointing.over, struckPointing, sweep * 2 - 1);
  const point = knife ? mix(mix(knifePointing.rest, knifePointing.raised, raise), knifePointing.struck, sweep) : down;
  const toward = mix(point, knife ? knifePointing.rest : pointing.rest, back),
    n = Math.hypot(toward.x, toward.y, toward.z) || 1;
  return {
    hand,
    toward: { x: toward.x / n, y: toward.y / n, z: toward.z / n },
    ready: ease(age / 3) * (1 - back),
    sweep: sweep * (1 - back),
    ...(knife ? { knife } : {}),
    jolt: a.landed && tick >= a.strikeTick ? Math.exp(-(tick - a.strikeTick) / 3) : 0,
  };
}
