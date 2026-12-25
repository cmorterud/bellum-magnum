// How a burnt airship comes down once her back has broken: two halves folded
// up from the middle, the end that burnt first the lower, gathering speed.
// Pure figures by the clock, for the drawing (src/render/airship-burning.ts)
// and for the eye of a man hanging beside her (src/app/frame.ts).
import type { V3 } from "./engine/vec";
import { hullRadius, zeppelinHull } from "./zeppelin-map";

/** Hit points of the pieces of her that only the mission lets fall: nothing a man carries breaks them. */
export const shipsOwn = 1e6;

export const wreckRules = {
  // How fast she gathers way, metres a second each second, and the most she makes of it.
  gather: 2.6,
  fastest: 15,
  // Degrees each half folds up from the break, and in about how many seconds.
  fold: 34,
  folding: 2.6,
  // Degrees she comes to hang by the burnt end.
  hang: 24,
  hanging: 6,
  // Metres a second the halves part.
  part: 0.7,
};

export interface WreckHalf extends V3 {
  /** Which half: -1 the stern's, 1 the bow's. It hinges where they met, on her axis. */
  side: -1 | 1;
  /** Turned about z, degrees. */
  turn: number;
}
const eased = (t: number, over: number) => 1 - Math.exp(-Math.max(0, t) / over);

/** Where a half hangs `t` seconds after she broke; `way` is the way the fire ran along her. */
export function wreckHalf(side: -1 | 1, t: number, way: number): WreckHalf {
  const R = wreckRules,
    s = Math.max(0, t),
    full = R.fastest / R.gather;
  const fallen = s < full ? (R.gather * s * s) / 2 : R.fastest * (s - full / 2);
  return {
    side,
    x: side * R.part * s,
    y: zeppelinHull.axis - fallen,
    z: 0,
    // The fire ran towards `way`, so that end is the one she still hangs by.
    turn: side * R.fold * eased(s, R.folding) + way * R.hang * eased(s - 0.5, R.hanging),
  };
}
/** A place on that half, given along her from the break and up from her axis. */
export function onWreck(h: WreckHalf, along: number, up: number): V3 {
  const a = (h.turn * Math.PI) / 180,
    x = h.side * along;
  return { x: h.x + x * Math.cos(a) - up * Math.sin(a), y: h.y + x * Math.sin(a) + up * Math.cos(a), z: h.z };
}
/** The fires on a half, bow or stern, `t` seconds after she broke. */
export const wreckFires = (h: WreckHalf): (V3 & { size: number })[] =>
  [5, 17, 30, 44, 58].map((along) => {
    const r = hullRadius(along);
    return { ...onWreck(h, along, r * 0.5), size: r / zeppelinHull.radius };
  });
