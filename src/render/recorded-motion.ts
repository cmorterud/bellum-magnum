// Lays a stride recorded from a person (src/recorded-gait.ts) over the drawn
// one, for a man on his feet who goes ahead. Crouching, wading, deep
// mud, backing off and going sideways keep the gait they have.
//
// The recordings are fetched apart from the game; until they arrive, and with
// `?motion=drawn`, soldiers keep the drawn stride throughout.
import type { FootRoll, GaitBody } from "../locomotion-pose";
import type { RecordedStride, StandingSteps } from "../foot-placement";
import { footRules, gaitFrequency } from "../foot-placement";
import type { GaitShape } from "../ground-gait";
import { readStep, recordedGait, strideLength, type GaitClips, type StepClips } from "../recorded-gait";
import type { SoldierRig } from "./shared";

export type RecordedMotion = {
  /** 0 the drawn stride alone, 1 the recorded one alone. */
  weight: number;
  /** Metres a second, eased. */
  pace: number;
  /** Metres in one cycle of the stride he is using, both together. */
  length: number;
  lean: number;
  boots: [RecordedBoot, RecordedBoot];
  /** Each boot's turn and height as last drawn, let go gently when he stops. */
  held: [FootRoll, FootRoll];
};
/** All that is fetched when recorded movement is on. */
export type RecordedMoves = { strides: GaitClips; steps: StandingSteps & { clips: StepClips } };
// He has less time to turn than the people who were recorded: a soldier's aim whips round.
const hurry = 0.6;
export const standingSteps = (clips: StepClips): RecordedMoves["steps"] => ({
  clips,
  seconds: (turning) => clips[turning ? "turn" : "close"].seconds * hurry,
  at: (turning, t) => {
    const clip = clips[turning ? "turn" : "close"];
    return {
      progress: readStep(clip, "progress", t),
      turn: readStep(clip, "turn", t),
      raise: readStep(clip, "raise", t),
      pitch: readStep(clip, "pitch", t),
    };
  },
});
type RecordedBoot = RecordedStride & { raise: number; pitch: number };
const boot = (): RecordedBoot => ({ weight: 0, length: 1, duty: 0.5, land: 0.25, width: 1, progress: 0, raise: 0, pitch: 0 });

const flatBoot = (): FootRoll => ({ pitch: 0, raise: 0, back: 0 });

/** Eases him into or out of the recorded stride; gives nothing while there is none to use. */
export function advanceRecorded(clips: GaitClips | undefined, rig: SoldierRig, speed: number, shape: GaitShape, dt: number) {
  if (!clips) return undefined;
  const state = (rig.recorded ??= { weight: 0, pace: 0, length: 1, lean: 0, boots: [boot(), boot()], held: [flatBoot(), flatBoot()] });
  const straight = Math.max(0, Math.min(1, (rig.forward - 0.5) / 0.35)),
    target = rig.alive && rig.motion > 0.06 ? straight * (1 - rig.crouch) * (1 - shape.wade) * (1 - 0.7 * shape.mud) : 0;
  state.weight += (target - state.weight) * (1 - Math.exp(-10 * dt));
  if (state.weight < 0.002) state.weight = 0;
  state.pace += (speed - state.pace) * (1 - Math.exp(-12 * dt));
  const own = (Math.PI * 2) / (gaitFrequency(rig.motion, rig.sprint, rig.crouch) * rig.style.cadence * shape.cadence);
  const taken = strideLength(clips, state.pace) / rig.style.cadence;
  state.length = own + (taken - own) * state.weight;
  return state;
}

/** Pelvis and chest at this point of the stride, and what the boots need to land in step. */
export function layBody(clips: GaitClips, body: GaitBody, rig: SoldierRig) {
  const state = rig.recorded!,
    w = state.weight;
  if (w <= 0) {
    state.boots[0].weight = state.boots[1].weight = 0;
    return;
  }
  const from = recordedGait(clips, state.pace, rig.phase);
  state.lean = from.lean;
  body.bob += (from.bob - body.bob) * w;
  body.sway += (from.sway - body.sway) * w;
  body.roll += (from.roll - body.roll) * w;
  body.hipYaw += (from.hipYaw - body.hipYaw) * w;
  body.chestYaw += (from.chestYaw - body.chestYaw) * w;
  body.chestRoll += (from.chestRoll - body.chestRoll) * w;
  body.chestPitch += (from.chestPitch - body.chestPitch) * w;
  for (let i = 0; i < 2; i++) {
    // The right leg is half a cycle behind the left; the stride itself is the same.
    if (i) recordedGait(clips, state.pace, rig.phase + Math.PI, true);
    const own = state.boots[i];
    own.weight = w;
    own.length = from.length / rig.style.cadence;
    own.duty = from.duty;
    own.land = from.land;
    own.width = from.width;
    own.progress = from.progress;
    own.raise = from.raise;
    own.pitch = from.pitch;
  }
}

/** The boot's turn from heel to toe and its height, over where the ground has it. */
export function layBoot(roll: FootRoll, state: RecordedMotion, side: number, down: boolean) {
  const own = state.boots[side],
    w = own.weight;
  roll.pitch += (own.pitch - roll.pitch) * w;
  roll.raise += (Math.max(0, own.raise) - roll.raise) * w;
  // On the ground the ankle still rides forward over the ball of the foot.
  roll.back += ((down ? -own.progress * own.length : 0) - roll.back) * w;
  const held = state.held[side];
  held.pitch = roll.pitch;
  held.raise = roll.raise;
  held.back = roll.back;
}
const blank = flatBoot();
/** A boot with no turn in it, to lay a recorded one over; good until the next call. */
export function flatRoll() {
  blank.pitch = blank.raise = blank.back = 0;
  return blank;
}
const settled = flatBoot();
/** The boot of a man who has stopped: what his last stride left in it goes out, and a standing step has its own pitch. */
export function settleBoot(state: RecordedMotion, side: number, contact: { tilt?: number }, dt: number): FootRoll {
  const held = state.held[side],
    keep = Math.exp(-11 * dt);
  held.pitch *= keep;
  held.raise *= keep;
  held.back *= keep;
  settled.pitch = held.pitch + (contact.tilt ?? 0);
  settled.raise = held.raise;
  settled.back = held.back;
  return settled;
}
/** Metres to his right that his hips go over the standing leg while the other takes a standing step. */
export function overStandingLeg(moves: RecordedMoves | undefined, rig: SoldierRig) {
  if (!moves || !rig.feet) return 0;
  let shift = 0;
  for (let side = 0; side < 2; side++) {
    const foot = rig.feet[side];
    if (foot?.step === undefined) continue;
    const over = Math.max(0, footRules.hip - readStep(moves.steps.clips[foot.turns ? "turn" : "close"], "shift", foot.step));
    shift += (side ? -1 : 1) * over * Math.sin(Math.PI * foot.step) ** 2;
  }
  return shift;
}
/** How much of a cycle passes this frame for a man pulling up: his boots come down in their own time, not in the few centimetres he has left. */
export const pullingUp = (state: RecordedMotion, speed: number, dt: number) =>
  speed < state.pace * 0.93 ? Math.PI * 2 * 1.5 * dt * state.weight : 0;

/** Every page moves soldiers from the recordings; `?motion=drawn` keeps the older movement, for comparisons. */
const recordedMotionWanted = () => typeof location !== "undefined" && new URLSearchParams(location.search).get("motion") !== "drawn";
const fetchMoves = async (): Promise<RecordedMoves> => {
  const [{ recordedStrides }, { recordedSteps }] = await Promise.all([import("../recorded-strides"), import("../recorded-steps")]);
  return { strides: recordedStrides, steps: standingSteps(recordedSteps) };
};
/** Until they arrive, or if they never do, soldiers keep the drawn movement. */
export const fetchWantedMoves = (use: (moves: RecordedMoves) => void) => {
  if (recordedMotionWanted()) void fetchMoves().then(use, () => undefined);
};
