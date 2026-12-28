// Presentation only: walking and running taken from recordings of people
// (tools/mocap/bake.ts), read back by speed and by place in the stride. The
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
  /** Leg lengths a second; below zero he backs off. */
  speed: number;
  /** One full cycle, two steps. */
  length: number;
  /** Part of the cycle a boot is down. */
  duty: number;
  /** How far ahead of the hip a boot lands, as a part of the cycle's length. */
  land: number;
  /** How far apart the boots track, as a part of the hips' own width. */
  width: number;
  rows: readonly (readonly number[])[];
};
export type GaitClips = readonly GaitClip[];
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
/** The two clips either side of a speed, going the same way, and how far between them it lies. */
function between(clips: GaitClips, speed: number) {
  const pace = Math.abs(speed);
  let slower: GaitClip | undefined, faster: GaitClip | undefined;
  for (const clip of clips) {
    if (clip.speed < 0 !== speed < 0) continue;
    const own = Math.abs(clip.speed);
    if (own <= pace && (!slower || own > Math.abs(slower.speed))) slower = clip;
    if (own > pace && (!faster || own < Math.abs(faster.speed))) faster = clip;
  }
  pair.a = slower ?? faster ?? clips[0];
  pair.b = faster ?? pair.a;
  const low = Math.abs(pair.a.speed),
    high = Math.abs(pair.b.speed);
  pair.t = high > low ? (pace - low) / (high - low) : 0;
  return pair;
}

/** The stride at `speed` metres a second along the way he faces, `phase` radians into the left leg's cycle. */
export function recordedGait(clips: GaitClips, speed: number, phase: number): RecordedGait {
  const legs = speed / legLength,
    { a, b, t } = between(clips, legs),
    mix = (from: number, to: number) => from + (to - from) * t;
  // Slower or faster than anybody was recorded: part of the change is in the
  // stride's length, the rest in how quickly the steps come.
  const recorded = Math.abs(mix(a.speed, b.speed)),
    stretch = Math.min(1.3, Math.max(0.45, Math.abs(legs) / recorded)) ** 0.5;
  const out = {
    length: mix(a.length, b.length) * stretch * legLength,
    duty: mix(a.duty, b.duty),
    land: mix(a.land, b.land),
    width: mix(a.width, b.width),
  } as RecordedGait;
  for (const name of gaitChannels)
    out[name] = mix(readClip(a, name, phase), readClip(b, name, phase)) * (lengths.has(name) ? legLength : 1);
  return out;
}

/** Only the boot's part, for the other leg half a cycle on. */
export function recordedBoot(clips: GaitClips, speed: number, phase: number) {
  const { a, b, t } = between(clips, speed / legLength),
    mix = (name: GaitChannel) => {
      const from = readClip(a, name, phase);
      return from + (readClip(b, name, phase) - from) * t;
    };
  return { progress: mix("progress"), raise: mix("raise") * legLength, pitch: mix("pitch") };
}
