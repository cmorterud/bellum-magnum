// How a man's body goes into a reload whose rounds are loaded by hand, from
// the same timing his hand follows (src/rifle-reload.ts). Presentation only.
import { clipBolt } from "./rifle-reload";
import type { reloadMotion } from "./soldier-presentation";
import { smooth } from "./engine/vec";

const window = (t: number, a: number, b: number, c: number, d: number) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));

export interface ReloadWork {
  /** Bent over the gun, 0 to 1. */
  bow: number;
  /** His hand down at the pouch. */
  fetch: number;
  /** His thumb pressing the rounds home. */
  push: number;
  /** The bolt drawn back or driven home. */
  draw: number;
  /** A tube filled round by round: 0 at the pouch, 1 at the breech. */
  stroke?: number;
}

/** Rounds the hand is seen to carry to a tube magazine, and when. */
const tube = { from: 0.2, to: 0.78, rounds: 5 };

export function reloadWork(loading: NonNullable<ReturnType<typeof reloadMotion>>, style?: string): ReloadWork {
  const { progress: t, plan, clip } = loading;
  // Shell by shell he stays bent over it, and each shell is its own trip.
  if (style === "shells")
    return { bow: 1, fetch: Math.max(1 - smooth(t / 0.3), smooth((t - 0.82) / 0.18)), push: window(t, 0.45, 0.56, 0.62, 0.74), draw: 0 };
  const bow = window(t, 0.01, 0.13, 0.86, 1);
  if (plan && clip) {
    const { pull, reach } = clipBolt(plan, t);
    return { bow, fetch: clip.fetch, push: clip.push, draw: pull * reach };
  }
  if (style === "tube" && t > tube.from && t < tube.to) {
    const turn = (((t - tube.from) / (tube.to - tube.from)) * tube.rounds) % 1,
      stroke = smooth(turn * 2) * (1 - smooth((turn - 0.8) * 5));
    return { bow, fetch: 0.55 * (1 - stroke), push: 0.5 * window(turn, 0.45, 0.6, 0.7, 0.85), draw: 0, stroke };
  }
  return { bow, fetch: window(t, 0.2, 0.34, 0.44, 0.58), push: window(t, 0.58, 0.64, 0.68, 0.76), draw: window(t, 0.76, 0.84, 0.88, 0.96) };
}
