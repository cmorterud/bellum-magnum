// Presentation only: walking and running taken from recordings of people
// (tools/mocap/bake_strides.py), read back by speed and by place in the stride. The
// boots still stand on the ground where src/foot-placement.ts plants them; the
// recording says how long the stride is, how the boot travels and turns between
// plants, and what the pelvis and chest do above it.
//
// Lengths are in leg lengths, so a clip fits whatever man wears it. Angles are
// degrees in the rig's frames (y up, -z ahead, +x to his right).
import { footRules } from "./foot-placement";

/** What one row of a clip holds, in order. Leg 0 (the left) touches down at row 0. */
export const gaitChannels = [
  "bob",
  "sway",
  "lean",
  "roll",
  "hipYaw",
  "chestPitch",
  "chestRoll",
  "chestYaw",
  // The left boot: how far it has come from the last plant (0) to the next (1),
  // the ankle's height over a flat boot, and the boot's pitch.
  "progress",
  "raise",
  "pitch",
] as const;
export type GaitChannel = (typeof gaitChannels)[number];
export type GaitClip = {
  name: string;
  /** Leg lengths a second. */
  speed: number;
  /** One full cycle, two steps. */
  length: number;
  /** Part of the cycle a boot is down. */
  duty: number;
  /** How far ahead of the hip a boot lands, as a part of the cycle's length. */
  land: number;
  /** How far apart the boots track. */
  width: number;
  rows: readonly (readonly number[])[];
};
export type GaitClips = readonly GaitClip[];
/** The stride of one man at one moment, in metres and degrees; `land` and `width` are parts of the stride's length and of the hips' own width. */
export type RecordedGait = Record<GaitChannel, number> & { length: number; duty: number; land: number; width: number };

const legLength = footRules.thigh + footRules.calf;
const lengths = new Set<GaitChannel>(["bob", "sway", "raise"]);
const channel = (name: GaitChannel) => gaitChannels.indexOf(name);

/** A clip's channel at a place in the cycle (radians). `progress` runs on from one plant to the next, so it steps down by one at each. */
export function readClip(clip: GaitClip, name: GaitChannel, phase: number) {
  const count = clip.rows.length,
    at = ((((phase / (Math.PI * 2)) % 1) + 1) % 1) * count,
    row = Math.floor(at) % count,
    next = (row + 1) % count,
    c = channel(name),
    wrapped = name === "progress" && next === 0 ? 1 : 0;
  return clip.rows[row][c] + (clip.rows[next][c] + wrapped - clip.rows[row][c]) * (at - Math.floor(at));
}

const pair = { a: undefined as unknown as GaitClip, b: undefined as unknown as GaitClip, t: 0 };
/** The two clips either side of a speed and how far between them it lies. Clips go from slow to fast. */
function between(clips: GaitClips, speed: number) {
  let i = 0;
  while (i < clips.length - 1 && clips[i + 1].speed < speed) i++;
  pair.a = clips[i];
  pair.b = clips[Math.min(i + 1, clips.length - 1)];
  const gap = pair.b.speed - pair.a.speed;
  pair.t = gap > 0 ? Math.max(0, Math.min(1, (speed - pair.a.speed) / gap)) : 0;
  return pair;
}

// Slower or faster than anybody was recorded: part of the change is in the
// stride's length, the rest in how quickly the steps come.
const stretched = (legs: number) =>
  Math.sqrt(Math.min(1.3, Math.max(0.45, legs / (pair.a.speed + (pair.b.speed - pair.a.speed) * pair.t))));

/** Metres in one cycle at `speed` metres a second. */
export function strideLength(clips: GaitClips, speed: number) {
  const { a, b, t } = between(clips, speed / legLength);
  return (a.length + (b.length - a.length) * t) * stretched(speed / legLength) * legLength;
}

const scale = gaitChannels.map((name) => (lengths.has(name) ? legLength : 1));
const progressAt = channel("progress");
const taken = {} as RecordedGait;
/**
 * The stride at `speed` metres a second, `phase` radians into the left leg's cycle. `boot`: only
 * what that leg's boot does. Runs for every man drawn, so it fills in one object, good until the next call.
 */
export function recordedGait(clips: GaitClips, speed: number, phase: number, boot = false): RecordedGait {
  const { a, b, t } = between(clips, speed / legLength);
  if (!boot) {
    taken.length = (a.length + (b.length - a.length) * t) * stretched(speed / legLength) * legLength;
    taken.duty = a.duty + (b.duty - a.duty) * t;
    taken.land = a.land + (b.land - a.land) * t;
    taken.width = ((a.width + (b.width - a.width) * t) * legLength) / (2 * footRules.hip);
  }
  const count = a.rows.length,
    turns = phase / (Math.PI * 2),
    at = (turns - Math.floor(turns)) * count,
    row = Math.floor(at) % count,
    next = row + 1 === count ? 0 : row + 1,
    u = at - Math.floor(at),
    a0 = a.rows[row],
    a1 = a.rows[next],
    b0 = b.rows[row],
    b1 = b.rows[next];
  for (let c = boot ? progressAt : 0; c < gaitChannels.length; c++) {
    const on = c === progressAt && next === 0 ? 1 : 0,
      from = a0[c] + (a1[c] + on - a0[c]) * u,
      to = b0[c] + (b1[c] + on - b0[c]) * u;
    taken[gaitChannels[c]] = (from + (to - from) * t) * scale[c];
  }
  return taken;
}

/** What one row of a standing step holds: how far the boot has gone and turned (0 to 1), its height over the ground and pitch, and the hips' dip and how far they are from over the standing leg. */
export const stepChannels = ["progress", "turn", "raise", "pitch", "dip", "shift"] as const;
export type StepChannel = (typeof stepChannels)[number];
export type StepClip = { name: string; seconds: number; rows: readonly (readonly number[])[] };
const stepAt = Object.fromEntries(stepChannels.map((name, i) => [name, i])) as Record<StepChannel, number>;
/** One step to close up on stopping, one to turn on the spot. */
export type StepClips = Record<"close" | "turn", StepClip>;
/** A standing step's channel, `t` (0 to 1) of the way through. The raise, dip and shift are in metres. */
export function readStep(clip: StepClip, name: StepChannel, t: number) {
  const last = clip.rows.length - 1,
    at = Math.max(0, Math.min(1, t)) * last,
    row = Math.min(last - 1, Math.floor(at)),
    c = stepAt[name],
    value = clip.rows[row][c] + (clip.rows[row + 1][c] - clip.rows[row][c]) * (at - row);
  return name === "raise" || name === "dip" || name === "shift" ? value * legLength : value;
}
