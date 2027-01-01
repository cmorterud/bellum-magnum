// How a shot, and the working of the action after it, move the weapon the
// player holds. Presentation only, and a pure function of the moment, so a
// frame can be drawn at any time and in any order.
//
// The kick used to jump to full and decay: a twitch. Now the shoulder takes
// it: a couple of hundredths of a second up, then a swing back that carries a
// little past the rest and settles, slow for a rifle, quick for a pistol,
// clipped short for a machine gun whose next round is already coming.
import { weaponDesign } from "./weapon-design";
import type { WeaponKind } from "./weapons";
import { boltMotion } from "./weapons";

type Shooter = { weapon: WeaponKind; weaponId?: string; hp: number; lastShotAt: number; reloadAt: number; recoilShots: number; id: number };
export interface KickSpring {
  attack: number; // seconds to the top of the kick
  decay: number; // per second
  swing: number; // how often it would swing past the rest, a second
}
export const kickSprings: Partial<Record<WeaponKind, KickSpring>> = {
  serviceRifle: { attack: 0.03, decay: 8, swing: 2.4 },
  rifle: { attack: 0.025, decay: 11, swing: 3 },
  shotgun: { attack: 0.035, decay: 7, swing: 2.1 },
  pistol: { attack: 0.02, decay: 12, swing: 3.4 },
  machineGun: { attack: 0.014, decay: 17, swing: 4 },
  smg: { attack: 0.014, decay: 18, swing: 4 },
};
const resting = { back: 0, rise: 0, roll: 0, side: 0 };
/** A number in -1..1 that every shot has of its own. */
const own = (shots: number, salt: number) => {
  const v = Math.sin(shots * 78.233 + salt * 12.9898) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};
/** Down the sights the kick is as high but over twice as soon: the gun is off the man again as the round reaches him. */
export const aimedKick = { swing: 2, decay: 1.5 };
/** `aimed`: 0 at the hip, 1 down the sights. back, rise, roll: shares of the weapon's RecoilFeel. side: -1..1, the way this round throws the muzzle. */
export function viewKick(p: Shooter, tick: number, aimed = 0) {
  const age = (tick - p.lastShotAt) / 30,
    s = kickSprings[p.weapon] ?? kickSprings.rifle!;
  if (p.hp <= 0 || age <= 0 || age > 0.9) return resting;
  const up = Math.sin((Math.min(1, age / s.attack) * Math.PI) / 2),
    after = Math.max(0, age - s.attack),
    decay = s.decay * (1 + (aimedKick.decay - 1) * aimed),
    fall = Math.exp(-decay * after),
    // Eased out to nothing, so it ends without a step.
    end = Math.min(1, (0.9 - age) / 0.3);
  const phase = 2 * Math.PI * s.swing * (1 + (aimedKick.swing - 1) * aimed) * after,
    heft = 1 + 0.14 * own(p.recoilShots, p.id);
  return {
    back: up * Math.exp(-decay * 1.7 * after) * end * heft,
    rise: up * fall * Math.cos(phase) * end * heft,
    // The butt rolls into the shoulder a moment after the shove.
    roll: up * fall * (0.55 * Math.cos(phase) + 0.75 * Math.sin(phase)) * end * heft,
    side: own(p.recoilShots, p.id + 5) * up * fall * end,
  };
}

/** The bolt or slide being worked rocks the weapon: metres and degrees at the hip. */
export function actionRock(p: Shooter, tick: number) {
  const now = boltMotion(p, tick);
  if (!now) return undefined;
  const next = boltMotion(p, tick + 0.5) ?? now,
    // The hand's speed: the shove home jolts harder than the draw back.
    speed = Math.max(-1, Math.min(1, (next.pull - now.pull) * 5));
  if (now.pump)
    return {
      x: 0,
      y: -0.012 * now.pull,
      z: 0.03 * now.pull + 0.012 * speed,
      pitch: 5 * now.pull + 1.6 * speed,
      yaw: 0,
      roll: -6 * now.pull,
    };
  return {
    x: -0.012 * now.reach,
    y: 0.014 * now.reach,
    z: 0.014 * now.pull + 0.012 * speed,
    pitch: 1.5 * now.reach + 2.4 * now.pull + 2 * speed,
    yaw: 2.5 * now.reach,
    // Tipped to the left, the bolt comes up under the hand and the eye.
    roll: 9 * now.reach + 3 * now.lift,
  };
}

/**
 * How far a rifle sinks out of the sights while its bolt is worked (metres): the hand on the bolt
 * otherwise covers the field just as he looks for where his shot went. A straight bolt swings its
 * knob up higher than a bent one, so that rifle sinks deeper.
 */
export const boltDip = (p: Shooter, tick: number, ads: number, knob = weaponDesign(p)?.boltGrip ?? [0, 0, 0]) => {
  const now = boltMotion(p, tick);
  if (!now || now.pump) return 0;
  const turn = ((weaponDesign(p)?.lift ?? 65) * Math.PI) / 180,
    raised = knob[0] * Math.sin(turn) + knob[1] * Math.cos(turn);
  return Math.max(0.05, Math.min(0.15, 0.07 + raised)) * now.reach * ads;
};

/** How far back an automatic's bolt is just after a round, 0..1: its handle runs with it. */
export function boltStroke(p: Pick<Shooter, "weapon" | "hp" | "lastShotAt" | "reloadAt">, tick: number) {
  if ((p.weapon !== "machineGun" && p.weapon !== "smg" && p.weapon !== "rifle") || p.hp <= 0 || p.reloadAt) return 0;
  const t = (tick - p.lastShotAt) / (0.085 * 30);
  return t <= 0 || t >= 1 ? 0 : t < 0.4 ? Math.sin((t / 0.4) * (Math.PI / 2)) : Math.cos(((t - 0.4) / 0.6) * (Math.PI / 2));
}
