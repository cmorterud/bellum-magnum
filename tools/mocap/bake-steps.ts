// Takes the short steps people stand still with, one to close up on stopping and
// one to turn on the spot, out of recordings and writes src/recorded-steps.ts:
//
//   npx esbuild tools/mocap/bake-steps.ts --bundle --platform=node --format=esm --outfile=playtest-artifacts/bake-steps.mjs
//   node playtest-artifacts/bake-steps.mjs <folder with the .bvh files named below>
//
// The recordings: Mason, Starke and Komura, "100STYLE Dataset", https://doi.org/10.5281/zenodo.8127870,
// CC BY 4.0. Centimetres, y up, 60 frames a second.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { stepChannels, type StepClip } from "../../src/recorded-gait";
import { readBvh, type Recording } from "./bvh";

const takes = ["StartStop_FW", "StartStop_FR", "StartStop_TR1", "Neutral_TR1", "Swat_TR1", "Rushed_TR1"];
const rows = 16;
const degrees = 180 / Math.PI;
type Step = { side: number; from: number; to: number; turned: number; went: number; pace: number };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function bodyOf(take: Recording) {
  const frames = Array.from({ length: take.frames }, (_, f) => f),
    along = (name: string) => frames.map((f) => take.at(f, name)),
    hips = along("Hips"),
    left = along("LeftHip"),
    right = along("RightHip"),
    neck = along("Neck"),
    feet = ["Left", "Right"].map((side) => ({ ankle: along(`${side}Ankle`), toe: along(`${side}Toe`) }));
  const facing = frames.map((f) => Math.atan2(right[f][2] - left[f][2], -(right[f][0] - left[f][0])));
  return { hips, left, right, neck, feet, facing, frames: take.frames };
}
type Body = ReturnType<typeof bodyOf>;
const bootYaw = (b: Body, side: number, f: number) => {
  const { ankle, toe } = b.feet[side];
  return Math.atan2(toe[f][0] - ankle[f][0], toe[f][2] - ankle[f][2]);
};
const pace = (points: number[][], f: number, half = 3) => {
  const a = points[Math.max(0, f - half)],
    c = points[Math.min(points.length - 1, f + half)];
  return (Math.hypot(c[0] - a[0], c[2] - a[2]) * 60) / (2 * half);
};

/** Every step that ends with him all but standing, or that he takes without going anywhere. */
function stepsOf(b: Body): Step[] {
  const out: Step[] = [];
  for (const side of [0, 1]) {
    const { ankle, toe } = b.feet[side];
    const moves = (f: number) => pace(toe, f, 1) > 22 || ankle[f][1] - 12 > 3.5;
    for (let f = 60; f < b.frames - 60; f++) {
      if (!moves(f) || moves(f - 1)) continue;
      let to = f;
      while (to < b.frames - 60 && moves(to)) to++;
      const length = to - f;
      if (length >= 12 && length <= 66)
        out.push({
          side,
          from: f - 1,
          to,
          turned: wrap(bootYaw(b, side, to) - bootYaw(b, side, f - 1)) * degrees,
          went: Math.hypot(ankle[to][0] - ankle[f - 1][0], ankle[to][2] - ankle[f - 1][2]),
          pace: pace(b.hips, Math.min(b.frames - 1, to + 6), 6),
        });
      f = to;
    }
  }
  return out;
}

function average(name: string, from: { body: Body; step: Step }[]): StepClip {
  const leg = 87,
    table = Array.from({ length: rows + 1 }, () => stepChannels.map(() => 0));
  let seconds = 0;
  for (const { body: b, step: s } of from) {
    const { ankle, toe } = b.feet[s.side],
      frames = s.to - s.from,
      start = ankle[s.from],
      end = ankle[s.to],
      went = Math.max(1, s.went),
      way = [(end[0] - start[0]) / went, (end[2] - start[2]) / went],
      yaw = bootYaw(b, s.side, s.from),
      turned = wrap(bootYaw(b, s.side, s.to) - yaw),
      rest = ankle[s.to][1],
      pitch = (f: number) => Math.atan2(toe[f][1] - ankle[f][1], Math.hypot(toe[f][0] - ankle[f][0], toe[f][2] - ankle[f][2])) * degrees,
      flat = pitch(s.to),
      // How far to the side of his standing foot he carries his hips.
      toStanding = (f: number) => {
        const other = b.feet[1 - s.side].ankle[f],
          own = b.hips[f];
        return Math.abs((own[0] - other[0]) * Math.cos(b.facing[f]) - (own[2] - other[2]) * Math.sin(b.facing[f]));
      };
    seconds += frames / 60 / from.length;
    for (let r = 0; r <= rows; r++) {
      const f = Math.round(s.from + (frames * r) / rows),
        moved = (ankle[f][0] - start[0]) * way[0] + (ankle[f][2] - start[2]) * way[1];
      const values: Record<(typeof stepChannels)[number], number> = {
        progress: moved / went,
        turn: Math.abs(turned) > 0.3 ? wrap(bootYaw(b, s.side, f) - yaw) / turned : r / rows,
        raise: Math.max(0, ankle[f][1] - rest) / leg,
        pitch: pitch(f) - flat,
        dip: (b.hips[f][1] - (b.hips[s.from][1] + b.hips[s.to][1]) / 2) / leg,
        shift: toStanding(f) / leg,
      };
      stepChannels.forEach((c, i) => {
        table[r][i] += values[c] / from.length;
      });
    }
  }
  return { name, seconds, rows: table };
}

const folder = process.argv[2],
  closing: { body: Body; step: Step }[] = [],
  turning: { body: Body; step: Step }[] = [];
for (const name of takes) {
  const body = bodyOf(readBvh(readFileSync(`${folder}/${name}.bvh`, "utf8")));
  for (const step of stepsOf(body)) {
    const before = pace(body.hips, step.from, 6);
    if (step.pace < 12 && before > 30 && step.went > 15 && Math.abs(step.turned) < 25) closing.push({ body, step });
    if (step.pace < 50 && before < 50 && Math.abs(step.turned) > 25 && step.went > 6 && step.went < 60) turning.push({ body, step });
  }
}
const clips = [average("close", closing), average("turn", turning)];
for (const [i, found] of [closing, turning].entries()) {
  const turns = found.map((o) => Math.abs(o.step.turned)).sort((a, b) => a - b);
  console.log(
    clips[i].name,
    found.length,
    "steps",
    clips[i].seconds.toFixed(2),
    "s; turned (middle)",
    turns[turns.length >> 1]?.toFixed(0),
  );
  console.log(stepChannels.join("\t"));
  for (const row of clips[i].rows) console.log(row.map((v) => v.toFixed(3)).join("\t"));
}
const file = "src/recorded-steps.ts";
writeFileSync(
  file,
  `// Made by tools/mocap/bake-steps.ts; do not edit by hand.
//
// Average steps of a person closing up on stopping and turning on the spot, worked out from:
// I. Mason, S. Starke, T. Komura, "100STYLE Dataset", https://doi.org/10.5281/zenodo.8127870,
// used under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changed: steps picked
// out, averaged and scaled to leg lengths.
import type { StepClips } from "./recorded-gait";

export const recordedSteps: StepClips = {${clips
    .map(
      (c) =>
        `${c.name}: ${JSON.stringify({ ...c, seconds: +c.seconds.toFixed(3), rows: c.rows.map((r) => r.map((v, i) => +v.toFixed(i === 3 ? 1 : 4) + 0)) })}`,
    )
    .join(",")}};\n`,
);
execFileSync("npx", ["biome", "check", "--write", file]);
