// How the player's hands lie on each gun made in Blender. There is one hand
// (art/hands.py); what differs from gun to gun is how it is turned and how far
// each finger closes, worked out from the gun's own shape by `npm run holds`
// (tools/gun-holds.ts) and read here from src/gun-holds.json.
import type { Bend } from "./view-hand";
import holds from "./gun-holds.json";

type V = readonly [number, number, number];
/** Twelve finger angles, how four fingers lean, the thumb's three bones and its nail, then in the gun's frame the wrist and the hand's x and y. */
export type GunHoldNumbers = number[];
export interface GunHold {
  bend: Bend;
  /** The wrist in the gun's own frame. */
  wrist: V;
  /** The hand's axes there, as src/view-hand.ts has them. */
  x: V;
  y: V;
  z: V;
}

const round = (n: number, by: number) => Math.round(n * by) / by;
export const packHold = ({ bend, wrist, x, y }: GunHold): GunHoldNumbers => [
  ...bend.fingers.flat().map(Math.round),
  ...bend.lean!.map(Math.round),
  ...[...bend.thumb.flat(), ...bend.nail!].map((n) => round(n, 100)),
  ...wrist.map((n) => round(n, 1e4)),
  ...[...x, ...y].map((n) => round(n, 1000)),
];
export function unpackHold(n: GunHoldNumbers): GunHold {
  const at = (i: number): V => [n[i], n[i + 1], n[i + 2]],
    x = at(31),
    y = at(34);
  return {
    bend: {
      fingers: [at(0), at(3), at(6), at(9)],
      lean: [n[12], n[13], n[14], n[15]],
      thumb: [at(16), at(19), at(22)],
      nail: at(25),
    },
    wrist: at(28),
    x,
    y,
    z: [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]],
  };
}
const all = holds as Record<string, { left?: GunHoldNumbers; right?: GunHoldNumbers }>;
export function gunHold(file: string, side: "left" | "right"): GunHold | undefined {
  const numbers = all[file]?.[side];
  return numbers && unpackHold(numbers);
}
