// Lays a stride recorded from a person (src/recorded-gait.ts) over the drawn
// one, for a man on his feet who goes ahead or straight back. Crouching,
// wading, deep mud and going sideways keep the gait they have.
//
// Off unless the page asks for it (`?motion=recorded`), and the recordings are
// fetched only then.
import type { FootRoll, GaitBody } from "../locomotion-pose";
import type { RecordedStride } from "../foot-placement";
import { gaitFrequency } from "../foot-placement";
import type { GaitShape } from "../ground-gait";
import { recordedBoot, recordedGait, type GaitClips } from "../recorded-gait";
import type { SoldierRig } from "./shared";

export type RecordedMotion = {
  /** 0 the drawn stride alone, 1 the recorded one alone. */
  weight: number;
  /** Metres a second along the way he faces, eased. */
  pace: number;
  /** Metres in one cycle of the stride he is using, both together. */
  length: number;
  lean: number;
  boots: [RecordedBoot, RecordedBoot];
};
type RecordedBoot = RecordedStride & { raise: number; pitch: number };
const boot = (): RecordedBoot => ({ weight: 0, length: 1, duty: 0.5, land: 0.25, width: 1, progress: 0, raise: 0, pitch: 0 });

/** Eases him into or out of the recorded stride; gives nothing while there is none to use. */
export function advanceRecorded(clips: GaitClips | undefined, rig: SoldierRig, speed: number, shape: GaitShape, dt: number) {
  if (!clips) return undefined;
  const state = (rig.recorded ??= { weight: 0, pace: 0, length: 1, lean: 0, boots: [boot(), boot()] });
  const straight = Math.max(0, Math.min(1, (Math.abs(rig.forward) - 0.5) / 0.35)),
    target = rig.alive && rig.motion > 0.06 ? straight * (1 - rig.crouch) * (1 - shape.wade) * (1 - 0.7 * shape.mud) : 0;
  state.weight += (target - state.weight) * (1 - Math.exp(-10 * dt));
  if (state.weight < 0.002) state.weight = 0;
  state.pace += (speed * Math.sign(rig.forward || 1) - state.pace) * (1 - Math.exp(-12 * dt));
  const own = (Math.PI * 2) / (gaitFrequency(rig.motion, rig.sprint, rig.crouch) * rig.style.cadence * shape.cadence);
  const taken = recordedGait(clips, state.pace, rig.phase).length / rig.style.cadence;
  state.length = own + (taken - own) * state.weight;
  return state;
}

/** Pelvis and chest at this point of the stride, and what the boots need to land in step. */
export function layBody(clips: GaitClips, body: GaitBody, rig: SoldierRig) {
  const state = rig.recorded!,
    w = state.weight,
    from = recordedGait(clips, state.pace, rig.phase);
  state.lean = from.lean;
  for (let i = 0; i < 2; i++) {
    const own = state.boots[i],
      moved = i ? recordedBoot(clips, state.pace, rig.phase + Math.PI) : from;
    own.weight = w;
    own.length = from.length / rig.style.cadence;
    own.duty = from.duty;
    own.land = from.land;
    own.width = from.width;
    own.progress = moved.progress;
    own.raise = moved.raise;
    own.pitch = moved.pitch;
  }
  const mix = (a: number, b: number) => a + (b - a) * w;
  body.bob = mix(body.bob, from.bob);
  body.sway = mix(body.sway, from.sway);
  body.roll = mix(body.roll, from.roll);
  body.hipYaw = mix(body.hipYaw, from.hipYaw);
  body.chestYaw = mix(body.chestYaw, from.chestYaw);
  body.chestRoll = mix(body.chestRoll, from.chestRoll);
  body.chestPitch = mix(body.chestPitch, from.chestPitch);
}

/** The boot's turn from heel to toe and its height, over where the ground has it. */
export function layBoot(roll: FootRoll, state: RecordedMotion, side: number, down: boolean) {
  const own = state.boots[side],
    w = own.weight;
  roll.pitch += (own.pitch - roll.pitch) * w;
  roll.raise += (Math.max(0, own.raise) - roll.raise) * w;
  // On the ground the ankle still rides forward over the ball of the foot.
  roll.back += ((down ? -own.progress * own.length : 0) - roll.back) * w;
}
