// Turns a recording of someone walking or running into one average stride, in
// the shape src/recorded-gait.ts plays back.
//
// A boot lands about where it is furthest ahead of the hips and leaves where
// it is furthest behind (Zeni's method), which needs no guess at the floor.
// Every steady, straight stride is laid over the others; the right leg's are
// mirrored on to the left's, so the average has no limp.
import { gaitChannels, type GaitClip } from "../../src/recorded-gait";
import type { Recording } from "./bvh";

export type JointNames = {
  hips: string;
  neck: string;
  leftHip: string;
  rightHip: string;
  leftKnee: string;
  leftAnkle: string;
  rightAnkle: string;
  leftToe: string;
  rightToe: string;
  leftShoulder: string;
  rightShoulder: string;
};
type Point = [number, number, number];
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const degrees = 180 / Math.PI;

function smoothed(values: number[], half: number) {
  const sums = [0];
  for (const v of values) sums.push(sums[sums.length - 1] + v);
  return values.map((_, i) => {
    const from = Math.max(0, i - half),
      to = Math.min(values.length, i + half + 1);
    return (sums[to] - sums[from]) / (to - from);
  });
}

/** How he stands still: what the stride's heights and leans are measured from. */
export type Standing = { hips: number; lean: number; ankle: number; pitch: number };
export function standing(take: Recording, names: JointNames, from = 0, to = take.frames): Standing {
  const sum = { hips: 0, lean: 0, ankle: 0, pitch: 0 };
  for (let f = from; f < to; f++) {
    const pose = frame(take, names, f, facing(take, names, f));
    sum.hips += pose.hips[1];
    sum.lean += pose.lean;
    sum.ankle += (pose.ankles[0][1] + pose.ankles[1][1]) / 2;
    sum.pitch += (pose.pitches[0] + pose.pitches[1]) / 2;
  }
  const n = to - from;
  return { hips: sum.hips / n, lean: sum.lean / n, ankle: sum.ankle / n, pitch: sum.pitch / n };
}

export function legLengthOf(take: Recording, names: JointNames) {
  const [hip, knee, ankle] = [names.leftHip, names.leftKnee, names.leftAnkle].map((n) => take.at(0, n));
  return Math.hypot(...sub(hip, knee)) + Math.hypot(...sub(knee, ankle));
}

/** The way his hips face, as a unit vector on the ground. */
function facing(take: Recording, names: JointNames, f: number): [number, number] {
  const across = sub(take.at(f, names.rightHip), take.at(f, names.leftHip)),
    size = Math.hypot(across[0], across[2]);
  // Up crossed with his right is ahead of him.
  return [across[2] / size, -across[0] / size];
}

/** One frame seen from `ahead`: x to his right, y up, z behind him, as the rig has it. */
function frame(take: Recording, names: JointNames, f: number, ahead: [number, number]) {
  const see = (p: Point): Point => [-p[0] * ahead[1] + p[2] * ahead[0], p[1], -(p[0] * ahead[0] + p[2] * ahead[1])];
  const at = (name: string) => see(take.at(f, name));
  const hips = at(names.hips),
    across = sub(at(names.rightHip), at(names.leftHip)),
    shoulders = sub(at(names.rightShoulder), at(names.leftShoulder)),
    trunk = sub(at(names.neck), hips),
    ankles = [at(names.leftAnkle), at(names.rightAnkle)],
    toes = [at(names.leftToe), at(names.rightToe)];
  const yaw = (v: Point) => Math.atan2(-v[2], v[0]) * degrees,
    roll = (v: Point) => Math.atan2(v[1], Math.hypot(v[0], v[2])) * degrees;
  return {
    hips,
    lean: Math.atan2(trunk[2], trunk[1]) * degrees,
    roll: roll(across),
    hipYaw: yaw(across),
    chestRoll: roll(shoulders) - roll(across),
    chestYaw: yaw(shoulders) - yaw(across),
    ankles,
    pitches: ankles.map((ankle, i) => {
      const boot = sub(toes[i], ankle);
      return Math.atan2(boot[1], Math.hypot(boot[0], boot[2])) * degrees;
    }),
  };
}

export type StrideOptions = {
  name: string;
  names: JointNames;
  standing: Standing;
  rows?: number;
  /** Turns more than this (degrees) across a stride leave it out. */
  straight?: number;
};
export type StrideReport = { clip: GaitClip; strides: number; found: number; seconds: number };

export function averageStride(take: Recording, options: StrideOptions): StrideReport {
  const { names, standing: still, rows = 32, straight = 12 } = options,
    leg = legLengthOf(take, names),
    second = Math.round(1 / take.frameTime);
  // The path of the hips with the steps smoothed out of it.
  const raw = Array.from({ length: take.frames }, (_, f) => take.at(f, names.hips)),
    xs = smoothed(
      raw.map((p) => p[0]),
      second >> 1,
    ),
    zs = smoothed(
      raw.map((p) => p[2]),
      second >> 1,
    );
  const face = raw.map((_, f) => facing(take, names, f)),
    fx = smoothed(
      face.map((v) => v[0]),
      second >> 1,
    ),
    fz = smoothed(
      face.map((v) => v[1]),
      second >> 1,
    );
  const poses = raw.map((_, f) => {
    const size = Math.hypot(fx[f], fz[f]);
    return frame(take, names, f, [fx[f] / size, fz[f] / size]);
  });
  const velocity = raw.map((_, f) => {
    const a = Math.max(0, f - 3),
      b = Math.min(take.frames - 1, f + 3),
      size = Math.hypot(fx[f], fz[f]) * (b - a) * take.frameTime;
    return ((xs[b] - xs[a]) * fx[f] + (zs[b] - zs[a]) * fz[f]) / size;
  });
  const way = velocity.reduce((a, b) => a + b, 0) < 0 ? -1 : 1;
  // How far each ankle is ahead of the hips along the way he goes.
  const ahead = [0, 1].map((side) => poses.map((p) => -(p.ankles[side][2] - p.hips[2]) * way));
  const turns = (values: number[]) => {
    const peaks: number[] = [],
      half = Math.round(second * 0.2);
    for (let f = half; f < values.length - half; f++) {
      let best = true;
      for (let k = f - half; k <= f + half && best; k++) best = values[k] < values[f] || k === f || (values[k] === values[f] && k > f);
      if (best && values[f] > 0.1 * leg) peaks.push(f);
    }
    return peaks;
  };
  type Stride = { side: number; from: number; off: number; to: number };
  const strides: Stride[] = [];
  for (const side of [0, 1]) {
    const lands = turns(ahead[side]),
      leaves = turns(ahead[side].map((v) => -v));
    for (let i = 1; i < lands.length; i++) {
      const from = lands[i - 1],
        to = lands[i],
        off = leaves.find((f) => f > from && f < to);
      if (off !== undefined && to - from < second * 2) strides.push({ side, from, off, to });
    }
  }
  const middle = (values: number[]) => values.slice().sort((a, b) => a - b)[values.length >> 1];
  if (!strides.length) throw Error(`${options.name}: no strides found`);
  const mean = (s: Stride) => {
    let sum = 0;
    for (let f = s.from; f < s.to; f++) sum += velocity[f];
    return sum / (s.to - s.from);
  };
  const usual = middle(strides.map(mean)),
    beat = middle(strides.map((s) => s.to - s.from));
  const good = strides.filter((s) => {
    const turned = Math.abs(
      Math.atan2(fx[s.from] * fz[s.to] - fz[s.from] * fx[s.to], fx[s.from] * fx[s.to] + fz[s.from] * fz[s.to]) * degrees,
    );
    return (
      turned < straight && Math.abs(mean(s) / usual - 1) < 0.15 && Math.abs((s.to - s.from) / beat - 1) < 0.15 && mean(s) * way > 0.2 * leg
    );
  });
  if (!good.length) throw Error(`${options.name}: no steady, straight strides among ${strides.length}`);
  const total = Array.from({ length: rows }, () => new Array(gaitChannels.length).fill(0)),
    sum = { speed: 0, length: 0, duty: 0, land: 0, width: 0 },
    hipWidth = Math.hypot(...sub(take.at(0, names.rightHip), take.at(0, names.leftHip)));
  for (const s of good) {
    const mirror = s.side ? -1 : 1,
      frames = s.to - s.from,
      place = (f: number) => {
        const low = Math.min(take.frames - 1, Math.floor(f)),
          high = Math.min(take.frames - 1, low + 1),
          t = f - low,
          a = poses[low],
          b = poses[high],
          m = (x: number, y: number) => x + (y - x) * t;
        return {
          up: m(a.hips[1], b.hips[1]),
          across: m(a.hips[0], b.hips[0]),
          lean: m(a.lean, b.lean),
          roll: m(a.roll, b.roll),
          hipYaw: m(a.hipYaw, b.hipYaw),
          chestRoll: m(a.chestRoll, b.chestRoll),
          chestYaw: m(a.chestYaw, b.chestYaw),
          ankle: m(a.ankles[s.side][1], b.ankles[s.side][1]),
          pitch: m(a.pitches[s.side], b.pitches[s.side]),
          reach: m(ahead[s.side][low], ahead[s.side][high]),
        };
      };
    // Distance along the way he goes, from the boot's landing.
    const gone = [0];
    for (let f = s.from; f < s.to; f++) gone.push(gone[gone.length - 1] + velocity[f] * way * take.frameTime);
    const length = gone[frames],
      travelled = (f: number) => {
        const low = Math.min(frames - 1, Math.floor(f));
        return gone[low] + (gone[low + 1] - gone[low]) * (f - low);
      };
    // Where the boot stands flat, half way through its time on the ground.
    const flat = (s.off - s.from) * 0.4,
      plant = travelled(flat) + place(s.from + flat).reach;
    // Side to side about a straight line from the stride's start to its end.
    const first = place(s.from).across,
      last = place(s.to).across;
    const samples = total.map((_, r) => place(s.from + (r / rows) * frames)),
      sideways = samples.map((p, r) => p.across - (first + ((last - first) * r) / rows)),
      centre = sideways.reduce((a, b) => a + b, 0) / rows;
    samples.forEach((p, r) => {
      const values: Record<(typeof gaitChannels)[number], number> = {
        bob: (p.up - still.hips) / leg,
        sway: ((sideways[r] - centre) * mirror) / leg,
        lean: p.lean - still.lean,
        roll: p.roll * mirror,
        hipYaw: p.hipYaw * mirror,
        chestPitch: 0,
        chestRoll: p.chestRoll * mirror,
        chestYaw: p.chestYaw * mirror,
        progress: (travelled((r / rows) * frames) + p.reach - plant) / length,
        raise: (p.ankle - still.ankle) / leg,
        pitch: p.pitch - still.pitch,
      };
      gaitChannels.forEach((name, c) => {
        total[r][c] += values[name] / good.length;
      });
    });
    let apart = 0;
    for (let f = s.from; f < s.to; f++) apart += (poses[f].ankles[1][0] - poses[f].ankles[0][0]) / frames;
    sum.speed += mean(s) / leg / good.length;
    sum.length += length / leg / good.length;
    sum.duty += (s.off - s.from) / frames / good.length;
    sum.land += plant / length / good.length;
    sum.width += apart / hipWidth / good.length;
  }
  // The nod of the chest is what the lean does about its own average.
  const lean = gaitChannels.indexOf("lean"),
    nod = gaitChannels.indexOf("chestPitch"),
    steady = total.reduce((a, row) => a + row[lean], 0) / rows;
  for (const row of total) {
    row[nod] = row[lean] - steady;
    row[lean] = steady;
  }
  return {
    clip: { name: options.name, ...sum, rows: total },
    strides: good.length,
    found: strides.length,
    seconds: beat * take.frameTime,
  };
}
