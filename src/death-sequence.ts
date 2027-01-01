import type { ViewTone } from "./engine/render/view-filter";
import { limpTicks } from "./downed-pose";
import { deathStyleTicks, type DeathStyle } from "./death-style";

// What the player sees and hears in the seconds after their own death.
// Presentation only: the simulation has already decided the soldier is dead,
// and the redeploy clock runs exactly as before (redeployTicks, 5 s; the
// longest fall's lift is over well before it).
//
//   fall   the eye goes down with the body, in the same time as the death
//          style's fall (src/death-style.ts): forward onto the ground, thrown
//          onto the back, crumpled where he stood, turned by a burst. The head
//          comes to rest on its side (or on the back, looking at the sky), with
//          a small knock as it lands.
//   lie    on the ground, the eye drifts round to where the killing fire came
//          from while the colour drains, the edges close in, the world goes
//          dull and far away and the heart slows.
//   dark   the last beats; the view all but goes out.
//   lift   the eye rises out of the body to look down on where he lies, and
//          the death card has the floor until the redeploy.
//
// All timings are in simulation ticks (30 a second).
export const deathSequenceRules = {
  // The lie ends this long after death (or later, after a long fall).
  lieEnd: 44,
  lieMin: 8,
  darkTicks: 10,
  liftTicks: 20,
  // A soldier already lying down (wounded, prone) has little to fall.
  lowFall: 14,
  // Death card fades in after the fall, over this long.
  cardFade: 8,
  // Heart: racing at the moment of death, slowing to this on the ground.
  heartStart: 118,
  heartEnd: 42,
};

// How the head lands for each style: metres from the feet along the fall,
// pitch while falling and at rest (radians, + up), roll at rest (degrees),
// and turn while falling (radians, signed by side).
// "limp" is a man dying where he lay wounded: his head sinks back and rolls.
// His own eyes go down the same way at a run as from standing.
export type EyeStyle = Exclude<DeathStyle, "pitched"> | "limp";
type Landing = { reach: number; fallPitch: number; restPitch: number; roll: number; turn: number; back: boolean };
export const deathLandings: Record<EyeStyle, Landing> = {
  fall: { reach: 1.3, fallPitch: -0.75, restPitch: -0.06, roll: 70, turn: 0.35, back: false },
  crumple: { reach: 0.55, fallPitch: -0.95, restPitch: -0.1, roll: 74, turn: 0.15, back: false },
  spin: { reach: 1.0, fallPitch: -0.35, restPitch: -0.05, roll: 68, turn: 2.3, back: false },
  thrown: { reach: 2.1, fallPitch: 0.95, restPitch: 0.62, roll: 14, turn: 0.5, back: true },
  sag: { reach: 1.05, fallPitch: -0.45, restPitch: -0.08, roll: 72, turn: 0.25, back: false },
  doubled: { reach: 0.95, fallPitch: -1.05, restPitch: -0.12, roll: 72, turn: 0.2, back: false },
  driven: { reach: 1.6, fallPitch: 0.7, restPitch: 0.42, roll: 10, turn: 0.3, back: true },
  limp: { reach: 0.3, fallPitch: 0.2, restPitch: 0.5, roll: 24, turn: 0.2, back: true },
};

export type DeathPhase = "fall" | "lie" | "dark" | "lift" | "after";

export type DeathFrame = {
  phase: DeathPhase;
  // 0..1 of the way from the living eye to the resting head.
  fall: number;
  // Metres the head bounces up off the ground as it lands.
  knock: number;
  // 0..1 of the way from the resting head up to the view over the body.
  lift: number;
  pitch: number;
  // Degrees about the view axis.
  roll: number;
  // Radians turned while falling, plus share of the turn towards the killer.
  turn: number;
  towardKiller: number;
  // Screen: CSS blur in px, saturation 0..1 (1 = full colour), darkness
  // 0..1 of the closing vignette, red 0..1 of the moment of the hit.
  blur: number;
  saturation: number;
  dark: number;
  red: number;
  // Sound: world muffle 0..1 (src/battle-audio.ts muffle), heart in beats a
  // minute (0 = stopped).
  muffle: number;
  heart: number;
  // The death card's opacity.
  card: number;
  // Set on the one frame span where the head strikes the ground.
  landed: boolean;
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Ticks the fall takes: the style's own fall and lie, so the eye lands as
// the body would; a soldier already low has a short drop.
export function fallTicks(style: EyeStyle, low = false) {
  if (style === "limp") return limpTicks.fall + limpTicks.lie;
  if (low) return deathSequenceRules.lowFall;
  const t = deathStyleTicks[style];
  return t.fall + t.lie;
}

export function deathTimeline(style: EyeStyle, low = false) {
  const r = deathSequenceRules,
    fall = fallTicks(style, low);
  const lie = Math.max(r.lieEnd, fall + r.lieMin),
    dark = lie + r.darkTicks,
    lift = dark + r.liftTicks;
  return { fall, lie, dark, lift };
}

// side: +1 or -1, which cheek the head comes to rest on.
export function deathFrame(style: EyeStyle, age: number, side: 1 | -1, low = false, previousAge = age): DeathFrame {
  const r = deathSequenceRules,
    t = deathTimeline(style, low),
    land = deathLandings[style];
  const a = Math.max(0, age);
  const fall = a >= t.fall ? 1 : fallCurve(style, a / t.fall);
  // Pitch rushes to the falling look, then settles to the resting look.
  const fallP = clamp(a / t.fall);
  const pitchFall =
    fallP < 0.6 ? mix(0, land.fallPitch, smooth(fallP / 0.6)) : mix(land.fallPitch, land.restPitch, smooth((fallP - 0.6) / 0.4));
  const roll = side * land.roll * smooth((fallP - 0.25) / 0.75);
  const turn = side * land.turn * smooth(fallP);
  // The head lands, rebounds a hand's breadth and settles.
  const since = a - t.fall;
  const knock = since >= 0 && since < 8 ? Math.sin((since / 8) * Math.PI) * 0.05 * (1 - since / 8) : 0;
  const landed = previousAge < t.fall && a >= t.fall;
  const lieP = clamp((a - t.fall) / (t.lie - t.fall));
  const darkP = clamp((a - t.lie) / r.darkTicks);
  const liftP = clamp((a - t.dark) / r.liftTicks);
  const phase: DeathPhase = a < t.fall ? "fall" : a < t.lie ? "lie" : a < t.dark ? "dark" : a < t.lift ? "lift" : "after";
  // On the side the eye comes round to the killer; on the back it looks up.
  const towardKiller = land.back ? 0.25 * smooth(lieP) : 0.9 * smooth(lieP);
  // The hit: a flash of red that fades within the fall.
  const red = clamp(1 - a / 20) * 0.75;
  // Blur jolts as the head strikes, then the eyes lose focus.
  const strike = since >= 0 && since < 10 ? (1 - since / 10) * 2.2 : 0;
  const blur =
    phase === "fall"
      ? 1.2 * fallP
      : phase === "lift" || phase === "after"
        ? mix(4.5, 0.8, smooth(liftP))
        : mix(1.4, 4.5, smooth(phase === "lie" ? lieP : 1)) + strike;
  const saturation =
    phase === "fall"
      ? mix(1, 0.6, fallP)
      : phase === "lie"
        ? mix(0.6, 0.18, smooth(lieP))
        : phase === "dark"
          ? 0.12
          : mix(0.12, 0.3, smooth(liftP));
  const dark =
    phase === "fall"
      ? 0.35 * fallP
      : phase === "lie"
        ? mix(0.35, 0.62, smooth(lieP))
        : phase === "dark"
          ? mix(0.62, 0.94, smooth(darkP))
          : mix(0.94, 0.42, smooth(liftP));
  const muffle =
    phase === "fall"
      ? mix(0.15, 0.78, fallP)
      : phase === "lie"
        ? mix(0.78, 0.9, lieP)
        : phase === "dark"
          ? 0.92
          : mix(0.92, 0.55, smooth(liftP));
  // The heart races, slows, and stops as the view goes out.
  const heart =
    phase === "fall"
      ? r.heartStart
      : phase === "lie"
        ? mix(r.heartStart, r.heartEnd + 12, smooth(lieP))
        : phase === "dark"
          ? darkP < 0.75
            ? r.heartEnd
            : 0
          : 0;
  const card = smooth((a - t.fall) / r.cardFade);
  return {
    phase,
    fall,
    knock,
    lift: smooth(liftP),
    pitch: pitchFall,
    roll,
    turn,
    towardKiller,
    blur,
    saturation,
    dark,
    red,
    muffle,
    heart,
    card,
    landed,
  };
}

// The body's drop over the fall: slow at first as the knees give, fastest
// just before the ground. A crumple drops at once; a throw leaves the ground
// first; a sag goes to the knees and pauses before going over.
export function fallCurve(style: EyeStyle, p: number) {
  const t = clamp(p);
  switch (style) {
    case "crumple":
      return 1 - (1 - t) * (1 - t);
    case "thrown":
      return t < 0.25 ? -0.15 * Math.sin(((t / 0.25) * Math.PI) / 2) : -0.15 + 1.15 * ((t - 0.25) / 0.75) ** 2;
    case "sag":
    case "doubled":
      return t < 0.5 ? 0.45 * smooth(t / 0.5) : 0.45 + 0.55 * ((t - 0.5) / 0.5) ** 1.6;
    default:
      return t * t;
  }
}

// Which cheek the head lands on, fixed per life so it doesn't flicker.
export const deathSide = (id: number, life: number): 1 | -1 => (((id * 73856093) ^ (life * 19349663)) & 1 ? 1 : -1);

// `?deathcam=0` keeps the old over-the-shoulder death view, for before/after
// shots.
export const deathSequenceEnabled = () => typeof location === "undefined" || new URLSearchParams(location.search).get("deathcam") !== "0";

// What the view goes through (src/engine/render/view-filter.ts) and the veil for a frame (null = clear).
export function deathScreen(f: DeathFrame | null): { tone?: ViewTone; veil: number; red: number } {
  if (!f) return { veil: 0, red: 0 };
  const tone = { saturate: f.saturation, blur: f.blur > 0.05 ? f.blur : 0, brightness: 1 - f.dark * 0.45 };
  const clear = tone.saturate >= 0.995 && !tone.blur && tone.brightness >= 0.995;
  return { tone: clear ? undefined : tone, veil: f.dark, red: f.red };
}
