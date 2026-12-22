// How a soldier stands when he is not walking: at ease with his weight on one
// leg, braced behind the rifle with the left foot leading, or down on his right
// knee. Presentation only: where the boots are put, how far the hips and chest
// are turned off the target, and how the body settles. The planted-foot
// contacts (src/foot-placement.ts) step the boots from one stance to the next.
// Angles are degrees, + to the soldier's right.
import { footRules, type FootHome } from "./foot-placement";

export const stanceRules = {
  // How quickly the body settles into a stance (1/s).
  rate: 9,
  // Braced: the left boot ahead and the right behind (m), wider than the
  // hips, the hips and chest turned off the target to the right.
  ahead: 0.18,
  behind: 0.16,
  wide: 0.02,
  hips: 34,
  chest: 24,
  leftToe: -16,
  rightToe: 22,
  // Weight forward over the leading leg, and bent into the stock.
  lean: 5,
  // Bent over and lower in the knees, the rifle comes up this much against the
  // chest, so the muzzle stays where the shots leave it.
  rifleUp: 0.12,
  // Kneeling: the left boot out in front, the right toes down behind under
  // the haunch, its heel up.
  kneelAhead: 0.36,
  kneelBehind: 0.36,
  kneelHips: 24,
  kneelHeel: 62,
  kneelRaise: 0.055,
  // At ease: the idle leg set a little forward with its toe turned out, the
  // hip riding up over the standing leg.
  easeAhead: 0.1,
  easeToe: 24,
  standToe: 9,
  easeShift: 0.032,
  easeRoll: 3.4,
  // Seconds before he changes legs.
  easeFor: 13,
  // How much of its length a leg is let out to: soft knees when braced.
  easeReach: 0.992,
  bracedReach: 0.982,
};
export type Stance = {
  // 0..1: braced to fire, down on one knee; -1..1 which leg has the weight.
  braced: number;
  kneel: number;
  weight: number;
};
const hash = (a: number) => {
  const s = Math.sin(a * 127.1 + 31.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Eases him into the stance he should be in; a soldier just put on the field (no stance yet) starts in it. */
export function advanceStance(
  s: Stance | undefined,
  id: number,
  seconds: number,
  still: boolean,
  braced: boolean,
  crouched: boolean,
  dt: number,
): Stance {
  const k = s ? 1 - Math.exp(-stanceRules.rate * Math.max(0, dt)) : 1,
    turn = Math.floor(seconds / (stanceRules.easeFor * (0.8 + 0.5 * hash(id))) + hash(id + 0.5) * 9),
    leg = (turn + id) % 2 ? 1 : -1;
  s ??= { braced: 0, kneel: 0, weight: 0 };
  s.braced += ((still && braced ? 1 : 0) - s.braced) * k;
  s.kneel += ((still && crouched ? 1 : 0) - s.kneel) * k;
  s.weight += ((still && !braced && !crouched ? leg : 0) - s.weight) * (k === 1 ? 1 : k * 0.45);
  return s;
}

/** Hips and chest turned off the target, body lean, the rifle raised against it, sideways shift and hip roll. */
export function stanceBody(s: Stance) {
  const r = stanceRules,
    braced = s.braced;
  return {
    hips: r.hips * braced * (1 - s.kneel) + r.kneelHips * s.kneel,
    chest: r.chest * braced,
    lean: r.lean * braced,
    rifleUp: r.rifleUp * braced * (1 - 0.45 * s.kneel),
    shift: r.easeShift * s.weight,
    roll: r.easeRoll * s.weight,
  };
}

const homes: [FootHome, FootHome] = [
  { side: 0, ahead: 0, toe: 0, heel: 0, raise: 0 },
  { side: 0, ahead: 0, toe: 0, heel: 0, raise: 0 },
];
/** Where each boot belongs, left then right, in the frame the hips face. The stance asked for, not the eased one: a boot steps once, to the end. */
export function stanceFeet(braced: boolean, kneeling: boolean, weight: number): [FootHome, FootHome] {
  const r = stanceRules;
  for (let i = 0; i < 2; i++) {
    const home = homes[i],
      side = i ? 1 : -1,
      idle = side * weight < 0;
    home.side = side * footRules.hip;
    home.heel = home.raise = 0;
    if (kneeling) {
      home.ahead = i ? -r.kneelBehind : r.kneelAhead;
      home.toe = i ? 6 : -12;
      home.side += i ? 0.02 : -0.03;
      if (i) {
        home.heel = r.kneelHeel;
        home.raise = r.kneelRaise;
      }
    } else if (braced) {
      home.ahead = i ? -r.behind : r.ahead;
      home.toe = i ? r.rightToe : r.leftToe;
      home.side += side * r.wide;
    } else {
      home.ahead = idle ? r.easeAhead : -0.02;
      home.toe = side * (idle ? r.easeToe : r.standToe);
      home.side += idle ? side * 0.02 : -side * 0.02;
    }
  }
  return homes;
}

/** How far the hips sink so that both legs reach their boots with that much bend left in the knees. */
export function stanceSink(s: Stance, home: readonly FootHome[], hipHeight: number) {
  const r = stanceRules,
    legs = (footRules.thigh + footRules.calf) * (r.easeReach + (r.bracedReach - r.easeReach) * s.braced),
    reach = Math.max(Math.abs(home[0].ahead), Math.abs(home[1].ahead));
  return Math.max(0, hipHeight - Math.sqrt(Math.max(0, legs * legs - reach * reach))) * (1 - s.kneel);
}
