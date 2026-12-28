// A made-up walker whose stride is known exactly, to test the reading of recordings.
import type { Recording } from "./bvh";
import type { JointNames } from "./stride";

export const walkerNames: JointNames = {
  hips: "Hips",
  neck: "Neck",
  leftHip: "LeftHip",
  rightHip: "RightHip",
  leftKnee: "LeftKnee",
  leftAnkle: "LeftAnkle",
  rightAnkle: "RightAnkle",
  leftToe: "LeftToe",
  rightToe: "RightToe",
  leftShoulder: "LeftShoulder",
  rightShoulder: "RightShoulder",
};
export const walker = { speed: 140, length: 140, duty: 0.6, hips: 95, leg: 90, ankle: 8, rise: 2, frameTime: 1 / 60 };
/** Walks along `heading` (radians from +z towards +x), or stands still. Centimetres. */
export function walkerTake(seconds: number, { still = false, heading = 0 } = {}): Recording {
  const w = walker,
    period = w.length / w.speed,
    ahead = [Math.sin(heading), Math.cos(heading)],
    // His right, facing that way, y up.
    right = [-ahead[1], ahead[0]];
  const ankle = (side: number, t: number) => {
    if (still) return { along: 0, up: w.ankle };
    const at = t / period + (side > 0 ? 0.5 : 0),
      stride = Math.floor(at),
      cycle = at - stride,
      // Lands with the hip half a stance behind it.
      plant = (stride - (side > 0 ? 0.5 : 0)) * w.length + (w.duty * w.length) / 2;
    if (cycle < w.duty) return { along: plant, up: w.ankle };
    const s = (cycle - w.duty) / (1 - w.duty);
    return { along: plant + w.length * s * s * (3 - 2 * s), up: w.ankle + 10 * Math.sin(Math.PI * s) };
  };
  const place = (f: number, name: string): [number, number, number] => {
    const t = f * w.frameTime,
      gone = still ? 0 : w.speed * t,
      up = still ? 0 : -w.rise * (1 + Math.cos((4 * Math.PI * t) / period)) * 0.5;
    const side = name.startsWith("Left") ? -1 : name.startsWith("Right") ? 1 : 0,
      part = name.replace(/^(Left|Right)/, "");
    const spot = (across: number, y: number, along: number): [number, number, number] => [
      right[0] * across + ahead[0] * along,
      y,
      right[1] * across + ahead[1] * along,
    ];
    if (part === "Hips") return spot(0, w.hips + up, gone);
    if (part === "Neck") return spot(0, w.hips + 50 + up, gone);
    if (part === "Hip") return spot(side * 9, w.hips + up, gone);
    if (part === "Shoulder") return spot(side * 18, w.hips + 45 + up, gone);
    if (part === "Knee") return spot(side * 9, w.hips + up - w.leg / 2, gone);
    const foot = ankle(side, t);
    if (part === "Ankle") return f === 0 && side < 0 ? spot(-9, w.hips + up - w.leg, gone) : spot(side * 9, foot.up, foot.along);
    if (part === "Toe") return spot(side * 9, foot.up - 5, foot.along + 15);
    throw Error(name);
  };
  return { joints: [], frameTime: w.frameTime, frames: Math.round(seconds / w.frameTime), at: place };
}
