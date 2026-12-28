// How a statue comes off a falling tower: she tips forward about her feet as
// the jolt reaches her, breaks away, and from there falls as anything does, on
// one curve and turning at one speed, until she lies where the plan has her.
import type { V3 } from "./engine/vec";

export interface StatueStance {
  /** Where her feet are. */
  foot: V3;
  /** Radians over from upright, about x toward +z. */
  lean: number;
}
export const statueRules = {
  /** Seconds after the bang before she stirs, and from then until she breaks away. */
  delay: 0.1,
  tips: 0.45,
  gravity: 9.81,
  /** From her feet to her middle, by weight: her gown is most of her. */
  middle: 2,
};

/** The whole fall from one stance to the other, and the second she strikes. */
export function statueFall(from: StatueStance, to: StatueStance) {
  const { delay, tips, gravity, middle } = statueRules,
    turn = to.lean - from.lean,
    // Her weight's place for feet at `foot`, leaning so far.
    weight = (foot: V3, lean: number): V3 => ({ x: foot.x, y: foot.y + Math.cos(lean) * middle, z: foot.z + Math.sin(lean) * middle }),
    end = weight(to.foot, to.lean);
  // How long she is in the air depends on how fast she was tipping as she
  // broke away, and that on how long she has to turn: a few rounds settle it.
  let air = 1.6,
    spin = 0,
    loose = from.lean,
    start = end,
    down = 0;
  for (let i = 0; i < 8; i++) {
    spin = turn / (tips / 2 + air);
    loose = from.lean + (spin * tips) / 2;
    start = weight(from.foot, loose);
    down = Math.sin(loose) * middle * spin;
    air = (Math.sqrt(down * down + 2 * gravity * Math.max(0, start.y - end.y)) - down) / gravity;
  }
  const lands = delay + tips + air;
  return {
    lands,
    at(seconds: number): StatueStance {
      const t = Math.max(0, seconds - delay);
      if (t <= tips) return { foot: from.foot, lean: from.lean + (spin * t * t) / (2 * tips) };
      if (seconds >= lands) return to;
      const s = t - tips,
        lean = loose + spin * s,
        k = s / air;
      return {
        lean,
        foot: {
          x: start.x + (end.x - start.x) * k,
          y: start.y - down * s - (gravity * s * s) / 2 - Math.cos(lean) * middle,
          z: start.z + (end.z - start.z) * k - Math.sin(lean) * middle,
        },
      };
    },
  };
}
